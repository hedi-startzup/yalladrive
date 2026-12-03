import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import { echec } from '../recherche/recherche.ts'
import { textes } from '../textes.ts'

// US08 · Indicateur de marché et prix suggéré (RG08).
// Tout est calculé par market() dans la base (supabase/schema.sql, section 13) ;
// l'interface met seulement en forme ce qu'elle reçoit.

/** Réponse de market() : montants en DA, null sous 3 annonces comparables. */
export interface Marche {
  mediane: number | null
  q1: number | null
  q3: number | null
  badge: string | null
  annonces: number
}

/** Prix suggéré pour une nouvelle annonce de cette catégorie (étape prix de US07). */
export async function chargerMarche(categorie: string, client: SupabaseClient = supabase()): Promise<Marche | null> {
  const { data, error } = await client.rpc('market', { p_categorie: categorie, p_prix: null, p_vehicule_id: null })
  if (error) throw echec('Calcul du prix suggéré', error)
  const ligne = Array.isArray(data) ? data[0] : data
  return (ligne ?? null) as Marche | null
}

const dinars = new Intl.NumberFormat('fr-FR')

/** « Prix suggéré : 5 000 DA (fourchette 4 500 – 5 500 DA) », ou null sous 3 annonces. */
export function libellePrixSuggere(m: Marche | null): string | null {
  if (!m || m.mediane === null || m.q1 === null || m.q3 === null) return null
  return textes.publier.prixSuggere.texte
    .replace('{mediane}', dinars.format(m.mediane))
    .replace('{q1}', dinars.format(m.q1))
    .replace('{q3}', dinars.format(m.q3))
}
