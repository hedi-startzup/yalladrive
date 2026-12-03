import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase.ts'

export type EtatSession =
  | { etat: 'chargement' }
  | { etat: 'erreur' }
  | { etat: 'visiteur' }
  | { etat: 'connecte'; session: Session }

function depuis(session: Session | null): EtatSession {
  return session ? { etat: 'connecte', session } : { etat: 'visiteur' }
}

// Supabase garde la session dans le navigateur : après un rechargement de la
// page, getSession() la retrouve et l'utilisateur reste connecté (US04).
export function useSession(): EtatSession {
  const [client] = useState(() => {
    try {
      return supabase()
    } catch (erreur) {
      console.error('Configuration Supabase absente', erreur instanceof Error ? erreur.message : '')
      return null
    }
  })
  const [etat, setEtat] = useState<EtatSession>(() => (client ? { etat: 'chargement' } : { etat: 'erreur' }))

  useEffect(() => {
    if (!client) return
    let actif = true
    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (!actif) return
        if (error) {
          console.error('Lecture de la session impossible', error.code ?? error.name)
          setEtat({ etat: 'erreur' })
          return
        }
        setEtat(depuis(data.session))
      })
      .catch((erreur: unknown) => {
        console.error('Lecture de la session impossible', erreur instanceof Error ? erreur.name : '')
        if (actif) setEtat({ etat: 'erreur' })
      })

    const { data } = client.auth.onAuthStateChange((_evenement, session) => {
      if (actif) setEtat(depuis(session))
    })

    return () => {
      actif = false
      data.subscription.unsubscribe()
    }
  }, [client])

  return etat
}
