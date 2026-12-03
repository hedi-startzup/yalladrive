import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import { echec } from '../recherche/recherche.ts'

// US11 · Consulter la fiche d'une voiture.
// Tout vient de fiche_voiture() (supabase/schema.sql, section 11) : la base ne
// renvoie qu'une annonce en ligne d'un loueur vérifié, sans téléphone (RG13).
// L'interface affiche ; elle ne calcule ni total (quote, US13) ni badge (market, US08).

export type Emplacement = 'av34' | 'ar34' | 'cote' | 'int_av' | 'int_ar' | 'compteur'

export interface Fiche {
  id: string
  marque: string
  modele: string
  annee: number
  categorie: string
  categorie_nom: string
  carburant: 'essence' | 'diesel' | 'gpl' | 'hybride' | 'electrique'
  boite: 'manuelle' | 'automatique'
  places: number
  ville: string
  wilaya: number
  wilaya_nom: string
  prix_jour: number
  caution: number
  assurance: 'loueur' | 'partenaire'
  aeroport: boolean
  message: string | null
  photos: { emplacement: Emplacement; chemin: string }[]
  equipements: { code: string; nom: string; prix_jour: number }[]
  loueur: { nom: string; type: 'part' | 'pro'; accepte_especes: boolean; note: number | null; avis: number }
  note: number | null
  avis: number
  badge: string | null // market() (US08)
  mediane: number | null // market() (US08)
  jours: number | null // null sans dates
  disponible: boolean | null // null sans dates
  total: number | null // quote() (US13)
}

export interface Dates {
  depart: string
  retour: string
}

const AAAA_MM_JJ = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** « #voiture/<id>?depart=…&retour=… » → identifiant et dates, ou null. */
export function lireAncreFiche(ancre: string): { id: string; dates: Dates | null } | null {
  const m = /^#voiture\/([^?]+)(?:\?(.*))?$/.exec(ancre)
  if (!m || !UUID.test(m[1])) return null
  const params = new URLSearchParams(m[2] ?? '')
  const depart = params.get('depart') ?? ''
  const retour = params.get('retour') ?? ''
  const dates = AAAA_MM_JJ.test(depart) && AAAA_MM_JJ.test(retour) ? { depart, retour } : null
  return { id: m[1], dates }
}

export function lienFiche(id: string, dates?: Dates | null): string {
  if (!dates) return `#voiture/${id}`
  return `#voiture/${id}?${new URLSearchParams({ depart: dates.depart, retour: dates.retour })}`
}

/** La fiche, ou null si la voiture n'est pas (ou plus) visible. */
export async function chargerFiche(
  id: string,
  dates: Dates | null,
  client: SupabaseClient = supabase(),
): Promise<Fiche | null> {
  const { data, error } = await client.rpc('fiche_voiture', {
    p_id: id,
    p_depart: dates?.depart ?? null,
    p_retour: dates?.retour ?? null,
  })
  if (error) throw echec('Fiche de voiture', error)
  return (data ?? null) as Fiche | null
}
