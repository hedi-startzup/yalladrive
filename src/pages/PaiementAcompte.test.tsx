import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import PaiementAcompte from './PaiementAcompte.tsx'
import type { MaReservation } from '../reservation/reservation.ts'
import { lireAncrePaiement } from '../reservation/reservation.ts'
import { textes } from '../textes.ts'

const t = textes.paiement

// Faux Supabase : session et rpc (mes_reservations, payer_acompte).
const etat = {
  session: { user: { id: 'u-sara' } } as unknown,
  rpc: {} as Record<string, { data: unknown; error: unknown }>,
}
const rpc = vi.fn(async (nom: string) => etat.rpc[nom] ?? { data: null, error: { code: 'PGRST202' } })
vi.mock('../lib/supabase.ts', () => ({
  supabase: () => ({
    rpc,
    auth: {
      getSession: async () => ({ data: { session: etat.session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
}))

const id = 'e4000000-0000-4000-9000-000000000001'
// Exemple du dossier (RG10) : 18 200 DA de total, 4 325 DA d'acompte, 13 875 DA au loueur.
const demande: MaReservation = {
  id, vehicule_id: 'd3000000-0000-4000-9000-000000000001', marque: 'Renault', modele: 'Clio', annee: 2021, photo: null,
  ville: 'Hydra', wilaya_nom: 'Alger', loueur_nom: 'Karim', depart: '2026-12-10', retour: '2026-12-13', jours: 3,
  remise: 'aeroport', equipements: ['siege_bebe'], mode_paiement: 'carte', statut: 'en_attente',
  total: 18200, acompte: 4325, net: 13875, created_at: '2026-12-03T10:00:00Z', paiement: null,
  accepte_especes: true,
}

beforeEach(() => {
  rpc.mockClear()
  etat.session = { user: { id: 'u-sara' } }
  etat.rpc = {
    mes_reservations: { data: [demande], error: null },
    payer_acompte: { data: { statut: 'reussi' }, error: null },
    payer_en_especes: { data: { mode_paiement: 'especes' }, error: null },
  }
})

const bouton = () => screen.findByRole('button', { name: /Payer 4\s325 DA/ })

describe('US16 · Simuler le paiement de l’acompte', () => {
  it('lit l’ancre #paiement/<id>', () => {
    expect(lireAncrePaiement(`#paiement/${id}`)).toBe(id)
    expect(lireAncrePaiement('#paiement/nimporte')).toBeNull()
  })

  it('écran « Paiement de test » : acompte, bandeau de simulation, reste payé au loueur', async () => {
    render(<PaiementAcompte id={id} />)
    expect(screen.getByRole('heading', { level: 1, name: t.titre })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('Simulation : aucun argent n’est débité')
    await bouton()
    const section = screen.getByRole('region', { name: t.acompte })
    expect(section).toHaveTextContent(/4\s325 DA/)
    expect(section).toHaveTextContent(/Le reste \(13\s875 DA\) est payé au loueur/)
    expect(section).toHaveTextContent('Votre demande sera envoyée à Karim dès le paiement de l’acompte.')
    expect(screen.getByText(/Total de la location : 18\s200 DA/)).toBeInTheDocument()
    // Aucune donnée de carte n'est demandée.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('RG11 : « Payer » enregistre un paiement réussi et la demande part chez le loueur', async () => {
    render(<PaiementAcompte id={id} />)
    fireEvent.click(await bouton())
    expect(await screen.findByText('Paiement réussi (simulation). Votre demande est envoyée à Karim.')).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('payer_acompte', { p_reservation_id: id })
    expect(screen.getByRole('link', { name: t.versReservations })).toHaveAttribute('href', '#mes-reservations')
    expect(screen.queryByRole('button', { name: /Payer/ })).not.toBeInTheDocument()
  })

  it('affiche le refus écrit par la base (déjà payé…)', async () => {
    etat.rpc.payer_acompte = { data: null, error: { code: '23514', message: 'L’acompte de cette demande est déjà payé.' } }
    render(<PaiementAcompte id={id} />)
    fireEvent.click(await bouton())
    expect(await screen.findByText('L’acompte de cette demande est déjà payé.')).toBeInTheDocument()
  })

  it('acompte déjà payé : pas de second bouton Payer', async () => {
    etat.rpc.mes_reservations = { data: [{ ...demande, paiement: 'reussi' }], error: null }
    render(<PaiementAcompte id={id} />)
    expect(await screen.findByText(t.dejaPaye.replace('{loueur}', 'Karim'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Payer/ })).not.toBeInTheDocument()
  })

  it('refus du loueur : le paiement est « remboursé (simulation) »', async () => {
    etat.rpc.mes_reservations = { data: [{ ...demande, statut: 'refusee', paiement: 'rembourse' }], error: null }
    render(<PaiementAcompte id={id} />)
    expect(await screen.findByText(t.rembourse)).toBeInTheDocument()
  })

  it('en espèces : rien à payer en ligne, tout est payé au loueur à la remise des clés', async () => {
    etat.rpc.mes_reservations = { data: [{ ...demande, mode_paiement: 'especes', acompte: 0, net: 18200 }], error: null }
    render(<PaiementAcompte id={id} />)
    expect(await screen.findByText(t.especes)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Payer/ })).not.toBeInTheDocument()
  })

  it('RG11 : tant que l’acompte n’est pas payé, on peut tout payer en espèces au loueur', async () => {
    render(<PaiementAcompte id={id} />)
    const especes = await screen.findByRole('region', { name: t.ouEspeces })
    expect(especes).toHaveTextContent(/Karim accepte les espèces : pas d’acompte en ligne, vous payez les 18\s200 DA au loueur/)
    fireEvent.click(screen.getByRole('button', { name: t.payerEspeces }))
    expect(await screen.findByText(t.especesChoisi.replace('{loueur}', 'Karim'))).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('payer_en_especes', { p_reservation_id: id })
    expect(rpc).not.toHaveBeenCalledWith('payer_acompte', expect.anything())
    expect(screen.queryByRole('button', { name: /Payer/ })).not.toBeInTheDocument()
  })

  it('RG11 : pas de choix espèces si le loueur ne les accepte pas', async () => {
    etat.rpc.mes_reservations = { data: [{ ...demande, accepte_especes: false }], error: null }
    render(<PaiementAcompte id={id} />)
    await bouton()
    expect(screen.queryByRole('button', { name: t.payerEspeces })).not.toBeInTheDocument()
  })

  it('espèces refusées par la base : son message est affiché', async () => {
    etat.rpc.payer_en_especes = { data: null, error: { code: '23514', message: 'Ce loueur n’accepte pas les espèces.' } }
    render(<PaiementAcompte id={id} />)
    fireEvent.click(await screen.findByRole('button', { name: t.payerEspeces }))
    expect(await screen.findByText('Ce loueur n’accepte pas les espèces.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.payerEspeces })).toBeEnabled()
  })

  it('demande introuvable', async () => {
    etat.rpc.mes_reservations = { data: [], error: null }
    render(<PaiementAcompte id={id} />)
    expect(await screen.findByText(t.introuvable)).toBeInTheDocument()
  })

  it('erreur puis « Réessayer »', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    etat.rpc.mes_reservations = { data: null, error: { code: '500' } }
    render(<PaiementAcompte id={id} />)
    expect(await screen.findByText(t.erreur)).toBeInTheDocument()
    etat.rpc.mes_reservations = { data: [demande], error: null }
    fireEvent.click(screen.getByRole('button', { name: t.reessayer }))
    await bouton()
  })

  it('base pas à jour : le dit sans inventer de montant', async () => {
    delete etat.rpc.mes_reservations
    render(<PaiementAcompte id={id} />)
    expect(await screen.findByText(t.baseAbsente)).toBeInTheDocument()
  })

  it('demande de se connecter à un visiteur', async () => {
    etat.session = null
    render(<PaiementAcompte id={id} />)
    expect(await screen.findByText(t.connexion)).toBeInTheDocument()
    await waitFor(() => expect(rpc).not.toHaveBeenCalled())
  })
})
