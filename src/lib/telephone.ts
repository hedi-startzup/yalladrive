// RG02 : mobile algérien +213 suivi de 9 chiffres commençant par 5, 6 ou 7
// (la saisie 05…, 06…, 07… est acceptée et convertie), ou mobile français +33
// suivi de 9 chiffres commençant par 6 ou 7. Stocké au format international.
// La base refait ce contrôle (déclencheur d'inscription) : ce test sert à
// afficher le message tout de suite, il ne remplace pas celui de la base.

const ALGERIE = /^\+213[567]\d{8}$/
const FRANCE = /^\+33[67]\d{8}$/

/** Renvoie le numéro au format international, ou null s'il ne respecte pas RG02. */
export function normaliserTelephone(saisie: string): string | null {
  // espaces, points, tirets et parenthèses sont tolérés à la saisie
  let numero = saisie.trim().replace(/[\s.\-()]/g, '')
  if (numero.startsWith('00')) numero = `+${numero.slice(2)}`
  if (/^0[567]\d{8}$/.test(numero)) numero = `+213${numero.slice(1)}`
  return ALGERIE.test(numero) || FRANCE.test(numero) ? numero : null
}
