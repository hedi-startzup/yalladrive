// Base de test : un Postgres embarqué (PGlite) avec le strict nécessaire de
// Supabase (schémas auth et storage, rôles, publication temps réel), puis le
// vrai supabase/schema.sql et supabase/referentiels.sql.
// À utiliser dans un fichier de test qui commence par « // @vitest-environment node ».
// auth.uid() renvoie l'utilisateur choisi avec connecter() : de quoi tester les
// déclencheurs qui lisent l'utilisateur connecté.
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import schema from '../../supabase/schema.sql?raw'
import referentiels from '../../supabase/referentiels.sql?raw'

const FAUX_SUPABASE = `
  create schema extensions;
  create schema auth;
  create schema storage;
  create role anon;
  create role authenticated;
  create role service_role;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select string_to_array(name, '/') $$;
  create publication supabase_realtime;
`

export async function creerBaseDeTest(): Promise<PGlite> {
  const db = new PGlite({ extensions: { btree_gist, pgcrypto } })
  await db.exec(FAUX_SUPABASE)
  await db.exec(schema)
  await db.exec(referentiels)
  return db
}

/** auth.uid() renverra cet utilisateur (null : personne n'est connecté). */
export async function connecter(db: PGlite, uid: string | null): Promise<void> {
  await db.query(`select set_config('test.uid', $1, false)`, [uid ?? ''])
}

/** Exécute du SQL sans déclencheurs ni clés étrangères, pour poser des données de test. */
export async function sansControles(db: PGlite, sql: string): Promise<void> {
  await db.exec(`set session_replication_role = replica; ${sql}; set session_replication_role = origin;`)
}
