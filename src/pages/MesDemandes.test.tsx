import { fireEvent, render, screen, within } from '@testing-library/react'
import MesDemandes from './MesDemandes.tsx'
import MesReservations from './MesReservations.tsx'
import type { Demande } from '../demandes/demandes.ts'
import type { Statut } from '../reservation/reservation.ts'
import { fauxDirect } from '../test/fauxSupabase.ts'
import { textes } from '../textes.ts'

const t = textes.mesDemandes

type Reponse = { data: unknown; error: unknown }
const etat = { session: { user: { id: 'u-karim' } } as unknown, rpc: {} as Record<string, Reponse> }
const rpc = vi.fn(async (nom: string, _args?: unknown) => etat.rpc[nom] ?? { data: null, error: { code: 'PGRST202' } })
const direct = fauxDirect()
vi.mock('../lib/supabase.ts', () => ({
  supabase: () => ({
    ...direct,
    rpc,
    auth: {
      getSession: async () => ({ data: { session: etat.session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    storage: { from: () => ({ getPublicUrl: (c: string) => ({ data: { publicUrl: `https://photos.test/${c}` } }) }) },
  }),
}))

const demande: Demande = {
  id: 'r-1', marque: 'Renault', modele: 'Clio', annee: 2021, photo: '/demo/citadine.svg', client_nom: 'Lina',
  client_note: null, client_avis: 0, depart: '2026-12-10', retour: '2026-12-13', jours: 3, remise: 'aeroport',
  mode_paiement: 'carte', statut: 'en_attente', net: 13875, created_at: '2026-12-03T10:00:00Z',
}
const ok = (data: unknown): Reponse => ({ data, error: null })
const donner = (d: Partial<Demande>) => {
  etat.rpc.mes_demandes = ok([{ ...demande, ...d }])
}
const bouton = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  rpc.mockClear()
  etat.session = { user: { id: 'u-karim' } }
  etat.rpc = { mes_demandes: ok([demande]), contacts_reservations: ok([]), changer_statut: ok({}) }
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('US15 · Mes demandes', () => {
  it('liste la voiture, les dates, le net et « Nouveau » pour un client sans note', async () => {
    render(<MesDemandes />)
    const ligne = await screen.findByRole('listitem')
    expect(ligne).toHaveTextContent('Renault Clio')
    expect(ligne).toHaveTextContent('Lina · Nouveau')
    expect(ligne).toHaveTextContent('Du 10 décembre 2026 au 13 décembre 2026 · 3 jours')
    expect(ligne).toHaveTextContent(/Net pour vous : 13\s875 DA/)
    expect(ligne).toHaveTextContent('Carte · Remise à l’aéroport')
    expect(within(ligne).queryByRole('link')).not.toBeInTheDocument()
  })

  it('montre la note du client', async () => {
    donner({ client_note: 4.5, client_avis: 2 })
    render(<MesDemandes />)
    expect(await screen.findByText(/Lina · 4,5 ★ · 2 avis/)).toBeInTheDocument()
  })

  it.each<[Statut, Exclude<Statut, 'en_attente'>]>([
    ['en_attente', 'acceptee'],
    ['en_attente', 'refusee'],
    ['acceptee', 'en_cours'],
    ['en_cours', 'terminee'],
  ])('de « %s » à « %s » : seulement après confirmation', async (avant, apres) => {
    donner({ statut: avant })
    render(<MesDemandes />)
    fireEvent.click(await screen.findByRole('button', { name: t.actions[apres].bouton }))
    expect(screen.getByText(t.actions[apres].question)).toBeInTheDocument()
    fireEvent.click(bouton(t.annuler))
    expect(rpc).not.toHaveBeenCalledWith('changer_statut', expect.anything())

    fireEvent.click(bouton(t.actions[apres].bouton))
    donner({ statut: apres })
    fireEvent.click(bouton(t.actions[apres].confirmer))
    expect(await screen.findByText(t.actions[apres].fait)).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('changer_statut', { reservation_id: 'r-1', nouveau: apres })
    expect(await screen.findByText(textes.mesReservations.statuts[apres])).toBeInTheDocument()
  })

  it.each<Statut>(['refusee', 'terminee'])('« %s » : plus aucune action', async (statut) => {
    donner({ statut })
    render(<MesDemandes />)
    const ligne = await screen.findByRole('listitem')
    expect(within(ligne).queryByRole('button')).not.toBeInTheDocument()
  })

  it.each([
    ['23P01', t.datesPrises],
    ['23514', t.dejaChangee],
    ['500', t.actionErreur],
  ])('erreur %s : message clair, la demande reste', async (code, message) => {
    etat.rpc.changer_statut = { data: null, error: { code, message: 'texte brut' } }
    render(<MesDemandes />)
    fireEvent.click(await screen.findByRole('button', { name: t.actions.acceptee.bouton }))
    fireEvent.click(bouton(t.actions.acceptee.confirmer))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(bouton(t.actions.acceptee.bouton)).toBeInTheDocument()
  })

  it('RG13 : après acceptation, téléphone du client et WhatsApp avec message prérempli', async () => {
    donner({ statut: 'acceptee' })
    etat.rpc.contacts_reservations = ok([{ reservation_id: 'r-1', telephone: '+33600000003' }])
    render(<MesDemandes />)
    expect(await screen.findByRole('link', { name: 'Appeler Lina' })).toHaveAttribute('href', 'tel:+33600000003')
    const url = new URL(screen.getByRole('link', { name: textes.contact.whatsapp }).getAttribute('href') ?? '')
    expect(url.origin + url.pathname).toBe('https://wa.me/33600000003')
    expect(url.searchParams.get('text')).toBe(
      'Bonjour Lina, je vous écris pour votre location Renault Clio du 10 décembre 2026 au 13 décembre 2026 sur YallaDrive.',
    )
  })

  it('téléphones illisibles : la liste reste utilisable', async () => {
    donner({ statut: 'acceptee' })
    etat.rpc.contacts_reservations = { data: null, error: { code: '500' } }
    render(<MesDemandes />)
    expect(await screen.findByText(textes.contact.indisponible)).toBeInTheDocument()
    expect(bouton(t.actions.en_cours.bouton)).toBeInTheDocument()
  })

  it('vide, visiteur, base absente, erreur puis « Réessayer »', async () => {
    etat.rpc.mes_demandes = ok([])
    const vide = render(<MesDemandes />)
    expect(await screen.findByText(t.vide)).toBeInTheDocument()
    vide.unmount()

    delete etat.rpc.mes_demandes
    const absente = render(<MesDemandes />)
    expect(await screen.findByText(t.baseAbsente)).toBeInTheDocument()
    absente.unmount()

    etat.rpc.mes_demandes = { data: null, error: { code: '500' } }
    const erreur = render(<MesDemandes />)
    expect(await screen.findByText(t.erreur)).toBeInTheDocument()
    donner({})
    fireEvent.click(bouton(textes.mesReservations.reessayer))
    expect(await screen.findByText('En attente')).toBeInTheDocument()
    erreur.unmount()

    etat.session = null
    render(<MesDemandes />)
    expect(await screen.findByText(t.connexion)).toBeInTheDocument()
  })
})

describe('US15 · Mes réservations, côté client', () => {
  const reservation = { ...demande, vehicule_id: 'v-1', ville: 'Hydra', wilaya_nom: 'Alger', loueur_nom: 'Karim', equipements: [], total: 18200, acompte: 4325, paiement: 'reussi' }

  it('RG13 : téléphone du loueur et WhatsApp après acceptation, rien avant', async () => {
    etat.rpc.contacts_reservations = ok([{ reservation_id: 'r-1', telephone: '+213550000001' }])
    etat.rpc.mes_reservations = ok([reservation])
    const avant = render(<MesReservations />)
    const ligne = await screen.findByRole('listitem')
    expect(within(ligne).queryByRole('link', { name: 'Appeler Karim' })).not.toBeInTheDocument()
    expect(within(ligne).queryByRole('link', { name: textes.contact.whatsapp })).not.toBeInTheDocument()
    avant.unmount()

    etat.rpc.mes_reservations = ok([{ ...reservation, statut: 'acceptee' }])
    render(<MesReservations />)
    expect(await screen.findByRole('link', { name: 'Appeler Karim' })).toHaveAttribute('href', 'tel:+213550000001')
    const url = new URL(screen.getByRole('link', { name: textes.contact.whatsapp }).getAttribute('href') ?? '')
    expect(url.pathname).toBe('/213550000001')
    expect(url.searchParams.get('text')).toContain('Bonjour Karim, j’ai réservé votre Renault Clio du 10 décembre 2026')
  })
})
