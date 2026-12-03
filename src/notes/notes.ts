import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import { ErreurReservation, type Statut } from '../reservation/reservation.ts'

// US18 · Se noter après la location (RG14). La base décide de tout
// (supabase/schema.sql, section 19) :
//   ma_notation() : ce que l'utilisateur connecté peut noter sur une réservation ;
//   noter()       : enregistre une note, une seule fois, sur une location terminée.
// Les moyennes viennent de la vue notes_moyennes (fiche, résultats, « Mes demandes »).

export type Cible = 'loueur' | 'vehicule' | 'client'

export interface ANoter {
  cible: Cible
  nom: string
  voiture: string
  depart: string
  retour: string
  statut: Statut
  note: number | null
  commentaire: string | null
}

export const COMMENTAIRE_MAX = 300

interface ErreurSupabase {
  code?: string
  message?: string
}

function echec(quoi: string, e: ErreurSupabase): ErreurReservation {
  const code = e.code ?? ''
  if (['PGRST202', 'PGRST205', '42883', '42P01'].includes(code)) return new ErreurReservation('base_absente')
  // Messages écrits par la base, en français, sans donnée personnelle (RG14).
  if ((code === '23514' || code === '42501') && e.message) return new ErreurReservation('refus', e.message)
  console.warn(`${quoi} impossible`, code)
  return new ErreurReservation('erreur')
}

export function lienNotation(reservationId: string): string {
  return `#noter/${reservationId}`
}

export function lireAncreNotation(ancre: string): string | null {
  const m = /^#noter\/([0-9a-f-]{36})$/i.exec(ancre)
  return m ? m[1] : null
}

export async function maNotation(reservationId: string, client: SupabaseClient = supabase()): Promise<ANoter[]> {
  const { data, error } = await client.rpc('ma_notation', { p_reservation_id: reservationId })
  if (error) throw echec('Lecture des notes', error)
  return (data ?? []) as ANoter[]
}

export async function noter(
  reservationId: string,
  cible: Cible,
  note: number,
  commentaire: string,
  client: SupabaseClient = supabase(),
): Promise<void> {
  const { error } = await client.rpc('noter', {
    p_reservation_id: reservationId,
    p_cible: cible,
    p_note: note,
    p_commentaire: commentaire.trim() || null,
  })
  if (error) throw echec('Envoi de la note', error)
}
