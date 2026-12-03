import { controlerPlaque } from './plaque.ts'

// RG06 : immatriculation NNNNN TAA WW (série, type + année, wilaya 01 à 58).
describe('controlerPlaque (RG06)', () => {
  const annonce = { annee: 2016, wilaya: '16' }

  it('accepte une plaque conforme et la normalise', () => {
    expect(controlerPlaque('12345 116 16', annonce)).toEqual({
      valide: true,
      normalisee: '12345 116 16',
      avertissements: [],
    })
  })

  it('accepte une saisie sans espaces ou avec des tirets', () => {
    expect(controlerPlaque('1234511616', annonce)).toMatchObject({ valide: true, normalisee: '12345 116 16' })
    expect(controlerPlaque('12345-116-16', annonce)).toMatchObject({ valide: true, normalisee: '12345 116 16' })
  })

  it('bloque un format invalide', () => {
    expect(controlerPlaque('', annonce)).toEqual({ valide: false, erreur: 'format' })
    expect(controlerPlaque('ABCDE 116 16', annonce)).toEqual({ valide: false, erreur: 'format' })
    expect(controlerPlaque('1234 116 16', annonce)).toEqual({ valide: false, erreur: 'format' })
    expect(controlerPlaque('12345 116 166', annonce)).toEqual({ valide: false, erreur: 'format' })
  })

  it('bloque une wilaya hors de 01 à 58', () => {
    expect(controlerPlaque('12345 116 00', annonce)).toEqual({ valide: false, erreur: 'wilaya_inconnue' })
    expect(controlerPlaque('12345 116 59', annonce)).toEqual({ valide: false, erreur: 'wilaya_inconnue' })
  })

  it("avertit sans bloquer quand l'année ne correspond pas à l'annonce", () => {
    expect(controlerPlaque('12345 116 16', { annee: 2021, wilaya: '16' })).toMatchObject({
      valide: true,
      avertissements: ['annee'],
    })
  })

  it("avertit sans bloquer quand la wilaya ne correspond pas à l'annonce", () => {
    expect(controlerPlaque('12345 116 16', { annee: 2016, wilaya: '31' })).toMatchObject({
      valide: true,
      avertissements: ['wilaya'],
    })
  })

  it('cumule les deux avertissements', () => {
    expect(controlerPlaque('12345 121 31', annonce)).toMatchObject({
      valide: true,
      avertissements: ['annee', 'wilaya'],
    })
  })

  it("ne compare pas ce que l'annonce n'a pas encore", () => {
    expect(controlerPlaque('12345 116 16', { annee: null, wilaya: '' })).toMatchObject({
      valide: true,
      avertissements: [],
    })
  })
})
