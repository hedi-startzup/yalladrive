import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import type { Dates } from '../fiche/fiche.ts'

// US14 · Demander une réservation.
// La base décide de tout (supabase/schema.sql) :
//   quote()                 : les montants du récapitulatif (RG10, US13) ;
//   voiture_disponible()    : les dates libres (RG09) ;
//   INSERT reservations     : preparer_reservation() vérifie le dossier (RG12),
//                             la remise, les équipements, le paiement (RG11) ;
//   mes_reservations()      : la liste du client.
// L'interface n'envoie que les choix du client ; elle ne calcule aucun montant.

export type Remise = 'loueur' | 'aeroport'
export type ModePaiement = 'carte' | 'especes'
export type Verification = 'en_attente' | 'verifie' | 'refuse'
export type Statut = 'en_attente' | 'acceptee' | 'refusee' | 'en_cours' | 'terminee'

/** Montants de quote() (RG10), en dinars entiers. */
export interface Devis {
  jours: number
  base: number
  equipements: number
  aeroport: number
  location: number
  commission: number
  prime: number
  frais: number
  total: number
  acompte: number
  net: number
}

export interface Choix extends Dates {
  remise: Remise
  equipements: string[]
  mode_paiement: ModePaiement
}

export interface MaReservation {
  id: string
  vehicule_id: string
  marque: string
  modele: string
  annee: number
  photo: string | null
  ville: string
  wilaya_nom: string | null
  loueur_nom: string
  depart: string
  retour: string
  jours: number
  remise: Remise
  equipements: string[]
  mode_paiement: ModePaiement
  statut: Statut
  total: number | null
  acompte: number | null
  created_at: string
  paiement: StatutPaiement | null // US16 : null tant que l'acompte par carte n'est pas payé
  net: number | null // reste payé au loueur à la remise des clés (quote())
  accepte_especes: boolean | null // RG11 : le loueur accepte-t-il les espèces ?
}

/** RG11 : paiement simulé de l'acompte (table paiements). */
export type StatutPaiement = 'reussi' | 'rembourse'

/** base_absente : fonction pas encore dans Supabase ; refus : la base a dit non (message à afficher). */
export class ErreurReservation extends Error {
  readonly raison: 'base_absente' | 'refus' | 'deja_reservee' | 'erreur'
  constructor(raison: ErreurReservation['raison'], message: string = raison) {
    super(message)
    this.raison = raison
  }
}

interface ErreurSupabase {
  code?: string
  message?: string
}

export function echec(quoi: string, e: ErreurSupabase): ErreurReservation {
  const code = e.code ?? ''
  if (['PGRST202', 'PGRST205', '42883', '42P01'].includes(code)) return new ErreurReservation('base_absente')
  if (code === '23P01') return new ErreurReservation('deja_reservee')
  // Messages écrits par la base, en français, sans donnée personnelle (RG09, RG11, RG12).
  if ((code === '23514' || code === '42501') && e.message) return new ErreurReservation('refus', e.message)
  console.warn(`${quoi} impossible`, code)
  return new ErreurReservation('erreur')
}

export function lienReservation(id: string, dates: Dates): string {
  return `#reserver/${id}?${new URLSearchParams({ depart: dates.depart, retour: dates.retour })}`
}

export function lireAncreReservation(ancre: string): { id: string; dates: Dates | null } | null {
  const m = /^#reserver\/([0-9a-f-]{36})(?:\?(.*))?$/i.exec(ancre)
  if (!m) return null
  const p = new URLSearchParams(m[2] ?? '')
  const depart = p.get('depart') ?? ''
  const retour = p.get('retour') ?? ''
  const ok = /^\d{4}-\d{2}-\d{2}$/
  return { id: m[1], dates: ok.test(depart) && ok.test(retour) ? { depart, retour } : null }
}

/** Dossier client du compte connecté (RG12), ou null si le compte n'est pas client. */
export async function verificationClient(userId: string, client: SupabaseClient = supabase()): Promise<Verification | null> {
  const { data, error } = await client.from('clients').select('verif').eq('user_id', userId).maybeSingle()
  if (error) throw echec('Lecture du dossier client', error)
  return (data?.verif as Verification | undefined) ?? null
}

export async function chargerDevis(vehiculeId: string, choix: Omit<Choix, 'mode_paiement'>, client: SupabaseClient = supabase()): Promise<Devis | null> {
  const { data, error } = await client.rpc('quote', {
    p_vehicule_id: vehiculeId,
    p_depart: choix.depart,
    p_retour: choix.retour,
    p_remise: choix.remise,
    p_equipements: choix.equipements,
  })
  if (error) throw echec('Calcul du prix', error)
  const ligne = Array.isArray(data) ? data[0] : data
  return (ligne ?? null) as Devis | null
}

export async function estDisponible(vehiculeId: string, dates: Dates, client: SupabaseClient = supabase()): Promise<boolean> {
  const { data, error } = await client.rpc('voiture_disponible', {
    p_vehicule_id: vehiculeId,
    p_depart: dates.depart,
    p_retour: dates.retour,
  })
  if (error) throw echec('Vérification des dates', error)
  return data === true
}

export async function envoyerDemande(vehiculeId: string, choix: Choix, client: SupabaseClient = supabase()): Promise<string> {
  const { data, error } = await client
    .from('reservations')
    .insert({
      vehicule_id: vehiculeId,
      depart: choix.depart,
      retour: choix.retour,
      remise: choix.remise,
      equipements: choix.equipements,
      mode_paiement: choix.mode_paiement,
    })
    .select('id')
    .single()
  if (error) throw echec('Envoi de la demande', error)
  return (data as { id: string }).id
}

export async function mesReservations(client: SupabaseClient = supabase()): Promise<MaReservation[]> {
  const { data, error } = await client.rpc('mes_reservations')
  if (error) throw echec('Lecture des réservations', error)
  return (data ?? []) as MaReservation[]
}

// US16 · Paiement simulé de l'acompte (supabase/schema.sql, section 17).
// Aucun argent n'est débité et aucune donnée de carte n'est demandée.

export function lienPaiement(reservationId: string): string {
  return `#paiement/${reservationId}`
}

export function lireAncrePaiement(ancre: string): string | null {
  const m = /^#paiement\/([0-9a-f-]{36})$/i.exec(ancre)
  return m ? m[1] : null
}

/** Une réservation du client connecté, ou null si elle n'est pas à lui. */
export async function maReservation(id: string, client: SupabaseClient = supabase()): Promise<MaReservation | null> {
  return (await mesReservations(client)).find((r) => r.id === id) ?? null
}

/** Enregistre un paiement réussi (simulation) ; la base refuse un second paiement. */
export async function payerAcompte(reservationId: string, client: SupabaseClient = supabase()): Promise<void> {
  const { error } = await client.rpc('payer_acompte', { p_reservation_id: reservationId })
  if (error) throw echec('Paiement de l’acompte', error)
}

/** RG11 : tant que l'acompte n'est pas payé, tout payer en espèces au loueur (si le loueur les accepte). */
export async function payerEnEspeces(reservationId: string, client: SupabaseClient = supabase()): Promise<void> {
  const { error } = await client.rpc('payer_en_especes', { p_reservation_id: reservationId })
  if (error) throw echec('Paiement en espèces', error)
}
