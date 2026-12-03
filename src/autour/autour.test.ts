import type { SupabaseClient } from '@supabase/supabase-js'
import { centreDuLieu, demanderPosition, libelleDistance, rayonElargi, voituresAutour } from './autour.ts'

function client(reponse: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(reponse)
  return { rpc, client: { rpc } as unknown as SupabaseClient }
}

describe('US12 · appels à la base', () => {
  it('voitures_autour() reçoit la position et le rayon ; les distances deviennent des nombres', async () => {
    const { rpc, client: c } = client({ data: [{ id: 'a', distance_km: '3.2' }], error: null })
    expect(await voituresAutour({ lat: 36.7, lng: 3.05 }, 25, c)).toEqual([{ id: 'a', distance_km: 3.2 }])
    expect(rpc).toHaveBeenCalledWith('voitures_autour', { p_lat: 36.7, p_lng: 3.05, p_rayon_km: 25 })
  })

  it('base sans la fonction : erreur « base_absente »', async () => {
    const { client: c } = client({ data: null, error: { code: 'PGRST202' } })
    await expect(voituresAutour({ lat: 0, lng: 0 }, 25, c)).rejects.toMatchObject({ raison: 'base_absente' })
  })

  it('centre_du_lieu() : coordonnées du lieu, ou null', async () => {
    const trouve = client({ data: [{ lat: '36.75', lng: '3.04' }], error: null })
    expect(await centreDuLieu({ type: 'ville', id: 7 }, trouve.client)).toEqual({ lat: 36.75, lng: 3.04 })
    expect(trouve.rpc).toHaveBeenCalledWith('centre_du_lieu', { p_type: 'ville', p_id: 7 })
    expect(await centreDuLieu({ type: 'ville', id: 7 }, client({ data: [], error: null }).client)).toBeNull()
  })
})

describe('US12 · position du téléphone', () => {
  const geo = (reussite: boolean, code = 1) =>
    ({
      getCurrentPosition: (ok: PositionCallback, ko: PositionErrorCallback) =>
        reussite
          ? ok({ coords: { latitude: 36.7, longitude: 3.05 } } as GeolocationPosition)
          : ko({ code, PERMISSION_DENIED: 1 } as GeolocationPositionError),
    }) as unknown as Geolocation

  it('avec l’accord du client : sa position', async () => {
    await expect(demanderPosition(geo(true))).resolves.toEqual({ lat: 36.7, lng: 3.05 })
  })

  it('refus du client ou position introuvable', async () => {
    await expect(demanderPosition(geo(false, 1))).rejects.toBe('refusee')
    await expect(demanderPosition(geo(false, 2))).rejects.toBe('indisponible')
    await expect(demanderPosition(undefined)).rejects.toBe('indisponible')
  })
})

describe('US12 · affichage', () => {
  it('élargir double le rayon, sans dépasser 300 km', () => {
    expect(rayonElargi(25)).toBe(50)
    expect(rayonElargi(200)).toBe(300)
    expect(rayonElargi(300)).toBeNull()
  })

  it('distance au dixième de km, « moins d’1 km » tout près', () => {
    expect(libelleDistance(22.2)).toBe('À 22,2 km')
    expect(libelleDistance(5)).toBe('À 5 km')
    expect(libelleDistance(0.4)).toBe('À moins d’1 km')
  })
})
