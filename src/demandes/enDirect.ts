import { useEffect } from 'react'
import { supabase } from '../lib/supabase.ts'

// US17 · Recevoir les demandes et les réponses en direct (Supabase Realtime).
// La base ne diffuse à chacun que ses lignes (RLS). Le contenu reçu n'est jamais
// affiché : il dit seulement de relire la liste, qui reste calculée par la base.

/** Plusieurs changements arrivent souvent ensemble (paiement, statut) : une seule relecture. */
const REGROUPEMENT = 300

// Un canal par table : si l'une n'est pas diffusée, l'autre continue de marcher.
const TABLES = ['reservations', 'paiements'] as const

let numero = 0

/** Prévient à chaque changement, et à chaque (re)connexion pour ne rien manquer. */
export function ecouter(surChangement: () => void): () => void {
  const client = supabase()
  let minuteur: ReturnType<typeof setTimeout> | undefined
  const prevenir = () => {
    clearTimeout(minuteur)
    minuteur = setTimeout(surChangement, REGROUPEMENT)
  }
  numero += 1
  const canaux = TABLES.map((table) =>
    client
      .channel(`en-direct-${table}-${numero}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, prevenir)
      .on('system', {}, (m: { status?: string }) => {
        if (m.status === 'ok') prevenir()
        // Sans direct, le bouton « Actualiser » prend le relais.
        else console.warn('Temps réel indisponible', table)
      })
      .subscribe(),
  )
  return () => {
    clearTimeout(minuteur)
    for (const canal of canaux) {
      client.removeChannel(canal).catch((e: unknown) => {
        console.warn('Arrêt du temps réel impossible', e instanceof Error ? e.name : '')
      })
    }
  }
}

/** surChangement doit être stable (useCallback). */
export function useEnDirect(actif: boolean, surChangement: () => void) {
  useEffect(() => (actif ? ecouter(surChangement) : undefined), [actif, surChangement])
}
