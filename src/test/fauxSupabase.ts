import type { Session } from '@supabase/supabase-js'

// Faux client Supabase pour les tests : la partie auth utilisée par US04, et est_admin (US06).
type Ecouteur = (evenement: string, session: Session | null) => void

export function fausseSession(meta: Record<string, unknown> = {}): Session {
  return {
    access_token: 'jeton-de-test',
    refresh_token: 'jeton-de-test',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: '00000000-0000-0000-0000-000000000001',
      aud: 'authenticated',
      app_metadata: {},
      user_metadata: meta,
      created_at: '2026-12-02T00:00:00Z',
    },
  } as Session
}

export function creerFauxSupabase(sessionInitiale: Session | null = null, admin = false) {
  const ecouteurs = new Set<Ecouteur>()
  let courante = sessionInitiale
  const emettre = (evenement: string, session: Session | null) => {
    courante = session
    ecouteurs.forEach((e) => e(evenement, session))
  }

  const auth = {
    getSession: vi.fn(async () => ({ data: { session: courante }, error: null })),
    onAuthStateChange: vi.fn((ecouteur: Ecouteur) => {
      ecouteurs.add(ecouteur)
      return { data: { subscription: { unsubscribe: () => ecouteurs.delete(ecouteur) } } }
    }),
    signUp: vi.fn(async ({ options }: { options: { data: Record<string, unknown> } }) => {
      const session = fausseSession(options.data)
      emettre('SIGNED_IN', session)
      return { data: { user: { ...session.user, identities: [{}] }, session }, error: null }
    }),
    signInWithPassword: vi.fn(async () => {
      const session = fausseSession({ nom: 'Karim', est_loueur: true })
      emettre('SIGNED_IN', session)
      return { data: { session, user: session.user }, error: null }
    }),
    signOut: vi.fn(async () => {
      emettre('SIGNED_OUT', null)
      return { error: null }
    }),
  }
  // US06 : l'accueil connecté demande à la base si l'utilisateur est admin.
  const rpc = vi.fn(async (nom: string) =>
    nom === 'est_admin' ? { data: admin, error: null } : { data: null, error: { code: 'PGRST202' } },
  )
  return { auth, rpc }
}
