import { fireEvent, render, screen, within } from '@testing-library/react'
import BackOffice from './BackOffice.tsx'
import type { AnnonceAVerifier, BackOffice as Donnees, DossierClient, DossierLoueur } from '../backoffice/backoffice.ts'
import { textes } from '../textes.ts'

const t = textes.backOffice

// Faux Supabase : session, rpc back_office / valider, adresses signées des documents privés.
const etat = {
  session: { user: { id: 'u-sofia' } } as unknown,
  rpc: {} as Record<string, { data: unknown; error: unknown }>,
}
const rpc = vi.fn(async (nom: string, _args?: unknown) => etat.rpc[nom] ?? { data: null, error: { code: 'PGRST202' } })
const createSignedUrls = vi.fn(async (chemins: string[]) => ({
  data: chemins.map((c) => ({ path: c, signedUrl: `https://documents.test/${c}?token=court`, error: null })),
  error: null,
}))
vi.mock('../lib/supabase.ts', () => ({
  supabase: () => ({
    rpc,
    auth: {
      getSession: async () => ({ data: { session: etat.session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    storage: {
      from: (bucket: string) =>
        bucket === 'documents'
          ? { createSignedUrls }
          : { getPublicUrl: (c: string) => ({ data: { publicUrl: `https://photos.test/${c}` } }) },
    },
  }),
}))

const lina: DossierClient = {
  id: 'c-lina', nom: 'Lina', diaspora: true, wilaya_nom: 'Alger', depuis: '2026-12-02T09:00:00Z',
  documents: [
    { type: 'identite', chemin: 'c-lina/identite.webp' },
    { type: 'permis_recto', chemin: 'c-lina/permis_recto.webp' },
    { type: 'permis_verso', chemin: 'c-lina/permis_verso.webp' },
  ],
}
const sahel: DossierLoueur = {
  id: 'l-sahel', nom: 'Samir', nom_affiche: 'Sahel Auto', type: 'pro', rc: '16/00-1234567B21', nif: '000116123456789',
  wilaya_nom: 'Alger', depuis: '2026-12-02T10:00:00Z', documents: [{ type: 'rc', chemin: 'l-sahel/rc.webp' }],
}
const emplacements = ['av34', 'ar34', 'cote', 'int_av', 'compteur']
const polo: AnnonceAVerifier = {
  id: 'v-polo', marque: 'Volkswagen', modele: 'Polo', annee: 2020, categorie: 'citadine', ville: 'Hydra', wilaya_nom: 'Alger',
  prix_jour: 5000, caution: 40000, assurance: 'partenaire', immatriculation: '12345 120 16', message: null,
  loueur_nom: 'Nadir', loueur_verif: 'verifie', depuis: '2026-12-03T08:00:00Z',
  photos: emplacements.map((e) => ({ emplacement: e, chemin: `v-polo/${e}.webp` })),
  documents: ['cg', 'ct', 'plaque'].map((type) => ({ type, chemin: `l-nadir/v-polo/${type}.webp` })),
}
const plein: Donnees = { clients: [lina], loueurs: [sahel], annonces: [polo], journal: [] }

beforeEach(() => {
  rpc.mockClear()
  createSignedUrls.mockClear()
  etat.session = { user: { id: 'u-sofia' } }
  etat.rpc = { back_office: { data: plein, error: null }, valider: { data: null, error: null } }
})

const carte = async (titre: string | RegExp) => (await screen.findByRole('heading', { level: 3, name: titre })).closest('li')!

describe('US06 · Valider les comptes et les annonces dans le back-office', () => {
  it('liste les dossiers en attente et les annonces en vérification', async () => {
    render(<BackOffice />)
    const client = await carte('Lina')
    expect(client).toHaveTextContent('Diaspora · Alger · Reçu le 2 décembre 2026')
    expect(screen.getByRole('heading', { name: `${t.clients} (1)` })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: `${t.loueurs} (1)` })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: `${t.annonces} (1)` })).toBeInTheDocument()

    expect(await carte('Sahel Auto (Samir)')).toHaveTextContent('Professionnel · RC 16/00-1234567B21 · NIF 000116123456789')

    const annonce = await carte(/Volkswagen Polo 2020/)
    expect(annonce).toHaveTextContent('5 photo(s) sur 5')
    expect(annonce).toHaveTextContent('Assurance partenaire')
    expect(within(annonce).getAllByRole('img')).toHaveLength(5)
    expect(within(annonce).getAllByRole('img')[0]).toHaveAttribute('src', 'https://photos.test/v-polo/av34.webp')
  })

  it('ouvre les documents privés par une adresse signée de courte durée (RG04)', async () => {
    render(<BackOffice />)
    const client = await carte('Lina')
    expect(within(client).getByRole('link', { name: 'Permis recto' })).toHaveAttribute('href', 'https://documents.test/c-lina/permis_recto.webp?token=court')
    expect(within(await carte(/Polo/)).getByRole('link', { name: 'Carte grise' })).toBeInTheDocument()
    expect(createSignedUrls).toHaveBeenCalledWith(expect.arrayContaining(['c-lina/identite.webp', 'l-sahel/rc.webp']), 600)
  })

  it('Valider envoie la décision à la base, puis recharge les listes et le journal', async () => {
    render(<BackOffice />)
    const client = await carte('Lina')
    etat.rpc.back_office = {
      data: { ...plein, clients: [], journal: [{ id: 1, admin_nom: 'Sofia', objet: 'client', decision: 'valide', cible: 'Lina', le: '2026-12-03T09:30:00Z' }] },
      error: null,
    }
    fireEvent.click(within(client).getByRole('button', { name: t.valider }))

    expect(await screen.findByText('Lina : validé.')).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('valider', { objet: 'client', id: 'c-lina', decision: 'valide' })
    expect(await screen.findByText(t.aucunClient)).toBeInTheDocument()
    expect(screen.getByText(/Validation · Client Lina · Sofia, le 3 déc\./)).toBeInTheDocument()
  })

  it('Refuser demande une confirmation dans la page, et Annuler n’envoie rien', async () => {
    render(<BackOffice />)
    const loueur = await carte(/Sahel Auto/)
    fireEvent.click(within(loueur).getByRole('button', { name: t.refuser }))
    expect(within(loueur).getByText(t.questionRefus)).toBeInTheDocument()
    fireEvent.click(within(loueur).getByRole('button', { name: t.annuler }))
    expect(rpc).not.toHaveBeenCalledWith('valider', expect.anything())

    fireEvent.click(within(loueur).getByRole('button', { name: t.refuser }))
    fireEvent.click(within(loueur).getByRole('button', { name: t.confirmerRefus }))
    expect(await screen.findByText('Sahel Auto : refusé.')).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('valider', { objet: 'loueur', id: 'l-sahel', decision: 'refuse' })
  })

  it('affiche le refus de la base pour une annonce incomplète (RG05)', async () => {
    etat.rpc.valider = { data: null, error: { code: '23514', message: 'Annonce incomplète : 5 photos et 3 documents sont requis.' } }
    render(<BackOffice />)
    const annonce = await carte(/Polo/)
    fireEvent.click(within(annonce).getByRole('button', { name: t.valider }))
    expect(await within(annonce).findByRole('alert')).toHaveTextContent('Annonce incomplète')
    expect(within(annonce).getByRole('button', { name: t.valider })).toBeEnabled()
  })

  it('dit quand il n’y a rien à valider', async () => {
    etat.rpc.back_office = { data: { clients: [], loueurs: [], annonces: [], journal: [] }, error: null }
    render(<BackOffice />)
    expect(await screen.findByText(t.aucunClient)).toBeInTheDocument()
    expect(screen.getByText(t.aucunLoueur)).toBeInTheDocument()
    expect(screen.getByText(t.aucuneAnnonce)).toBeInTheDocument()
    expect(screen.getByText(t.aucuneDecision)).toBeInTheDocument()
  })

  it('refuse l’accès à un compte qui n’est pas admin', async () => {
    etat.rpc.back_office = { data: null, error: { code: '42501', message: 'Réservé à l’admin.' } }
    render(<BackOffice />)
    expect(await screen.findByRole('alert')).toHaveTextContent(t.interdit)
  })

  it('demande de se connecter au visiteur', async () => {
    etat.session = null
    render(<BackOffice />)
    expect(await screen.findByText(t.connexion)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('prévient si la base n’a pas encore le back-office', async () => {
    etat.rpc.back_office = { data: null, error: { code: 'PGRST202' } }
    render(<BackOffice />)
    expect(await screen.findByText(t.baseAbsente)).toBeInTheDocument()
  })

  it('erreur puis « Réessayer »', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    etat.rpc.back_office = { data: null, error: { code: '500' } }
    render(<BackOffice />)
    expect(await screen.findByText(t.erreur)).toBeInTheDocument()
    etat.rpc.back_office = { data: plein, error: null }
    fireEvent.click(screen.getByRole('button', { name: t.reessayer }))
    expect(await carte('Lina')).toBeInTheDocument()
  })
})
