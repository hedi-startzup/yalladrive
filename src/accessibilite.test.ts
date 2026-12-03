// US19 : chaque photo a un texte alternatif, et aucune boîte de dialogue du
// navigateur (alert, confirm, prompt) n'est utilisée. Ce test relit le code de
// tous les écrans, y compris ceux des prochaines stories.

const sources = import.meta.glob<string>(['./**/*.tsx', '!./**/*.test.tsx'], { query: '?raw', import: 'default', eager: true })
const ecrans = Object.entries(sources).map(([chemin, code]) => ({ chemin, code }))

describe('US19 · finitions', () => {
  it('trouve les écrans à vérifier', () => {
    expect(ecrans.map((e) => e.chemin)).toEqual(expect.arrayContaining(['./pages/Rechercher.tsx', './pages/FicheVoiture.tsx']))
  })

  it('chaque <img> a un texte alternatif', () => {
    const sansAlt = ecrans.flatMap(({ chemin, code }) =>
      [...code.matchAll(/<img\b[^>]*?\/?>/gs)].filter((m) => !/\balt=/.test(m[0])).map(() => chemin),
    )
    expect(sansAlt).toEqual([])
  })

  it('aucun alert, confirm ni prompt', () => {
    const fautifs = ecrans.filter(({ code }) => /\b(window\.)?(alert|confirm|prompt)\(/.test(code)).map(({ chemin }) => chemin)
    expect(fautifs).toEqual([])
  })
})
