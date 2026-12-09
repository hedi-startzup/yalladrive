import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import Noter from './Noter.tsx'
import MesReservations from './MesReservations.tsx'
import { fauxDirect } from '../test/fauxSupabase.ts'
import { lireAncreNotation, type ANoter } from '../notes/notes.ts'
import type { MaReservation } from '../reservation/reservation.ts'
import { textes } from '../textes.ts'

const t = textes.notation

// Faux Supabase : session et rpc (ma_notation, noter, mes_reservations).
const etat = {
  session: { user: { id: 'u-lina' } } as unknown,
  rpc: {} as Record<string, { data: unknown; error: unknown }>,
}
const rpc = vi.fn(async (nom: string) => etat.rpc[nom] ?? { data: null, error: { code: 'PGRST202' } })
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

const id = 'f5000000-0000-4000-9000-000000000001'
const base = { voiture: 'Renault Clio', depart: '2026-12-10', retour: '2026-12-13', statut: 'terminee' as const, note: null, commentaire: null }
const cliente: ANoter[] = [
  { ...base, cible: 'loueur', nom: 'Karim' },
  { ...base, cible: 'vehicule', nom: 'Renault Clio' },
]

beforeEach(() => {
  rpc.mockClear()
  etat.session = { user: { id: 'u-lina' } }
  etat.rpc = { ma_notation: { data: cliente, error: null }, noter: { data: {}, error: null } }
})

const formulaire = (nom: string) => screen.findByRole('form', { name: nom })

