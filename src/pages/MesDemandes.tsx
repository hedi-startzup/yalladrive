import { useCallback, useEffect, useState, type ReactNode } from 'react'
import Contact from '../composants/Contact.tsx'
import { Bouton, MessageErreur } from '../composants/Formulaire.tsx'
import {
  ACTIONS,
  changerStatut,
  contactsReservations,
  mesDemandes,
  telephoneVisible,
  type Action,
  type Contacts,
  type Demande,
} from '../demandes/demandes.ts'
import { afficherDate, couleurStatut, nbJours } from '../demandes/affichage.ts'
import { useEnDirect } from '../demandes/enDirect.ts'
import { useSession } from '../lib/useSession.ts'
import { libelleNote, urlPhoto } from '../recherche/recherche.ts'
import { ErreurReservation } from '../reservation/reservation.ts'
import { textes } from '../textes.ts'

// US15 · Mes demandes (route #mes-demandes). L'écran affiche ; la base décide.

const t = textes.mesDemandes
const tr = textes.mesReservations
const dinars = new Intl.NumberFormat('fr-DZ')

type Etat =
  | { genre: 'chargement' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; liste: Demande[]; contacts: Contacts }

export default function MesDemandes() {
  const session = useSession()
  const connecte = session.etat === 'connecte'
  const [etat, setEtat] = useState<Etat>({ genre: 'chargement' })
  // discret : relecture venue du direct, qui n'efface pas la liste si elle échoue.
  const [essai, setEssai] = useState({ n: 0, discret: false })
  const relire = useCallback(() => setEssai((e) => ({ n: e.n + 1, discret: false })), [])
  useEnDirect(connecte, useCallback(() => setEssai((e) => ({ n: e.n + 1, discret: true })), []))
  const [information, setInformation] = useState<string | null>(null)

  useEffect(() => {
    if (!connecte) return
    let encore = true
    Promise.all([mesDemandes(), contactsReservations()])
      .then(([liste, contacts]) => {
        if (encore) setEtat({ genre: 'donnees', liste, contacts })
      })
      .catch((e: unknown) => {
        if (!encore) return
        const suivant: Etat = { genre: e instanceof ErreurReservation && e.raison === 'base_absente' ? 'base_absente' : 'erreur' }
        setEtat((avant) => (essai.discret && avant.genre === 'donnees' ? avant : suivant))
      })
    return () => {
      encore = false
    }
  }, [connecte, essai])

  async function agir(id: string, action: Action) {
    setInformation(null)
    await changerStatut(id, action)
    setInformation(t.actions[action].fait)
    relire()
  }

  let contenu: ReactNode
  if (session.etat === 'chargement' || (connecte && etat.genre === 'chargement')) {
    contenu = <p role="status">{t.chargement}</p>
  } else if (session.etat === 'erreur') {
    contenu = <MessageErreur>{textes.erreurConfiguration}</MessageErreur>
  } else if (session.etat === 'visiteur') {
    contenu = (
      <div className="flex flex-col gap-3">
        <p>{t.connexion}</p>
        <a href="#" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-vert px-6 font-semibold text-blanc">
          {textes.reservation.seConnecter}
        </a>
      </div>
    )
  } else if (etat.genre === 'base_absente') {
    contenu = <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{t.baseAbsente}</p>
  } else if (etat.genre === 'erreur') {
    contenu = (
      <div className="flex flex-col gap-3">
        <MessageErreur>{t.erreur}</MessageErreur>
        <Bouton variante="lien" onClick={() => {
          setEtat({ genre: 'chargement' })
          relire()
        }}>{tr.reessayer}</Bouton>
      </div>
    )
  } else if (etat.genre === 'donnees' && etat.liste.length === 0) {
    contenu = <p role="status" className="rounded-lg border border-vert-fonce/20 px-3 py-4">{t.vide}</p>
  } else if (etat.genre === 'donnees') {
    const { liste, contacts } = etat
    contenu = (
      <ul className="flex flex-col gap-3">
        {liste.map((d) => (
          // La clé change avec le statut : la carte repart sans confirmation ouverte.
          <Carte key={`${d.id}-${d.statut}`} demande={d} telephone={contacts?.[d.id]} agir={(a) => agir(d.id, a)} />
        ))}
      </ul>
    )
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="px-5 py-4 bg-vert text-blanc">
        <a href="#" aria-label={textes.publier.retourAccueil} className="inline-flex min-h-11 items-center font-titre text-xl font-semibold">
          {textes.nom}
        </a>
      </header>
      <main className="flex-1 px-5 py-6 max-w-xl w-full mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-titre text-3xl font-semibold">{t.titre}</h1>
          {connecte && etat.genre === 'donnees' && (
            <Bouton variante="lien" onClick={() => {
              setInformation(null)
              relire()
            }}>{tr.actualiser}</Bouton>
          )}
        </div>
        {information && <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{information}</p>}
        {contenu}
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function messageRefus(e: unknown): string {
  if (e instanceof ErreurReservation && e.raison === 'deja_reservee') return t.datesPrises
  if (e instanceof ErreurReservation && e.raison === 'refus') return t.dejaChangee
  return t.actionErreur
}

// Chaque action demande une confirmation dans la page, jamais une boîte du navigateur.
function Carte({ demande: d, telephone, agir }: { demande: Demande; telephone: string | undefined; agir: (a: Action) => Promise<void> }) {
  const [choix, setChoix] = useState<Action | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const voiture = `${d.marque} ${d.modele}`

  async function confirmer(action: Action) {
    setErreur(null)
    setEnvoi(true)
    try {
      await agir(action)
    } catch (e) {
      setErreur(messageRefus(e))
      setEnvoi(false)
      setChoix(null)
    }
  }

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-vert-fonce/15 p-3">
      <div className="flex gap-3">
        <div className="size-20 shrink-0 overflow-hidden rounded-md bg-menthe/20">
          {d.photo && <img src={urlPhoto(d.photo)} alt={`${voiture} ${d.annee}`} loading="lazy" className="size-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-semibold break-words">{voiture}</h2>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${couleurStatut[d.statut]}`}>{tr.statuts[d.statut]}</span>
          </div>
          <p className="text-sm break-words">{d.client_nom} · {libelleNote(d.client_note, d.client_avis)}</p>
          <p className="text-sm">
            {tr.periode.replace('{depart}', afficherDate(d.depart)).replace('{retour}', afficherDate(d.retour)).replace('{jours}', nbJours(d.jours))}
          </p>
          <p className="text-sm text-vert-fonce/70">
            {[d.mode_paiement === 'carte' ? tr.carte : tr.especes, d.remise === 'aeroport' ? tr.aeroport : null].filter(Boolean).join(' · ')}
          </p>
          {d.net !== null && <p className="text-sm font-semibold">{t.net.replace('{montant}', dinars.format(d.net))}</p>}
        </div>
      </div>
      {telephoneVisible(d.statut) && (
        <Contact
          nom={d.client_nom}
          telephone={telephone}
          message={t.message
            .replace('{nom}', () => d.client_nom)
            .replace('{voiture}', () => voiture)
            .replace('{depart}', afficherDate(d.depart))
            .replace('{retour}', afficherDate(d.retour))}
        />
      )}
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
      {choix ? (
        <div role="group" aria-label={t.actions[choix].confirmer} className={`flex flex-col gap-2 rounded-lg p-3 ${choix === 'refusee' ? 'bg-rouge/10' : 'bg-menthe/30'}`}>
          <p className="text-sm">{t.actions[choix].question}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={envoi}
              onClick={() => confirmer(choix)}
              className={`min-h-11 rounded-lg px-4 font-semibold text-blanc disabled:opacity-60 ${choix === 'refusee' ? 'bg-rouge' : 'bg-vert'}`}
            >
              {envoi ? t.enCours : t.actions[choix].confirmer}
            </button>
            <Bouton variante="lien" disabled={envoi} onClick={() => setChoix(null)}>{t.annuler}</Bouton>
          </div>
        </div>
      ) : (
        ACTIONS[d.statut].length > 0 && (
          <div className="flex flex-wrap gap-2">
            {ACTIONS[d.statut].map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  setErreur(null)
                  setChoix(a)
                }}
                className={`min-h-11 rounded-lg px-4 font-semibold ${a === 'refusee' ? 'border border-rouge text-rouge' : 'bg-vert text-blanc'}`}
              >
                {t.actions[a].bouton}
              </button>
            ))}
          </div>
        )
      )}
    </li>
  )
}
