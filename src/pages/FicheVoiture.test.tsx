import { fireEvent, render, screen, within } from '@testing-library/react'
import FicheVoiture from './FicheVoiture.tsx'
import type { Fiche } from '../fiche/fiche.ts'
import { textes } from '../textes.ts'

const t = textes.fiche

const rpc = vi.fn()
vi.mock('../lib/supabase.ts', () => ({
  supabase: () => ({
    rpc,
    storage: { from: () => ({ getPublicUrl: (chemin: string) => ({ data: { publicUrl: `https://photos.test/${chemin}` } }) }) },
  }),
}))

const id = 'd3000000-0000-4000-9000-000000000001'
const dates = { depart: '2026-12-10', retour: '2026-12-13' }

const clio: Fiche = {
  id, marque: 'Renault', modele: 'Clio', annee: 2021, categorie: 'citadine', categorie_nom: 'Citadine',
  carburant: 'essence', boite: 'manuelle', places: 5, ville: 'Hydra', wilaya: 16, wilaya_nom: 'Alger',
  prix_jour: 4500, caution: 30000, assurance: 'partenaire', aeroport: true,
  message: 'Voiture entretenue, non-fumeur.',
  photos: [
    { emplacement: 'av34', chemin: '/demo/citadine.svg' },
    { emplacement: 'ar34', chemin: '/demo/citadine.svg' },
    { emplacement: 'cote', chemin: '/demo/citadine.svg' },
    { emplacement: 'int_av', chemin: '/demo/interieur.svg' },
    { emplacement: 'int_ar', chemin: 'v1/int_ar.webp' },
  ],
  equipements: [
    { code: 'chargeur', nom: 'Chargeur de téléphone', prix_jour: 0 },
    { code: 'siege_bebe', nom: 'Siège bébé', prix_jour: 300 },
  ],
  loueur: { nom: 'Karim', type: 'part', accepte_especes: true, note: 4.7, avis: 3 },
  note: 5, avis: 2, badge: null, mediane: null, jours: 3, disponible: true, total: null,
}

function repondre(reponse: { data: unknown; error: unknown }) {
  rpc.mockResolvedValue(reponse)
}

const section = (nom: string) => screen.getByRole('region', { name: nom })

beforeEach(() => {
  rpc.mockReset()
})

