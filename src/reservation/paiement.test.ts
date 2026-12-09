// @vitest-environment node
// US16 · RG11 : paiement simulé de l'acompte. Ces tests exécutent le vrai SQL de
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
    insert into public.vehicule_equipements (vehicule_id, code, prix_jour) values ('${CLIO}', 'siege_bebe', 300);
    `,
  )
}, 60_000)

afterAll(async () => {
  await db.close()
})

afterEach(async () => {
  await db.exec('reset role')
  await connecter(db, null)
  await db.exec('delete from public.reservations')
})

/** Date AAAA-MM-JJ dans n jours. */
function dans(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Agit comme un utilisateur connecté de l'application (rôle authenticated, RLS appliquée). */
async function enTantQue(uid: string): Promise<void> {
  await db.exec('reset role')
  await connecter(db, uid)
  await db.exec('set role authenticated')
}

/** Lina demande la Clio (exemple RG10 : acompte 4 325 DA) et renvoie l'identifiant de la demande. */
async function demande(mode: 'carte' | 'especes', debut = 10): Promise<string> {
  await enTantQue(LINA)
  const r = await db.query<{ id: string }>(
    `insert into public.reservations (vehicule_id, depart, retour, remise, equipements, mode_paiement)
     values ($1, $2, $3, 'aeroport', '{siege_bebe}', $4) returning id`,
    [CLIO, dans(debut), dans(debut + 3), mode],
  )
  return r.rows[0].id
}

async function payer(id: string) {
  const r = await db.query<{ montant: number; statut: string; reference: string }>(
    'select montant, statut, reference from public.payer_acompte($1)',
    [id],
  )
  return r.rows[0]
}

async function demandesVuesPar(loueur: string): Promise<string[]> {
  await enTantQue(loueur)
  const r = await db.query<{ id: string }>('select id from public.reservations')
  return r.rows.map((x) => x.id)
}

async function paiementsDe(id: string): Promise<string[]> {
  await db.exec('reset role')
  const r = await db.query<{ statut: string }>('select statut from public.paiements where reservation_id = $1', [id])
  return r.rows.map((x) => x.statut)
}

describe('payer_acompte() · RG11', () => {
  it('en mode carte, Payer enregistre un paiement réussi du montant de l’acompte de quote()', async () => {
    const id = await demande('carte')
    const p = await payer(id)
    expect(p).toMatchObject({ montant: 4325, statut: 'reussi' })
    expect(p.reference).toMatch(/^SIM-[0-9A-F]{10}$/)
  })

  it('un acompte ne se paie qu’une fois', async () => {
    const id = await demande('carte')
    await payer(id)
    await expect(payer(id)).rejects.toThrow(/déjà payé/)
    expect(await paiementsDe(id)).toEqual(['reussi'])
  })

  it('en espèces, rien n’est payé en ligne', async () => {
    const id = await demande('especes')
    await expect(payer(id)).rejects.toThrow(/espèces/)
  })

  it('seul le client de la demande paie son acompte', async () => {
    const id = await demande('carte')
    await enTantQue(SOFIA)
    await expect(payer(id)).rejects.toThrow(/introuvable/)
  })
})

describe('la demande n’est envoyée au loueur qu’une fois l’acompte payé', () => {
  it('carte : invisible pour le loueur avant le paiement, visible après', async () => {
    const id = await demande('carte')
    expect(await demandesVuesPar(KARIM)).toEqual([])

    await enTantQue(LINA)
    await payer(id)
    expect(await demandesVuesPar(KARIM)).toEqual([id])
  })

  it('carte non payée : la cliente la voit, le loueur ne peut ni l’accepter ni la refuser', async () => {
    const id = await demande('carte')
    expect(await demandesVuesPar(LINA)).toEqual([id])
    await enTantQue(KARIM)
    await expect(db.query(`select public.changer_statut($1, 'acceptee')`, [id])).rejects.toThrow(/introuvable/)
  })

  it('espèces : la demande arrive tout de suite chez le loueur', async () => {
    const id = await demande('especes')
    expect(await demandesVuesPar(KARIM)).toEqual([id])
  })
})

describe('refus du loueur', () => {
  it('le paiement passe « remboursé (simulation) »', async () => {
    const id = await demande('carte')
    await payer(id)
    await enTantQue(KARIM)
    await db.query(`select public.changer_statut($1, 'refusee')`, [id])
    expect(await paiementsDe(id)).toEqual(['rembourse'])
  })
})

describe('payer_en_especes() · RG11 : passer d’une demande par carte aux espèces', () => {
  const passerEnEspeces = (id: string) =>
    db.query<{ mode_paiement: string; acompte: number; total: number; net: number }>(
      'select mode_paiement, acompte, total, net from public.payer_en_especes($1)',
      [id],
    )

  it('tant que l’acompte n’est pas payé : plus d’acompte en ligne, tout se paie au loueur', async () => {
    const id = await demande('carte')
    const r = (await passerEnEspeces(id)).rows[0]
    expect(r).toMatchObject({ mode_paiement: 'especes', acompte: 0, total: 18200 })
    await expect(payer(id)).rejects.toThrow(/espèces/)
    expect(await paiementsDe(id)).toEqual([])
  })

  it('la demande part aussitôt chez le loueur', async () => {
    const id = await demande('carte')
    expect(await demandesVuesPar(KARIM)).toEqual([])
    await enTantQue(LINA)
    await passerEnEspeces(id)
    expect(await demandesVuesPar(KARIM)).toEqual([id])
  })

  it('pas une fois l’acompte payé', async () => {
    const id = await demande('carte')
    await payer(id)
    await expect(passerEnEspeces(id)).rejects.toThrow(/déjà payé/)
  })

  it('pas si la demande est déjà en espèces', async () => {
    const id = await demande('especes')
    await expect(passerEnEspeces(id)).rejects.toThrow(/déjà en espèces/)
  })

  it('pas si le loueur n’accepte pas les espèces', async () => {
    const id = await demande('carte')
    await db.exec('reset role')
    await sansControles(db, `update public.loueurs set accepte_especes = false where user_id = '${KARIM}'`)
    try {
      await enTantQue(LINA)
      await expect(passerEnEspeces(id)).rejects.toThrow(/n'accepte pas les espèces/)
    } finally {
      await db.exec('reset role')
      await sansControles(db, `update public.loueurs set accepte_especes = true where user_id = '${KARIM}'`)
    }
  })

  it('seul le client de la demande peut le faire', async () => {
    const id = await demande('carte')
    await enTantQue(SOFIA)
    await expect(passerEnEspeces(id)).rejects.toThrow(/introuvable/)
  })

  it('mes_reservations() dit si le loueur accepte les espèces', async () => {
    await demande('carte')
    const r = await db.query<{ accepte_especes: boolean }>('select accepte_especes from public.mes_reservations()')
    expect(r.rows).toEqual([{ accepte_especes: true }])
  })
})

describe('mes_reservations() montre l’état du paiement', () => {
  it('à payer (null), payé, remboursé ; null en espèces', async () => {
    const carte = await demande('carte')
    const especes = await demande('especes', 20)
    const lire = async () => {
      await enTantQue(LINA)
      const r = await db.query<{ id: string; paiement: string | null }>('select id, paiement from public.mes_reservations()')
      return Object.fromEntries(r.rows.map((x) => [x.id, x.paiement]))
    }
    expect(await lire()).toEqual({ [carte]: null, [especes]: null })

    await payer(carte)
    expect((await lire())[carte]).toBe('reussi')

    await enTantQue(KARIM)
    await db.query(`select public.changer_statut($1, 'refusee')`, [carte])
    expect((await lire())[carte]).toBe('rembourse')
  })
})
