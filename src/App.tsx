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
      <header className="px-5 py-4 bg-vert text-blanc">
        <span className="font-titre text-xl font-semibold">{textes.nom}</span>
      </header>
      <main className="flex-1 px-5 py-10 max-w-xl w-full mx-auto">{contenu}</main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function AccueilVisiteur({ versConnexion, versInscription }: { versConnexion: () => void; versInscription: () => void }) {
  return (
    <>
      <h1 className="font-titre text-4xl font-semibold text-vert-fonce">{textes.nom}</h1>
      <p className="mt-3 text-lg">{textes.promesse}</p>
      <ol className="mt-8 space-y-3">
        {textes.etapes.map((etape, i) => (
          <li key={etape} className="flex items-center gap-3">
            <span aria-hidden="true" className="grid place-items-center size-8 rounded-full bg-menthe text-vert-fonce font-semibold">
              {i + 1}
            </span>
            {etape}
          </li>
        ))}
      </ol>
      <div className="mt-10 flex flex-col gap-3">
        <a
          href="#catalogue"
          className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-vert text-blanc font-semibold"
        >
          {textes.action}
        </a>
        <a
          href="#publier"
          className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg border border-vert text-vert font-semibold"
        >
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