describe('US11 · Consulter la fiche d’une voiture', () => {
  it('montre tout ce qui compte : photos, loueur, caractéristiques, assurance, caution, équipements, message, remise', async () => {
    repondre({ data: clio, error: null })
    render(<FicheVoiture id={id} dates={dates} />)

    expect(screen.getByRole('status')).toHaveTextContent(t.chargement)
    expect(await screen.findByRole('heading', { level: 1, name: /Renault Clio/ })).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('fiche_voiture', { p_id: id, p_depart: '2026-12-10', p_retour: '2026-12-13' })

    const photos = within(screen.getByRole('list', { name: t.photos })).getAllByRole('img')
    expect(photos).toHaveLength(5)
    expect(photos[0]).toHaveAttribute('src', '/demo/citadine.svg')
    expect(photos[0]).toHaveAccessibleName('Renault Clio 2021, trois-quarts avant')
    expect(photos[4]).toHaveAttribute('src', 'https://photos.test/v1/int_ar.webp')

    expect(section(t.loueur)).toHaveTextContent('Karim')
    expect(section(t.loueur)).toHaveTextContent('Particulier · 4,7 ★ · 3 avis')
    expect(section(t.loueur)).toHaveTextContent('Note de la voiture : 5,0 ★ · 2 avis')
    expect(section(t.caracteristiques)).toHaveTextContent(/Catégorie\s*Citadine/)
    expect(section(t.caracteristiques)).toHaveTextContent(/Boîte\s*Manuelle/)
    expect(section(t.caracteristiques)).toHaveTextContent(/Lieu\s*Hydra \(Alger\)/)
    expect(section(t.conditions)).toHaveTextContent('Assurance partenaire YallaDrive')
    expect(section(t.conditions)).toHaveTextContent(/30\s000 DA/)
    expect(section(t.equipements)).toHaveTextContent(/Siège bébé\s*300 DA \/ jour/)
    expect(section(t.equipements)).toHaveTextContent(/Chargeur de téléphone\s*Gratuit/)
    expect(section(t.message)).toHaveTextContent('Voiture entretenue, non-fumeur.')
    expect(within(section(t.remise)).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Chez le loueur, à Hydra (Alger)',
      'À l’aéroport',
    ])
    expect(screen.getByText('Du 10 décembre au 13 décembre · 3 jours')).toBeInTheDocument()
  })

  it('RG13 : n’affiche jamais le téléphone du loueur', async () => {
    repondre({ data: clio, error: null })
    const { container } = render(<FicheVoiture id={id} dates={dates} />)
    await screen.findByRole('heading', { level: 1 })
    expect(container).not.toHaveTextContent(/\+213|\+33|0[567]\d{8}/)
    expect(screen.queryByRole('link', { name: /whatsapp|appeler/i })).not.toBeInTheDocument()
  })

  it('garde « Réserver » en bas de l’écran, vers la demande avec les dates (US14)', async () => {
    repondre({ data: clio, error: null })
    render(<FicheVoiture id={id} dates={dates} />)
    const lien = await screen.findByRole('link', { name: t.reserver })
    expect(lien.closest('.fixed')).toHaveClass('bottom-0')
    expect(lien).toHaveAttribute('href', `#reserver/${id}?depart=2026-12-10&retour=2026-12-13`)
  })

  it('sans dates, « Réserver » demande de choisir les dates', async () => {
    repondre({ data: { ...clio, jours: null, disponible: null }, error: null })
    render(<FicheVoiture id={id} dates={null} />)
    fireEvent.click(await screen.findByRole('button', { name: t.reserver }))
    expect(screen.getByRole('status')).toHaveTextContent(t.reserverSansDates)
  })

  it('affiche le total et le badge quand la base les fournit (quote, market)', async () => {
    repondre({ data: { ...clio, total: 18200, badge: 'bonne_affaire', mediane: 4800 }, error: null })
    render(<FicheVoiture id={id} dates={dates} />)
    expect(await screen.findByText(/Total pour 3 jours : 18\s200 DA/)).toBeInTheDocument()
    expect(screen.getByText('Bonne affaire')).toBeInTheDocument()
    expect(screen.getByText(/Médiane de la catégorie citadine : 4\s800 DA \/ jour/)).toBeInTheDocument()
  })

  it('n’invente ni total ni badge tant que la base ne les donne pas', async () => {
    repondre({ data: clio, error: null })
    render(<FicheVoiture id={id} dates={dates} />)
    expect(await screen.findByText(t.totalAVenir)).toBeInTheDocument()
    expect(screen.queryByText(/Total pour/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Médiane/)).not.toBeInTheDocument()
  })

  it('prévient si la voiture est déjà réservée sur ces dates (RG09)', async () => {
    repondre({ data: { ...clio, disponible: false }, error: null })
    render(<FicheVoiture id={id} dates={dates} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(t.indisponible)
    expect(screen.getByRole('button', { name: t.reserver })).toBeDisabled()
  })

  it('sans dates : demande de choisir les dates', async () => {
    repondre({ data: { ...clio, jours: null, disponible: null }, error: null })
    render(<FicheVoiture id={id} dates={null} />)
    expect(await screen.findByText(t.sansDates)).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('fiche_voiture', { p_id: id, p_depart: null, p_retour: null })
  })

  it('dit quand la voiture n’est plus proposée', async () => {
    repondre({ data: null, error: null })
    render(<FicheVoiture id={id} dates={dates} />)
    expect(await screen.findByText(t.introuvable)).toBeInTheDocument()
  })

  it('affiche une erreur et permet de réessayer', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    repondre({ data: null, error: { code: '500' } })
    render(<FicheVoiture id={id} dates={dates} />)
    expect(await screen.findByText(t.erreur)).toBeInTheDocument()
    repondre({ data: clio, error: null })
    fireEvent.click(screen.getByRole('button', { name: t.reessayer }))
    expect(await screen.findByRole('heading', { level: 1, name: /Renault Clio/ })).toBeInTheDocument()
  })
})
