import { cheminPiece, formatNif, formatRc, piecesDemandees, type Dossier } from './dossier.ts'

describe('US05 · règles du dossier côté écran', () => {
  it('range chaque pièce dans le dossier privé de son propriétaire (RG04)', () => {
    expect(cheminPiece('u-1', 'identite')).toBe('u-1/identite.webp')
  })

  it('NIF : 15 chiffres, espaces tolérés', () => {
    expect(formatNif('000116123456789')).toBe(true)
    expect(formatNif('000 116 123 456 789')).toBe(true)
    expect(formatNif('00011612345678')).toBe(false)
    expect(formatNif('00011612345678A')).toBe(false)
  })

  it('RC : chiffres, lettres, « / » et « - », 5 chiffres au moins', () => {
    expect(formatRc('16/00-1234567B21')).toBe(true)
    expect(formatRc('31/00 0123456 B 19')).toBe(true)
    expect(formatRc('RC-1')).toBe(false)
    expect(formatRc('abc')).toBe(false)
  })

  it('liste les pièces une seule fois, dans un ordre fixe', () => {
    const d: Dossier = {
      client: { statut: 'a_completer', manquantes: [], requises: ['permis_recto', 'permis_verso', 'identite'] },
      loueur: { type: 'part', rc: null, nif: null, statut: 'a_completer', manquantes: [], requises: ['identite'] },
      documents: [],
    }
    expect(piecesDemandees(d)).toEqual(['permis_recto', 'permis_verso', 'identite'])
  })
})
