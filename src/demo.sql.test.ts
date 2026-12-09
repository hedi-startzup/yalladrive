// @vitest-environment node
// US19 · Répétition technique du scénario de démo (docs/demo.md), étape par étape,
// sur la vraie base : supabase/schema.sql, referentiels.sql et donnees_de_test.sql
// dans un Postgres embarqué (PGlite). Si une pull request casse la démo, ce test
// le dit avant le jour J. Les écrans sont testés à part ; ici, la base seule.
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import schema from '../supabase/schema.sql?raw'
import referentiels from '../supabase/referentiels.sql?raw'
import donnees from '../supabase/donnees_de_test.sql?raw'

// Ce que Supabase fournit déjà (auth, stockage, rôles, temps réel).
const FAUX_SUPABASE = `
  create role anon; create role authenticated; create role service_role;
  create schema extensions;
  create extension pgcrypto with schema extensions;
  create schema auth;
  create table auth.users (
    instance_id uuid, id uuid primary key, aud text, role text, email text,
    encrypted_password text, email_confirmed_at timestamptz,
    raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    created_at timestamptz, updated_at timestamptz,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text
  );
  create table auth.identities (
    id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade,
    provider_id text not null, identity_data jsonb not null, provider text not null,
    last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz,
    unique (provider_id, provider)
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth, extensions to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create publication supabase_realtime;
`
const COMPTES_DE_STOCKAGE = `
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
  alter table storage.objects enable row level security;
`

const compte = (n: number) => `d3000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const SOFIA = compte(1), KARIM = compte(2), NADIR = compte(3)
const CLIO = 'd3000000-0000-4000-9000-000000000001'
const LINA = '55555555-5555-4555-8555-555555555555' // le compte créé en direct à l'étape 1
const jour = (n: number) => `current_date + ${n}`

let db: PGlite

/** Joue une requête comme un utilisateur connecté (rôle authenticated, RLS active). */
async function comme<T = Record<string, unknown>>(uid: string | null, sql: string): Promise<T[]> {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('test.uid', '${uid ?? ''}', false);`)
  try {
    return (await db.query<T>(sql)).rows
  } finally {
    await db.exec(`reset role; select set_config('test.uid', '', false);`)
  }
}
const un = async <T = Record<string, unknown>>(uid: string | null, sql: string) => (await comme<T>(uid, sql))[0]

beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist, pgcrypto } })
  await db.exec(FAUX_SUPABASE)
  await db.exec(schema)
  await db.exec(COMPTES_DE_STOCKAGE)
  await db.exec(referentiels)
  // Le vrai mot de passe des comptes de démo ne s'écrit jamais dans le dépôt.
  await db.exec(donnees.replace("'A_REMPLACER'::text", "'mot-de-passe-de-test-local'::text"))
}, 120_000)

afterAll(async () => {
  await db?.close()
})

