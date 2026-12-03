import { fireEvent, render, screen, within } from '@testing-library/react'
import Rechercher from './Rechercher.tsx'
import { aujourdHui, type Lieu, type Voiture } from '../recherche/recherche.ts'
import { textes } from '../textes.ts'

const t = textes.recherche

const rpc = vi.fn()
vi.mock('../lib/supabase.ts', () => ({
  supabase: () => ({
    rpc,
    storage: { from: () => ({ getPublicUrl: (chemin: string) => ({ data: { publicUrl: `https://photos.test/${chemin}` } }) }) },
  }),
}))

const hydra: Lieu = { type: 'quartier', id: 7, nom_fr: 'Hydra', nom_ar: 'حيدرة', wilaya_code: 16, wilaya_nom: 'Alger', voitures: 3 }

const clio: Voiture = {
  id: 'v1', marque: 'Renault', modele: 'Clio', annee: 2021, categorie: 'citadine', boite: 'manuelle', places: 5,
  ville: 'Hydra', wilaya: 16, prix_jour: 4500, photo: 'v1/av34.webp', loueur_nom: 'Karim', loueur_type: 'part',
  note: null, avis: 0, jours: 3, badge: null, total: null,
}

const dansJours = (n: number) => aujourdHui(new Date(Date.now() + n * 86_400_000))

function repondre(suggestions: Lieu[], voitures: Voiture[] | { code: string }) {
  rpc.mockImplementation(async (fonction: string) => {
    if (fonction === 'suggerer_lieux') return { data: suggestions, error: null }
    if (Array.isArray(voitures)) return { data: voitures, error: null }
    return { data: null, error: voitures }
  })
}

async function choisirHydra() {
  render(<Rechercher />)
  fireEvent.change(screen.getByRole('combobox', { name: t.lieu }), { target: { value: 'hyd' } })
  const option = await screen.findByRole('option', { name: /Hydra \(Alger\)/ })
  expect(option).toHaveTextContent('3 voitures')
  fireEvent.click(option)
}

function dates(depart: string, retour: string) {
  fireEvent.change(screen.getByLabelText(t.depart), { target: { value: depart } })
  fireEvent.change(screen.getByLabelText(t.retour), { target: { value: retour } })
}

const soumettre = () => fireEvent.click(screen.getByRole('button', { name: t.rechercher }))

beforeEach(() => {
  rpc.mockReset()
  sessionStorage.clear()
})

describe('US09 · Rechercher une voiture par lieu et par dates', () => {
  it('propose Hydra pour « hyd » avec son nombre de voitures en ligne (RG15)', async () => {
    repondre([hydra], [])
    await choisirHydra()
    expect(screen.getByRole('combobox', { name: t.lieu })).toHaveValue('Hydra (Alger)')
    expect(rpc).toHaveBeenCalledWith('suggerer_lieux', { saisie: 'hyd' })
  })

  it('cherche les voitures disponibles du lieu sur les dates (RG09) et montre chaque carte', async () => {
    repondre([hydra], [clio])
    await choisirHydra()
    dates(dansJours(1), dansJours(4))
    soumettre()

    const carte = await screen.findByRole('article')
    expect(rpc).toHaveBeenCalledWith('rechercher_voitures', {
      p_type: 'quartier', p_id: 7, p_depart: dansJours(1), p_retour: dansJours(4),
    })
    expect(screen.getByRole('heading', { name: t.resultats.une })).toBeInTheDocument()
    expect(within(carte).getByRole('heading', { name: /Renault Clio/ })).toBeInTheDocument()
    expect(within(carte).getByRole('img', { name: 'Renault Clio 2021' })).toHaveAttribute('src', 'https://photos.test/v1/av34.webp')
    expect(carte).toHaveTextContent('Karim · Particulier · Nouveau')
    // US11 : la carte ouvre la fiche, avec les dates choisies.
    expect(within(carte).getByRole('link', { name: /Renault Clio/ })).toHaveAttribute(
      'href', `#voiture/v1?depart=${dansJours(1)}&retour=${dansJours(4)}`,
    )
    expect(carte).toHaveTextContent(/4\s500\s+DA \/ jour/)
    // Sans market() ni quote(), aucun badge ni total inventé par l'interface.
    expect(carte).not.toHaveTextContent('Total')
    expect(within(carte).queryByText(/marché|affaire/)).not.toBeInTheDocument()
  })

  it('affiche le badge et le total quand la base les fournit', async () => {
    repondre([hydra], [{ ...clio, badge: 'bonne_affaire', total: 18200, note: 4.6, avis: 12 }])
    await choisirHydra()
    dates(dansJours(1), dansJours(4))
    soumettre()

    const carte = await screen.findByRole('article')
    expect(within(carte).getByText('Bonne affaire')).toBeInTheDocument()
    expect(carte).toHaveTextContent(/Total pour 3 jours : 18\s200 DA/)
    expect(carte).toHaveTextContent('4,6 ★ · 12 avis')
  })

  it('dit clairement quand aucune voiture n’est disponible', async () => {
    repondre([hydra], [])
    await choisirHydra()
    dates(dansJours(1), dansJours(4))
    soumettre()

    expect(await screen.findByText(/Aucune voiture disponible à Hydra \(Alger\)/)).toBeInTheDocument()
  })

  it('refuse un départ passé sans interroger la base', async () => {
    repondre([hydra], [clio])
    await choisirHydra()
    dates(dansJours(-1), dansJours(2))
    soumettre()

    expect(await screen.findByText(t.erreurs.departPasse)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalledWith('rechercher_voitures', expect.anything())
  })

  it('demande de choisir un lieu dans la liste', async () => {
    render(<Rechercher />)
    dates(dansJours(1), dansJours(2))
    soumettre()
    expect(await screen.findByText(t.erreurs.lieu)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('prévient si la base n’a pas encore la recherche', async () => {
    repondre([hydra], { code: 'PGRST202' })
    await choisirHydra()
    dates(dansJours(1), dansJours(2))
    soumettre()
    expect(await screen.findByText(t.baseAbsente)).toBeInTheDocument()
  })

  it('US19 : au retour d’une fiche, reprend la dernière recherche et ses résultats', async () => {
    repondre([hydra], [clio])
    const { unmount } = render(<Rechercher />)
    fireEvent.change(screen.getByRole('combobox', { name: t.lieu }), { target: { value: 'hyd' } })
    fireEvent.click(await screen.findByRole('option', { name: /Hydra \(Alger\)/ }))
    dates(dansJours(1), dansJours(4))
    soumettre()
    await screen.findByRole('article')
    unmount()

    rpc.mockClear()
    render(<Rechercher />)
    expect(await screen.findByRole('article')).toHaveTextContent('Renault Clio')
    expect(screen.getByRole('combobox', { name: t.lieu })).toHaveValue('Hydra (Alger)')
    expect(screen.getByLabelText(t.depart)).toHaveValue(dansJours(1))
    expect(rpc).toHaveBeenCalledWith('rechercher_voitures', { p_type: 'quartier', p_id: 7, p_depart: dansJours(1), p_retour: dansJours(4) })
  })

  it('US19 : ne reprend pas une recherche dont les dates sont passées', () => {
    sessionStorage.setItem('yalladrive.derniere-recherche', JSON.stringify({ lieu: hydra, depart: dansJours(-3), retour: dansJours(-1) }))
    render(<Rechercher />)
    expect(screen.getByRole('combobox', { name: t.lieu })).toHaveValue('')
    expect(rpc).not.toHaveBeenCalled()
  })
})
