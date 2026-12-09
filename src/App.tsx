import { useEffect, useState } from 'react'
import { Bouton, MessageErreur } from './composants/Formulaire.tsx'
import AccueilConnecte from './ecrans/AccueilConnecte.tsx'
import Connexion from './ecrans/Connexion.tsx'
import Inscription from './ecrans/Inscription.tsx'
import { useSession } from './lib/useSession.ts'
import { textes } from './textes.ts'
import PublierAnnonce from './pages/PublierAnnonce.tsx'
import MesAnnonces from './pages/MesAnnonces.tsx'
import Rechercher from './pages/Rechercher.tsx'
import AutourDeMoi from './pages/AutourDeMoi.tsx'
import FicheVoiture from './pages/FicheVoiture.tsx'
import { lireAncreFiche } from './fiche/fiche.ts'
import DemanderReservation from './pages/DemanderReservation.tsx'
import MesDemandes from './pages/MesDemandes.tsx'
import MesReservations from './pages/MesReservations.tsx'
import { lireAncrePaiement, lireAncreReservation } from './reservation/reservation.ts'
import PaiementAcompte from './pages/PaiementAcompte.tsx'
import Noter from './pages/Noter.tsx'
import { lireAncreNotation } from './notes/notes.ts'
import BackOffice from './pages/BackOffice.tsx'
import MesDocuments from './pages/MesDocuments.tsx'
import { lireAncreCompte } from './lib/retour.ts'

// Navigation provisoire par ancre (#publier) en attendant le routeur choisi par l'équipe.
function useAncre(): string {
  const [ancre, setAncre] = useState(() => window.location.hash)
  useEffect(() => {
    const suivre = () => setAncre(window.location.hash)
    window.addEventListener('hashchange', suivre)
    return () => window.removeEventListener('hashchange', suivre)
  }, [])
  return ancre
}

type Vue = 'accueil' | 'connexion' | 'inscription'

export default function App() {
  const ancre = useAncre()
  if (ancre === '#publier') return <PublierAnnonce />
  if (ancre === '#mes-annonces') return <MesAnnonces />
  if (ancre === '#catalogue') return <Rechercher />
  // Test : lien d'une destination (#catalogue?lieu=Hydra) → recherche pré-remplie.
  if (ancre.startsWith('#catalogue?')) {
    const lieuDemande = new URLSearchParams(ancre.slice('#catalogue?'.length)).get('lieu') ?? undefined
    return <Rechercher key={ancre} lieuDemande={lieuDemande} />
  }
  if (ancre === '#autour') return <AutourDeMoi />
  if (ancre === '#mes-reservations') return <MesReservations />
  if (ancre === '#mes-demandes') return <MesDemandes />
  if (ancre === '#admin') return <BackOffice />
  if (ancre === '#documents') return <MesDocuments />
  const notation = lireAncreNotation(ancre)
  if (notation) return <Noter key={ancre} id={notation} />
  const paiement = lireAncrePaiement(ancre)
  if (paiement) return <PaiementAcompte key={ancre} id={paiement} />
  const demande = lireAncreReservation(ancre)
  if (demande) return <DemanderReservation key={ancre} id={demande.id} dates={demande.dates} />
  const fiche = lireAncreFiche(ancre)
  if (fiche) return <FicheVoiture key={ancre} id={fiche.id} dates={fiche.dates} />
  // US14 : connexion ou création de compte demandée par une page (ex. réserver).
  const compte = lireAncreCompte(ancre)
  if (compte) return <Compte key={ancre} vueInitiale={compte.vue} retour={compte.retour} />
  return <Compte />
}

