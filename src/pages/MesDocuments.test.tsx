import { fireEvent, render, screen, within } from '@testing-library/react'
import MesDocuments from './MesDocuments.tsx'
import type { Dossier } from '../dossier/dossier.ts'
import { textes } from '../textes.ts'

const t = textes.documents
const LINA = 'd3000000-0000-4000-8000-000000000017'

// Faux Supabase : session, rpc mon_dossier, espace privé « documents », tables documents et loueurs.
const etat = {
  session: { user: { id: LINA } } as unknown,
  dossiers: [] as Dossier[], // un par chargement ; le dernier se répète
  upload: { data: { path: 'x' }, error: null } as { data: unknown; error: unknown },
  upsert: { error: null } as { error: unknown },
  update: { error: null } as { error: unknown },
}
let chargements = 0
const rpc = vi.fn(async () => {
  const d = etat.dossiers[Math.min(chargements++, etat.dossiers.length - 1)]
  return d ? { data: d, error: null } : { data: null, error: { code: 'PGRST202' } }
})
const upload = vi.fn(async (_chemin: string, _blob: Blob, _options: unknown) => etat.upload)
const upsert = vi.fn(async (_ligne: unknown, _options: unknown) => etat.upsert)
const eq = vi.fn(async () => etat.update)
const update = vi.fn((_valeurs: unknown) => ({ eq }))
const bucket = vi.fn((_nom: string) => ({ upload }))
vi.mock('../lib/supabase.ts', () => ({
  supabase: () => ({
    rpc,
    auth: {
      getSession: async () => ({ data: { session: etat.session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    storage: { from: bucket },
    from: (table: string) => (table === 'documents' ? { upsert } : { update }),
  }),
}))

// createImageBitmap n'existe pas dans jsdom : la réduction (testée par US07) est simulée.
const reduireImage = vi.fn(async (_f: File) => new Blob(['webp'], { type: 'image/webp' }))
vi.mock('../annonce/image.ts', () => ({ reduireImage: (f: File) => reduireImage(f) }))

const clientVide: Dossier = {
  client: { statut: 'a_completer', manquantes: ['permis_recto', 'permis_verso', 'identite'], requises: ['permis_recto', 'permis_verso', 'identite'] },
  loueur: null,
  documents: [],
}
const unePiece: Dossier = {
  ...clientVide,
  client: { ...clientVide.client!, manquantes: ['permis_verso', 'identite'] },
  documents: [{ type: 'permis_recto', le: '2026-12-03T10:00:00Z' }],
}
const photo = () => new File(['jpeg'], 'permis.jpg', { type: 'image/jpeg' })

beforeEach(() => {
  chargements = 0
  vi.clearAllMocks()
  etat.session = { user: { id: LINA } }
  etat.dossiers = [clientVide]
  etat.upload = { data: { path: 'x' }, error: null }
  etat.upsert = { error: null }
  etat.update = { error: null }
})

const piece = async (nom: string) => (await screen.findByText(nom, { selector: 'p' })).closest('li')!

describe('US05 · Envoyer ses documents de vérification', () => {
  it('client sans documents : dossier « à compléter » et les trois pièces de RG03', async () => {
    render(<MesDocuments />)
    expect(await screen.findByText(t.statuts.a_completer)).toBeInTheDocument()
    expect(screen.getByText(t.explications.a_completer)).toBeInTheDocument()
    expect(screen.getByText(/À fournir : permis de conduire \(recto\), permis de conduire \(verso\), pièce d’identité\./)).toBeInTheDocument()
    const lignes = within(screen.getByRole('region', { name: t.pieces })).getAllByRole('listitem')
    expect(lignes.map((l) => l.querySelector('p')?.textContent)).toEqual([t.types.permis_recto, t.types.permis_verso, t.types.identite])
    expect(within(lignes[0]).getByText(t.aEnvoyer)).toBeInTheDocument()
    // Photo du téléphone ou image de la galerie : un champ image, sans forcer l'appareil photo.
    const champ = within(lignes[0]).getByLabelText(`${t.envoyer} · ${t.types.permis_recto}`)
    expect(champ).toHaveAttribute('type', 'file')
    expect(champ).toHaveAttribute('accept', 'image/*')
    expect(champ).not.toHaveAttribute('capture')
  })

  it('réduit la photo, l’envoie dans l’espace privé à son nom, l’enregistre, puis montre le nouveau statut', async () => {
    etat.dossiers = [clientVide, unePiece]
    render(<MesDocuments />)
    const ligne = await piece(t.types.permis_recto)
    const fichier = photo()
    fireEvent.change(within(ligne).getByLabelText(`${t.envoyer} · ${t.types.permis_recto}`), { target: { files: [fichier] } })

    expect(await screen.findByText(`${t.types.permis_recto} : envoyé.`)).toBeInTheDocument()
    expect(reduireImage).toHaveBeenCalledWith(fichier)
    expect(bucket).toHaveBeenCalledWith('documents')
    expect(upload).toHaveBeenCalledWith(`${LINA}/permis_recto.webp`, expect.any(Blob), { contentType: 'image/webp', upsert: true })
    expect(upsert).toHaveBeenCalledWith({ user_id: LINA, type: 'permis_recto', chemin: `${LINA}/permis_recto.webp` }, { onConflict: 'user_id,type' })
    const apres = await piece(t.types.permis_recto)
    expect(within(apres).getByText('Reçu le 3 décembre 2026')).toBeInTheDocument()
    expect(within(apres).getByLabelText(`${t.remplacer} · ${t.types.permis_recto}`)).toBeInTheDocument()
    expect(screen.getByText(/À fournir : permis de conduire \(verso\), pièce d’identité\./)).toBeInTheDocument()
  })

  it('n’enregistre rien si le fichier n’a pas pu être déposé', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    etat.upload = { data: null, error: { message: 'Internal error', statusCode: '500' } }
    render(<MesDocuments />)
    const ligne = await piece(t.types.identite)
    fireEvent.change(within(ligne).getByLabelText(`${t.envoyer} · ${t.types.identite}`), { target: { files: [photo()] } })
    expect(await within(ligne).findByRole('alert')).toHaveTextContent(`${t.types.identite} n’a pas pu être envoyé. Réessayez.`)
    expect(upsert).not.toHaveBeenCalled()
  })

  it('refuse une image illisible avant tout envoi', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    reduireImage.mockRejectedValueOnce(new Error('illisible'))
    render(<MesDocuments />)
    const ligne = await piece(t.types.identite)
    fireEvent.change(within(ligne).getByLabelText(`${t.envoyer} · ${t.types.identite}`), { target: { files: [photo()] } })
    expect(await within(ligne).findByRole('alert')).toHaveTextContent(t.erreurImage)
    expect(upload).not.toHaveBeenCalled()
  })

  it('montre chaque statut : en attente, vérifié (avec l’accès à la recherche), refusé', async () => {
    const complet: Dossier = {
      client: { statut: 'en_attente', manquantes: [], requises: clientVide.client!.requises },
      loueur: null,
      documents: (['permis_recto', 'permis_verso', 'identite'] as const).map((type) => ({ type, le: '2026-12-03T10:00:00Z' })),
    }
    etat.dossiers = [complet]
    const { unmount } = render(<MesDocuments />)
    expect(await screen.findByText(t.explications.en_attente)).toBeInTheDocument()
    unmount()

    chargements = 0
    etat.dossiers = [{ ...complet, client: { ...complet.client!, statut: 'verifie' } }]
    const vue = render(<MesDocuments />)
    expect(await screen.findByText(t.statuts.verifie)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t.reserver })).toHaveAttribute('href', '#catalogue')
    vue.unmount()

    chargements = 0
    etat.dossiers = [{ ...complet, client: { ...complet.client!, statut: 'refuse' } }]
    render(<MesDocuments />)
    expect(await screen.findByText(t.explications.refuse)).toBeInTheDocument()
    expect(screen.getAllByText(t.remplacer, { exact: false })).toHaveLength(3)
  })

  it('agence : registre du commerce, puis RC et NIF contrôlés avant l’envoi', async () => {
    const agence: Dossier = {
      client: null,
      loueur: { type: 'pro', rc: null, nif: null, statut: 'a_completer', manquantes: ['rc', 'numero_rc', 'numero_nif'], requises: ['rc'] },
      documents: [],
    }
    etat.dossiers = [agence, { ...agence, loueur: { ...agence.loueur!, rc: '16/00-1234567B21', nif: '000116123456789', manquantes: ['rc'] } }]
    render(<MesDocuments />)
    expect(await screen.findByText(/À fournir : registre du commerce, le numéro de RC, le NIF\./)).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)

    fireEvent.change(screen.getByLabelText(t.rc), { target: { value: 'abc' } })
    fireEvent.change(screen.getByLabelText(t.nif), { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: t.enregistrer }))
    expect(await screen.findByText(t.erreurRc)).toBeInTheDocument()
    expect(screen.getByText(t.erreurNif)).toBeInTheDocument()
    expect(update).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText(t.rc), { target: { value: ' 16/00-1234567b21 ' } })
    fireEvent.change(screen.getByLabelText(t.nif), { target: { value: '000 116 123 456 789' } })
    fireEvent.click(screen.getByRole('button', { name: t.enregistrer }))
    expect(await screen.findByText(t.enregistre)).toBeInTheDocument()
    expect(update).toHaveBeenCalledWith({ rc: '16/00-1234567B21', nif: '000116123456789' })
    expect(eq).toHaveBeenCalledWith('user_id', LINA)
    expect(await screen.findByText(/À fournir : registre du commerce\./)).toBeInTheDocument()
  })

  it('loueur particulier qui est aussi client : la pièce d’identité n’est demandée qu’une fois', async () => {
    etat.dossiers = [{
      client: clientVide.client,
      loueur: { type: 'part', rc: null, nif: null, statut: 'a_completer', manquantes: ['identite'], requises: ['identite'] },
      documents: [],
    }]
    render(<MesDocuments />)
    expect(await screen.findByRole('heading', { name: t.dossierLoueur })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: t.dossierClient })).toBeInTheDocument()
    expect(screen.getAllByText(t.types.identite, { selector: 'p' })).toHaveLength(1)
    expect(screen.queryByLabelText(t.rc)).not.toBeInTheDocument()
  })

  it('demande de se connecter au visiteur', async () => {
    etat.session = null
    render(<MesDocuments />)
    expect(await screen.findByText(t.connexion)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('prévient si la base n’a pas encore le dossier', async () => {
    etat.dossiers = []
    render(<MesDocuments />)
    expect(await screen.findByText(t.baseAbsente)).toBeInTheDocument()
  })
})