describe('US18 · Se noter après la location', () => {
  it('lit l’ancre #noter/<id>', () => {
    expect(lireAncreNotation(`#noter/${id}`)).toBe(id)
    expect(lireAncreNotation('#noter/x')).toBeNull()
  })

  it('le client note le loueur et la voiture : 1 à 5 étoiles, commentaire facultatif', async () => {
    render(<Noter id={id} />)
    const loueur = await formulaire('Le loueur : Karim')
    expect(screen.getByRole('form', { name: 'La voiture : Renault Clio' })).toBeInTheDocument()
    expect(within(loueur).getAllByRole('radio')).toHaveLength(5)

    fireEvent.click(within(loueur).getByRole('radio', { name: '4 étoiles' }))
    const zone = within(loueur).getByLabelText(t.commentaire)
    expect(zone).toHaveAttribute('maxLength', '300')
    fireEvent.change(zone, { target: { value: 'Très arrangeant.' } })
    expect(within(loueur).getByText('16 / 300 caractères')).toBeInTheDocument()
    fireEvent.click(within(loueur).getByRole('button', { name: t.envoyer }))

    // Le formulaire est remplacé par la note donnée.
    expect(await screen.findByText('Votre note : 4 / 5')).toBeInTheDocument()
    expect(screen.getByText(t.merci)).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('noter', { p_reservation_id: id, p_cible: 'loueur', p_note: 4, p_commentaire: 'Très arrangeant.' })
    // Une seule fois : plus de formulaire pour le loueur, celui de la voiture reste.
    expect(screen.queryByRole('form', { name: 'Le loueur : Karim' })).not.toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'La voiture : Renault Clio' })).toBeInTheDocument()
  })

  it('sans étoile choisie, rien n’est envoyé ; commentaire vide → null', async () => {
    render(<Noter id={id} />)
    const voiture = await formulaire('La voiture : Renault Clio')
    fireEvent.click(within(voiture).getByRole('button', { name: t.envoyer }))
    expect(within(voiture).getByText(t.choisir)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalledWith('noter', expect.anything())

    fireEvent.click(within(voiture).getByRole('radio', { name: '1 étoile' }))
    fireEvent.click(within(voiture).getByRole('button', { name: t.envoyer }))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('noter', expect.objectContaining({ p_cible: 'vehicule', p_note: 1, p_commentaire: null })))
  })

  it('le loueur note le client', async () => {
    etat.rpc.ma_notation = { data: [{ ...base, cible: 'client', nom: 'Lina' }], error: null }
    render(<Noter id={id} />)
    expect(await formulaire('Le client : Lina')).toBeInTheDocument()
    expect(screen.getAllByRole('form')).toHaveLength(1)
  })

  it('note déjà donnée : affichée, pas de second envoi', async () => {
    etat.rpc.ma_notation = { data: [{ ...cliente[0], note: 5, commentaire: 'Parfait.' }, cliente[1]], error: null }
    render(<Noter id={id} />)
    await formulaire('La voiture : Renault Clio')
    expect(screen.getByText('Votre note : 5 / 5')).toBeInTheDocument()
    expect(screen.getByText('« Parfait. »')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Le loueur : Karim' })).not.toBeInTheDocument()
  })

  it('affiche le refus écrit par la base', async () => {
    etat.rpc.noter = { data: null, error: { code: '23514', message: 'Cette note est déjà donnée : on ne note qu’une fois.' } }
    render(<Noter id={id} />)
    const loueur = await formulaire('Le loueur : Karim')
    fireEvent.click(within(loueur).getByRole('radio', { name: '5 étoiles' }))
    fireEvent.click(within(loueur).getByRole('button', { name: t.envoyer }))
    expect(await within(loueur).findByText('Cette note est déjà donnée : on ne note qu’une fois.')).toBeInTheDocument()
  })

  it('location pas terminée : on ne note pas encore', async () => {
    etat.rpc.ma_notation = { data: cliente.map((c) => ({ ...c, statut: 'en_cours' })), error: null }
    render(<Noter id={id} />)
    expect(await screen.findByText(t.pasTerminee)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('location introuvable (pas la sienne)', async () => {
    etat.rpc.ma_notation = { data: [], error: null }
    render(<Noter id={id} />)
    expect(await screen.findByText(t.introuvable)).toBeInTheDocument()
  })

  it('erreur puis « Réessayer »', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    etat.rpc.ma_notation = { data: null, error: { code: '500' } }
    render(<Noter id={id} />)
    expect(await screen.findByText(t.erreur)).toBeInTheDocument()
    etat.rpc.ma_notation = { data: cliente, error: null }
    fireEvent.click(screen.getByRole('button', { name: t.reessayer }))
    expect(await formulaire('Le loueur : Karim')).toBeInTheDocument()
  })

  it('base pas à jour', async () => {
    delete etat.rpc.ma_notation
    render(<Noter id={id} />)
    expect(await screen.findByText(t.baseAbsente)).toBeInTheDocument()
  })

  it('demande de se connecter à un visiteur', async () => {
    etat.session = null
    render(<Noter id={id} />)
    expect(await screen.findByText(t.connexion)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('US18 · lien « Noter » dans Mes réservations', () => {
  const r: MaReservation = {
    id, vehicule_id: 'd3000000-0000-4000-9000-000000000001', marque: 'Renault', modele: 'Clio', annee: 2021, photo: null,
    ville: 'Hydra', wilaya_nom: 'Alger', loueur_nom: 'Karim', depart: '2026-12-10', retour: '2026-12-13', jours: 3,
    remise: 'loueur', equipements: [], mode_paiement: 'especes', statut: 'terminee', total: 18200, acompte: 0,
    created_at: '2026-12-03T10:00:00Z', paiement: null, net: 18200, accepte_especes: true,
  }

  it('seulement sur une location terminée', async () => {
    etat.rpc.mes_reservations = { data: [r, { ...r, id: 'autre', statut: 'en_cours' }], error: null }
    render(<MesReservations />)
    const [terminee, enCours] = await screen.findAllByRole('listitem')
    expect(within(terminee).getByRole('link', { name: t.lien })).toHaveAttribute('href', `#noter/${id}`)
    expect(within(enCours).queryByRole('link', { name: t.lien })).not.toBeInTheDocument()
  })
})
