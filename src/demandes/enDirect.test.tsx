import { act, render, screen, waitFor } from '@testing-library/react'
import AccueilConnecte from '../ecrans/AccueilConnecte.tsx'
import MesDemandes from '../pages/MesDemandes.tsx'
import MesReservations from '../pages/MesReservations.tsx'
import { creerFauxSupabase, fausseSession } from '../test/fauxSupabase.ts'
import { textes } from '../textes.ts'

type Reponse = { data: unknown; error: unknown }
const reponses: Record<string, Reponse> = {}
const faux = creerFauxSupabase(fausseSession({ nom: 'Karim', est_loueur: true }))
const rpc = vi.fn(async (nom: string) => reponses[nom] ?? { data: null, error: { code: 'PGRST202' } })
vi.mock('../lib/supabase.ts', () => ({ supabase: () => ({ ...faux, rpc }) }))

const ok = (data: unknown): Reponse => ({ data, error: null })
const ligne = {
  id: 'r-1', vehicule_id: 'v-1', marque: 'Renault', modele: 'Clio', annee: 2021, photo: null, client_nom: 'Lina',
  client_note: null, client_avis: 0, loueur_nom: 'Karim', ville: 'Hydra', wilaya_nom: 'Alger', equipements: [],
  depart: '2026-12-10', retour: '2026-12-13', jours: 3, remise: 'loueur', mode_paiement: 'carte',
  statut: 'en_attente', net: 13875, total: 18200, acompte: 4325, paiement: 'reussi', created_at: '',
}
const changer = (table: string) => act(async () => faux.changer(table))
const appels = (nom: string) => rpc.mock.calls.filter(([n]) => n === nom).length

beforeEach(() => {
  for (const nom of Object.keys(reponses)) delete reponses[nom]
  reponses.contacts_reservations = ok([])
  reponses.est_admin = ok(false)
  rpc.mockClear()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('US17 · en direct', () => {
  it.each(['reservations', 'paiements'])('« Mes demandes » : une demande arrive sans recharger (%s)', async (table) => {
    reponses.mes_demandes = ok([])
    render(<MesDemandes />)
    await screen.findByText(textes.mesDemandes.vide)
    reponses.mes_demandes = ok([ligne])
    await changer(table)
    expect(await screen.findByText(/Lina · Nouveau/)).toBeInTheDocument()
  })

  it('« Mes réservations » : le client voit la réponse sans recharger', async () => {
    reponses.mes_reservations = ok([ligne])
    render(<MesReservations />)
    await screen.findByText('En attente')
    reponses.mes_reservations = ok([{ ...ligne, statut: 'acceptee' }])
    await changer('reservations')
    expect(await screen.findByText('Acceptée')).toBeInTheDocument()
  })

  it('une relecture en direct qui échoue garde la liste affichée', async () => {
    reponses.mes_demandes = ok([ligne])
    render(<MesDemandes />)
    await screen.findByText('En attente')
    const avant = appels('mes_demandes')
    reponses.mes_demandes = { data: null, error: { code: '500' } }
    await changer('reservations')
    await waitFor(() => expect(appels('mes_demandes')).toBe(avant + 1))
    expect(screen.getByText('En attente')).toBeInTheDocument()
    expect(screen.queryByText(textes.mesDemandes.erreur)).not.toBeInTheDocument()
  })

  it('plusieurs changements ensemble : une seule relecture', async () => {
    reponses.mes_demandes = ok([ligne])
    render(<MesDemandes />)
    await screen.findByText('En attente')
    const avant = appels('mes_demandes')
    await act(async () => {
      faux.changer('reservations')
      faux.changer('reservations')
      faux.changer('paiements')
    })
    await waitFor(() => expect(appels('mes_demandes')).toBe(avant + 1))
    await act(() => new Promise((r) => setTimeout(r, 500)))
    expect(appels('mes_demandes')).toBe(avant + 1)
  })

  it('relit à la reconnexion ; sans temps réel, « Actualiser » reste là', async () => {
    reponses.mes_demandes = ok([])
    render(<MesDemandes />)
    await screen.findByText(textes.mesDemandes.vide)
    await act(async () => faux.systeme('error'))
    expect(screen.getByRole('button', { name: textes.mesReservations.actualiser })).toBeInTheDocument()
    reponses.mes_demandes = ok([ligne])
    await act(async () => faux.systeme('ok'))
    expect(await screen.findByText('En attente')).toBeInTheDocument()
  })

  it('ferme les canaux en quittant la page', async () => {
    reponses.mes_demandes = ok([])
    const page = render(<MesDemandes />)
    await screen.findByText(textes.mesDemandes.vide)
    expect(faux.ouverts.size).toBe(2)
    page.unmount()
    expect(faux.ouverts.size).toBe(0)
  })
})

describe('US17 · badge du menu', () => {
  const accueil = (meta: Record<string, unknown>) =>
    render(<AccueilConnecte session={fausseSession(meta)} apresDeconnexion={() => {}} />)

  it('compte les demandes en attente et change en direct', async () => {
    reponses.mes_demandes = ok([ligne, { ...ligne, id: 'r-2', statut: 'terminee' }])
    accueil({ est_loueur: true })
    expect(await screen.findByRole('link', { name: 'Mes demandes, 1 en attente' })).toBeInTheDocument()
    reponses.mes_demandes = ok([ligne, { ...ligne, id: 'r-3' }])
    await changer('paiements')
    expect(await screen.findByRole('link', { name: 'Mes demandes, 2 en attente' })).toBeInTheDocument()
    reponses.mes_demandes = ok([])
    await changer('reservations')
    expect(await screen.findByRole('link', { name: 'Mes demandes' })).toBeInTheDocument()
  })

  it('un client n’a ni badge ni lecture des demandes', async () => {
    accueil({ est_client: true })
    await waitFor(() => expect(appels('est_admin')).toBe(1))
    expect(appels('mes_demandes')).toBe(0)
    expect(faux.ouverts.size).toBe(0)
  })
})
