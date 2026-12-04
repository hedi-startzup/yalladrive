import { useCallback, useEffect, useState } from 'react'
import { mesDemandes } from './demandes.ts'
import { useEnDirect } from './enDirect.ts'

/** US17 : nombre de demandes en attente pour le badge du menu ; 0 si illisible. */
export function useDemandesEnAttente(actif: boolean): number {
  const [nombre, setNombre] = useState(0)
  const [essai, setEssai] = useState(0)
  useEnDirect(actif, useCallback(() => setEssai((n) => n + 1), []))

  useEffect(() => {
    if (!actif) return
    let encore = true
    mesDemandes()
      .then((liste) => {
        if (encore) setNombre(liste.filter((d) => d.statut === 'en_attente').length)
      })
      .catch((e: unknown) => {
        // Le badge garde sa dernière valeur ; la page « Mes demandes » montre l'erreur.
        console.warn('Badge des demandes indisponible', e instanceof Error ? e.name : '')
      })
    return () => {
      encore = false
    }
  }, [actif, essai])

  return nombre
}
