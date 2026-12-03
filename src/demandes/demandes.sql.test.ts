// @vitest-environment node
// US15 · RG12, RG13 : les vraies fonctions de supabase/schema.sql dans un
// Postgres embarqué, avec les droits d'un utilisateur connecté (rôle authenticated).
import type { PGlite } from '@electric-sql/pglite'
import { connecter, creerBaseDeTest, sansControles } from '../test/baseDeTest.ts'

const KARIM = '00000000-0000-4000-8000-00000000000a'
const AMINE = '00000000-0000-4000-8000-00000000000b'
const LINA = '00000000-0000-4000-8000-00000000000c'
const SARA = '00000000-0000-4000-8000-00000000000d'
const CLIO = '00000000-0000-4000-8000-000000000c11'
const LOGAN = '00000000-0000-4000-8000-000000000c12'
const DE_LINA = '00000000-0000-4000-8000-000000000e01'
const DE_SARA = '00000000-0000-4000-8000-000000000e02' // mêmes dates, même voiture
const ANCIENNE = '00000000-0000-4000-8000-000000000e03'
const IMPAYEE = '00000000-0000-4000-8000-000000000e05' // carte, acompte pas encore payé
const CHEZ_AMINE = '00000000-0000-4000-8000-000000000e04'

let db: PGlite

beforeAll(async () => {
  db = await creerBaseDeTest()
  // Comme dans Supabase : les rôles de l'application peuvent appeler auth.uid().
  await db.exec('grant usage on schema auth to anon, authenticated')
  await sansControles(
    db,
    `
    insert into public.profiles (id, nom, est_client, est_loueur) values
      ('${KARIM}', 'Karim', false, true), ('${AMINE}', 'Amine', false, true),
      ('${LINA}', 'Lina', true, false), ('${SARA}', 'Sara', true, false);
    insert into public.contacts (user_id, telephone) values
      ('${KARIM}', '+213550000001'), ('${AMINE}', '+213550000002'),
      ('${LINA}', '+33600000003'), ('${SARA}', '+213550000004');
    insert into public.loueurs (user_id, type, nom_affiche, verif) values
      ('${KARIM}', 'part', 'Karim', 'verifie'), ('${AMINE}', 'part', 'Amine', 'verifie');
    insert into public.clients (user_id, diaspora, verif) values ('${LINA}', true, 'verifie'), ('${SARA}', false, 'verifie');
    insert into public.vehicules (id, loueur_id, marque, modele, annee, categorie, carburant, boite, places,
                                  wilaya, ville, lat, lng, prix_jour, caution, assurance, aeroport,
                                  immatriculation, statut) values
      ('${CLIO}', '${KARIM}', 'Renault', 'Clio', 2021, 'citadine', 'essence', 'manuelle', 5,
       16, 'Hydra', 36.74, 3.03, 4500, 30000, 'partenaire', true, '12345 121 16', 'en_ligne'),
      ('${LOGAN}', '${AMINE}', 'Dacia', 'Logan', 2020, 'berline', 'essence', 'manuelle', 5,
       16, 'Alger', 36.74, 3.03, 4000, 30000, 'loueur', false, '54321 120 16', 'en_ligne');
    insert into public.reservations (id, vehicule_id, client_id, loueur_id, depart, retour, mode_paiement, statut, net, acompte) values
      ('${DE_LINA}', '${CLIO}', '${LINA}', '${KARIM}', current_date + 10, current_date + 13, 'carte', 'en_attente', 13875, 4325),
      ('${DE_SARA}', '${CLIO}', '${SARA}', '${KARIM}', current_date + 11, current_date + 14, 'especes', 'en_attente', 12000, 0),
      ('${ANCIENNE}', '${CLIO}', '${SARA}', '${KARIM}', current_date - 10, current_date - 8, 'carte', 'terminee', 8000, 2000),
      ('${CHEZ_AMINE}', '${LOGAN}', '${LINA}', '${AMINE}', current_date + 20, current_date + 22, 'carte', 'en_attente', 7000, 2000),
      ('${IMPAYEE}', '${CLIO}', '${SARA}', '${KARIM}', current_date + 30, current_date + 32, 'carte', 'en_attente', 9000, 2500);
    insert into public.paiements (reservation_id, montant, statut, reference) values
      ('${DE_LINA}', 4325, 'reussi', 'SIM-1'), ('${ANCIENNE}', 2000, 'reussi', 'SIM-2'), ('${CHEZ_AMINE}', 2000, 'reussi', 'SIM-3');
    insert into public.notes (reservation_id, auteur_id, cible, note) values ('${ANCIENNE}', '${KARIM}', 'client', 4);
    `,
  )
}, 60_000)

