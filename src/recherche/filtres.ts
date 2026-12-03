import type { Voiture } from './recherche.ts'

// US10 · Filtrer et trier les résultats.
// La base choisit les voitures visibles (US09) et calcule le badge et la distance.
// Ici, on affine seulement la liste déjà reçue : aucun droit, aucun montant.

export type Tri = 'prix' | 'note' | 'proche'

export interface Filtres {
  loueur: 'part' | 'pro' | null
  aeroport: boolean
  especes: boolean
  boite: string | null
  categories: string[] // plusieurs choix possibles : l'une OU l'autre
  bonnesAffaires: boolean
}

export const AUCUN_FILTRE: Filtres = {
  loueur: null,
  aeroport: false,
  especes: false,
  boite: null,
  categories: [],
  bonnesAffaires: false,
}

export function nombreFiltres(f: Filtres): number {
  return [f.loueur, f.aeroport, f.especes, f.boite, f.bonnesAffaires].filter(Boolean).length + f.categories.length
}

/** Les filtres se combinent : une voiture doit tous les respecter. */
export function filtrer(voitures: Voiture[], f: Filtres): Voiture[] {
  return voitures.filter(
    (v) =>
      (f.loueur === null || v.loueur_type === f.loueur) &&
      (!f.aeroport || v.aeroport === true) &&
      (!f.especes || v.especes === true) &&
      (f.boite === null || v.boite === f.boite) &&
      (f.categories.length === 0 || f.categories.includes(v.categorie)) &&
      (!f.bonnesAffaires || v.badge === 'bonne_affaire'),
  )
}

// Une voiture sans avis (RG14 : « Nouveau ») passe après celles qui ont une note.
const noteDe = (v: Voiture) => (v.note === null || v.avis === 0 ? -1 : v.note)
const parPrix = (a: Voiture, b: Voiture) => a.prix_jour - b.prix_jour

function parDistance(a: Voiture, b: Voiture): number {
  const da = a.distance_km ?? null
  const db = b.distance_km ?? null
  if (da === null && db === null) return 0
  if (da === null) return 1
  if (db === null) return -1
  return da - db
}

const comparateurs: Record<Tri, (a: Voiture, b: Voiture) => number> = {
  prix: parPrix,
  note: (a, b) => noteDe(b) - noteDe(a) || b.avis - a.avis || parPrix(a, b),
  proche: (a, b) => parDistance(a, b) || parPrix(a, b),
}

/** Renvoie une nouvelle liste ; à égalité, la moins chère d'abord. */
export function trier(voitures: Voiture[], tri: Tri): Voiture[] {
  return [...voitures].sort(comparateurs[tri])
}

/** Ce que la base a fourni : on ne propose pas un filtre qui n'a aucune donnée. */
export function donneesFournies(voitures: Voiture[]) {
  return {
    aeroport: voitures.some((v) => typeof v.aeroport === 'boolean'),
    especes: voitures.some((v) => typeof v.especes === 'boolean'),
    distance: voitures.some((v) => typeof v.distance_km === 'number'),
    badge: voitures.some((v) => v.badge !== null),
  }
}

/** Catégories présentes dans les résultats, avec le nom donné par la base. */
export function categoriesPresentes(voitures: Voiture[]): { code: string; nom: string }[] {
  const noms = new Map(
    voitures.map((v) => [v.categorie, v.categorie_nom ?? v.categorie.charAt(0).toUpperCase() + v.categorie.slice(1)]),
  )
  return [...noms].map(([code, nom]) => ({ code, nom })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
}
