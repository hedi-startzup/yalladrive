import { useEffect, useState } from 'react'
import { textes } from '../textes.ts'
import { supabase } from '../lib/supabase.ts'
import { BUCKETS, estBaseAbsente } from '../annonce/envoyer.ts'

const t = textes.mesAnnonces

type Statut = 'en_verification' | 'en_ligne' | 'refusee'

type Annonce = {
  id: string
  marque: string
  modele: string
  annee: number
  prix_jour: number
  statut: Statut
  vehicule_photos: { emplacement: string; chemin: string }[]
}

type Etat =
  | { genre: 'chargement' }
  | { genre: 'non_connecte' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; annonces: Annonce[] }

const couleurStatut: Record<Statut, string> = {
  en_verification: 'bg-menthe/40 text-vert-fonce',
  en_ligne: 'bg-vert text-blanc',
  refusee: 'border border-rouge text-rouge',
}

const formatDinars = new Intl.NumberFormat('fr-DZ')

export default function MesAnnonces() {
  const [etat, setEtat] = useState<Etat>({ genre: 'chargement' })
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let actif = true
    async function charger() {
      const client = supabase()
      const { data: session, error: erreurSession } = await client.auth.getUser()
      if (!actif) return
      if (erreurSession || !session.user) return setEtat({ genre: 'non_connecte' })

      // RLS (US02) : le loueur voit toutes ses annonces, quel que soit leur statut.
      const { data, error } = await client
        .from('vehicules')
        .select('id, marque, modele, annee, prix_jour, statut, vehicule_photos(emplacement, chemin)')
        .eq('loueur_id', session.user.id)
        .order('created_at', { ascending: false })
      if (!actif) return
      if (error) {
        if (!estBaseAbsente(error)) console.warn('Lecture de « Mes annonces » impossible', error.code)
        return setEtat({ genre: estBaseAbsente(error) ? 'base_absente' : 'erreur' })
      }
      setEtat({ genre: 'donnees', annonces: (data ?? []) as Annonce[] })
    }
    void charger().catch((erreur: unknown) => {
      console.warn('Lecture de « Mes annonces » impossible', erreur instanceof Error ? erreur.message : erreur)
      if (actif) setEtat({ genre: 'erreur' })
    })
    return () => {
      actif = false
    }
  }, [essai])

  const recharger = () => {
    setEtat({ genre: 'chargement' })
    setEssai((n) => n + 1)
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="px-5 py-4 bg-vert text-blanc">
        <a href="#" aria-label={textes.publier.retourAccueil} className="inline-flex min-h-11 items-center font-titre text-xl font-semibold">
          {textes.nom}
        </a>
      </header>

      <main className="flex-1 px-5 py-6 max-w-xl w-full mx-auto">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-titre text-2xl font-semibold text-vert-fonce">{t.titre}</h1>
          <a href="#publier" className="inline-flex min-h-11 items-center rounded-lg bg-vert px-4 text-sm font-semibold text-blanc">
            {t.nouvelle}
          </a>
        </div>

        <div className="mt-6">
          {etat.genre === 'chargement' && <p role="status">{t.chargement}</p>}

          {etat.genre === 'non_connecte' && <Encadre texte={t.nonConnecte} />}

          {etat.genre === 'base_absente' && <Encadre texte={t.baseAbsente} />}

          {etat.genre === 'erreur' && (
            <div role="alert" className="rounded-lg border border-rouge px-3 py-3 text-rouge">
              <p>{t.erreur}</p>
              <button type="button" onClick={recharger} className="mt-2 min-h-11 rounded-lg border border-rouge px-4 font-semibold">
                {t.reessayer}
              </button>
            </div>
          )}

          {etat.genre === 'donnees' && etat.annonces.length === 0 && <Encadre texte={t.vide} />}

          {etat.genre === 'donnees' && etat.annonces.length > 0 && (
            <ul className="space-y-3">
              {etat.annonces.map((a) => {
                const photo = a.vehicule_photos.find((p) => p.emplacement === 'av34') ?? a.vehicule_photos[0]
                const urlPhoto = photo ? supabase().storage.from(BUCKETS.photos).getPublicUrl(photo.chemin).data.publicUrl : null
                return (
                  <li key={a.id} className="flex gap-3 rounded-lg border border-vert-fonce/20 p-3">
                    <div className="size-20 shrink-0 overflow-hidden rounded-md bg-menthe/20">
                      {urlPhoto && (
                        <img src={urlPhoto} alt={`${a.marque} ${a.modele} ${a.annee}`} loading="lazy" className="size-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {a.marque} {a.modele} · {a.annee}
                      </p>
                      <p className="text-sm">{formatDinars.format(a.prix_jour)} {t.parJour}</p>
                      <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${couleurStatut[a.statut]}`}>
                        {t.statuts[a.statut]}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </main>
    </div>
  )
}

function Encadre({ texte }: { texte: string }) {
  return <p className="rounded-lg bg-menthe/30 px-3 py-3">{texte}</p>
}