describe('US19 · répétition du scénario de démo sur la base', () => {
  let hydra: number
  let reservation: string

  it('1. Lina crée son compte avec un numéro +33 et envoie ses trois documents', async () => {
    await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${LINA}', 'lina.demo@demo.yalladrive.test',
      '{"nom": "Lina", "telephone": "+33 6 12 34 56 78", "est_client": true}')`)
    expect(await un(LINA, `select telephone from public.contacts where user_id = '${LINA}'`)).toEqual({ telephone: '+33612345678' })
    expect((await un<{ d: { client: { statut: string } } }>(LINA, 'select public.mon_dossier() d')).d.client.statut).toBe('a_completer')

    for (const type of ['permis_recto', 'permis_verso', 'identite']) {
      await comme(LINA, `insert into storage.objects (bucket_id, name) values ('documents', '${LINA}/${type}.webp')`)
      await comme(LINA, `insert into public.documents (type, chemin) values ('${type}', '${LINA}/${type}.webp')`)
    }
    expect((await un<{ d: { client: { statut: string } } }>(LINA, 'select public.mon_dossier() d')).d.client.statut).toBe('en_attente')
  })

  it('2. Sofia voit le dossier de Lina dans le back-office et le valide', async () => {
    const bo = (await un<{ b: { clients: { id: string; documents: unknown[] }[] } }>(SOFIA, 'select public.back_office() b')).b
    expect(bo.clients.find((c) => c.id === LINA)?.documents).toHaveLength(3)
    await comme(SOFIA, `select public.valider('client', '${LINA}', 'valide')`)
    expect((await un<{ d: { client: { statut: string } } }>(LINA, 'select public.mon_dossier() d')).d.client.statut).toBe('verifie')
  })

  it('3. « hyd » propose Hydra ; chaque voiture a son badge, et « Bonnes affaires » n’est pas vide', async () => {
    const lieux = await comme<{ id: number; nom_fr: string; wilaya_nom: string }>(LINA, `select * from public.suggerer_lieux('hyd')`)
    expect(lieux[0]).toMatchObject({ nom_fr: 'Hydra', wilaya_nom: 'Alger' })
    hydra = lieux[0].id

    const voitures = await comme<{ id: string; badge: string | null; jours: number }>(
      LINA, `select * from public.rechercher_voitures('quartier', ${hydra}, ${jour(10)}, ${jour(13)})`,
    )
    expect(voitures.find((v) => v.id === CLIO)?.jours).toBe(3)
    expect(voitures.every((v) => v.badge !== null)).toBe(true)
    expect(voitures.some((v) => v.badge === 'bonne_affaire')).toBe(true)
  })

  it('4. Clio de Karim, 3 jours, aéroport, siège bébé : 18 200 DA dont 4 325 DA d’acompte (RG10)', async () => {
    const fiche = (await un<{ f: { aeroport: boolean; equipements: { code: string; prix_jour: number }[] } }>(
      LINA, `select public.fiche_voiture('${CLIO}', ${jour(10)}, ${jour(13)}) f`,
    )).f
    expect(fiche.aeroport).toBe(true)
    expect(fiche.equipements).toContainEqual(expect.objectContaining({ code: 'siege_bebe', prix_jour: 300 }))

    const r = await un<{ id: string; total: number; acompte: number; statut: string }>(LINA, `
      insert into public.reservations (vehicule_id, depart, retour, remise, equipements, mode_paiement)
      values ('${CLIO}', ${jour(10)}, ${jour(13)}, 'aeroport', '{siege_bebe}', 'carte') returning *`)
    expect(r).toMatchObject({ total: 18200, acompte: 4325, statut: 'en_attente' })
    reservation = r.id
  })

  it('4. Lina paie l’acompte (simulé, RG11) : Karim ne voit la demande qu’après', async () => {
    expect(await comme(KARIM, 'select id from public.mes_demandes()')).not.toContainEqual({ id: reservation })
    const p = await un<{ montant: number; statut: string; reference: string }>(LINA, `select * from public.payer_acompte('${reservation}')`)
    expect(p).toMatchObject({ montant: 4325, statut: 'reussi' })
    expect(p.reference).toMatch(/^SIM-/)
  })

  it('5. Karim voit la demande (note de Lina : « Nouveau ») et l’accepte ; Lina voit alors son numéro (RG13)', async () => {
    expect(await comme(LINA, 'select * from public.contacts_reservations()')).toEqual([])
    const demande = (await comme<{ id: string; client_avis: number; statut: string; net: number }>(KARIM, 'select * from public.mes_demandes()'))
      .find((d) => d.id === reservation)
    expect(demande).toMatchObject({ statut: 'en_attente', client_avis: 0, net: 13875 })
    await comme(KARIM, `select public.changer_statut('${reservation}', 'acceptee')`)
    const tel = await un<{ telephone: string }>(LINA, 'select * from public.contacts_reservations()')
    expect(tel.telephone).toMatch(/^\+213/)
    // US17 : les changements de reservations sont diffusés en temps réel.
    expect(await comme(null, `select tablename from pg_publication_tables where pubname = 'supabase_realtime'`)).toContainEqual({ tablename: 'reservations' })
  })

  it('6. départ, retour, puis chacun note l’autre (RG14)', async () => {
    await comme(KARIM, `select public.changer_statut('${reservation}', 'en_cours')`)
    await comme(KARIM, `select public.changer_statut('${reservation}', 'terminee')`)
    await comme(LINA, `select public.noter('${reservation}', 'loueur', 5, 'Très bon accueil')`)
    await comme(LINA, `select public.noter('${reservation}', 'vehicule', 5)`)
    await comme(KARIM, `select public.noter('${reservation}', 'client', 5)`)
    const fiche = (await un<{ f: { loueur: { avis: number } } }>(LINA, `select public.fiche_voiture('${CLIO}') f`)).f
    expect(fiche.loueur.avis).toBe(4) // 3 avis de démo + celui de Lina
    await expect(comme(LINA, `select public.noter('${reservation}', 'loueur', 1)`)).rejects.toThrow()
  })

  it('7. Nadir publie : l’annonce n’apparaît dans la recherche qu’après validation par Sofia (RG05)', async () => {
    const { id } = await un<{ id: string }>(NADIR, `
      insert into public.vehicules (marque, modele, annee, categorie, carburant, boite, places, wilaya, ville, lat, lng, prix_jour, caution, assurance, immatriculation)
      values ('Dacia', 'Logan', 2020, 'citadine', 'essence', 'manuelle', 5, 16, 'Hydra', 36.74, 3.03, 4200, 20000, 'loueur', '54321 120 16')
      returning id`)
    await comme(NADIR, `insert into public.vehicule_photos (vehicule_id, emplacement, chemin)
      select '${id}', e, '${id}/' || e || '.webp' from unnest(array['av34', 'ar34', 'cote', 'int_av', 'int_ar']) e`)
    await comme(NADIR, `insert into public.vehicule_documents (vehicule_id, type, chemin)
      select '${id}', t, '${NADIR}/vehicules/${id}/' || t || '.webp' from unnest(array['cg', 'ct', 'plaque']) t`)

    const prix = await un<{ mediane: number }>(NADIR, `select * from public.market('citadine', 4200, '${id}')`)
    expect(prix.mediane).toBeGreaterThan(0) // US08 : prix suggéré

    const chercher = () => comme<{ id: string }>(LINA, `select id from public.rechercher_voitures('quartier', ${hydra}, ${jour(20)}, ${jour(22)})`)
    expect((await chercher()).map((v) => v.id)).not.toContain(id)
    await comme(SOFIA, `select public.valider('vehicule', '${id}', 'valide')`)
    expect((await chercher()).map((v) => v.id)).toContain(id)
  })
})

describe('US19 · photos des voitures de démo', () => {
  it('la photo principale est celle du modèle, et chaque fichier existe dans public/', async () => {
    const { rows } = await db.query<{ marque: string; modele: string; emplacement: string; chemin: string }>(`
      select v.marque, v.modele, p.emplacement, p.chemin
      from public.vehicule_photos p join public.vehicules v on v.id = p.vehicule_id
      where p.chemin like '/demo/%'`)
    expect(rows.length).toBe(30 * 5)
    const fichiers = Object.keys(import.meta.glob('../public/demo/**/*.{jpg,svg}', { query: '?url' })).map((f) => f.replace('../public', ''))
    for (const { chemin } of rows) expect(fichiers, chemin).toContain(chemin)

    const principales = rows.filter((r) => r.emplacement === 'av34')
    expect(principales.find((r) => r.modele === 'Clio')?.chemin).toBe('/demo/modeles/renault-clio.jpg')
    expect(principales.find((r) => r.modele === 'Mégane')?.chemin).toBe('/demo/modeles/renault-megane.jpg')
    // Seul le Chery Tiggo 2 n'a pas de photo libre : il garde l'illustration de sa catégorie.
    expect(principales.filter((r) => !r.chemin.startsWith('/demo/modeles/')).map((r) => r.modele)).toEqual(['Tiggo 2'])
  })
})
