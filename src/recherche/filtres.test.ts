import { AUCUN_FILTRE, categoriesPresentes, donneesFournies, filtrer, nombreFiltres, trier } from './filtres.ts'
import type { Voiture } from './recherche.ts'

const base: Voiture = {
  id: '', marque: 'Renault', modele: 'Clio', annee: 2021, categorie: 'citadine', boite: 'manuelle', places: 5,
  ville: 'Hydra', wilaya: 16, prix_jour: 4500, photo: null, loueur_nom: 'Karim', loueur_type: 'part',
  note: null, avis: 0, jours: 3, badge: null, total: null,
}

const voitures: Voiture[] = [
  { ...base, id: 'a', prix_jour: 5000, note: 4.5, avis: 2, aeroport: true, especes: false, distance_km: 8, badge: 'prix_marche' },
  { ...base, id: 'b', prix_jour: 3000, loueur_type: 'pro', boite: 'automatique', categorie: 'suv', categorie_nom: 'SUV', aeroport: true, especes: true, distance_km: 2.5, badge: 'bonne_affaire' },
  { ...base, id: 'c', prix_jour: 4000, note: 4.7, avis: 3, categorie: 'economique', categorie_nom: 'Économique', aeroport: false, especes: true, distance_km: null },
]
const ids = (liste: Voiture[]) => liste.map((v) => v.id).join('')

describe('filtrer (US10)', () => {
  it('garde tout sans filtre', () => expect(ids(filtrer(voitures, AUCUN_FILTRE))).toBe('abc'))

  it.each([
    ['particuliers', { loueur: 'part' as const }, 'ac'],
    ['agences', { loueur: 'pro' as const }, 'b'],
    ['aéroport', { aeroport: true }, 'ab'],
    ['espèces', { especes: true }, 'bc'],
    ['boîte', { boite: 'automatique' }, 'b'],
    ['une catégorie', { categories: ['suv'] }, 'b'],
    ['deux catégories', { categories: ['suv', 'economique'] }, 'bc'],
    ['bonnes affaires', { bonnesAffaires: true }, 'b'],
  ])('filtre : %s', (_nom, filtre, attendu) => {
    expect(ids(filtrer(voitures, { ...AUCUN_FILTRE, ...filtre }))).toBe(attendu)
  })

  it('combine les filtres', () => {
    expect(ids(filtrer(voitures, { ...AUCUN_FILTRE, loueur: 'part', especes: true }))).toBe('c')
    expect(filtrer(voitures, { ...AUCUN_FILTRE, loueur: 'part', bonnesAffaires: true })).toEqual([])
  })

  it('compte les filtres actifs', () => {
    expect(nombreFiltres(AUCUN_FILTRE)).toBe(0)
    expect(nombreFiltres({ ...AUCUN_FILTRE, aeroport: true, categories: ['suv', 'berline'] })).toBe(3)
  })
})

describe('trier (US10)', () => {
  it('par prix croissant', () => expect(ids(trier(voitures, 'prix'))).toBe('bca'))
  it('par meilleure note, les nouveaux à la fin', () => expect(ids(trier(voitures, 'note'))).toBe('cab'))
  it('par distance, les distances inconnues à la fin', () => expect(ids(trier(voitures, 'proche'))).toBe('bac'))
  it('à note égale, plus d’avis puis moins cher', () => {
    const egales = [
      { ...base, id: 'x', note: 4, avis: 1, prix_jour: 2000 },
      { ...base, id: 'y', note: 4, avis: 5, prix_jour: 9000 },
      { ...base, id: 'z', note: 4, avis: 5, prix_jour: 8000 },
    ]
    expect(ids(trier(egales, 'note'))).toBe('zyx')
  })
  it('ne modifie pas la liste reçue', () => {
    trier(voitures, 'prix')
    expect(ids(voitures)).toBe('abc')
  })
})

describe('données fournies par la base', () => {
  it('repère une base pas encore à jour', () => {
    expect(donneesFournies([base])).toEqual({ aeroport: false, especes: false, distance: false, badge: false })
    expect(donneesFournies(voitures)).toEqual({ aeroport: true, especes: true, distance: true, badge: true })
  })
  it('liste une fois chaque catégorie présente', () => {
    expect(categoriesPresentes([...voitures, base])).toEqual([
      { code: 'citadine', nom: 'Citadine' },
      { code: 'economique', nom: 'Économique' },
      { code: 'suv', nom: 'SUV' },
    ])
  })
})
