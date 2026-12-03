import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'

// US06 · Valider les comptes et les annonces dans le back-office.
// La base décide de tout (supabase/schema.sql) :
//   back_office() : dossiers en attente et annonces en vérification (admin seulement) ;
//   valider()     : change le statut (RG03, RG05) et l'inscrit dans journal_admin.
// Les documents sont privés (RG04) : on les ouvre par une adresse signée de
// courte durée, que le stockage ne donne qu'au propriétaire et à l'admin.

export const BUCKET_DOCUMENTS = 'documents'
const DUREE_ADRESSE = 600 // secondes

export interface Document {
  type: string
  chemin: string
}

export interface DossierClient {
  id: string
  nom: string
  diaspora: boolean
  wilaya_nom: string | null
  depuis: string
  documents: Document[]
}

export interface DossierLoueur {
  id: string
  nom: string
  nom_affiche: string
  type: 'part' | 'pro'
  rc: string | null
  nif: string | null
  wilaya_nom: string | null
  depuis: string
  documents: Document[]
}

export interface AnnonceAVerifier {
  id: string
  marque: string
  modele: string
  annee: number
  categorie: string
  ville: string
  wilaya_nom: string | null
  prix_jour: number
  caution: number
  assurance: 'loueur' | 'partenaire'
  immatriculation: string
  message: string | null
  loueur_nom: string
  loueur_verif: 'en_attente' | 'verifie' | 'refuse'
  depuis: string
  photos: { emplacement: string; chemin: string }[]
  documents: Document[]
}

export interface Decision {
  id: number
  admin_nom: string
  objet: Objet
  decision: 'valide' | 'refuse'
  cible: string | null
  le: string
}

export interface BackOffice {
  clients: DossierClient[]
  loueurs: DossierLoueur[]
  annonces: AnnonceAVerifier[]
  journal: Decision[]
}

export type Objet = 'client' | 'loueur' | 'vehicule'

export class ErreurBackOffice extends Error {
  readonly raison: 'base_absente' | 'interdit' | 'refus' | 'erreur'
  constructor(raison: ErreurBackOffice['raison'], message: string = raison) {
    super(message)
    this.raison = raison
  }
}

function echec(quoi: string, e: { code?: string; message?: string }): ErreurBackOffice {
  const code = e.code ?? ''
  if (['PGRST202', 'PGRST205', '42883', '42P01'].includes(code)) return new ErreurBackOffice('base_absente')
  if (code === '42501') return new ErreurBackOffice('interdit')
  // Message écrit par la base, sans donnée personnelle (ex. RG05 : annonce incomplète).
  if (code === '23514' && e.message) return new ErreurBackOffice('refus', e.message)
  console.warn(`${quoi} impossible`, code)
  return new ErreurBackOffice('erreur')
}

export async function chargerBackOffice(client: SupabaseClient = supabase()): Promise<BackOffice> {
  const { data, error } = await client.rpc('back_office')
  if (error) throw echec('Lecture du back-office', error)
  return data as BackOffice
}

export async function decider(objet: Objet, id: string, decision: 'valide' | 'refuse', client: SupabaseClient = supabase()): Promise<void> {
  const { error } = await client.rpc('valider', { objet, id, decision })
  if (error) throw echec('Décision', error)
}

export async function estAdmin(client: SupabaseClient = supabase()): Promise<boolean> {
  const { data, error } = await client.rpc('est_admin')
  if (error) throw echec('Lecture du rôle', error)
  return data === true
}

/** Adresses signées des documents privés (RG04), par chemin. Un document illisible n'a pas d'adresse. */
export async function adressesDocuments(chemins: string[], client: SupabaseClient = supabase()): Promise<Record<string, string>> {
  if (chemins.length === 0) return {}
  const { data, error } = await client.storage.from(BUCKET_DOCUMENTS).createSignedUrls(chemins, DUREE_ADRESSE)
  if (error) throw echec('Ouverture des documents', { code: error.name })
  const adresses: Record<string, string> = {}
  for (const d of data ?? []) if (d.path && d.signedUrl) adresses[d.path] = d.signedUrl
  return adresses
}
