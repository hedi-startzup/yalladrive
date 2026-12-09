import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import DemanderReservation, { ANCRE_DOCUMENTS } from './DemanderReservation.tsx'
import MesReservations from './MesReservations.tsx'
import type { Fiche } from '../fiche/fiche.ts'
import { aujourdHui } from '../recherche/recherche.ts'
import { lienReservation, type Devis, type MaReservation } from '../reservation/reservation.ts'
import { lienCompte } from '../lib/retour.ts'
import { fauxDirect } from '../test/fauxSupabase.ts'
import { textes } from '../textes.ts'

const t = textes.reservation

// Faux Supabase : session, rpc (fiche_voiture, quote, voiture_disponible, mes_reservations),
// lecture du dossier client et insertion de la demande.
const etat = {
  session: { user: { id: 'u-sara' } } as unknown,
  verif: 'verifie' as string | null,
  rpc: {} as Record<string, { data: unknown; error: unknown }>,
  insertion: { data: { id: 'r-1' }, error: null } as { data: unknown; error: unknown },
}
const rpc = vi.fn(async (nom: string) => etat.rpc[nom] ?? { data: null, error: { code: 'PGRST202' } })
const insert = vi.fn(() => ({ select: () => ({ single: async () => etat.insertion }) }))
const direct = fauxDirect()
vi.mock('../lib/supabase.ts', () => ({
  supabase: () => ({
    ...direct,
    rpc,
    auth: {
      getSession: async () => ({ data: { session: etat.session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: (table: string) =>
      table === 'clients'
        ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: etat.verif ? { verif: etat.verif } : null, error: null }) }) }) }
        : { insert },
    storage: { from: () => ({ getPublicUrl: (c: string) => ({ data: { publicUrl: `https://photos.test/${c}` } }) }) },
  }),
}))

const id = 'd3000000-0000-4000-9000-000000000001'
const dansJours = (n: number) => aujourdHui(new Date(Date.now() + n * 86_400_000))
const dates = { depart: dansJours(5), retour: dansJours(8) }

const clio: Fiche = {
  id, marque: 'Renault', modele: 'Clio', annee: 2021, categorie: 'citadine', categorie_nom: 'Citadine',
  carburant: 'essence', boite: 'manuelle', places: 5, ville: 'Hydra', wilaya: 16, wilaya_nom: 'Alger',
  prix_jour: 4500, caution: 30000, assurance: 'partenaire', aeroport: true, message: null,
  photos: [], equipements: [{ code: 'siege_bebe', nom: 'Siège bébé', prix_jour: 300 }],
  loueur: { nom: 'Karim', type: 'part', accepte_especes: true, note: 4.7, avis: 3 },
  note: null, avis: 0, badge: null, mediane: null, jours: null, disponible: null, total: null,
}

// Exemple de test de RG10 : Clio de Karim, 3 jours, aéroport, siège bébé, assurance partenaire.
const exempleRG10: Devis = {
  jours: 3, base: 13500, equipements: 900, aeroport: 1500, location: 15900, commission: 2025,
  prime: 1800, frais: 500, total: 18200, acompte: 4325, net: 13875,
}

beforeEach(() => {
  rpc.mockClear()
  insert.mockClear()
  etat.session = { user: { id: 'u-sara' } }
  etat.verif = 'verifie'
  etat.insertion = { data: { id: 'r-1' }, error: null }
  etat.rpc = {
    fiche_voiture: { data: clio, error: null },
    voiture_disponible: { data: true, error: null },
    quote: { data: [exempleRG10], error: null },
  }
  window.location.hash = ''
})

const envoyer = () => screen.getByRole('button', { name: t.envoyer })

