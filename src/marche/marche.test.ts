import type { SupabaseClient } from '@supabase/supabase-js'
import { chargerMarche, libellePrixSuggere, type Marche } from './marche.ts'
import { ErreurRecherche } from '../recherche/recherche.ts'

function client(reponse: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(reponse)
  return { rpc, client: { rpc } as unknown as SupabaseClient }
}

const citadines: Marche = { mediane: 5000, q1: 4500, q3: 5500, badge: null, annonces: 5 }

describe('US08 · chargerMarche()', () => {
  it('appelle market() avec la catégorie, sans prix ni annonce pour une nouvelle annonce', async () => {
    const { rpc, client: c } = client({ data: [citadines], error: null })
    expect(await chargerMarche('citadine', c)).toEqual(citadines)
    expect(rpc).toHaveBeenCalledWith('market', { p_categorie: 'citadine', p_prix: null, p_vehicule_id: null })
  })

  it('signale une base sans market() pour que l’écran n’affiche rien', async () => {
    const { client: c } = client({ data: null, error: { code: 'PGRST202' } })
    await expect(chargerMarche('citadine', c)).rejects.toEqual(new ErreurRecherche('base_absente'))
  })

  it('signale les autres erreurs', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { client: c } = client({ data: null, error: { code: '500' } })
    await expect(chargerMarche('citadine', c)).rejects.toMatchObject({ raison: 'erreur' })
  })
})

describe('US08 · libellePrixSuggere()', () => {
  it('« Prix suggéré : médiane (fourchette Q1 – Q3) »', () => {
    expect(libellePrixSuggere(citadines)).toMatch(/^Prix suggéré : 5\s000 DA \(fourchette 4\s500 – 5\s500 DA\)$/)
  })

  it('rien sous 3 annonces comparables', () => {
    expect(libellePrixSuggere({ mediane: null, q1: null, q3: null, badge: null, annonces: 2 })).toBeNull()
    expect(libellePrixSuggere(null)).toBeNull()
  })
})
