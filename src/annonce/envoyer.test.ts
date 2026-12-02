import { cheminDocument, cheminPhoto, envoyerAnnonce, lignesEquipements, versLigneVehicule } from './envoyer.ts'
import { brouillonVide, type Brouillon } from './validation.ts'

const clio: Brouillon = {
  ...brouillonVide(),
  marque: 'Renault',
  modele: 'Clio',
  annee: 2021,
  carburant: 'essence',
  boite: 'manuelle',
  places: 5,
  categorie: 'citadine',
  wilaya: '16',
  ville: '  Hydra ',
  prixJour: 4500,
  caution: 30000,
  assurance: 'partenaire',
  aeroport: true,
  equipements: { siege_bebe: 300, gps: null },
  message: '  Voiture non-fumeur  ',
  immatriculation: '12345 121 16',
}

const alger = { lat: 36.7538, lng: 3.0588 }

describe('versLigneVehicule', () => {
  it('reprend les colonnes de supabase/schema.sql, sans statut', () => {
    expect(versLigneVehicule(clio, 'loueur-1', alger)).toEqual({
      loueur_id: 'loueur-1',
      marque: 'Renault',
      modele: 'Clio',
      annee: 2021,
      categorie: 'citadine',
      carburant: 'essence',
      boite: 'manuelle',
      places: 5,
      wilaya: 16,
      ville: 'Hydra',
      lat: 36.7538,
      lng: 3.0588,
      prix_jour: 4500,
      caution: 30000,
      assurance: 'partenaire',
      aeroport: true,
      message: 'Voiture non-fumeur',
      immatriculation: '12345 121 16',
    })
  })

  it("n'envoie jamais le statut : c'est la base qui pose « en_verification »", () => {
    expect(versLigneVehicule(clio, 'loueur-1', alger)).not.toHaveProperty('statut')
  })
})

describe('lignesEquipements', () => {
  it('transforme un prix vide en 0 (gratuit)', () => {
    expect(lignesEquipements(clio.equipements, 'v-1')).toEqual([
      { vehicule_id: 'v-1', code: 'siege_bebe', prix_jour: 300 },
      { vehicule_id: 'v-1', code: 'gps', prix_jour: 0 },
    ])
  })
})

describe('chemins de stockage', () => {
  it('range les photos par véhicule et les documents par loueur (règles du stockage)', () => {
    expect(cheminPhoto('v-1', 'av34')).toBe('v-1/av34.webp')
    expect(cheminDocument('loueur-1', 'v-1', 'cg')).toBe('loueur-1/vehicules/v-1/cg.webp')
  })
})

// Fausse base Supabase : enregistre les appels pour vérifier l'envoi sans vraie base.
function fausseBase(options: { utilisateur?: string | null; echecTable?: string; codeErreur?: string } = {}) {
  const appels: { action: string; cible: string; donnees?: unknown }[] = []
  const reponse = (cible: string) =>
    options.echecTable === cible ? { error: { code: options.codeErreur ?? 'XX000', message: 'échec' } } : { error: null }
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: options.utilisateur === null ? null : { id: options.utilisateur ?? 'loueur-1' } },
        error: null,
      }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: (_colonne: string, code: number) => ({
          single: async () => {
            appels.push({ action: 'select', cible: table, donnees: code })
            const r = reponse(table)
            return r.error ? { data: null, ...r } : { data: { lat: '36.753800', lng: '3.058800' }, error: null }
          },
        }),
      }),
      insert: (donnees: unknown) => {
        appels.push({ action: 'insert', cible: table, donnees })
        const r = reponse(table)
        return Object.assign(Promise.resolve(r), {
          select: () => ({ single: async () => (r.error ? { data: null, ...r } : { data: { id: 'v-1' }, error: null }) }),
        })
      },
      delete: () => ({
        eq: async (_colonne: string, id: string) => {
          appels.push({ action: 'delete', cible: table, donnees: id })
          return { error: null }
        },
      }),
    }),
    storage: {
      from: (bucket: string) => ({
        upload: async (chemin: string) => {
          appels.push({ action: 'upload', cible: bucket, donnees: chemin })
          return reponse(bucket)
        },
        remove: async (chemins: string[]) => {
          appels.push({ action: 'remove', cible: bucket, donnees: chemins })
          return { error: null }
        },
      }),
    },
  }
  return { client: client as unknown as Parameters<typeof envoyerAnnonce>[1], appels }
}

const fichier = new Blob(['x'])
const annonceComplete = {
  brouillon: clio,
  photos: { av34: fichier, ar34: fichier, cote: fichier, int_av: fichier, int_ar: fichier },
  documents: { cg: fichier, ct: fichier, plaque: fichier },
}

describe('envoyerAnnonce', () => {
  it('crée le véhicule, envoie les 8 fichiers puis les lignes liées', async () => {
    const { client, appels } = fausseBase()
    await expect(envoyerAnnonce(annonceComplete, client)).resolves.toBe('v-1')
    expect(appels.filter((a) => a.action === 'upload' && a.cible === 'photos-vehicules')).toHaveLength(5)
    expect(appels.filter((a) => a.action === 'upload' && a.cible === 'documents')).toHaveLength(3)
    expect(appels.filter((a) => a.action === 'insert').map((a) => a.cible)).toEqual([
      'vehicules', 'vehicule_photos', 'vehicule_documents', 'vehicule_equipements',
    ])
  })

  it('place la voiture sur la position de sa wilaya, en nombres', async () => {
    const { client, appels } = fausseBase()
    await envoyerAnnonce(annonceComplete, client)
    expect(appels[0]).toEqual({ action: 'select', cible: 'wilayas', donnees: 16 })
    expect(appels.find((a) => a.cible === 'vehicules')?.donnees).toMatchObject({ wilaya: 16, lat: 36.7538, lng: 3.0588 })
  })

  it("range les photos sous l'identifiant du véhicule", async () => {
    const { client, appels } = fausseBase()
    await envoyerAnnonce(annonceComplete, client)
    expect(appels.find((a) => a.action === 'upload' && a.cible === 'photos-vehicules')?.donnees).toBe('v-1/av34.webp')
  })

  it("s'arrête sans rien créer si la wilaya est introuvable", async () => {
    const { client, appels } = fausseBase({ echecTable: 'wilayas' })
    await expect(envoyerAnnonce(annonceComplete, client)).rejects.toMatchObject({ raison: 'echec' })
    expect(appels.filter((a) => a.action !== 'select')).toEqual([])
  })

  it('refuse sans loueur connecté, sans rien écrire', async () => {
    const { client, appels } = fausseBase({ utilisateur: null })
    await expect(envoyerAnnonce(annonceComplete, client)).rejects.toMatchObject({ raison: 'non_connecte' })
    expect(appels).toEqual([])
  })

  it('reconnaît une base pas encore créée (US02)', async () => {
    const { client } = fausseBase({ echecTable: 'vehicules', codeErreur: 'PGRST205' })
    await expect(envoyerAnnonce(annonceComplete, client)).rejects.toMatchObject({ raison: 'base_absente' })
  })

  it("retire l'annonce et les fichiers déjà envoyés si une étape échoue", async () => {
    const { client, appels } = fausseBase({ echecTable: 'vehicule_documents' })
    await expect(envoyerAnnonce(annonceComplete, client)).rejects.toMatchObject({ raison: 'echec' })
    expect(appels).toContainEqual({ action: 'delete', cible: 'vehicules', donnees: 'v-1' })
    expect(appels.filter((a) => a.action === 'remove').map((a) => a.cible)).toEqual(['photos-vehicules', 'documents'])
  })
})