describe('US14 · Demander une réservation', () => {
  it('récapitule les montants de quote() (exemple RG10 : 18 200 DA dont 4 325 DA d’acompte) puis envoie la demande', async () => {
    render(<DemanderReservation id={id} dates={dates} />)
    fireEvent.click(await screen.findByRole('radio', { name: t.remiseAeroport }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Siège bébé/ }))

    const recap = screen.getByRole('region', { name: t.recapitulatif })
    await waitFor(() => expect(recap).toHaveTextContent(/Total\s*18\s200 DA/))
    expect(rpc).toHaveBeenLastCalledWith('quote', {
      p_vehicule_id: id, p_depart: dates.depart, p_retour: dates.retour, p_remise: 'aeroport', p_equipements: ['siege_bebe'],
    })
    expect(recap).toHaveTextContent(/Location \(3 jours\)\s*13\s500 DA/)
    expect(recap).toHaveTextContent(/Équipements\s*900 DA/)
    expect(recap).toHaveTextContent(/Remise à l’aéroport\s*1\s500 DA/)
    expect(recap).toHaveTextContent(/Assurance partenaire\s*1\s800 DA/)
    expect(recap).toHaveTextContent(/Frais de service\s*500 DA/)
    expect(recap).toHaveTextContent(/Acompte payé en ligne \(simulation\)\s*4\s325 DA/)
    expect(recap).toHaveTextContent(/À payer au loueur à la remise des clés\s*13\s875 DA/)

    fireEvent.click(envoyer())
    // US16 : en mode carte, la demande ne part chez le loueur qu'après le paiement de l'acompte.
    await waitFor(() => expect(window.location.hash).toBe('#paiement/r-1'))
    // L'interface n'envoie que les choix : aucun montant.
    expect(insert).toHaveBeenCalledWith({
      vehicule_id: id, depart: dates.depart, retour: dates.retour, remise: 'aeroport', equipements: ['siege_bebe'], mode_paiement: 'carte',
    })
  })

  it('RG11 : en espèces, rappelle que tout est payé au loueur', async () => {
    render(<DemanderReservation id={id} dates={dates} />)
    fireEvent.click(await screen.findByRole('radio', { name: t.especes }))
    const recap = screen.getByRole('region', { name: t.recapitulatif })
    await waitFor(() => expect(recap).toHaveTextContent(/Tout est payé au loueur à la remise des clés\s*18\s200 DA/))
    expect(recap).not.toHaveTextContent('Acompte')
    fireEvent.click(envoyer())
    await waitFor(() => expect(insert).toHaveBeenCalledWith(expect.objectContaining({ mode_paiement: 'especes' })))
    // Rien à payer en ligne : la demande part tout de suite.
    await waitFor(() => expect(window.location.hash).toBe('#mes-reservations'))
  })

  it('RG11 : pas d’espèces si le loueur ne les accepte pas ; pas d’aéroport s’il ne le propose pas', async () => {
    etat.rpc.fiche_voiture = { data: { ...clio, aeroport: false, loueur: { ...clio.loueur, accepte_especes: false } }, error: null }
    render(<DemanderReservation id={id} dates={dates} />)
    expect(await screen.findByText(t.sansEspeces)).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: t.especes })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: t.remiseAeroport })).not.toBeInTheDocument()
  })

  it('RG12 : dossier non vérifié → envoi bloqué et lien vers les documents', async () => {
    etat.verif = 'en_attente'
    render(<DemanderReservation id={id} dates={dates} />)
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(t.dossier)
    expect(within(alerte).getByRole('link', { name: t.versDocuments })).toHaveAttribute('href', ANCRE_DOCUMENTS)
    expect(envoyer()).toBeDisabled()
    fireEvent.submit(envoyer().closest('form')!)
    expect(insert).not.toHaveBeenCalled()
  })

  it('RG09 : des dates déjà réservées sont refusées avant l’envoi', async () => {
    etat.rpc.voiture_disponible = { data: false, error: null }
    render(<DemanderReservation id={id} dates={dates} />)
    expect(await screen.findByText(t.indisponible)).toBeInTheDocument()
    expect(envoyer()).toBeDisabled()
  })

  it('RG09 : si la base refuse au dernier moment (chevauchement), le dit', async () => {
    etat.insertion = { data: null, error: { code: '23514', message: 'Cette voiture est déjà réservée sur ces dates.' } }
    render(<DemanderReservation id={id} dates={dates} />)
    await waitFor(() => expect(envoyer()).toBeEnabled())
    fireEvent.click(envoyer())
    expect(await screen.findByText('Cette voiture est déjà réservée sur ces dates.')).toBeInTheDocument()
    expect(window.location.hash).toBe('')
  })

  it('n’invente aucun montant tant que quote() n’est pas dans la base (US13)', async () => {
    delete etat.rpc.quote
    render(<DemanderReservation id={id} dates={dates} />)
    expect(await screen.findByText(t.devisAbsent)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: t.recapitulatif })).not.toHaveTextContent(/DA/)
  })

  it('le client peut changer ses dates ; des dates invalides bloquent l’envoi', async () => {
    render(<DemanderReservation id={id} dates={dates} />)
    await screen.findByRole('radio', { name: t.remiseAeroport })
    fireEvent.change(screen.getByLabelText(textes.recherche.retour), { target: { value: dates.depart } })
    expect(screen.getByText(textes.recherche.erreurs.retourAvantDepart)).toBeInTheDocument()
    expect(envoyer()).toBeDisabled()
  })

  it('un visiteur est envoyé vers la connexion, avec retour sur cette réservation', async () => {
    etat.session = null
    const ici = lienReservation(id, dates)
    window.location.hash = ici
    try {
      render(<DemanderReservation id={id} dates={dates} />)
      expect(await screen.findByText(t.connexion)).toBeInTheDocument()
      await waitFor(() => expect(window.location.hash).toBe(lienCompte('connexion', ici)))
      // Liens de secours si la redirection n'a pas lieu.
      expect(screen.getByRole('link', { name: t.seConnecter })).toHaveAttribute('href', lienCompte('connexion', ici))
      expect(screen.getByRole('link', { name: textes.compte.creerCompte })).toHaveAttribute('href', lienCompte('inscription', ici))
      expect(rpc).not.toHaveBeenCalled()
    } finally {
      window.location.hash = ''
    }
  })
})

