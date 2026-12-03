// @vitest-environment node
// US12 · RG16 : voitures autour d'une position. Ces tests exécutent les vraies
// fonctions de supabase/schema.sql dans un Postgres embarqué (src/test/baseDeTest.ts).
import type { PGlite } from '@electric-sql/pglite'
import { creerBaseDeTest, sansControles } from '../test/baseDeTest.ts'

const KARIM = '00000000-0000-4000-8000-00000000000a'
const NADIR = '00000000-0000-4000-8000-00000000000c' // loueur pas encore vérifié

// Point de départ du client : 36,7 N ; 3,0 E. Avec R = 6 371 km, 1° de latitude ≈ 111,2 km.
const ICI = { lat: 36.7, lng: 3.0 }

interface Proche {
  modele: string
  distance_km: number
}

let db: PGlite

beforeAll(async () => {
  db = await creerBaseDeTest()
  // Positions posées sans le déclencheur de floutage, pour des distances exactes.
  const voiture = (n: number, modele: string, lat: number, statut = 'en_ligne', loueur = KARIM) =>
    `('00000000-0000-4000-8000-00000000c0${String(n).padStart(2, '0')}', '${loueur}', 'Renault', '${modele}', 2021,
      'citadine', 'essence', 'manuelle', 5, 16, 'Alger', ${lat}, 3.0, 4500, 0, 'loueur', false,
      '12345 121 16', '${statut}')`
  await sansControles(
    db,
    `
    insert into public.profiles (id, nom, est_loueur) values ('${KARIM}', 'Karim', true), ('${NADIR}', 'Nadir', true);
    insert into public.loueurs (user_id, type, nom_affiche, verif) values
      ('${KARIM}', 'part', 'Karim', 'verifie'),
      ('${NADIR}', 'part', 'Nadir', 'en_attente');
    insert into public.vehicules (id, loueur_id, marque, modele, annee, categorie, carburant, boite, places,
                                  wilaya, ville, lat, lng, prix_jour, caution, assurance, aeroport,
                                  immatriculation, statut) values
      ${voiture(1, 'Loin', 37.7)},
      ${voiture(2, 'Ici', 36.7)},
      ${voiture(3, 'Vingt', 36.9)},
      ${voiture(4, 'Cinq', 36.745)},
      ${voiture(5, 'EnVerification', 36.7, 'en_verification')},
      ${voiture(6, 'LoueurNonVerifie', 36.7, 'en_ligne', NADIR)};
    `,
  )
}, 60_000)

afterAll(async () => {
  await db.close()
})

async function autour(rayon: number, depuis = ICI): Promise<Proche[]> {
  const r = await db.query<Proche>(
    'select modele, distance_km::float as distance_km from public.voitures_autour($1, $2, $3)',
    [depuis.lat, depuis.lng, rayon],
  )
  return r.rows
}

describe('voitures_autour() · RG16', () => {
  it('ne garde que les voitures dans le rayon, triées par distance, avec leur distance en km', async () => {
    expect(await autour(10)).toEqual([
      { modele: 'Ici', distance_km: 0 },
      { modele: 'Cinq', distance_km: 5 },
    ])
  })

  it('élargir le rayon ajoute les voitures plus lointaines, toujours triées', async () => {
    expect(await autour(30)).toEqual([
      { modele: 'Ici', distance_km: 0 },
      { modele: 'Cinq', distance_km: 5 },
      { modele: 'Vingt', distance_km: 22.2 },
    ])
    expect((await autour(300)).map((v) => v.modele)).toEqual(['Ici', 'Cinq', 'Vingt', 'Loin'])
  })

  it('distance à vol d’oiseau (haversine) : 1° de latitude ≈ 111,2 km', async () => {
    expect((await autour(300)).at(-1)).toEqual({ modele: 'Loin', distance_km: 111.2 })
  })

  it('ne montre que les annonces en ligne d’un loueur vérifié (RG05)', async () => {
    const modeles = (await autour(300)).map((v) => v.modele)
    expect(modeles).not.toContain('EnVerification')
    expect(modeles).not.toContain('LoueurNonVerifie')
  })

  it('renvoie une liste vide quand aucune voiture n’est dans le rayon', async () => {
    expect(await autour(2, { lat: 35.0, lng: 3.0 })).toEqual([])
  })

  it('refuse un rayon hors de 2 à 300 km', async () => {
    await expect(autour(1)).rejects.toThrow(/2 et 300 km/)
    await expect(autour(301)).rejects.toThrow(/2 et 300 km/)
  })

  it('renvoie ce qu’affiche une carte, sans la position de la voiture', async () => {
    const r = await db.query<Record<string, unknown>>('select * from public.voitures_autour($1, $2, $3) limit 1', [
      ICI.lat,
      ICI.lng,
      10,
    ])
    expect(Object.keys(r.rows[0]).sort()).toEqual(
      [
        'annee', 'avis', 'badge', 'boite', 'categorie', 'distance_km', 'id', 'loueur_nom', 'loueur_type',
        'marque', 'modele', 'note', 'photo', 'places', 'prix_jour', 'ville', 'wilaya',
      ].sort(),
    )
  })
})

describe('centre_du_lieu() · ville saisie à la place de la position', () => {
  it('une wilaya : son chef-lieu', async () => {
    const attendu = await db.query<{ lat: number; lng: number }>(
      'select lat::float as lat, lng::float as lng from public.wilayas where code = 16',
    )
    const r = await db.query<{ lat: number; lng: number }>(
      `select lat::float as lat, lng::float as lng from public.centre_du_lieu('wilaya', 16)`,
    )
    expect(r.rows[0]).toEqual(attendu.rows[0])
  })

  it('une ville, un quartier ou un aéroport : ses coordonnées', async () => {
    const lieu = await db.query<{ id: number; type: string; lat: number; lng: number }>(
      'select id::int as id, type, lat::float as lat, lng::float as lng from public.lieux order by id limit 1',
    )
    const l = lieu.rows[0]
    const r = await db.query<{ lat: number; lng: number }>(
      'select lat::float as lat, lng::float as lng from public.centre_du_lieu($1, $2)',
      [l.type, l.id],
    )
    expect(r.rows[0]).toEqual({ lat: l.lat, lng: l.lng })
  })

  it('rien pour un lieu inconnu', async () => {
    const r = await db.query(`select * from public.centre_du_lieu('wilaya', 99)`)
    expect(r.rows).toEqual([])
  })
})
