// @vitest-environment node
// US18 · RG14 : se noter après la location. Ces tests exécutent le vrai SQL de
// supabase/schema.sql dans un Postgres embarqué (src/test/baseDeTest.ts), avec les
// règles d'accès (RLS) du rôle « authenticated » de Supabase.
import type { PGlite } from '@electric-sql/pglite'
import { connecter, creerBaseDeTest, sansControles } from '../test/baseDeTest.ts'

const KARIM = '00000000-0000-4000-8000-00000000000a' // loueur
const LINA = '00000000-0000-4000-8000-00000000000b' // cliente
const SOFIA = '00000000-0000-4000-8000-00000000000d' // autre cliente
const CLIO = '00000000-0000-4000-8000-000000000c11'

let db: PGlite

beforeAll(async () => {
  db = await creerBaseDeTest()
  await sansControles(
    db,
    `
    insert into public.profiles (id, nom, est_client, est_loueur) values
      ('${KARIM}', 'Karim', false, true), ('${LINA}', 'Lina', true, false), ('${SOFIA}', 'Sofia', true, false);
    insert into public.loueurs (user_id, type, nom_affiche, wilaya, accepte_especes, verif)
      values ('${KARIM}', 'part', 'Karim', 16, true, 'verifie');
    insert into public.clients (user_id, verif) values ('${LINA}', 'verifie'), ('${SOFIA}', 'verifie');
    insert into public.vehicules (id, loueur_id, marque, modele, annee, categorie, carburant, boite, places,
                                  wilaya, ville, lat, lng, prix_jour, caution, assurance, aeroport,
                                  immatriculation, statut) values
      ('${CLIO}', '${KARIM}', 'Renault', 'Clio', 2021, 'citadine', 'essence', 'manuelle', 5,
       16, 'Hydra', 36.74, 3.03, 4500, 30000, 'partenaire', true, '12345 121 16', 'en_ligne');
    `,
  )
}, 60_000)

afterAll(async () => {
  await db.close()
})

afterEach(async () => {
  await db.exec('reset role')
  await connecter(db, null)
  await db.exec('delete from public.notes; delete from public.reservations')
})

