import { brouillonVide, champsManquants, controlerPrix, piecesManquantes, type Brouillon } from './validation.ts'

describe('piecesManquantes (RG05)', () => {
  it('exige les 5 photos et les 3 documents', () => {
    expect(piecesManquantes({}, {})).toEqual({
      photos: ['av34', 'ar34', 'cote', 'int_av', 'int_ar'],
      documents: ['cg', 'ct', 'plaque'],
    })
  })

  it('dit exactement ce qui manque', () => {
    const fichier = new Blob(['x'])
    const photos = { av34: fichier, ar34: fichier, cote: fichier, int_ar: fichier }
    const documents = { cg: fichier, plaque: fichier }
    expect(piecesManquantes(photos, documents)).toEqual({ photos: ['int_av'], documents: ['ct'] })
  })

  it("n'exige pas la photo du compteur", () => {
    const fichier = new Blob(['x'])
    const photos = { av34: fichier, ar34: fichier, cote: fichier, int_av: fichier, int_ar: fichier }
    const documents = { cg: fichier, ct: fichier, plaque: fichier }
    expect(piecesManquantes(photos, documents)).toEqual({ photos: [], documents: [] })
  })
})

describe('controlerPrix (RG07)', () => {
  it('accepte un prix entier entre 1 000 et 50 000 DA', () => {
    expect(controlerPrix(4500)).toBe('ok')
    expect(controlerPrix(1000)).toBe('ok')
    expect(controlerPrix(50000)).toBe('ok')
  })

  it('refuse un prix hors bornes ou non entier', () => {
    expect(controlerPrix(999)).toBe('trop_bas')
    expect(controlerPrix(50001)).toBe('trop_haut')
    expect(controlerPrix(4500.5)).toBe('entier')
    expect(controlerPrix(null)).toBe('manquant')
  })
})

describe('champsManquants', () => {
  const complet: Brouillon = {
    ...brouillonVide(),
    marque: 'Renault',
    modele: 'Clio',
    annee: 2021,
    carburant: 'essence',
    boite: 'manuelle',
    places: 5,
    categorie: 'citadine',
    wilaya: '16',
    ville: 'Hydra',
    prixJour: 4500,
    caution: 30000,
    assurance: 'partenaire',
  }

  it('liste les champs vides de chaque étape', () => {
    expect(champsManquants('voiture', brouillonVide())).toEqual([
      'marque', 'modele', 'annee', 'carburant', 'boite', 'places', 'categorie',
    ])
    expect(champsManquants('lieu', brouillonVide())).toEqual(['wilaya', 'ville'])
    expect(champsManquants('prix', brouillonVide())).toEqual(['prixJour', 'caution', 'assurance'])
  })

  it('ne signale rien quand les étapes sont remplies', () => {
    expect(champsManquants('voiture', complet)).toEqual([])
    expect(champsManquants('lieu', complet)).toEqual([])
    expect(champsManquants('prix', complet)).toEqual([])
  })

  it('refuse une année ou un nombre de places impossibles', () => {
    expect(champsManquants('voiture', { ...complet, annee: 1970, places: 12 })).toEqual(['annee', 'places'])
  })

  it('refuse un prix hors RG07 et une caution négative', () => {
    expect(champsManquants('prix', { ...complet, prixJour: 500, caution: -1 })).toEqual(['prixJour', 'caution'])
  })
})
