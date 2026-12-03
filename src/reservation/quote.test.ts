// @vitest-environment node
// US13 · RG10 : calcul d'une réservation. Ces tests exécutent la vraie fonction
// quote() et le vrai déclencheur preparer_reservation() de supabase/schema.sql
// dans un Postgres embarqué (voir src/test/baseDeTest.ts).
import type { PGlite } from '@electric-sql/pglite'
import { connecter, creerBaseDeTest, sansControles } from '../test/baseDeTest.ts'

const KARIM = '00000000-0000-4000-8000-00000000000a'
const LINA = '00000000-0000-4000-8000-00000000000b'
const CLIO = '00000000-0000-4000-8000-000000000c11'
const SYMBOL = '00000000-0000-4000-8000-000000000c12'

interface Devis {
  jours: number
  base: number
  equipements: number
  aeroport: number
  location: number
  commission: number
  prime: number
  frais: number
  total: number
  acompte: number
  net: number
}

let db: PGlite

beforeAll(async () => {
  db = await creerBaseDeTest()
  await sansControles(
    db,
    `
    insert into public.profiles (id, nom, est_client, est_loueur) values
      ('${KARIM}', 'Karim', false, true),
      ('${LINA}', 'Lina', true, false);
    insert into public.loueurs (user_id, type, nom_affiche, wilaya, accepte_especes, verif)
      values ('${KARIM}', 'part', 'Karim', 16, true, 'verifie');
    insert into public.clients (user_id, wilaya, diaspora, verif) values ('${LINA}', null, true, 'verifie');
    -- Clio de Karim : 4 500 DA/jour, assurance partenaire, remise à l'aéroport, siège bébé 300 DA/jour.
    -- Symbol : 4 550 DA/jour, assurance du loueur, pas d'aéroport.
    insert into public.vehicules (id, loueur_id, marque, modele, annee, categorie, carburant, boite, places,
                                  wilaya, ville, lat, lng, prix_jour, caution, assurance, aeroport,
                                  immatriculation, statut) values
      ('${CLIO}', '${KARIM}', 'Renault', 'Clio', 2021, 'citadine', 'essence', 'manuelle', 5,
       16, 'Hydra', 36.74, 3.03, 4500, 30000, 'partenaire', true, '12345 121 16', 'en_ligne'),
      ('${SYMBOL}', '${KARIM}', 'Renault', 'Symbol', 2019, 'berline', 'diesel', 'manuelle', 5,
       16, 'Hydra', 36.74, 3.03, 4550, 20000, 'loueur', false, '54321 119 16', 'en_ligne');
    insert into public.vehicule_equipements (vehicule_id, code, prix_jour) values
      ('${CLIO}', 'siege_bebe', 300),
      ('${CLIO}', 'chargeur', 0);
    `,
  )
}, 60_000)

afterAll(async () => {
  await db.close()
})