function dans(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

async function enTantQue(uid: string): Promise<void> {
  await db.exec('reset role')
  await connecter(db, uid)
  await db.exec('set role authenticated')
}

/** Une location de la Clio par une cliente, dans l'état voulu (espèces : pas d'acompte à payer). */
async function location(client: string, statut = 'terminee', debut = 10): Promise<string> {
  await enTantQue(client)
  const r = await db.query<{ id: string }>(
    `insert into public.reservations (vehicule_id, depart, retour, remise, equipements, mode_paiement)
     values ($1, $2, $3, 'loueur', '{}', 'especes') returning id`,
    [CLIO, dans(debut), dans(debut + 3)],
  )
  const id = r.rows[0].id
  await db.exec('reset role')
  await sansControles(db, `update public.reservations set statut = '${statut}' where id = '${id}'`)
  return id
}

async function noter(id: string, cible: string, note: number, commentaire: string | null = null) {
  return db.query(`select public.noter($1, $2, $3, $4)`, [id, cible, note, commentaire])
}

async function moyenne(cible: string, cibleId: string) {
  await db.exec('reset role')
  const r = await db.query<{ moyenne: string; nombre: number }>(
    'select moyenne, nombre from public.notes_moyennes where cible = $1 and cible_id = $2',
    [cible, cibleId],
  )
  return r.rows[0] ? { moyenne: Number(r.rows[0].moyenne), nombre: r.rows[0].nombre } : null
}

describe('noter() · RG14', () => {
  it('location terminée : le client note le loueur et la voiture, le loueur note le client', async () => {
    const id = await location(LINA)
    await enTantQue(LINA)
    await noter(id, 'loueur', 5, 'Très arrangeant.')
    await noter(id, 'vehicule', 4)
    await enTantQue(KARIM)
    await noter(id, 'client', 5, '   ')
    await db.exec('reset role')
    const r = await db.query<{ cible: string; note: number; commentaire: string | null; auteur_id: string }>(
      'select cible, note, commentaire, auteur_id from public.notes order by cible',
    )
    expect(r.rows).toEqual([
      { cible: 'client', note: 5, commentaire: null, auteur_id: KARIM },
      { cible: 'loueur', note: 5, commentaire: 'Très arrangeant.', auteur_id: LINA },
      { cible: 'vehicule', note: 4, commentaire: null, auteur_id: LINA },
    ])
  })

  it('chacun une seule fois', async () => {
    const id = await location(LINA)
    await enTantQue(LINA)
    await noter(id, 'loueur', 5)
    await expect(noter(id, 'loueur', 1)).rejects.toThrow(/qu'une fois/)
  })

  it('pas avant la fin de la location', async () => {
    for (const statut of ['en_attente', 'acceptee', 'en_cours', 'refusee']) {
      const id = await location(LINA, statut, 10 + 10 * ['en_attente', 'acceptee', 'en_cours', 'refusee'].indexOf(statut))
      await enTantQue(LINA)
      await expect(noter(id, 'loueur', 5)).rejects.toThrow(/terminée/)
    }
  })

  it('chacun note seulement l’autre partie', async () => {
    const id = await location(LINA)
    await enTantQue(LINA)
    await expect(noter(id, 'client', 5)).rejects.toThrow(/cette note/)
    await enTantQue(KARIM)
    await expect(noter(id, 'loueur', 5)).rejects.toThrow(/cette note/)
    await expect(noter(id, 'vehicule', 5)).rejects.toThrow(/cette note/)
    await enTantQue(SOFIA)
    await expect(noter(id, 'loueur', 1)).rejects.toThrow(/introuvable/)
  })

  it('de 1 à 5 étoiles, commentaire de 300 caractères au plus', async () => {
    const id = await location(LINA)
    await enTantQue(LINA)
    await expect(noter(id, 'loueur', 0)).rejects.toThrow(/1 à 5/)
    await expect(noter(id, 'loueur', 6)).rejects.toThrow(/1 à 5/)
    await expect(noter(id, 'loueur', 4, 'a'.repeat(301))).rejects.toThrow(/300 caractères/)
    await noter(id, 'loueur', 4, 'a'.repeat(300))
  })

  it('l’insertion directe dans notes reste limitée par la règle d’accès', async () => {
    const id = await location(LINA, 'en_cours')
    await enTantQue(LINA)
    await expect(
      db.query(`insert into public.notes (reservation_id, cible, note) values ($1, 'loueur', 5)`, [id]),
    ).rejects.toThrow()
  })
})

describe('ma_notation()', () => {
  it('liste ce que chacun peut noter, avec la note déjà donnée', async () => {
    const id = await location(LINA)
    await enTantQue(LINA)
    await noter(id, 'vehicule', 3, 'Propre.')
    const client = await db.query('select cible, nom, voiture, statut, note, commentaire from public.ma_notation($1)', [id])
    expect(client.rows).toEqual([
      { cible: 'loueur', nom: 'Karim', voiture: 'Renault Clio', statut: 'terminee', note: null, commentaire: null },
      { cible: 'vehicule', nom: 'Renault Clio', voiture: 'Renault Clio', statut: 'terminee', note: 3, commentaire: 'Propre.' },
    ])
    await enTantQue(KARIM)
    const loueur = await db.query<{ cible: string; nom: string }>('select cible, nom from public.ma_notation($1)', [id])
    expect(loueur.rows).toEqual([{ cible: 'client', nom: 'Lina' }])
    await enTantQue(SOFIA)
    expect((await db.query('select * from public.ma_notation($1)', [id])).rows).toEqual([])
  })
})

describe('les moyennes se mettent à jour (fiche, résultats, Mes demandes)', () => {
  it('moyenne arrondie au dixième et nombre d’avis ; rien = « Nouveau »', async () => {
    expect(await moyenne('loueur', KARIM)).toBeNull()

    const a = await location(LINA, 'terminee', 10)
    const b = await location(SOFIA, 'terminee', 20)
    await enTantQue(LINA)
    await noter(a, 'loueur', 5)
    await noter(a, 'vehicule', 5)
    await enTantQue(SOFIA)
    await noter(b, 'loueur', 4)
    await noter(b, 'vehicule', 4)
    await enTantQue(KARIM)
    await noter(a, 'client', 4)

    expect(await moyenne('loueur', KARIM)).toEqual({ moyenne: 4.5, nombre: 2 })
    expect(await moyenne('vehicule', CLIO)).toEqual({ moyenne: 4.5, nombre: 2 })
    // « Mes demandes » (US15) lit la note du client dans notes_moyennes.
    expect(await moyenne('client', LINA)).toEqual({ moyenne: 4, nombre: 1 })

    // Fiche : note du loueur et de la voiture.
    await enTantQue(LINA)
    const fiche = await db.query<{ f: { note: number; avis: number; loueur: { note: number; avis: number } } }>(
      'select public.fiche_voiture($1) as f',
      [CLIO],
    )
    expect(Number(fiche.rows[0].f.note)).toBe(4.5)
    expect(fiche.rows[0].f.avis).toBe(2)
    expect(Number(fiche.rows[0].f.loueur.note)).toBe(4.5)
    expect(fiche.rows[0].f.loueur.avis).toBe(2)

    // Résultats de recherche : note du loueur.
    const res = await db.query<{ note: string; avis: number }>(
      `select note, avis from public.rechercher_voitures('wilaya', 16, $1, $2)`,
      [dans(60), dans(63)],
    )
    expect(res.rows.map((x) => ({ note: Number(x.note), avis: x.avis }))).toEqual([{ note: 4.5, avis: 2 }])
  })
})
