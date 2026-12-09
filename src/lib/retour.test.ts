import { lienCompte, lireAncreCompte } from './retour.ts'

const reservation = '#reserver/d3000000-0000-4000-9000-000000000001?depart=2026-12-20&retour=2026-12-23'

describe('connexion avec retour', () => {
  it('garde l’ancre de la réservation, dates comprises, à l’aller et au retour', () => {
    const lien = lienCompte('connexion', reservation)
    expect(lien.startsWith('#connexion?retour=')).toBe(true)
    expect(lireAncreCompte(lien)).toEqual({ vue: 'connexion', retour: reservation })
    expect(lireAncreCompte(lienCompte('inscription', reservation))).toEqual({ vue: 'inscription', retour: reservation })
  })

  it('accepte #connexion et #inscription sans retour', () => {
    expect(lireAncreCompte('#connexion')).toEqual({ vue: 'connexion', retour: null })
    expect(lireAncreCompte('#inscription')).toEqual({ vue: 'inscription', retour: null })
    expect(lireAncreCompte('#catalogue')).toBeNull()
  })

  it('refuse un retour hors de l’application ou en boucle', () => {
    for (const r of ['https://exemple.test', '//exemple.test', 'javascript:alert(1)', '#connexion', '#inscription?retour=%23x', '#']) {
      expect(lireAncreCompte(`#connexion?${new URLSearchParams({ retour: r })}`)?.retour).toBeNull()
    }
    expect(lienCompte('connexion', 'https://exemple.test')).toBe('#connexion')
  })
})
