import type { SupabaseClient } from '@supabase/supabase-js'
import { chargerFiche, lienFiche, lireAncreFiche } from './fiche.ts'

const id = 'd3000000-0000-4000-9000-000000000001'

describe('adresse de la fiche', () => {
  it('lit l’identifiant et les dates', () => {
    expect(lireAncreFiche(`#voiture/${id}?depart=2026-12-10&retour=2026-12-13`)).toEqual({
      id,
      dates: { depart: '2026-12-10', retour: '2026-12-13' },
    })
  })
  it('ouvre la fiche sans dates', () => {
    expect(lireAncreFiche(`#voiture/${id}`)).toEqual({ id, dates: null })
    expect(lireAncreFiche(`#voiture/${id}?depart=2026-12-10`)).toEqual({ id, dates: null })
    expect(lireAncreFiche(`#voiture/${id}?depart=demain&retour=apres`)).toEqual({ id, dates: null })
  })
  it('ignore une autre ancre ou un identifiant invalide', () => {
    expect(lireAncreFiche('#catalogue')).toBeNull()
    expect(lireAncreFiche('#voiture/abc')).toBeNull()
  })
  it('construit le lien depuis les résultats, aller-retour', () => {
    const lien = lienFiche(id, { depart: '2026-12-10', retour: '2026-12-13' })
    expect(lien).toBe(`#voiture/${id}?depart=2026-12-10&retour=2026-12-13`)
    expect(lireAncreFiche(lien)?.dates).toEqual({ depart: '2026-12-10', retour: '2026-12-13' })
    expect(lienFiche(id)).toBe(`#voiture/${id}`)
  })
})

describe('chargerFiche', () => {
  it('demande la fiche à fiche_voiture() avec les dates', async () => {
    const rpc = vi.fn(async () => ({ data: { id }, error: null }))
    const client = { rpc } as unknown as SupabaseClient
    expect(await chargerFiche(id, { depart: '2026-12-10', retour: '2026-12-13' }, client)).toEqual({ id })
    expect(rpc).toHaveBeenCalledWith('fiche_voiture', { p_id: id, p_depart: '2026-12-10', p_retour: '2026-12-13' })
  })
  it('envoie des dates vides sans dates, et renvoie null pour une voiture invisible', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }))
    const client = { rpc } as unknown as SupabaseClient
    expect(await chargerFiche(id, null, client)).toBeNull()
    expect(rpc).toHaveBeenCalledWith('fiche_voiture', { p_id: id, p_depart: null, p_retour: null })
  })
  it('signale une base pas encore à jour', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: 'PGRST202' } }))
    await expect(chargerFiche(id, null, { rpc } as unknown as SupabaseClient)).rejects.toMatchObject({ raison: 'base_absente' })
  })
})
