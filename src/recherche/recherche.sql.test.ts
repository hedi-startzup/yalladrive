// @vitest-environment node
// US10 : exécute la vraie rechercher_voitures() de supabase/schema.sql dans un
// Postgres embarqué (PGlite), sur des tables réduites aux colonnes utiles.
import { PGlite } from '@electric-sql/pglite'
import schema from '../../supabase/schema.sql?raw'

const LOUEUR = '00000000-0000-0000-0000-00000000000a'
const CLIO = '00000000-0000-0000-0000-000000000001'
const DUSTER = '00000000-0000-0000-0000-000000000002'

function fonction(nom: string): string {
  const debut = schema.indexOf('create or replace function public.' + nom + '(')
  if (debut < 0) throw new Error(nom + '() est absente de supabase/schema.sql')
  const fin = schema.indexOf('$$;', debut)
  return schema.slice(debut, fin + 3)
}

let db: PGlite

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create table public.wilayas (code smallint, lat numeric(9,6), lng numeric(9,6));
    create table public.lieux (id bigint, lat numeric(9,6), lng numeric(9,6));
    create table public.categories (code text, nom text);
    create table public.loueurs (user_id uuid, nom_affiche text, type text, accepte_especes boolean);
    create table public.notes_moyennes (cible text, cible_id uuid, moyenne numeric, nombre integer);
    create table public.vehicule_photos (vehicule_id uuid, emplacement text, chemin text);
    create table public.vehicules (id uuid, loueur_id uuid, marque text, modele text, annee smallint, categorie text,
      boite text, places smallint, ville text, wilaya smallint, lat numeric(9,6), lng numeric(9,6), prix_jour integer,
      aeroport boolean, statut text);
    insert into public.wilayas values (16, 36.75, 3.05);
    insert into public.lieux values (16, 36.70, 3.21);
    insert into public.categories values ('citadine', 'Citadine'), ('suv', 'SUV');
    insert into public.loueurs values ('${LOUEUR}', 'Karim', 'part', true);
    insert into public.vehicules values
      ('${CLIO}', '${LOUEUR}', 'Renault', 'Clio', 2021, 'citadine', 'manuelle', 5, 'Hydra', 16, 36.75, 3.05, 4500, true, 'en_ligne'),
      ('${DUSTER}', '${LOUEUR}', 'Dacia', 'Duster', 2022, 'suv', 'manuelle', 5, 'Alger', 16, 36.84, 3.05, 6500, false, 'en_ligne');
    create function public.loueur_verifie(uid uuid) returns boolean language sql as $$ select true $$;
    create function public.vehicules_du_lieu(t text, i bigint) returns setof public.vehicules language sql as $$ select * from public.vehicules $$;
    create function public.voiture_disponible(i uuid, d date, r date) returns boolean language sql as $$ select true $$;
    create function public.quote(v uuid, d date, r date) returns table (total integer) language sql as $$ select 18200 $$;
  `)
  for (const nom of ['market', 'distance_km', 'rechercher_voitures']) await db.exec(fonction(nom))
}, 30_000)

afterAll(async () => {
  await db.close()
})

interface Ligne {
  id: string
  categorie_nom: string
  aeroport: boolean
  especes: boolean
  distance_km: string
  badge: string | null
  total: number
}

async function chercher(type: string, id: number): Promise<Ligne[]> {
  const r = await db.query<Ligne>('select * from public.rechercher_voitures($1, $2, current_date + 1, current_date + 3)', [type, id])
  return r.rows
}

describe('rechercher_voitures() · US10', () => {
  it('fournit aéroport, espèces, catégorie et distance depuis la wilaya', async () => {
    const [clio, duster] = await chercher('wilaya', 16)
    expect(clio).toMatchObject({ id: CLIO, categorie_nom: 'Citadine', aeroport: true, especes: true, total: 18200 })
    expect(Number(clio.distance_km)).toBe(0)
    // 0,09° de latitude ≈ 10 km.
    expect(duster).toMatchObject({ id: DUSTER, categorie_nom: 'SUV', aeroport: false })
    expect(Number(duster.distance_km)).toBe(10)
  })

  it('part du lieu choisi, pas de la wilaya qui a le même numéro', async () => {
    const [clio] = await chercher('aeroport', 16)
    expect(Number(clio.distance_km)).toBeGreaterThan(14)
    expect(Number(clio.distance_km)).toBeLessThan(17)
  })

  it('garde le badge de market() (US08)', async () => {
    await db.exec(`insert into public.vehicules select gen_random_uuid(), loueur_id, marque, modele, annee, categorie, boite,
      places, ville, wilaya, lat, lng, 6000, aeroport, statut from public.vehicules, generate_series(1, 3) where id = '${CLIO}'`)
    expect((await chercher('wilaya', 16)).find((v) => v.id === CLIO)?.badge).toBe('bonne_affaire')
  })
})
