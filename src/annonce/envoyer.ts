import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import type { Brouillon, EmplacementPhoto, TypeDocument } from './validation.ts'

// Noms des tables, colonnes et espaces de stockage : ceux de supabase/schema.sql (US02, YAL-12).
const BUCKET_PHOTOS = 'photos-vehicules' // lecture publique
const BUCKET_DOCUMENTS = 'documents' // privé (RG04)

export type AnnonceAEnvoyer = {
  brouillon: Brouillon
  photos: Partial<Record<EmplacementPhoto, Blob>>
  documents: Partial<Record<TypeDocument, Blob>>
}

export type RaisonEchec = 'non_connecte' | 'base_absente' | 'echec'

export class ErreurEnvoi extends Error {
  readonly raison: RaisonEchec
  constructor(raison: RaisonEchec, message: string) {
    super(message)
    this.raison = raison
  }
}

export type Position = { lat: number; lng: number }

// Le statut n'est jamais envoyé : la base pose « en_verification » à la création (RG05).
// La position est celle de la wilaya ; la base la floute à ± 500 m (RG16).
export function versLigneVehicule(b: Brouillon, loueurId: string, position: Position) {
  return {
    loueur_id: loueurId,
    marque: b.marque,
    modele: b.modele,
    annee: b.annee,
    categorie: b.categorie,
    carburant: b.carburant,
    boite: b.boite,
    places: b.places,
    wilaya: Number(b.wilaya),
    ville: b.ville.trim(),
    lat: position.lat,
    lng: position.lng,
    prix_jour: b.prixJour,
    caution: b.caution,
    assurance: b.assurance,
    aeroport: b.aeroport,
    message: b.message.trim(),
    immatriculation: b.immatriculation,
  }
}

export function lignesEquipements(equipements: Brouillon['equipements'], vehiculeId: string) {
  return Object.entries(equipements).map(([code, prix]) => ({ vehicule_id: vehiculeId, code, prix_jour: prix ?? 0 }))
}

// Le premier dossier désigne le propriétaire : le véhicule pour les photos, le loueur pour les documents.
export const cheminPhoto = (vehiculeId: string, emplacement: EmplacementPhoto) => `${vehiculeId}/${emplacement}.webp`

export const cheminDocument = (loueurId: string, vehiculeId: string, type: TypeDocument) =>
  `${loueurId}/vehicules/${vehiculeId}/${type}.webp`

type ErreurSupabase = { code?: string; message?: string }

// Table ou espace de stockage absent : la base (US02) n'est pas encore en place.
export function estBaseAbsente(erreur: ErreurSupabase | null): boolean {
  if (!erreur) return false
  return erreur.code === 'PGRST205' || erreur.code === '42P01' || /bucket not found/i.test(erreur.message ?? '')
}

function echec(etape: string, erreur: ErreurSupabase): ErreurEnvoi {
  if (estBaseAbsente(erreur)) return new ErreurEnvoi('base_absente', `Base absente (${etape})`)
  return new ErreurEnvoi('echec', `Échec à l'étape ${etape} : ${erreur.code ?? erreur.message ?? 'inconnu'}`)
}

/** Envoie l'annonce ; renvoie l'identifiant du véhicule créé (statut « en_verification »). */
export async function envoyerAnnonce(annonce: AnnonceAEnvoyer, client: SupabaseClient = supabase()): Promise<string> {
  const { data: session, error: erreurSession } = await client.auth.getUser()
  if (erreurSession || !session.user) throw new ErreurEnvoi('non_connecte', 'Aucun loueur connecté')
  const loueurId = session.user.id

  const { data: wilaya, error: erreurWilaya } = await client
    .from('wilayas')
    .select('lat, lng')
    .eq('code', Number(annonce.brouillon.wilaya))
    .single()
  if (erreurWilaya || !wilaya) throw echec('wilayas', erreurWilaya ?? {})
  const position = { lat: Number(wilaya.lat), lng: Number(wilaya.lng) }

  const { data: vehicule, error: erreurVehicule } = await client
    .from('vehicules')
    .insert(versLigneVehicule(annonce.brouillon, loueurId, position))
    .select('id')
    .single()
  if (erreurVehicule || !vehicule) throw echec('vehicules', erreurVehicule ?? {})
  const vehiculeId = String(vehicule.id)

  const fichiersEnvoyes: { bucket: string; chemin: string }[] = []
  try {
    const photos = Object.entries(annonce.photos) as [EmplacementPhoto, Blob][]
    for (const [emplacement, blob] of photos) {
      const chemin = cheminPhoto(vehiculeId, emplacement)
      const { error } = await client.storage.from(BUCKET_PHOTOS).upload(chemin, blob, { contentType: 'image/webp', upsert: true })
      if (error) throw echec('photos', error)
      fichiersEnvoyes.push({ bucket: BUCKET_PHOTOS, chemin })
    }

    const documents = Object.entries(annonce.documents) as [TypeDocument, Blob][]
    for (const [type, blob] of documents) {
      const chemin = cheminDocument(loueurId, vehiculeId, type)
      const { error } = await client.storage.from(BUCKET_DOCUMENTS).upload(chemin, blob, { contentType: 'image/webp', upsert: true })
      if (error) throw echec('documents', error)
      fichiersEnvoyes.push({ bucket: BUCKET_DOCUMENTS, chemin })
    }

    const { error: erreurPhotos } = await client.from('vehicule_photos').insert(
      photos.map(([emplacement]) => ({ vehicule_id: vehiculeId, emplacement, chemin: cheminPhoto(vehiculeId, emplacement) })),
    )
    if (erreurPhotos) throw echec('vehicule_photos', erreurPhotos)

    const { error: erreurDocuments } = await client.from('vehicule_documents').insert(
      documents.map(([type]) => ({ vehicule_id: vehiculeId, type, chemin: cheminDocument(loueurId, vehiculeId, type) })),
    )
    if (erreurDocuments) throw echec('vehicule_documents', erreurDocuments)

    const equipements = lignesEquipements(annonce.brouillon.equipements, vehiculeId)
    if (equipements.length > 0) {
      const { error } = await client.from('vehicule_equipements').insert(equipements)
      if (error) throw echec('vehicule_equipements', error)
    }
  } catch (erreur) {
    await annulerEnvoi(client, vehiculeId, fichiersEnvoyes)
    throw erreur
  }

  return vehiculeId
}

// Une annonce à moitié envoyée ne doit pas rester en base : on retire ce qui a été créé.
async function annulerEnvoi(client: SupabaseClient, vehiculeId: string, fichiers: { bucket: string; chemin: string }[]) {
  for (const bucket of [BUCKET_PHOTOS, BUCKET_DOCUMENTS]) {
    const chemins = fichiers.filter((f) => f.bucket === bucket).map((f) => f.chemin)
    if (chemins.length === 0) continue
    const { error } = await client.storage.from(bucket).remove(chemins)
    if (error) console.warn('Nettoyage des fichiers impossible', bucket, error.message)
  }
  const { error } = await client.from('vehicules').delete().eq('id', vehiculeId)
  if (error) console.warn("Nettoyage de l'annonce incomplète impossible", error.code)
}

export const BUCKETS = { photos: BUCKET_PHOTOS, documents: BUCKET_DOCUMENTS } as const
