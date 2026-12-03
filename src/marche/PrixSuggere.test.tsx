import { render, screen } from '@testing-library/react'
import PrixSuggere from './PrixSuggere.tsx'
import { textes } from '../textes.ts'

const t = textes.publier.prixSuggere

const rpc = vi.fn()
vi.mock('../lib/supabase.ts', () => ({ supabase: () => ({ rpc }) }))

beforeEach(() => {
  rpc.mockReset()
})

describe('US08 · Prix suggéré à l’étape prix', () => {
  it('affiche « Prix suggéré : médiane (fourchette Q1 – Q3) » après le chargement', async () => {
    rpc.mockResolvedValue({ data: [{ mediane: 5000, q1: 4500, q3: 5500, badge: null, annonces: 5 }], error: null })
    render(<PrixSuggere categorie="citadine" />)
    expect(screen.getByRole('status')).toHaveTextContent(t.chargement)
    expect(await screen.findByText(/Prix suggéré : 5\s000 DA \(fourchette 4\s500 – 5\s500 DA\)/)).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('market', { p_categorie: 'citadine', p_prix: null, p_vehicule_id: null })
  })

  it('n’affiche rien sous 3 annonces comparables', async () => {
    rpc.mockResolvedValue({ data: [{ mediane: null, q1: null, q3: null, badge: null, annonces: 2 }], error: null })
    render(<PrixSuggere categorie="suv" />)
    await vi.waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
  })

  it('n’affiche rien sans catégorie', () => {
    render(<PrixSuggere categorie="" />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('dit que le calcul a échoué, sans bloquer la saisie', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    rpc.mockResolvedValue({ data: null, error: { code: '500' } })
    render(<PrixSuggere categorie="citadine" />)
    expect(await screen.findByText(t.erreur)).toBeInTheDocument()
  })
})
