// Connexion demandée par une page réservée aux comptes (ex. réserver une voiture) :
// #connexion?retour=<ancre> ouvre la connexion, #inscription?retour=<ancre> la
// création de compte ; une fois connecté, on revient sur <ancre>.

export type VueCompte = 'connexion' | 'inscription'

/** Seules les ancres de l'application sont acceptées : pas d'adresse extérieure. */
function retourValide(retour: string | null): string | null {
  if (!retour || !/^#[a-z]/i.test(retour)) return null
  if (/^#(connexion|inscription)\b/i.test(retour)) return null
  return retour
}

export function lienCompte(vue: VueCompte, retour: string): string {
  const r = retourValide(retour)
  return r ? `#${vue}?${new URLSearchParams({ retour: r })}` : `#${vue}`
}

export function lireAncreCompte(ancre: string): { vue: VueCompte; retour: string | null } | null {
  const m = /^#(connexion|inscription)(?:\?(.*))?$/i.exec(ancre)
  if (!m) return null
  const vue = m[1].toLowerCase() as VueCompte
  return { vue, retour: retourValide(new URLSearchParams(m[2] ?? '').get('retour')) }
}
