import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Seules l'adresse du projet et la clé publique sont lues ici : jamais de clé secrète dans l'interface.
const adresse = import.meta.env.VITE_SUPABASE_URL
const clePublique = import.meta.env.VITE_SUPABASE_ANON_KEY

let client: SupabaseClient | null = null

export function supabase(): SupabaseClient {
  if (!adresse || !clePublique) {
    throw new Error('VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY doivent être renseignées (fichier .env ou réglages Vercel).')
  }
  client ??= createClient(adresse, clePublique)
  return client
}