/** Date AAAA-MM-JJ dans n jours. */
function dans(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

async function quote(vehicule: string, jours: number, remise: string, equipements: string[]): Promise<Devis> {
  const r = await db.query<Devis>('select * from public.quote($1, $2, $3, $4, $5)', [
    vehicule,
    dans(10),
    dans(10 + jours),
    remise,
    equipements,
  ])
  return r.rows[0]
}

describe('quote() · RG10', () => {
  it('exemple du dossier : Clio de Karim, 3 jours, aéroport, siège bébé, assurance partenaire → 18 200 DA dont 4 325 DA d’acompte', async () => {
    expect(await quote(CLIO, 3, 'aeroport', ['siege_bebe'])).toEqual({
      jours: 3,
      base: 13500,
      equipements: 900,
      aeroport: 1500,
      location: 15900,
      commission: 2025,
      prime: 1800,
      frais: 500,
      total: 18200,
      acompte: 4325,
      net: 13875,
    })
  })

  it('sans aéroport, sans équipement payant, assurance du loueur : ni remise ni prime', async () => {
    expect(await quote(SYMBOL, 2, 'loueur', [])).toEqual({
      jours: 2,
      base: 9100,
      equipements: 0,
      aeroport: 0,
      location: 9100,
      commission: 1365,
      prime: 0,
      frais: 500,
      total: 9600,
      acompte: 1865,
      net: 7735,
    })
  })

  it('arrondit la commission au dinar (4 550 × 15 % = 682,5 → 683)', async () => {
    expect(await quote(SYMBOL, 1, 'loueur', [])).toMatchObject({ base: 4550, commission: 683, net: 3867 })
  })

  it('compte un équipement gratuit pour 0 et un équipement choisi deux fois une seule fois', async () => {
    expect(await quote(CLIO, 3, 'loueur', ['chargeur', 'siege_bebe', 'siege_bebe'])).toMatchObject({ equipements: 900 })
  })

  it('lit les paramètres dans la table parametres, jamais dans le code', async () => {
    await db.exec(`update public.parametres set valeur = 10 where cle = 'commission'`)
    try {
      expect(await quote(CLIO, 3, 'aeroport', ['siege_bebe'])).toMatchObject({ commission: 1350, acompte: 3650 })
    } finally {
      await db.exec(`update public.parametres set valeur = 15 where cle = 'commission'`)
    }
  })

  it('refuse la remise à l’aéroport si le loueur ne la propose pas', async () => {
    await expect(quote(SYMBOL, 2, 'aeroport', [])).rejects.toThrow(/aéroport/)
  })

  it('refuse un équipement que la voiture ne propose pas', async () => {
    await expect(quote(SYMBOL, 2, 'loueur', ['siege_bebe'])).rejects.toThrow(/équipement/)
  })

  it('refuse un retour qui n’est pas après le départ', async () => {
    await expect(quote(CLIO, 0, 'loueur', [])).rejects.toThrow(/retour/)
  })
})

describe('total des résultats et de la fiche', () => {
  // Clio, 3 jours, remise chez le loueur, sans équipement : 13 500 + 500 de frais + 1 800 de prime.
  it('la fiche affiche le total de quote() pour les dates choisies', async () => {
    const r = await db.query<{ total: number }>(`select (public.fiche_voiture($1, $2, $3)->>'total')::int as total`, [
      CLIO,
      dans(10),
      dans(13),
    ])
    expect(r.rows[0].total).toBe(15800)
  })

  it('chaque résultat de recherche porte le total de quote()', async () => {
    const r = await db.query<{ modele: string; total: number }>(
      `select modele, total from public.rechercher_voitures('wilaya', 16, $1, $2) order by modele`,
      [dans(10), dans(13)],
    )
    expect(r.rows).toEqual([
      { modele: 'Clio', total: 15800 },
      { modele: 'Symbol', total: 14150 },
    ])
  })
})

describe('preparer_reservation() · montants recalculés à l’enregistrement', () => {
  afterEach(async () => {
    await connecter(db, null)
    await db.exec('delete from public.reservations')
  })

  async function reserver(mode: 'carte' | 'especes') {
    await connecter(db, LINA)
    // Montants envoyés par une interface trafiquée : la base doit les ignorer.
    const r = await db.query<Devis>(
      `insert into public.reservations (vehicule_id, client_id, loueur_id, depart, retour, remise, equipements,
                                        mode_paiement, base, location, commission, prime, frais, acompte, total, net)
       values ($1, $2, $2, $3, $4, 'aeroport', '{siege_bebe}', $5, 1, 1, 1, 1, 1, 1, 1, 1)
       returning base, location, commission, prime, frais, acompte, total, net`,
      [CLIO, LINA, dans(10), dans(13), mode],
    )
    return r.rows[0]
  }

  it('carte : enregistre les montants de quote(), pas ceux de l’interface', async () => {
    expect(await reserver('carte')).toEqual({
      base: 13500,
      location: 15900,
      commission: 2025,
      prime: 1800,
      frais: 500,
      acompte: 4325,
      total: 18200,
      net: 13875,
    })
  })

  it('espèces : pas d’acompte en ligne, tout est payé au loueur (RG11)', async () => {
    expect(await reserver('especes')).toMatchObject({ total: 18200, acompte: 0, net: 13875 })
  })
})
