// RG06 · Immatriculation algérienne au format NNNNN TAA WW :
// 5 chiffres de série, 1 chiffre de type et 2 chiffres d'année, 2 chiffres de wilaya (01 à 58).
// Format invalide = blocage ; année ou wilaya différente de l'annonce = avertissement.

export type ErreurPlaque = 'format' | 'wilaya_inconnue'
export type AvertissementPlaque = 'annee' | 'wilaya'

export type ResultatPlaque =
  | { valide: false; erreur: ErreurPlaque }
  | { valide: true; normalisee: string; avertissements: AvertissementPlaque[] }

type Annonce = { annee: number | null; wilaya: string }

export function controlerPlaque(saisie: string, annonce: Annonce): ResultatPlaque {
  // Espaces et tirets sont tolérés à la saisie ; tout autre caractère rend le format invalide.
  const compacte = saisie.replace(/[\s-]/g, '')
  if (!/^\d{10}$/.test(compacte)) return { valide: false, erreur: 'format' }

  const serie = compacte.slice(0, 5)
  const typeEtAnnee = compacte.slice(5, 8)
  const wilaya = compacte.slice(8, 10)

  const codeWilaya = Number(wilaya)
  if (codeWilaya < 1 || codeWilaya > 58) return { valide: false, erreur: 'wilaya_inconnue' }

  const avertissements: AvertissementPlaque[] = []
  const anneePlaque = Number(typeEtAnnee.slice(1))
  if (annonce.annee !== null && annonce.annee % 100 !== anneePlaque) avertissements.push('annee')
  if (annonce.wilaya !== '' && Number(annonce.wilaya) !== codeWilaya) avertissements.push('wilaya')

  return { valide: true, normalisee: `${serie} ${typeEtAnnee} ${wilaya}`, avertissements }
}
