import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'

// US05 · Envoyer ses documents de vérification (RG03, RG04).
// La base décide (supabase/schema.sql, section 16) :
//   mon_dossier()        : statut de chaque dossier et pièces qui manquent ;
//   table documents      : un document par type, renvoi = remplacement ;
//   espace « documents » : privé, lisible par le propriétaire et l'admin seulement.

export const BUCKET_DOCUMENTS = 'documents'

export type TypePiece = 'permis_recto' | 'permis_verso' | 'identite' | 'rc'
export type Manque = TypePiece | 'numero_rc' | 'numero_nif'
export type Statut = 'a_completer' | 'en_attente' | 'verifie' | 'refuse'

export interface DossierRole {
  statut: Statut
  manquantes: Manque[]
  requises: TypePiece[]
}

export interface DossierLoueur extends DossierRole {
  type: 'part' | 'pro'
  rc: string | null
  nif: string | null
}

export interface Dossier {
  client: DossierRole | null
  loueur: DossierLoueur | null
  documents: { type: TypePiece; le: string }[]
}

export class ErreurDossier extends Error {
  readonly raison: 'base_absente' | 'non_connecte' | 'image' | 'erreur'
  constructor(raison: ErreurDossier['raison'], message: string = raison) {
    super(message)
    this.raison = raison
  }
}

function echec(quoi: string, e: { code?: string; message?: string; statusCode?: string }): ErreurDossier {
  const code = e.code ?? ''
  if (['PGRST202', 'PGRST205', '42883', '42P01'].includes(code) || /bucket not found/i.test(e.message ?? '')) {
    return new ErreurDossier('base_absente')
  }
  if (code === '42501' || e.statusCode === '401') return new ErreurDossier('non_connecte')
  console.warn(`${quoi} impossible`, code || e.statusCode || '')
  return new ErreurDossier('erreur')
}

/** Ordre d'affichage : chaque pièce une seule fois, même si elle sert aux deux dossiers. */
export function piecesDemandees(d: Dossier): TypePiece[] {
  const toutes = [...(d.client?.requises ?? []), ...(d.loueur?.requises ?? [])]
  return (['permis_recto', 'permis_verso', 'identite', 'rc'] as const).filter((p) => toutes.includes(p))
}

export const cheminPiece = (userId: string, type: TypePiece) => `${userId}/${type}.webp`

// Algérie : NIF à 15 chiffres. Le RC (ex. « 16/00-1234567B21 ») varie selon l'année
// et la wilaya : on demande seulement chiffres, lettres, « / » et « - », dont 5 chiffres au moins.
export const formatNif = (nif: string) => /^\d{15}$/.test(nif.replace(/\s/g, ''))
export const formatRc = (rc: string) => {
  const r = rc.trim().toUpperCase()
  return /^[0-9A-Z/ -]{6,30}$/.test(r) && (r.match(/\d/g)?.length ?? 0) >= 5
}

export async function chargerDossier(client: SupabaseClient = supabase()): Promise<Dossier> {
  const { data, error } = await client.rpc('mon_dossier')
  if (error) throw echec('Lecture du dossier', error)
  if (!data) throw new ErreurDossier('non_connecte')
  return data as Dossier
}

/** Envoie une pièce déjà réduite (1 280 px, WebP) : d'abord le fichier privé, puis sa ligne. */
export async function envoyerPiece(userId: string, type: TypePiece, image: Blob, client: SupabaseClient = supabase()): Promise<void> {
  const chemin = cheminPiece(userId, type)
  const envoi = await client.storage.from(BUCKET_DOCUMENTS).upload(chemin, image, { contentType: 'image/webp', upsert: true })
  if (envoi.error) throw echec('Envoi du fichier', { message: envoi.error.message, statusCode: (envoi.error as { statusCode?: string }).statusCode })
  const { error } = await client.from('documents').upsert({ user_id: userId, type, chemin }, { onConflict: 'user_id,type' })
  if (error) throw echec('Enregistrement du document', error)
}

export async function enregistrerAgence(userId: string, rc: string, nif: string, client: SupabaseClient = supabase()): Promise<void> {
  const { error } = await client
    .from('loueurs')
    .update({ rc: rc.trim().toUpperCase(), nif: nif.replace(/\s/g, '') })
    .eq('user_id', userId)
  if (error) throw echec('Enregistrement du RC et du NIF', error)
}
