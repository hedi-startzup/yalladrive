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
  return <Compte />
}

// US04 : accueil du visiteur, inscription, connexion et accueil connecté.
function Compte() {
  const session = useSession()
  const [vue, setVue] = useState<Vue>('accueil')
  const [information, setInformation] = useState<string | null>(null)

  function aller(v: Vue) {
    setInformation(null)
    setVue(v)
  }

  let contenu
  if (session.etat === 'chargement') {
    contenu = <p role="status">{textes.chargement}</p>
  } else if (session.etat === 'erreur') {
    contenu = <MessageErreur>{textes.erreurConfiguration}</MessageErreur>
  } else if (session.etat === 'connecte') {
    contenu = <AccueilConnecte session={session.session} apresDeconnexion={() => aller('connexion')} />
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

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="entete">
        <span className="logo">{textes.nom}</span>
      </header>
      <main className="flex-1 px-5 py-8 max-w-xl w-full mx-auto">{contenu}</main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function AccueilVisiteur({ versConnexion, versInscription }: { versConnexion: () => void; versInscription: () => void }) {
  return (
    <>
      {/* Bandeau d'accroche : grand titre, comme sur les sites de location actuels. */}
      <section className="relative overflow-hidden rounded-[2rem] bg-vert-fonce px-6 pb-8 pt-10 text-blanc shadow-2xl shadow-vert-fonce/30">
        <div aria-hidden="true" className="absolute -right-16 -top-16 size-56 rounded-full bg-vert blur-3xl opacity-70" />
        <div aria-hidden="true" className="absolute -bottom-20 -left-10 size-48 rounded-full bg-menthe/40 blur-3xl" />
        <div className="relative">
          <p className="inline-flex rounded-full border border-blanc/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.15em] text-menthe">
            {textes.surtitre}
          </p>
          <h1 className="mt-5 font-titre text-6xl font-extrabold tracking-tighter">{textes.nom}</h1>
          <p className="mt-1 font-titre text-4xl font-bold tracking-tight text-menthe">{textes.accroche}</p>
          <p className="mt-5 text-lg text-blanc/80">{textes.promesse}</p>
          <a href="#catalogue" className="btn-plein mt-8 w-full bg-blanc text-vert-fonce shadow-none hover:bg-menthe">
            {textes.action}
          </a>
        </div>
      </section>
      <ol className="mt-8 grid gap-3">
        {textes.etapes.map((etape, i) => (
          <li key={etape} className="flex items-center gap-4 rounded-2xl bg-blanc px-4 py-4 font-semibold shadow-sm">
            <span aria-hidden="true" className="font-titre text-3xl font-extrabold text-vert/30">
              {String(i + 1).padStart(2, '0')}
            </span>
            {etape}
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-col gap-3">
        <a href="#publier" className="btn-contour">
          {textes.publier.titre}
        </a>
        <Bouton onClick={versInscription}>{textes.compte.creerCompte}</Bouton>
        <Bouton variante="lien" onClick={versConnexion}>
          {textes.compte.seConnecter}
        </Bouton>
      </div>
    </>
  )
}
