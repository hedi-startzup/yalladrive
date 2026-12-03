import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import { echec, type Lieu, type Voiture } from '../recherche/recherche.ts'
import { textes } from '../textes.ts'

// US12 · Trouver les voitures autour de moi (RG16).
// La base calcule tout (supabase/schema.sql, section 16) :
//   voitures_autour() : annonces visibles dans le rayon, triées par distance ;
//   centre_du_lieu()  : coordonnées d'un lieu saisi à la place de la position.
// L'interface ne calcule aucune distance.

export const RAYON_MIN = 2
export const RAYON_MAX = 300
export const RAYON_DEPART = 25

export interface Position {
  lat: number
  lng: number
}

/** Une carte de résultat, sans dates (ni total), avec la distance en km. */
export type VoitureProche = Omit<Voiture, 'jours' | 'total'> & { distance_km: number }

export async function voituresAutour(
  position: Position,
  rayonKm: number,
  client: SupabaseClient = supabase(),
): Promise<VoitureProche[]> {
  const { data, error } = await client.rpc('voitures_autour', {
    p_lat: position.lat,
    p_lng: position.lng,
    p_rayon_km: rayonKm,
  })
  if (error) throw echec('Recherche autour de moi', error)
  return ((data ?? []) as VoitureProche[]).map((v) => ({ ...v, distance_km: Number(v.distance_km) }))
}

/** Coordonnées d'un lieu choisi dans les suggestions, ou null s'il n'en a pas. */
export async function centreDuLieu(
  lieu: Pick<Lieu, 'type' | 'id'>,
  client: SupabaseClient = supabase(),
): Promise<Position | null> {
  const { data, error } = await client.rpc('centre_du_lieu', { p_type: lieu.type, p_id: lieu.id })
  if (error) throw echec('Position du lieu', error)
  const ligne = (Array.isArray(data) ? data[0] : data) as { lat: number | string; lng: number | string } | null
  return ligne ? { lat: Number(ligne.lat), lng: Number(ligne.lng) } : null
}

export type ErreurPosition = 'refusee' | 'indisponible'

/** Position du téléphone : le navigateur demande l'accord du client. */
export function demanderPosition(geo: Geolocation | undefined = globalThis.navigator?.geolocation): Promise<Position> {
  return new Promise((resoudre, rejeter) => {
    if (!geo) {
      rejeter('indisponible' satisfies ErreurPosition)
      return
    }
    geo.getCurrentPosition(
      (p) => resoudre({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => rejeter((e.code === e.PERMISSION_DENIED ? 'refusee' : 'indisponible') satisfies ErreurPosition),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    )
  })
}

/** Rayon proposé quand la liste est vide : le double, sans dépasser 300 km ; null au maximum. */
export function rayonElargi(rayonKm: number): number | null {
  if (rayonKm >= RAYON_MAX) return null
  return Math.min(RAYON_MAX, rayonKm * 2)
}

const km = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

/** « À 3,2 km », ou « À moins d'1 km ». */
export function libelleDistance(distanceKm: number): string {
  const t = textes.autour
  if (distanceKm < 1) return t.distanceProche
  return t.distance.replace('{km}', km.format(distanceKm))
}
