// Contrôles du formulaire « Publier une annonce » (US07).
// Ils guident le loueur ; la base (US02) refait les mêmes contrôles et fait autorité.

export const PHOTOS_OBLIGATOIRES = ['av34', 'ar34', 'cote', 'int_av', 'int_ar'] as const // RG05
export const PHOTOS = [...PHOTOS_OBLIGATOIRES, 'compteur'] as const // compteur facultatif
export const DOCUMENTS_OBLIGATOIRES = ['cg', 'ct', 'plaque'] as const // RG05

export type EmplacementPhoto = (typeof PHOTOS)[number]
export type TypeDocument = (typeof DOCUMENTS_OBLIGATOIRES)[number]

// RG07 (valeurs « proposition », à confirmer par le formateur).
export const PRIX_JOUR_MIN = 1000
export const PRIX_JOUR_MAX = 50000

export type Brouillon = {
  marque: string
  modele: string
  annee: number | null
  carburant: string
  boite: string
  places: number | null
  categorie: string
  wilaya: string // code wilaya sur 2 chiffres, ex. « 16 »
  ville: string
  prixJour: number | null
  caution: number | null
  assurance: '' | 'loueur' | 'partenaire'
  aeroport: boolean
  equipements: Record<string, number | null> // code → prix par jour (0 ou vide = gratuit)
  message: string
  immatriculation: string
}

export function brouillonVide(): Brouillon {
  return {
    marque: '',
    modele: '',
    annee: null,
    carburant: '',
    boite: '',
    places: null,
    categorie: '',
    wilaya: '',
    ville: '',
    prixJour: null,
    caution: null,
    assurance: '',
    aeroport: false,
    equipements: {},
    message: '',
    immatriculation: '',
  }
}

export function piecesManquantes(
  photos: Partial<Record<EmplacementPhoto, Blob>>,
  documents: Partial<Record<TypeDocument, Blob>>,
): { photos: EmplacementPhoto[]; documents: TypeDocument[] } {
  return {
    photos: PHOTOS_OBLIGATOIRES.filter((e) => !photos[e]),
    documents: DOCUMENTS_OBLIGATOIRES.filter((t) => !documents[t]),
  }
}

export type ControlePrix = 'ok' | 'manquant' | 'entier' | 'trop_bas' | 'trop_haut'

export function controlerPrix(prix: number | null): ControlePrix {
  if (prix === null || Number.isNaN(prix)) return 'manquant'
  if (!Number.isInteger(prix)) return 'entier'
  if (prix < PRIX_JOUR_MIN) return 'trop_bas'
  if (prix > PRIX_JOUR_MAX) return 'trop_haut'
  return 'ok'
}

export type EtapeChamps = 'voiture' | 'lieu' | 'prix'
export type Champ = keyof Brouillon

const ANNEE_MIN = 1980

export function champsManquants(etape: EtapeChamps, b: Brouillon): Champ[] {
  const manquants: Champ[] = []
  const vide = (champ: Champ, condition: boolean) => {
    if (condition) manquants.push(champ)
  }
  const anneeMax = new Date().getFullYear() + 1

  if (etape === 'voiture') {
    vide('marque', b.marque === '')
    vide('modele', b.modele === '')
    vide('annee', b.annee === null || !Number.isInteger(b.annee) || b.annee < ANNEE_MIN || b.annee > anneeMax)
    vide('carburant', b.carburant === '')
    vide('boite', b.boite === '')
    vide('places', b.places === null || !Number.isInteger(b.places) || b.places < 2 || b.places > 9)
    vide('categorie', b.categorie === '')
  } else if (etape === 'lieu') {
    vide('wilaya', b.wilaya === '')
    vide('ville', b.ville.trim() === '')
  } else {
    vide('prixJour', controlerPrix(b.prixJour) !== 'ok')
    vide('caution', b.caution === null || !Number.isInteger(b.caution) || b.caution < 0)
    vide('assurance', b.assurance === '')
  }
  return manquants
}
