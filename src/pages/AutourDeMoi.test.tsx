import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AutourDeMoi from './AutourDeMoi.tsx'
import type { VoitureProche } from '../autour/autour.ts'
import { textes } from '../textes.ts'

const t = textes.autour

const rpc = vi.fn()
vi.mock('../lib/supabase.ts', () => ({
  supabase: () => ({
    rpc,
    storage: { from: () => ({ getPublicUrl: (chemin: string) => ({ data: { publicUrl: `https://photos.test/${chemin}` } }) }) },
  }),
}))

function voiture(id: string, modele: string, distance_km: number): VoitureProche {
  return {
    id, marque: 'Renault', modele, annee: 2021, categorie: 'citadine', boite: 'manuelle', places: 5,
    ville: 'Hydra', wilaya: 16, prix_jour: 4500, photo: null, loueur_nom: 'Karim', loueur_type: 'part',
    note: null, avis: 0, badge: null, distance_km,
  }
}

const hydra = { type: 'quartier', id: 7, nom_fr: 'Hydra', nom_ar: 'حيدرة', wilaya_code: 16, wilaya_nom: 'Alger', voitures: 2 }

// Réponses de la base, par fonction ; voitures_autour selon le rayon demandé.
let parRayon: (rayon: number) => VoitureProche[] | 'erreur'

beforeEach(() => {
  rpc.mockReset()
  parRayon = () => [voiture('a', 'Clio', 0.4), voiture('b', 'Symbol', 3.2)]
  rpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
    if (fn === 'voitures_autour') {
      const r = parRayon(args.p_rayon_km as number)
      return r === 'erreur' ? { data: null, error: { code: '500' } } : { data: r, error: null }
    }
    if (fn === 'centre_du_lieu') return { data: [{ lat: 36.75, lng: 3.04 }], error: null }
    if (fn === 'suggerer_lieux') return { data: [hydra], error: null }
    return { data: null, error: { code: 'PGRST202' } }
  })
})

function geolocalisation(accord: boolean) {
  const getCurrentPosition = vi.fn((ok: PositionCallback, ko: PositionErrorCallback) =>
    accord
      ? ok({ coords: { latitude: 36.7, longitude: 3.05 } } as GeolocationPosition)
      : ko({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError),
  )
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true })
  return getCurrentPosition
}

describe('US12 · Trouver les voitures autour de moi', () => {
  it('avec l’accord du client : les voitures du rayon, triées par distance, avec leur distance', async () => {
    const demande = geolocalisation(true)
    render(<AutourDeMoi />)
    fireEvent.click(screen.getByRole('button', { name: t.utiliserPosition }))

    expect(await screen.findByRole('heading', { name: '2 voitures à moins de 25 km' })).toBeInTheDocument()
    expect(demande).toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledWith('voitures_autour', { p_lat: 36.7, p_lng: 3.05, p_rayon_km: 25 })
    const cartes = screen.getAllByRole('article')
    expect(within(cartes[0]).getByText('À moins d’1 km')).toBeInTheDocument()
    expect(within(cartes[1]).getByText('À 3,2 km')).toBeInTheDocument()
    expect(within(cartes[0]).getByRole('link')).toHaveAttribute('href', '#voiture/a')
    expect(screen.getByText(t.positionUtilisee)).toBeInTheDocument()
  })

  it('sans l’accord du client : il saisit une ville', async () => {
    geolocalisation(false)
    render(<AutourDeMoi />)
    fireEvent.click(screen.getByRole('button', { name: t.utiliserPosition }))
    expect(await screen.findByText(t.positionRefusee)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(t.ville), { target: { value: 'hyd' } })
    fireEvent.click(await screen.findByRole('button', { name: /Hydra \(Alger\)/ }))

    expect(await screen.findByRole('heading', { name: '2 voitures à moins de 25 km' })).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('centre_du_lieu', { p_type: 'quartier', p_id: 7 })
    expect(rpc).toHaveBeenCalledWith('voitures_autour', { p_lat: 36.75, p_lng: 3.04, p_rayon_km: 25 })
    expect(screen.getByText('Autour de Hydra (Alger)')).toBeInTheDocument()
  })

  it('le curseur règle le rayon de 2 à 300 km et la liste se met à jour', async () => {
    geolocalisation(true)
    parRayon = (r) => (r >= 100 ? [voiture('a', 'Clio', 0.4), voiture('b', 'Symbol', 3.2), voiture('c', 'Loin', 80)] : [voiture('a', 'Clio', 0.4)])
    render(<AutourDeMoi />)
    fireEvent.click(screen.getByRole('button', { name: t.utiliserPosition }))
    expect(await screen.findByRole('heading', { name: '1 voiture à moins de 25 km' })).toBeInTheDocument()

    const curseur = screen.getByLabelText('Rayon : 25 km')
    expect(curseur).toHaveAttribute('min', '2')
    expect(curseur).toHaveAttribute('max', '300')
    fireEvent.change(curseur, { target: { value: '100' } })
    expect(screen.getByLabelText('Rayon : 100 km')).toBeInTheDocument()

    expect(await screen.findByRole('heading', { name: '3 voitures à moins de 100 km' })).toBeInTheDocument()
    expect(rpc).toHaveBeenLastCalledWith('voitures_autour', { p_lat: 36.7, p_lng: 3.05, p_rayon_km: 100 })
  })

  it('aucune voiture dans le rayon : un bouton propose d’élargir', async () => {
    geolocalisation(true)
    parRayon = (r) => (r >= 50 ? [voiture('a', 'Clio', 40)] : [])
    render(<AutourDeMoi />)
    fireEvent.click(screen.getByRole('button', { name: t.utiliserPosition }))

    expect(await screen.findByText('Aucune voiture à moins de 25 km.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Élargir à 50 km' }))

    expect(await screen.findByRole('heading', { name: '1 voiture à moins de 50 km' })).toBeInTheDocument()
    expect(screen.getByLabelText('Rayon : 50 km')).toBeInTheDocument()
  })

  it('à 300 km, plus de bouton : il invite à changer de lieu', async () => {
    geolocalisation(true)
    parRayon = () => []
    render(<AutourDeMoi />)
    fireEvent.click(screen.getByRole('button', { name: t.utiliserPosition }))
    await screen.findByText('Aucune voiture à moins de 25 km.')
    fireEvent.change(screen.getByLabelText('Rayon : 25 km'), { target: { value: '300' } })

    expect(await screen.findByText(t.videMax)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Élargir/ })).not.toBeInTheDocument()
  })

  it('erreur de la base : un message et « Réessayer »', async () => {
    geolocalisation(true)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let echecs = 1
    parRayon = () => (echecs-- > 0 ? 'erreur' : [voiture('a', 'Clio', 0.4)])
    render(<AutourDeMoi />)
    fireEvent.click(screen.getByRole('button', { name: t.utiliserPosition }))

    expect(await screen.findByText(t.erreur)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: t.reessayer }))
    await waitFor(() => expect(screen.getByRole('heading', { name: '1 voiture à moins de 25 km' })).toBeInTheDocument())
  })
})
