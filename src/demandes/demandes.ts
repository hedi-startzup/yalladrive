import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import { echec, type ModePaiement, type Remise, type Statut } from '../reservation/reservation.ts'

// US15 · Gérer les demandes côté loueur.
// La base décide de tout (supabase/schema.sql) :
//   mes_demandes()          : les réservations des voitures du loueur connecté ;
//   changer_statut()        : accepter, refuser, démarrer, clôturer (RG12) ;
//   contacts_reservations() : le téléphone de l'autre partie, après acceptation (RG13).

export interface Demande {
  id: string
  marque: string
  modele: string
  annee: number
  photo: string | null
  client_nom: string
  client_note: number | null
  client_avis: number
  depart: string
  retour: string
  jours: number
  remise: Remise
  mode_paiement: ModePaiement
  statut: Statut
  net: number | null
  created_at: string
}

export type Action = Exclude<Statut, 'en_attente'>

/** Boutons à proposer ; changer_statut() refuse de toute façon tout autre passage (RG12). */
export const ACTIONS: Record<Statut, readonly Action[]> = {
  en_attente: ['acceptee', 'refusee'],
  acceptee: ['en_cours'],
  en_cours: ['terminee'],
  refusee: [],
  terminee: [],
}

/** Téléphones par réservation ; null : lecture impossible. */
export type Contacts = Record<string, string> | null

export const telephoneVisible = (statut: Statut) => statut === 'acceptee' || statut === 'en_cours' || statut === 'terminee'

export async function mesDemandes(client: SupabaseClient = supabase()): Promise<Demande[]> {
  const { data, error } = await client.rpc('mes_demandes')
  if (error) throw echec('Lecture des demandes', error)
  return (data ?? []) as Demande[]
}

export async function changerStatut(id: string, nouveau: Action, client: SupabaseClient = supabase()): Promise<void> {
  const { error } = await client.rpc('changer_statut', { reservation_id: id, nouveau })
  if (error) throw echec('Changement de statut', error)
}

/** Sans les téléphones, la liste reste utilisable : l'écran le signale sur chaque carte. */
export async function contactsReservations(client: SupabaseClient = supabase()): Promise<Contacts> {
  const { data, error } = await client.rpc('contacts_reservations')
  if (error) {
    console.warn('Lecture des contacts impossible', error.code)
    return null
  }
  const lignes = (data ?? []) as { reservation_id: string; telephone: string }[]
  return Object.fromEntries(lignes.map((l) => [l.reservation_id, l.telephone]))
}

/** Lien WhatsApp : numéro international sans « + », message prérempli. */
export function lienWhatsApp(telephone: string, message: string): string {
  return `https://wa.me/${telephone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
}
