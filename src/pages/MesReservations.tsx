import { useCallback, useEffect, useState } from 'react'
import { Bouton, MessageErreur } from '../composants/Formulaire.tsx'
import Contact from '../composants/Contact.tsx'
import { afficherDate, couleurStatut, nbJours } from '../demandes/affichage.ts'
import { contactsReservations, telephoneVisible, type Contacts } from '../demandes/demandes.ts'
import { useEnDirect } from '../demandes/enDirect.ts'
import { useSession } from '../lib/useSession.ts'
import { urlPhoto } from '../recherche/recherche.ts'
import { ErreurReservation, lienPaiement, mesReservations, type MaReservation } from '../reservation/reservation.ts'
import { lienNotation } from '../notes/notes.ts'
import { textes } from '../textes.ts'

const t = textes.mesReservations
const dinars = new Intl.NumberFormat('fr-DZ')

type Etat =
  | { genre: 'chargement' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; liste: MaReservation[]; contacts: Contacts }

export default function MesReservations() {
  const session = useSession()
  const connecte = session.etat === 'connecte'
  const [etat, setEtat] = useState<Etat>({ genre: 'chargement' })
  // discret : relecture venue du direct, qui n'efface pas la liste si elle échoue.
  const [essai, setEssai] = useState({ n: 0, discret: false })
  const relire = useCallback(() => setEssai((e) => ({ n: e.n + 1, discret: false })), [])
  useEnDirect(connecte, useCallback(() => setEssai((e) => ({ n: e.n + 1, discret: true })), []))

  useEffect(() => {
    if (!connecte) return
    let encore = true
    Promise.all([mesReservations(), contactsReservations()])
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

  let contenu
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
        }}>{t.reessayer}</Bouton>
      </div>
    )
  } else if (etat.genre === 'donnees' && etat.liste.length === 0) {
    contenu = (
      <div className="flex flex-col gap-3">
        <p role="status" className="rounded-lg border border-vert-fonce/20 px-3 py-4">{t.vide}</p>
        <a href="#catalogue" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-vert px-6 font-semibold text-blanc">
          {t.chercher}
        </a>
      </div>
    )
  } else if (etat.genre === 'donnees') {
    const { contacts } = etat
    contenu = (
      <ul className="flex flex-col gap-3">
        {etat.liste.map((r) => (
          <li key={r.id} className="flex gap-3 rounded-xl border border-vert-fonce/15 p-3">
            <div className="size-20 shrink-0 overflow-hidden rounded-md bg-menthe/20">
              {r.photo && <img src={urlPhoto(r.photo)} alt={`${r.marque} ${r.modele} ${r.annee}`} loading="lazy" className="size-full object-cover" />}
            </div>
            <div className="min-w-0 flex-1 flex flex-col gap-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-semibold">{r.marque} {r.modele} · {r.loueur_nom}</p>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${couleurStatut[r.statut]}`}>{t.statuts[r.statut]}</span>
              </div>
              <p className="text-sm">
                {t.periode.replace('{depart}', afficherDate(r.depart)).replace('{retour}', afficherDate(r.retour)).replace('{jours}', nbJours(r.jours))}
              </p>
              <p className="text-sm text-vert-fonce/70">
                {[r.ville, r.mode_paiement === 'carte' ? t.carte : t.especes, r.remise === 'aeroport' ? t.aeroport : null].filter(Boolean).join(' · ')}
              </p>
              {r.total !== null && <p className="text-sm font-semibold">{t.total.replace('{montant}', dinars.format(r.total))}</p>}
              <Paiement r={r} />
              {/* US15 · RG13 : téléphone du loueur après acceptation. */}
              {telephoneVisible(r.statut) && (
                <Contact
                  nom={r.loueur_nom}
                  telephone={contacts?.[r.id]}
                  message={t.message
                    .replace('{nom}', () => r.loueur_nom)
                    .replace('{voiture}', () => `${r.marque} ${r.modele}`)
                    .replace('{depart}', afficherDate(r.depart))
                    .replace('{retour}', afficherDate(r.retour))}
                />
              )}
              {/* US18 · RG14 : noter le loueur et la voiture après la location. */}
              {r.statut === 'terminee' && (
                <a href={lienNotation(r.id)} className="inline-flex min-h-11 items-center justify-center self-start rounded-lg border border-vert px-4 font-semibold text-vert">
                  {textes.notation.lien}
                </a>
              )}
            </div>
          </li>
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
          {/* US19 : repli si le temps réel (US17) n'est pas prêt pour la démo. */}
          {etat.genre === 'donnees' && (
            <Bouton variante="lien" onClick={relire}>{t.actualiser}</Bouton>
          )}
        </div>
        {contenu}
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

// US16 : état de l'acompte (simulation, RG11), seulement pour le paiement par carte.
function Paiement({ r }: { r: MaReservation }) {
  if (r.mode_paiement !== 'carte' || r.acompte === null) return null
  const montant = dinars.format(r.acompte)
  if (r.paiement === 'reussi') return <p className="text-sm">{t.paiements.reussi.replace('{montant}', montant)}</p>
  if (r.paiement === 'rembourse') return <p className="text-sm">{t.paiements.rembourse.replace('{montant}', montant)}</p>
  if (r.statut !== 'en_attente') return null
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-rouge">{t.paiements.aPayer}</p>
      <a href={lienPaiement(r.id)} className="inline-flex min-h-11 items-center justify-center self-start rounded-lg bg-vert px-4 font-semibold text-blanc">
        {t.payer}
      </a>
    </div>
  )
}
