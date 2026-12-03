// @vitest-environment node
// US08 · RG08 : indicateur de marché. Ces tests exécutent la vraie fonction
// market() de supabase/schema.sql dans un Postgres embarqué (PGlite), sur une
// table vehicules réduite aux colonnes que market() lit.
import { PGlite } from '@electric-sql/pglite'
import schema from '../../supabase/schema.sql?raw'

interface Marche {
  mediane: number | null
  q1: number | null
  q3: number | null
  badge: string | null
  annonces: number
}

const LOUEUR_VERIFIE = '00000000-0000-0000-0000-00000000000a'
const LOUEUR_EN_ATTENTE = '00000000-0000-0000-0000-00000000000b'

function fonctionMarket(): string {
  const m = /create or replace function public\.market\([\s\S]*?\n\$\$;/.exec(schema)
  if (!m) throw new Error('market() est absente de supabase/schema.sql')
  return m[0]
}

let db: PGlite
let compteur = 0

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create table public.vehicules (
      id         uuid primary key,
      loueur_id  uuid not null,
      categorie  text not null,
      prix_jour  integer not null,
      statut     text not null
    );
    create table public.loueurs_verifies (user_id uuid primary key);
    insert into public.loueurs_verifies values ('${LOUEUR_VERIFIE}');
    create function public.loueur_verifie(uid uuid) returns boolean language sql stable as
      $$ select exists (select 1 from public.loueurs_verifies where user_id = uid) $$;
  `)
  await db.exec(fonctionMarket())
}, 30_000)

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await db.exec('truncate public.vehicules')
})

/** Ajoute une annonce et renvoie son identifiant. */
async function annonce(
  categorie: string,
  prix: number,
  options: { statut?: string; loueur?: string } = {},
): Promise<string> {
  compteur += 1
  const id = `00000000-0000-0000-0000-${String(compteur).padStart(12, '0')}`
  await db.query('insert into public.vehicules values ($1, $2, $3, $4, $5)', [
    id,
    options.loueur ?? LOUEUR_VERIFIE,
    categorie,
    prix,
    options.statut ?? 'en_ligne',
  ])
  return id
}

async function market(categorie: string, prix: number | null, vehiculeId: string | null = null): Promise<Marche> {
  const r = await db.query<Marche>('select * from public.market($1, $2, $3)', [categorie, prix, vehiculeId])
  return r.rows[0]
}

// Cinq citadines en ligne : médiane 5 000, Q1 4 500, Q3 5 500.
// Seuils : bonne affaire ≤ 0,90 × 5 000 = 4 500 ; au-dessus ≥ 1,15 × 5 000 = 5 750.
async function cinqCitadines(): Promise<void> {
  for (const prix of [4000, 4500, 5000, 5500, 6000]) await annonce('citadine', prix)
}

describe('market() · RG08', () => {
  it('badge « Bonne affaire » quand le prix vaut au plus 0,90 × la médiane', async () => {
    await cinqCitadines()
    expect(await market('citadine', 4500)).toEqual({ mediane: 5000, q1: 4500, q3: 5500, badge: 'bonne_affaire', annonces: 5 })
  })

  it('badge « Prix du marché » entre les deux seuils', async () => {
    await cinqCitadines()
    expect((await market('citadine', 4600)).badge).toBe('prix_marche')
    expect((await market('citadine', 5000)).badge).toBe('prix_marche')
    expect((await market('citadine', 5700)).badge).toBe('prix_marche')
  })

  it('badge « Au-dessus du marché » quand le prix vaut au moins 1,15 × la médiane', async () => {
    await cinqCitadines()
    expect((await market('citadine', 5750)).badge).toBe('au_dessus')
  })

  it('arrondit la médiane, Q1 et Q3 à 100 DA', async () => {
    for (const prix of [4120, 4260, 4380]) await annonce('berline', prix)
    // Brut : Q1 4 190, médiane 4 260, Q3 4 320.
    expect(await market('berline', null)).toMatchObject({ mediane: 4300, q1: 4200, q3: 4300 })
  })

  it('ne renvoie rien sous 3 annonces comparables', async () => {
    await annonce('suv', 8000)
    await annonce('suv', 9000)
    expect(await market('suv', 8500)).toEqual({ mediane: null, q1: null, q3: null, badge: null, annonces: 2 })
  })

  it('exclut l’annonce elle-même', async () => {
    await annonce('suv', 8000)
    await annonce('suv', 9000)
    const moi = await annonce('suv', 20000)
    // Sans elle, il ne reste que 2 annonces : pas d'indicateur.
    expect((await market('suv', 20000, moi)).mediane).toBeNull()
    // Pour une autre annonce, elle compte.
    expect((await market('suv', 9000)).annonces).toBe(3)
  })

  it('ne compte que les annonces en ligne d’un loueur vérifié, de la même catégorie', async () => {
    await cinqCitadines()
    await annonce('citadine', 40000, { statut: 'en_verification' })
    await annonce('citadine', 40000, { statut: 'refusee' })
    await annonce('citadine', 40000, { loueur: LOUEUR_EN_ATTENTE })
    await annonce('utilitaire', 40000)
    expect(await market('citadine', 5000)).toMatchObject({ mediane: 5000, annonces: 5 })
  })

  it('donne le prix suggéré sans badge quand aucun prix n’est fourni (étape prix de US07)', async () => {
    await cinqCitadines()
    expect(await market('citadine', null)).toEqual({ mediane: 5000, q1: 4500, q3: 5500, badge: null, annonces: 5 })
  })
})
