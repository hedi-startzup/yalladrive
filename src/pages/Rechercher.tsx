import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { libelleDistance } from '../autour/autour.ts'
import FiltresRecherche from '../composants/FiltresRecherche.tsx'
import { Bouton, Champ, MessageErreur } from '../composants/Formulaire.tsx'
import { AUCUN_FILTRE, filtrer, trier, type Filtres, type Tri } from '../recherche/filtres.ts'
import {
  ErreurRecherche,
  aujourdHui,
  derniereRecherche,
  libelleBadge,
  libelleLieu,
  libelleNote,
  memoriserRecherche,
  nombreVoitures,
  rechercherVoitures,
  suggererLieux,
  urlPhoto,
  verifierDates,
  type ErreurDates,
  type Lieu,
  type Voiture,
} from '../recherche/recherche.ts'
import { lienFiche } from '../fiche/fiche.ts'
import { textes } from '../textes.ts'

const t = textes.recherche
const dinars = new Intl.NumberFormat('fr-DZ')
const dateLongue = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })
const afficherDate = (iso: string) => dateLongue.format(new Date(`${iso}T12:00:00`))

type EtatSuggestions =
  | { genre: 'ferme' }
  | { genre: 'chargement' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; lieux: Lieu[] }

type EtatResultats =
  | { genre: 'attente' }
  | { genre: 'chargement' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; voitures: Voiture[]; lieu: Lieu; depart: string; retour: string }

