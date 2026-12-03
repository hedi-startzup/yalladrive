import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import { textes } from '../textes.ts'

// US09 · Rechercher une voiture par lieu et par dates.
// Tout se décide dans la base (supabase/schema.sql, section 10) :
//   suggerer_lieux()      : suggestions RG15 avec le nombre de voitures en ligne ;
//   rechercher_voitures() : annonces en ligne d'un loueur vérifié, disponibles (RG09).
// L'interface affiche ; elle ne filtre pas et ne calcule aucun montant.

export type TypeLieu = 'wilaya' | 'ville' | 'quartier' | 'aeroport'

export interface Lieu {
  type: TypeLieu
  id: number
  nom_fr: string
  nom_ar: string
  wilaya_code: number
  wilaya_nom: string
  voitures: number
}

export interface Voiture {
  id: string
  marque: string
  modele: string
  annee: number
  categorie: string
  boite: string
  places: number
  ville: string
  wilaya: number
  prix_jour: number
  photo: string | null
  loueur_nom: string
  loueur_type: 'part' | 'pro'
  note: number | null
  avis: number
  jours: number
  badge: string | null // market() (US08) : null tant qu'elle n'est pas branchée
  total: number | null // quote() (US13) : null tant qu'elle n'est pas branchée
  // US10 : absents tant que la base n'a pas la nouvelle rechercher_voitures().
  categorie_nom?: string
  aeroport?: boolean
  especes?: boolean
  distance_km?: number | null // depuis le lieu cherché
}

export type RaisonEchec = 'base_absente' | 'erreur'

export class ErreurRecherche extends Error {
  readonly raison: RaisonEchec
  constructor(raison: RaisonEchec) {
    super(raison)
    this.raison = raison
  }
}

export interface ErreurSupabase {
  code?: string
  message?: string
}

// Fonction ou table pas encore créée dans Supabase (schema.sql pas encore exécuté).
function estBaseAbsente(e: ErreurSupabase): boolean {
  return ['PGRST202', 'PGRST205', '42883', '42P01'].includes(e.code ?? '')
}

export function echec(quoi: string, e: ErreurSupabase): ErreurRecherche {
  const raison: RaisonEchec = estBaseAbsente(e) ? 'base_absente' : 'erreur'
  // Le code seulement : jamais la saisie ni les données (pas de donnée personnelle).
  if (raison === 'erreur') console.warn(`${quoi} impossible`, e.code)
  return new ErreurRecherche(raison)
}

export async function suggererLieux(saisie: string, client: SupabaseClient = supabase()): Promise<Lieu[]> {
  const { data, error } = await client.rpc('suggerer_lieux', { saisie })
  if (error) throw echec('Suggestion de lieux', error)
  return (data ?? []) as Lieu[]
}

export async function rechercherVoitures(
  lieu: Pick<Lieu, 'type' | 'id'>,
  depart: string,
  retour: string,
  client: SupabaseClient = supabase(),
): Promise<Voiture[]> {
  const { data, error } = await client.rpc('rechercher_voitures', {
    p_type: lieu.type,
    p_id: lieu.id,
    p_depart: depart,
    p_retour: retour,
  })
  if (error) throw echec('Recherche de voitures', error)
  return (data ?? []) as Voiture[]
}

/** Date du jour au format AAAA-MM-JJ, à l'heure locale. */
export function aujourdHui(maintenant: Date = new Date()): string {
  const deux = (n: number) => String(n).padStart(2, '0')
  return `${maintenant.getFullYear()}-${deux(maintenant.getMonth() + 1)}-${deux(maintenant.getDate())}`
}

export type ErreurDates = keyof typeof textes.recherche.erreurs

/**
 * RG09, contrôlée ici pour répondre tout de suite ; la base refait le contrôle.
 * Les dates sont au format AAAA-MM-JJ, donc comparables comme du texte.
 */
export function verifierDates(depart: string, retour: string, jour: string = aujourdHui()): ErreurDates | null {
  if (!depart || !retour) return 'dates'
  if (depart < jour) return 'departPasse'
  if (retour <= depart) return 'retourAvantDepart'
  return null
}

/** « Hydra (Alger) », « Alger (16) », « Aéroport d'Alger (Alger) ». */
export function libelleLieu(lieu: Lieu): string {
  if (lieu.type === 'wilaya') return `${lieu.nom_fr} (${String(lieu.wilaya_code).padStart(2, '0')})`
  return `${lieu.nom_fr} (${lieu.wilaya_nom})`
}

export function nombreVoitures(n: number): string {
  const v = textes.recherche.voitures
  if (n === 0) return v.zero
  if (n === 1) return v.une
  return v.plusieurs.replace('{n}', String(n))
}

/** Badge de market() : codes connus traduits, autre texte affiché tel quel. */
export function libelleBadge(badge: string | null): string | null {
  if (!badge) return null
  const badges: Record<string, string> = textes.recherche.badges
  return badges[badge] ?? badge
}

/** RG14 : moyenne au dixième et nombre d'avis, ou « Nouveau ». */
export function libelleNote(note: number | null, avis: number): string {
  const r = textes.recherche
  if (note === null || avis === 0) return r.nouveau
  const nb = avis === 1 ? r.avis.un : r.avis.plusieurs.replace('{n}', String(avis))
  return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(note)} ★ · ${nb}`
}

export const BUCKET_PHOTOS = 'photos-vehicules'

/**
 * Adresse d'une photo de voiture. Un chemin qui commence par « / » est une
 * photo d'illustration servie par l'application (public/demo, données de test
 * d'US03) ; sinon c'est un fichier de l'espace photos-vehicules.
 */
export function urlPhoto(chemin: string, client?: SupabaseClient): string {
  if (chemin.startsWith('/')) return chemin
  return (client ?? supabase()).storage.from(BUCKET_PHOTOS).getPublicUrl(chemin).data.publicUrl
}

// US19 : la dernière recherche est gardée le temps de l'onglet, pour revenir
// aux résultats depuis une fiche sans tout ressaisir. Rien de personnel : un
// lieu public et deux dates. Si le navigateur refuse le stockage, on s'en passe.
const CLE_RECHERCHE = 'yalladrive.derniere-recherche'

export interface DerniereRecherche {
  lieu: Lieu
  depart: string
  retour: string
}

export function memoriserRecherche(r: DerniereRecherche): void {
  try {
    sessionStorage.setItem(CLE_RECHERCHE, JSON.stringify(r))
  } catch {
    // Stockage indisponible (navigation privée…) : le retour aux résultats repartira de zéro.
    return
  }
}

export function derniereRecherche(jour: string = aujourdHui()): DerniereRecherche | null {
  try {
    const brut = sessionStorage.getItem(CLE_RECHERCHE)
    if (!brut) return null
    const r = JSON.parse(brut) as Partial<DerniereRecherche>
    if (!r.lieu || typeof r.lieu.id !== 'number' || !r.depart || !r.retour) return null
    // Des dates passées entre-temps ne sont pas relancées (RG09).
    return verifierDates(r.depart, r.retour, jour) ? null : (r as DerniereRecherche)
  } catch {
    // Stockage illisible ou indisponible : pas de recherche à reprendre.
    return null
  }
}

