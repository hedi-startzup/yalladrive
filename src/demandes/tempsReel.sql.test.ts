// @vitest-environment node
// US17 : tables diffusées en temps réel, et qui a le droit de recevoir un paiement.
import type { PGlite } from '@electric-sql/pglite'
import { connecter, creerBaseDeTest, sansControles } from '../test/baseDeTest.ts'
import schema from '../../supabase/schema.sql?raw'

const KARIM = '00000000-0000-4000-8000-00000000000a'
const AMINE = '00000000-0000-4000-8000-00000000000b'
const LINA = '00000000-0000-4000-8000-00000000000c'
const CLIO = '00000000-0000-4000-8000-000000000c11'
const DEMANDE = '00000000-0000-4000-8000-000000000e01'

let db: PGlite

beforeAll(async () => {
  db = await creerBaseDeTest()
  await db.exec('grant usage on schema auth to anon, authenticated')
  await sansControles(
    db,
    `
    insert into public.profiles (id, nom, est_client, est_loueur) values
      ('${KARIM}', 'Karim', false, true), ('${AMINE}', 'Amine', false, true), ('${LINA}', 'Lina', true, false);
    insert into public.loueurs (user_id, type, nom_affiche, verif) values
      ('${KARIM}', 'part', 'Karim', 'verifie'), ('${AMINE}', 'part', 'Amine', 'verifie');
    insert into public.clients (user_id, diaspora, verif) values ('${LINA}', true, 'verifie');
    insert into public.vehicules (id, loueur_id, marque, modele, annee, categorie, carburant, boite, places,
                                  wilaya, ville, lat, lng, prix_jour, caution, assurance, aeroport,
                                  immatriculation, statut) values
      ('${CLIO}', '${KARIM}', 'Renault', 'Clio', 2021, 'citadine', 'essence', 'manuelle', 5,
       16, 'Hydra', 36.74, 3.03, 4500, 30000, 'partenaire', true, '12345 121 16', 'en_ligne');
    insert into public.reservations (id, vehicule_id, client_id, loueur_id, depart, retour, mode_paiement, statut, acompte, net) values
      ('${DEMANDE}', '${CLIO}', '${LINA}', '${KARIM}', current_date + 10, current_date + 13, 'carte', 'en_attente', 4325, 13875);
    `,
  )
}, 60_000)

afterAll(async () => {
  await db.close()
})

async function compter(uid: string, table: 'paiements' | 'reservations'): Promise<number> {
  await connecter(db, uid)
  await db.exec('set role authenticated')
  try {
    return (await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0].n
  } finally {
    await db.exec('reset role')
  }
}

const diffusees = async () =>
  (await db.query<{ tablename: string }>(
    `select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename`,
  )).rows.map((l) => l.tablename)

describe('US17 · temps réel', () => {
  it('diffuse les réservations et les paiements, rien d’autre', async () => {
    expect(await diffusees()).toEqual(['paiements', 'reservations'])
  })

  it('la section 20 se relance sans erreur', async () => {
    const debut = schema.indexOf('do $$', schema.indexOf('-- 20. Temps réel'))
    await db.exec(schema.slice(debut, schema.indexOf('$$;', debut) + 3))
    expect(await diffusees()).toEqual(['paiements', 'reservations'])
  })

  it('après le paiement, le loueur concerné et le client le reçoivent, pas un autre loueur', async () => {
    expect(await compter(KARIM, 'reservations')).toBe(0)
    await connecter(db, LINA)
    await db.query('select public.payer_acompte($1)', [DEMANDE])
    expect(await compter(KARIM, 'paiements')).toBe(1)
    expect(await compter(KARIM, 'reservations')).toBe(1)
    expect(await compter(LINA, 'paiements')).toBe(1)
    expect(await compter(AMINE, 'paiements')).toBe(0)
  })
})