export default function Rechercher({ lieuDemande }: { lieuDemande?: string } = {}) {
  // US19 : au retour d'une fiche, on reprend la dernière recherche.
  // Si on arrive d'une destination de l'accueil, on part plutôt du lieu cliqué.
  const [memoire] = useState(() => (lieuDemande ? null : derniereRecherche()))
  const [saisie, setSaisie] = useState(() => lieuDemande ?? (memoire ? libelleLieu(memoire.lieu) : ''))
  const [lieu, setLieu] = useState<Lieu | null>(memoire?.lieu ?? null)
  const [suggestions, setSuggestions] = useState<EtatSuggestions>({ genre: 'ferme' })
  const [actif, setActif] = useState(-1)
  const [depart, setDepart] = useState(memoire?.depart ?? '')
  const [retour, setRetour] = useState(memoire?.retour ?? '')
  const [erreurLieu, setErreurLieu] = useState<string | null>(null)
  const [erreurDates, setErreurDates] = useState<ErreurDates | null>(null)
  const [resultats, setResultats] = useState<EtatResultats>(memoire ? { genre: 'chargement' } : { genre: 'attente' })
  const idListe = useId()

  useEffect(() => {
    if (!memoire) return
    let encore = true
    rechercherVoitures(memoire.lieu, memoire.depart, memoire.retour)
      .then((voitures) => {
        if (encore) setResultats({ genre: 'donnees', voitures, ...memoire })
      })
      .catch((e: unknown) => {
        if (encore) setResultats({ genre: e instanceof ErreurRecherche && e.raison === 'base_absente' ? 'base_absente' : 'erreur' })
      })
    return () => {
      encore = false
    }
  }, [memoire])

  // Suggestions RG15, demandées à la base 250 ms après la dernière frappe.
  useEffect(() => {
    const texte = saisie.trim()
    if (lieu || texte.length < 2) return
    let encore = true
    const minuterie = setTimeout(() => {
      setSuggestions({ genre: 'chargement' })
      suggererLieux(texte)
        .then((lieux) => {
          if (encore) setSuggestions({ genre: 'donnees', lieux })
        })
        .catch((e: unknown) => {
          if (!(e instanceof ErreurRecherche)) console.warn('Suggestion de lieux impossible')
          if (encore) setSuggestions({ genre: 'erreur' })
        })
    }, 250)
    return () => {
      encore = false
      clearTimeout(minuterie)
    }
  }, [saisie, lieu])

  // Lieu venu de l'accueil : s'il existe tel quel dans la base, on le choisit tout seul.
  useEffect(() => {
    if (!lieuDemande || lieu || suggestions.genre !== 'donnees') return
    const exact = suggestions.lieux.filter((l) => l.nom_fr.toLowerCase() === lieuDemande.toLowerCase())
    // « Oran » existe comme wilaya et comme ville : on prend la wilaya, plus large.
    const retenu = exact.length === 1 ? exact[0] : exact.find((l) => l.type === 'wilaya')
    if (retenu) choisir(retenu)
  }, [suggestions, lieuDemande, lieu])

  function taper(valeur: string) {
    setSaisie(valeur)
    setLieu(null)
    setActif(-1)
    setErreurLieu(null)
    if (valeur.trim().length < 2) setSuggestions({ genre: 'ferme' })
  }

  function choisir(l: Lieu) {
    setLieu(l)
    setSaisie(libelleLieu(l))
    setSuggestions({ genre: 'ferme' })
    setActif(-1)
    setErreurLieu(null)
  }

  const lieuxProposes = suggestions.genre === 'donnees' ? suggestions.lieux : []

  function clavier(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' && lieuxProposes.length > 0) {
      e.preventDefault()
      setActif((i) => (i + 1) % lieuxProposes.length)
    } else if (e.key === 'ArrowUp' && lieuxProposes.length > 0) {
      e.preventDefault()
      setActif((i) => (i <= 0 ? lieuxProposes.length - 1 : i - 1))
    } else if (e.key === 'Enter' && actif >= 0 && lieuxProposes[actif]) {
      e.preventDefault()
      choisir(lieuxProposes[actif])
    } else if (e.key === 'Escape') {
      setSuggestions({ genre: 'ferme' })
    }
  }

  async function lancer(lieuChoisi: Lieu, d: string, r: string) {
    setResultats({ genre: 'chargement' })
    try {
      const voitures = await rechercherVoitures(lieuChoisi, d, r)
      setResultats({ genre: 'donnees', voitures, lieu: lieuChoisi, depart: d, retour: r })
      memoriserRecherche({ lieu: lieuChoisi, depart: d, retour: r })
    } catch (e) {
      setResultats({ genre: e instanceof ErreurRecherche && e.raison === 'base_absente' ? 'base_absente' : 'erreur' })
    }
  }

  function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const pbDates = verifierDates(depart, retour)
    setErreurLieu(lieu ? null : t.erreurs.lieu)
    setErreurDates(pbDates)
    if (!lieu || pbDates) return
    void lancer(lieu, depart, retour)
  }

  const ouverte = suggestions.genre !== 'ferme'
  const jour = aujourdHui()

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="entete">
        <a href="#" aria-label={textes.publier.retourAccueil} className="logo">
          {textes.nom}
        </a>
      </header>
      <div className="bandeau-photo px-5 pb-24 pt-12">
        <img src="/photos/route.webp" alt="" />
        <h1 className="titre-choc mx-auto w-full max-w-xl text-5xl">{t.titre}</h1>
      </div>
      <main className="relative -mt-16 flex-1 px-5 pb-8 max-w-xl w-full mx-auto flex flex-col gap-6">
        <form className="flex flex-col gap-4 rounded-3xl bg-blanc p-5 shadow-xl shadow-vert-fonce/10" onSubmit={soumettre} noValidate>
          <div className="relative flex flex-col gap-1">
            <label htmlFor="recherche-lieu" className="font-semibold">
              {t.lieu}
            </label>
            <input
              id="recherche-lieu"
              role="combobox"
              aria-expanded={ouverte}
              aria-controls={idListe}
              aria-autocomplete="list"
              aria-activedescendant={actif >= 0 ? `${idListe}-${actif}` : undefined}
              aria-describedby={`recherche-lieu-aide${erreurLieu ? ' recherche-lieu-erreur' : ''}`}
              aria-invalid={erreurLieu ? true : undefined}
              autoComplete="off"
              className={`min-h-11 px-3 rounded-lg border bg-blanc ${erreurLieu ? 'border-rouge' : 'border-vert-fonce/30'}`}
              value={saisie}
              onChange={(e) => taper(e.target.value)}
              onKeyDown={clavier}
            />
            <p id="recherche-lieu-aide" className="text-sm text-vert-fonce/70">
              {t.aideLieu}
            </p>
            {erreurLieu && (
              <p id="recherche-lieu-erreur" className="text-sm text-rouge">
                {erreurLieu}
              </p>
            )}
            {ouverte && (
              <div className="rounded-lg border border-vert-fonce/20 bg-blanc shadow-sm">
                {suggestions.genre === 'chargement' && <p role="status" className="px-3 py-2">{t.suggestionsChargement}</p>}
                {suggestions.genre === 'erreur' && <p role="alert" className="px-3 py-2 text-rouge">{t.suggestionsErreur}</p>}
                {suggestions.genre === 'donnees' && lieuxProposes.length === 0 && (
                  <p role="status" className="px-3 py-2">{t.suggestionsVide}</p>
                )}
                <ul id={idListe} role="listbox" aria-label={t.lieu}>
                  {lieuxProposes.map((l, i) => (
                    <li
                      key={`${l.type}-${l.id}`}
                      id={`${idListe}-${i}`}
                      role="option"
                      aria-selected={i === actif}
                      className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 ${i === actif ? 'bg-menthe/40' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => choisir(l)}
                    >
                      <span>
                        <span className="font-semibold">{libelleLieu(l)}</span>
                        <span className="block text-sm text-vert-fonce/70">{t.types[l.type]}</span>
                      </span>
                      <span className="shrink-0 text-sm">{nombreVoitures(l.voitures)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Champ id="recherche-depart" libelle={t.depart} type="date" min={jour} value={depart}
              onChange={(e) => setDepart(e.target.value)}
              erreur={erreurDates && erreurDates !== 'retourAvantDepart' ? t.erreurs[erreurDates] : null} />
            <Champ id="recherche-retour" libelle={t.retour} type="date" min={depart || jour} value={retour}
              onChange={(e) => setRetour(e.target.value)}
              erreur={erreurDates === 'retourAvantDepart' ? t.erreurs.retourAvantDepart : null} />
          </div>

          <Bouton type="submit" disabled={resultats.genre === 'chargement'}>
            {t.rechercher}
          </Bouton>
        </form>

        <a href="#autour" className="inline-flex min-h-11 items-center text-vert underline underline-offset-2">
          {t.versAutour}
        </a>

        <Resultats etat={resultats} reessayer={() => {
          if (lieu) void lancer(lieu, depart, retour)
        }} />
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function Resultats({ etat, reessayer }: { etat: EtatResultats; reessayer: () => void }) {
  if (etat.genre === 'attente') return null
  if (etat.genre === 'chargement') return <p role="status">{t.chargement}</p>
  if (etat.genre === 'base_absente') return <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{t.baseAbsente}</p>
  if (etat.genre === 'erreur') {
    return (
      <div className="flex flex-col gap-3">
        <MessageErreur>{t.erreur}</MessageErreur>
        <Bouton variante="lien" onClick={reessayer}>{t.reessayer}</Bouton>
      </div>
    )
  }
  if (etat.voitures.length === 0) {
    return (
      <p role="status" className="rounded-2xl border border-vert-fonce/10 bg-blanc px-4 py-5">
        {t.vide
          .replace('{lieu}', libelleLieu(etat.lieu))
          .replace('{depart}', afficherDate(etat.depart))
          .replace('{retour}', afficherDate(etat.retour))}
      </p>
    )
  }
  return <ListeVoitures etat={etat} />
}

// US10 : démontée pendant une recherche, elle repart donc sans filtre à chaque nouveau résultat.
function ListeVoitures({ etat }: { etat: Extract<EtatResultats, { genre: 'donnees' }> }) {
  const [filtres, setFiltres] = useState<Filtres>(AUCUN_FILTRE)
  const [tri, setTri] = useState<Tri>('prix')
  const fournie = etat.voitures.some((v) => typeof v.distance_km === 'number')
  const triActif: Tri = tri === 'proche' && !fournie ? 'prix' : tri
  const voitures = trier(filtrer(etat.voitures, filtres), triActif)
  const n = voitures.length
  return (
    <section className="flex flex-col gap-4" aria-labelledby="recherche-nombre">
      <FiltresRecherche voitures={etat.voitures} filtres={filtres} tri={triActif} changerFiltres={setFiltres} changerTri={setTri} />
      <h2 id="recherche-nombre" aria-live="polite" className="font-titre text-xl font-bold">
        {n === 0 ? textes.filtres.aucun : n === 1 ? t.resultats.une : t.resultats.plusieurs.replace('{n}', String(n))}
      </h2>
      <ul className="flex flex-col gap-4">
        {voitures.map((v) => (
          <li key={v.id}>
            <CarteVoiture voiture={v} distance={triActif === 'proche' && typeof v.distance_km === 'number' ? libelleDistance(v.distance_km) : undefined} lien={lienFiche(v.id, { depart: etat.depart, retour: etat.retour })} />
          </li>
        ))}
      </ul>
    </section>
  )
}

// Sans dates (Autour de moi, US12) : ni jours ni total ; avec une distance à la place.
type CarteProps = {
  voiture: Omit<Voiture, 'jours' | 'total'> & Partial<Pick<Voiture, 'jours' | 'total'>>
  lien?: string
  distance?: string
}

export function CarteVoiture({ voiture: v, lien, distance }: CarteProps) {
  const badge = libelleBadge(v.badge)
  const titre = `${v.marque} ${v.modele}`
  return (
    <article className="relative overflow-hidden rounded-2xl border border-vert-fonce/10 bg-blanc bg-blanc">
      {v.photo ? (
        <img src={urlPhoto(v.photo)} alt={`${titre} ${v.annee}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
      ) : (
        <div className="grid aspect-[4/3] w-full place-items-center bg-menthe/30 text-vert-fonce/70">{t.photoAbsente}</div>
      )}
      <div className="flex flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-titre text-lg font-bold">
            {lien ? (
              // Le lien couvre toute la carte (after:inset-0) : un seul arrêt au clavier.
              <a href={lien} className="after:absolute after:inset-0 after:content-['']">
                {titre} <span className="font-texte text-base font-normal text-vert-fonce/70">{v.annee}</span>
              </a>
            ) : (
              <>
                {titre} <span className="font-texte text-base font-normal text-vert-fonce/70">{v.annee}</span>
              </>
            )}
          </h3>
          {badge && <span className="shrink-0 rounded-full bg-menthe px-3 py-1 text-sm font-semibold">{badge}</span>}
        </div>
        <p className="text-sm">
          {v.loueur_nom} · {v.loueur_type === 'pro' ? t.agence : t.particulier} · {libelleNote(v.note, v.avis)}
        </p>
        <p>
          <span className="text-xl font-semibold">{dinars.format(v.prix_jour)}</span> {t.parJour}
        </p>
        {v.total != null && v.jours != null && (
          <p className="font-semibold">
            {(v.jours === 1 ? t.totalPourUn : t.totalPour.replace('{n}', String(v.jours))).replace('{montant}', dinars.format(v.total))}
          </p>
        )}
        {distance && <p className="text-sm font-semibold text-vert">{distance}</p>}
      </div>
    </article>
  )
}
