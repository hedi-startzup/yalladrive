import { useEffect, useState } from 'react'
import { Bouton, MessageErreur } from '../composants/Formulaire.tsx'
import {
  RAYON_DEPART,
  RAYON_MAX,
  RAYON_MIN,
  centreDuLieu,
  demanderPosition,
  libelleDistance,
  rayonElargi,
  voituresAutour,
  type ErreurPosition,
  type Position,
  type VoitureProche,
} from '../autour/autour.ts'
import { ErreurRecherche, libelleLieu, nombreVoitures, suggererLieux, type Lieu } from '../recherche/recherche.ts'
import { lienFiche } from '../fiche/fiche.ts'
import { CarteVoiture } from './Rechercher.tsx'
import { textes } from '../textes.ts'

const t = textes.autour

// D'où l'on cherche : la position du téléphone, ou un lieu choisi dans les suggestions.
type Origine = { genre: 'position'; position: Position } | { genre: 'lieu'; lieu: Lieu; position: Position }

type EtatPosition = 'repos' | 'en_cours' | ErreurPosition

type EtatSuggestions =
  | { genre: 'ferme' }
  | { genre: 'chargement' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; lieux: Lieu[] }

// Réponse de la base pour une recherche donnée (cle) ; une autre cle = chargement en cours.
type Reponse =
  | { cle: string; genre: 'donnees'; voitures: VoitureProche[] }
  | { cle: string; genre: 'base_absente' }
  | { cle: string; genre: 'erreur' }

function cleDe(o: Origine, rayon: number, essai: number): string {
  return `${o.position.lat}|${o.position.lng}|${rayon}|${essai}`
}