afterAll(async () => {
  await db.close()
})

async function en<T>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await connecter(db, uid)
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`)
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}

interface Ligne {
  id: string
  client_nom: string
  client_note: string | null
  client_avis: number
  jours: number
  statut: string
  net: number
}
const demandes = (uid: string) => en<Ligne>(uid, 'select * from public.mes_demandes()')
const contacts = (uid: string) =>
  en<{ reservation_id: string; telephone: string }>(uid, 'select * from public.contacts_reservations()')
const passer = (uid: string, id: string, statut: string) => en(uid, 'select public.changer_statut($1, $2)', [id, statut])

describe('US15 · demandes du loueur', () => {
  it('liste ses réservations : dates, net, note du client ou rien, en attente d’abord', async () => {
    const liste = await demandes(KARIM)
    expect(liste.map((d) => d.id)).toEqual([DE_LINA, DE_SARA, ANCIENNE])
    expect(liste[0]).toMatchObject({ client_nom: 'Lina', client_note: null, client_avis: 0, jours: 3, net: 13875 })
    expect(liste[1]).toMatchObject({ client_nom: 'Sara', client_avis: 1 })
    expect(Number(liste[1].client_note)).toBe(4)
  })

  it('ne montre jamais les demandes d’un autre loueur, ni rien à un client', async () => {
    expect((await demandes(AMINE)).map((d) => d.id)).toEqual([CHEZ_AMINE])
    expect(await demandes(LINA)).toEqual([])
  })

  it('US16 : une demande par carte reste cachée et bloquée tant que l’acompte n’est pas payé', async () => {
    expect((await demandes(KARIM)).map((d) => d.id)).not.toContain(IMPAYEE)
    await expect(passer(KARIM, IMPAYEE, 'acceptee')).rejects.toThrow(/introuvable/)
    await en(SARA, 'select public.payer_acompte($1)', [IMPAYEE])
    expect((await demandes(KARIM)).map((d) => d.id)).toContain(IMPAYEE)
  })

  it('refuse un visiteur', async () => {
    await expect(en(null, 'select * from public.mes_demandes()')).rejects.toThrow(/permission denied/)
    await expect(en(null, 'select * from public.contacts_reservations()')).rejects.toThrow(/permission denied/)
  })

  it('RG12 : un autre loueur ou le client ne change pas le statut, et on ne saute pas d’étape', async () => {
    await expect(passer(AMINE, DE_LINA, 'acceptee')).rejects.toThrow(/introuvable/)
    await expect(passer(LINA, DE_LINA, 'acceptee')).rejects.toThrow(/introuvable/)
    await expect(passer(KARIM, DE_LINA, 'terminee')).rejects.toThrow(/non autorisé/)
  })

  it('RG13 : téléphone seulement après acceptation, et seulement entre les deux parties', async () => {
    // Avant : Karim ne voit que Sara (location terminée) ; Lina ne voit personne.
    expect((await contacts(KARIM)).map((c) => c.reservation_id)).toEqual([ANCIENNE])
    expect(await contacts(LINA)).toEqual([])

    await passer(KARIM, DE_LINA, 'acceptee')

    expect(await contacts(LINA)).toEqual([{ reservation_id: DE_LINA, telephone: '+213550000001' }])
    expect(await contacts(KARIM)).toContainEqual({ reservation_id: DE_LINA, telephone: '+33600000003' })
    expect((await contacts(KARIM)).map((c) => c.reservation_id)).not.toContain(DE_SARA)
    expect(await contacts(AMINE)).toEqual([])
  })

  it('RG09 : refuse d’accepter une seconde demande sur les mêmes dates', async () => {
    await expect(passer(KARIM, DE_SARA, 'acceptee')).rejects.toMatchObject({ code: '23P01' })
    await passer(KARIM, DE_SARA, 'refusee')
    expect((await contacts(SARA)).map((c) => c.reservation_id)).not.toContain(DE_SARA)
  })

  it('démarre puis clôture une location acceptée', async () => {
    await passer(KARIM, DE_LINA, 'en_cours')
    await passer(KARIM, DE_LINA, 'terminee')
    expect((await demandes(KARIM)).find((d) => d.id === DE_LINA)?.statut).toBe('terminee')
  })
})