// US04 : accueil du visiteur, inscription, connexion et accueil connecté.
// Avec un retour (#connexion?retour=…), une fois connecté on revient sur la
// page qui l'a demandé, par exemple la réservation en cours.
function Compte({ vueInitiale = 'accueil', retour = null }: { vueInitiale?: Vue; retour?: string | null }) {
  const session = useSession()
  const [vue, setVue] = useState<Vue>(vueInitiale)
  const [information, setInformation] = useState<string | null>(retour ? textes.compte.connexionPourReserver : null)
  const connecte = session.etat === 'connecte'

  useEffect(() => {
    if (connecte && retour) window.location.replace(retour)
  }, [connecte, retour])

  function aller(v: Vue) {
    setInformation(null)
    setVue(v)
  }

  let contenu
  if (session.etat === 'chargement' || (connecte && retour)) {
    contenu = <p role="status">{textes.chargement}</p>
  } else if (session.etat === 'erreur') {
    contenu = <MessageErreur>{textes.erreurConfiguration}</MessageErreur>
  } else if (session.etat === 'connecte') {
    contenu = <AccueilConnecte session={session.session} apresDeconnexion={() => aller('accueil')} />
  } else if (vue === 'connexion') {
    contenu = <Connexion versInscription={() => aller('inscription')} information={information} />
  } else if (vue === 'inscription') {
    contenu = (
      <Inscription
        versConnexion={() => aller('connexion')}
        emailAConfirmer={() => {
          setVue('connexion')
          setInformation(textes.compte.verifierEmail)
        }}
      />
    )
  } else {
    contenu = <AccueilVisiteur versConnexion={() => aller('connexion')} versInscription={() => aller('inscription')} />
  }

  const vitrine = session.etat === 'visiteur' && vue === 'accueil'

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="entete">
        <a href="#" aria-label={textes.publier.retourAccueil} className="logo" onClick={() => aller('accueil')}>
          {textes.nom}
        </a>
      </header>
      {vitrine ? (
        <main className="flex-1">{contenu}</main>
      ) : (
        <main className="flex-1 px-5 py-8 max-w-xl w-full mx-auto">{contenu}</main>
      )}
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">
        {textes.pied}
        {vitrine && <span className="mt-1 block text-xs">{textes.credits}</span>}
      </footer>
    </div>
  )
}

function AccueilVisiteur({ versConnexion, versInscription }: { versConnexion: () => void; versInscription: () => void }) {
  const r = textes.carteRecherche
  return (
    <>
      {/* Bandeau photo plein écran et titre en majuscules, à la manière des grands loueurs. */}
      <section className="bandeau-photo px-5 pb-28 pt-14">
        <img src="/photos/accueil-desert.webp" alt="" fetchPriority="high" />
        <div className="mx-auto max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-menthe">{textes.surtitre}</p>
          <h1 className="titre-choc mt-4 text-6xl">
            {textes.accroche[0]} <span className="block text-menthe">{textes.accroche[1]}</span>
          </h1>
          <p className="mt-5 max-w-sm text-lg text-blanc/85">{textes.promesse}</p>
        </div>
      </section>

      <div className="mx-auto -mt-20 flex max-w-xl flex-col gap-8 px-5 pb-10">
        {/* Carte de recherche qui chevauche la photo. */}
        <a href="#catalogue" aria-label={textes.action} className="relative block rounded-3xl bg-blanc p-4 shadow-2xl shadow-vert-fonce/20">
          <span className="grid grid-cols-2 gap-3">
            <span className="rounded-2xl border border-vert-fonce/10 px-4 py-3">
              <span className="block text-xs font-semibold text-vert-fonce/60">{r.ou}</span>
              <span className="block font-semibold">{r.ouExemple}</span>
            </span>
            <span className="rounded-2xl border border-vert-fonce/10 px-4 py-3">
              <span className="block text-xs font-semibold text-vert-fonce/60">{r.quand}</span>
              <span className="block font-semibold">{r.quandExemple}</span>
            </span>
          </span>
          <span className="btn-plein mt-3 w-full">{textes.action}</span>
        </a>

        <Gamme />

        <Destinations />

        <ol className="grid gap-3">
          {textes.etapes.map((etape, i) => (
            <li key={etape} className="flex items-center gap-4 rounded-2xl bg-blanc px-4 py-4 font-semibold shadow-sm">
              <span aria-hidden="true" className="font-titre text-3xl font-extrabold text-vert/30">
                {String(i + 1).padStart(2, '0')}
              </span>
              {etape}
            </li>
          ))}
        </ol>

        <Offre photo="/photos/route.webp" offre={textes.offres.partout} lien="#autour" />
        <Offre photo="/photos/cles.webp" offre={textes.offres.loueur} lien="#publier" />

        <div className="flex flex-col gap-3">
          <Bouton onClick={versInscription}>{textes.compte.creerCompte}</Bouton>
          <Bouton variante="lien" onClick={versConnexion}>
            {textes.compte.seConnecter}
          </Bouton>
        </div>
      </div>
    </>
  )
}