export default function AutourDeMoi() {
  const [origine, setOrigine] = useState<Origine | null>(null)
  const [etatPosition, setEtatPosition] = useState<EtatPosition>('repos')
  const [saisie, setSaisie] = useState('')
  const [suggestions, setSuggestions] = useState<EtatSuggestions>({ genre: 'ferme' })
  const [erreurLieu, setErreurLieu] = useState<string | null>(null)
  // rayon suit le curseur ; rayonCherche suit 300 ms plus tard, pour ne pas interroger la base à chaque cran.
  const [rayon, setRayon] = useState(RAYON_DEPART)
  const [rayonCherche, setRayonCherche] = useState(RAYON_DEPART)
  const [essai, setEssai] = useState(0)
  const [reponse, setReponse] = useState<Reponse | null>(null)

  useEffect(() => {
    if (rayon === rayonCherche) return
    const minuterie = setTimeout(() => setRayonCherche(rayon), 300)
    return () => clearTimeout(minuterie)
  }, [rayon, rayonCherche])

  // RG16 : la base renvoie les voitures du rayon, triées par distance.
  useEffect(() => {
    if (!origine) return
    const cle = cleDe(origine, rayonCherche, essai)
    let encore = true
    voituresAutour(origine.position, rayonCherche)
      .then((voitures) => {
        if (encore) setReponse({ cle, genre: 'donnees', voitures })
      })
      .catch((e: unknown) => {
        if (encore) setReponse({ cle, genre: e instanceof ErreurRecherche && e.raison === 'base_absente' ? 'base_absente' : 'erreur' })
      })
    return () => {
      encore = false
    }
  }, [origine, rayonCherche, essai])

  // Suggestions de lieux (RG15), 250 ms après la dernière frappe.
  useEffect(() => {
    const texte = saisie.trim()
    if (texte.length < 2) return
    let encore = true
    const minuterie = setTimeout(() => {
      setSuggestions({ genre: 'chargement' })
      suggererLieux(texte)
        .then((lieux) => {
          if (encore) setSuggestions({ genre: 'donnees', lieux })
        })
        .catch(() => {
          if (encore) setSuggestions({ genre: 'erreur' })
        })
    }, 250)
    return () => {
      encore = false
      clearTimeout(minuterie)
    }
  }, [saisie])

  async function utiliserPosition() {
    setEtatPosition('en_cours')
    setErreurLieu(null)
    try {
      const position = await demanderPosition()
      setOrigine({ genre: 'position', position })
      setEtatPosition('repos')
    } catch (e) {
      setEtatPosition(e === 'refusee' ? 'refusee' : 'indisponible')
    }
  }

  function taper(valeur: string) {
    setSaisie(valeur)
    setErreurLieu(null)
    if (valeur.trim().length < 2) setSuggestions({ genre: 'ferme' })
  }

  async function choisir(lieu: Lieu) {
    setSuggestions({ genre: 'ferme' })
    setSaisie(libelleLieu(lieu))
    setErreurLieu(null)
    try {
      const position = await centreDuLieu(lieu)
      if (!position) {
        setErreurLieu(t.lieuInconnu)
        return
      }
      setOrigine({ genre: 'lieu', lieu, position })
    } catch (e) {
      setErreurLieu(e instanceof ErreurRecherche && e.raison === 'base_absente' ? t.baseAbsente : t.erreur)
    }
  }

  function changerDeLieu() {
    setOrigine(null)
    setSaisie('')
    setSuggestions({ genre: 'ferme' })
    setEtatPosition('repos')
  }

  function elargir(km: number) {
    setRayon(km)
    setRayonCherche(km)
  }

  const cle = origine ? cleDe(origine, rayonCherche, essai) : null
  const resultat = reponse && reponse.cle === cle ? reponse : null

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="px-5 py-4 bg-vert text-blanc">
        <a href="#" aria-label={textes.publier.retourAccueil} className="inline-flex min-h-11 items-center font-titre text-xl font-semibold">
          {textes.nom}
        </a>
      </header>
      <main className="flex-1 px-5 py-8 max-w-xl w-full mx-auto flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-titre text-3xl font-semibold">{t.titre}</h1>
          <p className="text-sm text-vert-fonce/70">{t.intro}</p>
        </div>

        {origine ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              {origine.genre === 'position' ? t.positionUtilisee : t.autourDe.replace('{lieu}', libelleLieu(origine.lieu))}
            </p>
            <Bouton variante="lien" onClick={changerDeLieu}>{t.changer}</Bouton>
          </div>
        ) : (
          <section className="flex flex-col gap-4" aria-label={t.titre}>
            <Bouton onClick={() => void utiliserPosition()} disabled={etatPosition === 'en_cours'}>
              {t.utiliserPosition}
            </Bouton>
            {etatPosition === 'en_cours' && <p role="status">{t.positionEnCours}</p>}
            {(etatPosition === 'refusee' || etatPosition === 'indisponible') && (
              <p role="alert" className="rounded-lg bg-menthe/40 px-3 py-2">
                {etatPosition === 'refusee' ? t.positionRefusee : t.positionIndisponible}
              </p>
            )}

            <p className="text-center text-sm text-vert-fonce/70">{t.ou}</p>

            <ChoixLieu
              saisie={saisie}
              suggestions={suggestions}
              erreur={erreurLieu}
              taper={taper}
              choisir={(l) => void choisir(l)}
            />
          </section>
        )}

        <div className="flex flex-col gap-1">
          <label htmlFor="autour-rayon" className="font-semibold">
            {t.rayon.replace('{km}', String(rayon))}
          </label>
          <input
            id="autour-rayon"
            type="range"
            min={RAYON_MIN}
            max={RAYON_MAX}
            step={1}
            value={rayon}
            onChange={(e) => setRayon(Number(e.target.value))}
            className="min-h-11 w-full accent-vert"
          />
        </div>

        {origine && (
          <Resultats
            resultat={resultat}
            rayon={rayonCherche}
            elargir={elargir}
            reessayer={() => setEssai((n) => n + 1)}
          />
        )}
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function ChoixLieu({
  saisie,
  suggestions,
  erreur,
  taper,
  choisir,
}: {
  saisie: string
  suggestions: EtatSuggestions
  erreur: string | null
  taper: (valeur: string) => void
  choisir: (lieu: Lieu) => void
}) {
  const r = textes.recherche
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="autour-ville" className="font-semibold">
        {t.ville}
      </label>
      <input
        id="autour-ville"
        autoComplete="off"
        aria-describedby={`autour-ville-aide${erreur ? ' autour-ville-erreur' : ''}`}
        aria-invalid={erreur ? true : undefined}
        className={`min-h-11 px-3 rounded-lg border bg-blanc ${erreur ? 'border-rouge' : 'border-vert-fonce/30'}`}
        value={saisie}
        onChange={(e) => taper(e.target.value)}
      />
      <p id="autour-ville-aide" className="text-sm text-vert-fonce/70">
        {t.aideVille}
      </p>
      {erreur && (
        <p id="autour-ville-erreur" className="text-sm text-rouge">
          {erreur}
        </p>
      )}
      {suggestions.genre === 'chargement' && <p role="status">{r.suggestionsChargement}</p>}
      {suggestions.genre === 'erreur' && <p role="alert" className="text-rouge">{r.suggestionsErreur}</p>}
      {suggestions.genre === 'donnees' && suggestions.lieux.length === 0 && <p role="status">{r.suggestionsVide}</p>}
      {suggestions.genre === 'donnees' && suggestions.lieux.length > 0 && (
        <ul className="rounded-lg border border-vert-fonce/20 bg-blanc" aria-label={t.ville}>
          {suggestions.lieux.map((l) => (
            <li key={`${l.type}-${l.id}`}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left"
                onClick={() => choisir(l)}
              >
                <span>
                  <span className="font-semibold">{libelleLieu(l)}</span>
                  <span className="block text-sm text-vert-fonce/70">{r.types[l.type]}</span>
                </span>
                <span className="shrink-0 text-sm">{nombreVoitures(l.voitures)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Resultats({
  resultat,
  rayon,
  elargir,
  reessayer,
}: {
  resultat: Reponse | null
  rayon: number
  elargir: (km: number) => void
  reessayer: () => void
}) {
  if (!resultat) return <p role="status">{t.chargement}</p>
  if (resultat.genre === 'base_absente') return <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{t.baseAbsente}</p>
  if (resultat.genre === 'erreur') {
    return (
      <div className="flex flex-col gap-3">
        <MessageErreur>{t.erreur}</MessageErreur>
        <Bouton variante="lien" onClick={reessayer}>{t.reessayer}</Bouton>
      </div>
    )
  }
  if (resultat.voitures.length === 0) {
    const plus = rayonElargi(rayon)
    return (
      <div role="status" className="flex flex-col gap-3 rounded-lg border border-vert-fonce/20 px-3 py-4">
        <p>{plus ? t.vide.replace('{km}', String(rayon)) : t.videMax}</p>
        {plus && <Bouton onClick={() => elargir(plus)}>{t.elargir.replace('{km}', String(plus))}</Bouton>}
      </div>
    )
  }
  const n = resultat.voitures.length
  return (
    <section className="flex flex-col gap-4" aria-labelledby="autour-nombre" aria-live="polite">
      <h2 id="autour-nombre" className="font-titre text-xl font-semibold">
        {(n === 1 ? t.resultats.une : t.resultats.plusieurs.replace('{n}', String(n))).replace('{km}', String(rayon))}
      </h2>
      <ul className="flex flex-col gap-4">
        {resultat.voitures.map((v) => (
          <li key={v.id}>
            <CarteVoiture voiture={v} lien={lienFiche(v.id)} distance={libelleDistance(v.distance_km)} />
          </li>
        ))}
      </ul>
    </section>
  )
}