describe('US14 · Mes réservations', () => {
  const demande: MaReservation = {
    id: 'r-1', vehicule_id: id, marque: 'Renault', modele: 'Clio', annee: 2021, photo: '/demo/citadine.svg',
    ville: 'Hydra', wilaya_nom: 'Alger', loueur_nom: 'Karim', depart: '2026-12-10', retour: '2026-12-13', jours: 3,
    remise: 'aeroport', equipements: ['siege_bebe'], mode_paiement: 'carte', statut: 'en_attente', total: null, acompte: null,
    created_at: '2026-12-03T10:00:00Z', paiement: null, net: null, accepte_especes: true,
  }

  it('montre la demande envoyée avec le statut « En attente »', async () => {
    etat.rpc.mes_reservations = { data: [demande], error: null }
    render(<MesReservations />)
    const ligne = await screen.findByRole('listitem')
    expect(ligne).toHaveTextContent('Renault Clio · Karim')
    expect(ligne).toHaveTextContent('En attente')
    expect(ligne).toHaveTextContent('Du 10 décembre 2026 au 13 décembre 2026 · 3 jours')
    expect(ligne).toHaveTextContent('Hydra · Carte · Remise à l’aéroport')
    expect(within(ligne).getByRole('img')).toHaveAttribute('src', '/demo/citadine.svg')
  })

  it('affiche le total quand la base l’a calculé', async () => {
    etat.rpc.mes_reservations = { data: [{ ...demande, total: 18200 }], error: null }
    render(<MesReservations />)
    expect(await screen.findByText(/Total : 18\s200 DA/)).toBeInTheDocument()
  })

  it('US19 : « Actualiser » recharge la liste (repli si le temps réel n’est pas prêt)', async () => {
    etat.rpc.mes_reservations = { data: [demande], error: null }
    render(<MesReservations />)
    expect(await screen.findByText('En attente')).toBeInTheDocument()
    etat.rpc.mes_reservations = { data: [{ ...demande, statut: 'acceptee' }], error: null }
    fireEvent.click(screen.getByRole('button', { name: textes.mesReservations.actualiser }))
    expect(await screen.findByText('Acceptée')).toBeInTheDocument()
  })

  it('US16 : acompte non payé → lien « Payer l’acompte » ; payé ou remboursé → montant (simulation)', async () => {
    const m = textes.mesReservations
    etat.rpc.mes_reservations = {
      data: [
        { ...demande, id: 'a', acompte: 4325 },
        { ...demande, id: 'b', acompte: 4325, paiement: 'reussi' },
        { ...demande, id: 'c', acompte: 4325, paiement: 'rembourse', statut: 'refusee' },
        { ...demande, id: 'd', mode_paiement: 'especes', acompte: 0 },
      ],
      error: null,
    }
    render(<MesReservations />)
    const [aPayer, paye, rembourse, especes] = await screen.findAllByRole('listitem')
    expect(aPayer).toHaveTextContent(m.paiements.aPayer)
    expect(within(aPayer).getByRole('link', { name: m.payer })).toHaveAttribute('href', '#paiement/a')
    expect(paye).toHaveTextContent(/Acompte payé \(simulation\) : 4\s325 DA/)
    expect(rembourse).toHaveTextContent(/Acompte remboursé \(simulation\) : 4\s325 DA/)
    expect(especes).not.toHaveTextContent('Acompte')
    expect(within(especes).queryByRole('link')).not.toBeInTheDocument()
  })

  it('dit quand il n’y a encore aucune réservation', async () => {
    etat.rpc.mes_reservations = { data: [], error: null }
    render(<MesReservations />)
    expect(await screen.findByText(textes.mesReservations.vide)).toBeInTheDocument()
  })

  it('erreur puis « Réessayer »', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    etat.rpc.mes_reservations = { data: null, error: { code: '500' } }
    render(<MesReservations />)
    expect(await screen.findByText(textes.mesReservations.erreur)).toBeInTheDocument()
    etat.rpc.mes_reservations = { data: [demande], error: null }
    fireEvent.click(screen.getByRole('button', { name: textes.mesReservations.reessayer }))
    expect(await screen.findByText('En attente')).toBeInTheDocument()
  })
})