/** Les catégories de voitures en photo, à faire défiler du doigt. */
function Gamme() {
  const g = textes.gamme
  return (
    <section aria-labelledby="gamme" className="flex flex-col gap-4">
      <div>
        <h2 id="gamme" className="titre-choc text-4xl">
          {g.titre[0]} <span className="block text-vert">{g.titre[1]}</span>
        </h2>
        <p className="mt-2 text-vert-fonce/75">{g.intro}</p>
      </div>
      <ul className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none]">
        {g.categories.map((c) => (
          <li key={c.code} className="w-64 shrink-0 snap-start">
            <a
              href="#catalogue"
              className="group flex h-full flex-col overflow-hidden rounded-3xl bg-blanc shadow-sm transition hover:shadow-lg"
            >
              <span className="block aspect-[4/3] overflow-hidden bg-vert-fonce/5">
                <img
                  src={`/photos/${c.code}.webp`}
                  alt=""
                  loading="lazy"
                  width={640}
                  height={480}
                  className="size-full object-cover transition duration-500 group-hover:scale-105"
                />
              </span>
              <span className="flex flex-1 flex-col gap-1 p-4">
                <span className="titre-choc text-2xl">{c.nom}</span>
                <span className="text-sm text-vert-fonce/75">{c.texte}</span>
                <span className="mt-2 text-sm font-semibold text-vert">
                  {g.voir} <span aria-hidden="true">→</span>
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Destinations : une carte par grande ville avec ses lieux, à faire défiler du doigt. */
function Destinations() {
  const d = textes.destinations
  const [choix, setChoix] = useState(0)
  const [ouvert, setOuvert] = useState(false)
  const v = d.villes[choix]
  return (
    <section aria-labelledby="destinations" className="flex flex-col gap-4">
      <div>
        <h2 id="destinations" className="titre-choc text-4xl">
          {d.titre[0]} <span className="block text-vert">{d.titre[1]}</span>
        </h2>
        <p className="mt-2 text-vert-fonce/75">{d.intro}</p>
      </div>

      {/* Menu déroulant : on choisit la ville, la carte en dessous change. */}
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={ouvert}
          aria-label={`${d.choisirVille} : ${v.nom}`}
          onClick={() => setOuvert((o) => !o)}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-blanc px-4 text-left shadow-sm"
        >
          <img src={v.photo} alt="" referrerPolicy="no-referrer" className="size-9 rounded-full object-cover" />
          <span className="flex-1">
            <span className="block text-xs font-semibold text-vert-fonce/60">{d.choisirVille}</span>
            <span className="block font-semibold">{v.nom}</span>
          </span>
          <span aria-hidden="true" className={`text-vert transition ${ouvert ? 'rotate-180' : ''}`}>▾</span>
        </button>
        {ouvert && (
          <ul role="listbox" aria-label={d.choisirVille} className="absolute inset-x-0 top-full z-10 mt-2 max-h-80 overflow-y-auto rounded-2xl bg-blanc p-2 shadow-2xl shadow-vert-fonce/20">
            {d.villes.map((ville, i) => (
              <li key={ville.nom} role="option" aria-selected={i === choix}>
                <button
                  type="button"
                  onClick={() => {
                    setChoix(i)
                    setOuvert(false)
                  }}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-menthe/30 ${i === choix ? 'bg-menthe/40 font-semibold' : ''}`}
                >
                  <img src={ville.photo} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-8 rounded-full object-cover" />
                  <span className="flex-1">{ville.nom}</span>
                  <span className="text-xs text-vert-fonce/60">
                    {d.wilaya} {String(ville.wilaya).padStart(2, '0')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <article className="overflow-hidden rounded-3xl bg-blanc shadow-sm">
        <div className="bandeau-photo flex aspect-[16/10] flex-col justify-end px-5 py-4">
          <img src={v.photo} alt="" referrerPolicy="no-referrer" style={'cadrage' in v ? { objectPosition: v.cadrage } : undefined} />
          <span className="block text-xs font-semibold uppercase tracking-[0.2em] text-menthe">
            {d.wilaya} {String(v.wilaya).padStart(2, '0')}
          </span>
          <span className="titre-choc mt-1 block text-4xl">{v.nom}</span>
          <span className="mt-1 block text-[10px] text-blanc/60">© {v.credit}</span>
        </div>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 p-4">
          {v.lieux.map((l) => (
            <li key={l}>
              <a href={`#catalogue?lieu=${encodeURIComponent(l)}`} className="flex min-h-11 items-center text-sm font-medium text-vert hover:underline">
                {l}
              </a>
            </li>
          ))}
        </ul>
      </article>
    </section>
  )
}

type TexteOffre = { titre: readonly [string, string]; texte: string; action: string }

/** Tuile d'offre : photo pleine largeur, titre en majuscules, bouton pilule. */
function Offre({ photo, offre, lien }: { photo: string; offre: TexteOffre; lien: string }) {
  return (
    <section className="bandeau-photo flex min-h-80 flex-col justify-end rounded-3xl p-6">
      <img src={photo} alt="" loading="lazy" />
      <h2 className="titre-choc text-4xl">
        {offre.titre[0]} <span className="block text-menthe">{offre.titre[1]}</span>
      </h2>
      <p className="mt-2 text-blanc/85">{offre.texte}</p>
      <a href={lien} className="btn-plein mt-5 self-start bg-blanc text-vert-fonce shadow-none hover:bg-menthe">
        {offre.action}
      </a>
    </section>
  )
}
