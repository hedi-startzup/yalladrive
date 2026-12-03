import type { SupabaseClient } from '@supabase/supabase-js'
import {
  ErreurRecherche,
  aujourdHui,
  libelleBadge,
  libelleLieu,
  libelleNote,
  nombreVoitures,
  rechercherVoitures,
  suggererLieux,
  urlPhoto,
  verifierDates,
  type Lieu,
} from './recherche.ts'
import { textes } from '../textes.ts'

const hydra: Lieu = { type: 'quartier', id: 7, nom_fr: 'Hydra', nom_ar: 'حيدرة', wilaya_code: 16, wilaya_nom: 'Alger', voitures: 3 }
const alger: Lieu = { type: 'wilaya', id: 16, nom_fr: 'Alger', nom_ar: 'الجزائر', wilaya_code: 16, wilaya_nom: 'Alger', voitures: 12 }

function fauxClient(reponse: { data: unknown; error: unknown }) {
  const rpc = vi.fn(async () => reponse)
  return { client: { rpc } as unknown as SupabaseClient, rpc }
}

describe('verifierDates (RG09)', () => {
  const jour = '2026-12-02'
  it('accepte un départ aujourd’hui et un retour le lendemain', () => {
    expect(verifierDates('2026-12-02', '2026-12-03', jour)).toBeNull()
  })
  it('exige les deux dates', () => {
    expect(verifierDates('', '2026-12-03', jour)).toBe('dates')
    expect(verifierDates('2026-12-02', '', jour)).toBe('dates')
  })
  it('refuse un départ dans le passé', () => {
    expect(verifierDates('2026-12-01', '2026-12-05', jour)).toBe('departPasse')
  })
  it('refuse un retour le jour du départ ou avant', () => {
    expect(verifierDates('2026-12-05', '2026-12-05', jour)).toBe('retourAvantDepart')
    expect(verifierDates('2026-12-05', '2026-12-04', jour)).toBe('retourAvantDepart')
  })
  it('formate la date du jour à l’heure locale', () => {
    expect(aujourdHui(new Date(2026, 0, 9, 23, 30))).toBe('2026-01-09')
  })
})

describe('libellés', () => {
  it('nomme un quartier avec sa wilaya et une wilaya avec son code', () => {
    expect(libelleLieu(hydra)).toBe('Hydra (Alger)')
    expect(libelleLieu(alger)).toBe('Alger (16)')
    expect(libelleLieu({ ...alger, nom_fr: 'Adrar', wilaya_code: 1 })).toBe('Adrar (01)')
  })
  it('compte les voitures en ligne', () => {
    expect(nombreVoitures(0)).toBe('aucune voiture')
    expect(nombreVoitures(1)).toBe('1 voiture')
    expect(nombreVoitures(3)).toBe('3 voitures')
  })
  it('affiche « Nouveau » sans avis, sinon la moyenne au dixième (RG14)', () => {
    expect(libelleNote(null, 0)).toBe(textes.recherche.nouveau)
    expect(libelleNote(4.6, 12)).toBe('4,6 ★ · 12 avis')
    expect(libelleNote(5, 1)).toBe('5,0 ★ · 1 avis')
  })
  it('traduit les badges connus et n’invente rien sans market()', () => {
    expect(libelleBadge(null)).toBeNull()
    expect(libelleBadge('bonne_affaire')).toBe('Bonne affaire')
    expect(libelleBadge('Prix du marché')).toBe('Prix du marché')
  })
})

describe('urlPhoto', () => {
  it('sert telle quelle une photo d’illustration de l’application (données de test US03)', () => {
    const getPublicUrl = vi.fn()
    const client = { storage: { from: () => ({ getPublicUrl }) } } as unknown as SupabaseClient
    expect(urlPhoto('/demo/citadine.svg', client)).toBe('/demo/citadine.svg')
    expect(getPublicUrl).not.toHaveBeenCalled()
  })
  it('demande l’adresse publique au stockage pour une photo envoyée par un loueur', () => {
    const getPublicUrl = vi.fn(() => ({ data: { publicUrl: 'https://photos.test/v1/av34.webp' } }))
    const from = vi.fn(() => ({ getPublicUrl }))
    const client = { storage: { from } } as unknown as SupabaseClient
    expect(urlPhoto('v1/av34.webp', client)).toBe('https://photos.test/v1/av34.webp')
    expect(from).toHaveBeenCalledWith('photos-vehicules')
  })
})

describe('appels à la base', () => {
  it('demande les suggestions à suggerer_lieux()', async () => {
    const { client, rpc } = fauxClient({ data: [hydra], error: null })
    expect(await suggererLieux('hyd', client)).toEqual([hydra])
    expect(rpc).toHaveBeenCalledWith('suggerer_lieux', { saisie: 'hyd' })
  })

  it('passe le lieu et les dates à rechercher_voitures()', async () => {
    const { client, rpc } = fauxClient({ data: [], error: null })
    expect(await rechercherVoitures(hydra, '2026-12-10', '2026-12-13', client)).toEqual([])
    expect(rpc).toHaveBeenCalledWith('rechercher_voitures', {
      p_type: 'quartier',
      p_id: 7,
      p_depart: '2026-12-10',
      p_retour: '2026-12-13',
    })
  })

  it('signale une base pas encore à jour (fonction absente)', async () => {
    const { client } = fauxClient({ data: null, error: { code: 'PGRST202', message: 'not found' } })
    await expect(suggererLieux('hyd', client)).rejects.toMatchObject({ raison: 'base_absente' })
  })

  it('signale les autres erreurs comme des erreurs', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { client } = fauxClient({ data: null, error: { code: '23514', message: 'Dates invalides' } })
    const echec = rechercherVoitures(hydra, '2026-12-10', '2026-12-13', client)
    await expect(echec).rejects.toBeInstanceOf(ErreurRecherche)
    await expect(echec).rejects.toMatchObject({ raison: 'erreur' })
  })
})
