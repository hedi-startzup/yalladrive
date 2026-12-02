import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase.ts'
import { textes } from '../textes.ts'

// US04 · S'inscrire et se connecter (RG01, RG02).
// Les informations d'inscription partent avec le compte Supabase (user_metadata).
// Côté base, le déclencheur d'inscription (voir docs/decisions/0001-inscription.md)
// les recopie dans profiles, contacts, clients et loueurs, et refuse un
// téléphone hors RG02 : l'interface affiche, la base décide.

export type TypeLoueur = 'part' | 'pro'

export interface Inscription {
  nom: string
  email: string
  motDePasse: string
  telephone: string // déjà normalisé au format international (RG02)
  estClient: boolean
  estLoueur: boolean
  typeLoueur: TypeLoueur | null // obligatoire si estLoueur
  accepteEspeces: boolean
}

/** Erreur dont le message peut être montré tel quel à l'utilisateur. */
export class ErreurCompte extends Error {}

export type ResultatInscription =
  | { etat: 'connecte'; session: Session }
  | { etat: 'email_a_confirmer' }

export async function inscrire(i: Inscription): Promise<ResultatInscription> {
  const { data, error } = await supabase().auth.signUp({
    email: i.email,
    password: i.motDePasse,
    options: {
      data: {
        nom: i.nom,
        telephone: i.telephone,
        est_client: i.estClient,
        est_loueur: i.estLoueur,
        loueur_type: i.estLoueur ? i.typeLoueur : null,
        accepte_especes: i.estLoueur ? i.accepteEspeces : null,
      },
    },
  })
  if (error) throw traduire(error)
  // Avec la confirmation par e-mail activée, Supabase ne signale pas un e-mail
  // déjà pris : il renvoie un compte sans identité.
  if (data.user && data.user.identities?.length === 0) throw new ErreurCompte(textes.erreurs.dejaInscrit)
  if (data.session) return { etat: 'connecte', session: data.session }
  return { etat: 'email_a_confirmer' }
}

export async function connecter(email: string, motDePasse: string): Promise<Session> {
  const { data, error } = await supabase().auth.signInWithPassword({ email, password: motDePasse })
  if (error) throw traduire(error)
  return data.session
}

export async function deconnecter(): Promise<void> {
  const { error } = await supabase().auth.signOut()
  if (error) throw traduire(error)
}

// Message en français, sans reprendre le texte brut de Supabase (pas de donnée personnelle).
export function traduire(erreur: { code?: string; name?: string; status?: number }): ErreurCompte {
  const e = textes.erreurs
  if (erreur.name === 'AuthRetryableFetchError' || erreur.status === 0) return new ErreurCompte(e.reseau)
  switch (erreur.code) {
    case 'invalid_credentials':
      return new ErreurCompte(e.identifiants)
    case 'email_not_confirmed':
      return new ErreurCompte(e.emailNonConfirme)
    case 'user_already_exists':
    case 'email_exists':
      return new ErreurCompte(e.dejaInscrit)
    case 'weak_password':
      return new ErreurCompte(e.motDePasseFaible)
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return new ErreurCompte(e.tropDeTentatives)
    case 'validation_failed':
    case 'email_address_invalid':
      return new ErreurCompte(e.email)
    case 'unexpected_failure':
      // Le déclencheur d'inscription refuse le téléphone (RG02) : Supabase
      // renvoie alors « Database error saving new user ».
      return new ErreurCompte(e.telephone)
    default:
      return new ErreurCompte(e.inconnue)
  }
}

/** Message à afficher pour une erreur quelconque. */
export function messageErreur(erreur: unknown): string {
  return erreur instanceof ErreurCompte ? erreur.message : textes.erreurs.inconnue
}
