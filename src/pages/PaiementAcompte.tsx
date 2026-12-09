import { useEffect, useState, type ReactNode } from 'react'
import { Bouton, MessageErreur } from '../composants/Formulaire.tsx'
import { useSession } from '../lib/useSession.ts'
import { ErreurReservation, maReservation, payerAcompte, payerEnEspeces, type MaReservation } from '../reservation/reservation.ts'
import { textes } from '../textes.ts'

// US16 · Paiement de test de l'acompte (RG11). Exercice de formation : aucune
// donnée de carte n'est demandée, aucun argent n'est débité. Les montants
// viennent de la base (quote(), enregistrés avec la demande).
// RG11 : tant que l'acompte n'est pas payé, le client peut aussi choisir de tout
// payer en espèces au loueur, si celui-ci les accepte (payer_en_especes()).

const t = textes.paiement
const dinars = new Intl.NumberFormat('fr-DZ')
const dateLongue = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })
const afficherDate = (iso: string) => dateLongue.format(new Date(`${iso.slice(0, 10)}T12:00:00`))

type Etat =
  | { genre: 'chargement' }
  | { genre: 'introuvable' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; reservation: MaReservation }

export default function PaiementAcompte({ id }: { id: string }) {
  const session = useSession()
  const connecte = session.etat === 'connecte'
  const [etat, setEtat] = useState<Etat>({ genre: 'chargement' })
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    if (!connecte) return
    let encore = true
    maReservation(id)
      .then((r) => {
        if (encore) setEtat(r ? { genre: 'donnees', reservation: r } : { genre: 'introuvable' })
      })
      .catch((e: unknown) => {
        if (encore) setEtat({ genre: e instanceof ErreurReservation && e.raison === 'base_absente' ? 'base_absente' : 'erreur' })
      })
    return () => {
      encore = false
    }
  }, [id, connecte, essai])

  let contenu: ReactNode
  if (session.etat === 'chargement' || (connecte && etat.genre === 'chargement')) {
    contenu = <p role="status">{t.chargement}</p>
  } else if (session.etat === 'erreur') {
    contenu = <MessageErreur>{textes.erreurConfiguration}</MessageErreur>
  } else if (session.etat === 'visiteur') {
    contenu = (
      <div className="flex flex-col gap-3">
        <p>{t.connexion}</p>
        <a href="#" className="btn-plein">
          {textes.reservation.seConnecter}
        </a>
      </div>
    )
  } else if (etat.genre === 'introuvable') {
    contenu = <p role="status" className="rounded-2xl border border-vert-fonce/10 bg-blanc px-4 py-5">{t.introuvable}</p>
  } else if (etat.genre === 'base_absente') {
    contenu = <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{t.baseAbsente}</p>
  } else if (etat.genre === 'erreur') {
    contenu = (
      <div className="flex flex-col gap-3">
        <MessageErreur>{t.erreur}</MessageErreur>
        <Bouton variante="lien" onClick={() => {
          setEtat({ genre: 'chargement' })
          setEssai((n) => n + 1)
        }}>{t.reessayer}</Bouton>
      </div>
    )
  } else if (etat.genre === 'donnees') {
    contenu = <Paiement reservation={etat.reservation} />
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="entete">
        <a href="#" aria-label={textes.publier.retourAccueil} className="logo">
          {textes.nom}
        </a>
      </header>
      {/* Visible sur toute la page, avant même le chargement. */}
      <p role="note" className="bg-rouge px-5 py-2 text-center font-semibold text-blanc">
        {t.bandeau}
      </p>
      <main className="flex-1 px-5 py-6 max-w-xl w-full mx-auto flex flex-col gap-6">
        <h1 className="font-titre text-4xl font-extrabold">{t.titre}</h1>
        {contenu}
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function Paiement({ reservation: r }: { reservation: MaReservation }) {
  const [envoi, setEnvoi] = useState(false)
  const [paye, setPaye] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoiEspeces, setEnvoiEspeces] = useState(false)
  const [especesChoisi, setEspecesChoisi] = useState(false)
  const [erreurEspeces, setErreurEspeces] = useState<string | null>(null)
  const montant = (n: number) => dinars.format(n)

  async function choisirEspeces() {
    setErreurEspeces(null)
    setEnvoiEspeces(true)
    try {
      await payerEnEspeces(r.id)
      setEspecesChoisi(true)
    } catch (e) {
      // Message écrit par la base (loueur sans espèces, déjà payé…), sinon message générique.
      setErreurEspeces(e instanceof ErreurReservation && e.raison === 'refus' ? e.message : t.especesEchec)
    } finally {
      setEnvoiEspeces(false)
    }
  }

  async function payer() {
    setErreur(null)
    setEnvoi(true)
    try {
      await payerAcompte(r.id)
      setPaye(true)
    } catch (e) {
      // Message écrit par la base (déjà payé, plus en attente…), sinon message générique.
      setErreur(e instanceof ErreurReservation && e.raison === 'refus' ? e.message : t.echec)
    } finally {
      setEnvoi(false)
    }
  }

  const resume = (
    <div className="flex flex-col gap-1 rounded-2xl border border-vert-fonce/10 bg-blanc p-4">
      <p className="font-semibold">
        {t.voiture.replace('{voiture}', `${r.marque} ${r.modele}`).replace('{loueur}', r.loueur_nom)}
      </p>
      <p className="text-sm">{t.periode.replace('{depart}', afficherDate(r.depart)).replace('{retour}', afficherDate(r.retour))}</p>
      {r.total !== null && <p className="text-sm">{t.total.replace('{montant}', montant(r.total))}</p>}
    </div>
  )
  const versReservations = (
    <a href="#mes-reservations" className="btn-plein">
      {t.versReservations}
    </a>
  )
  const message = (texte: string, role: 'status' | 'alert' = 'status') => (
    <>
      {resume}
      <p role={role} className="rounded-lg bg-menthe/40 px-3 py-3 font-semibold">{texte}</p>
      {versReservations}
    </>
  )

  if (paye) return message(t.reussi.replace('{loueur}', r.loueur_nom))
  if (especesChoisi) return message(t.especesChoisi.replace('{loueur}', r.loueur_nom))
  if (r.mode_paiement === 'especes') return message(t.especes)
  if (r.paiement === 'reussi') return message(t.dejaPaye.replace('{loueur}', r.loueur_nom))
  if (r.paiement === 'rembourse') return message(t.rembourse)
  if (r.statut !== 'en_attente' || r.acompte === null) return message(t.plusEnAttente)

  return (
    <>
      {resume}
      <section aria-labelledby="paiement-acompte" className="flex flex-col gap-3 rounded-xl border-2 border-vert p-4">
        <h2 id="paiement-acompte" className="font-titre text-xl font-bold">{t.acompte}</h2>
        <p className="text-3xl font-semibold">{montant(r.acompte)} DA</p>
        {r.net !== null && <p className="text-sm">{t.reste.replace('{montant}', montant(r.net))}</p>}
        <p className="text-sm">{t.envoi.replace('{loueur}', r.loueur_nom)}</p>
        <p className="text-sm text-vert-fonce/70">{t.explication}</p>
      </section>
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
      <Bouton onClick={() => void payer()} disabled={envoi || envoiEspeces}>
        {envoi ? t.paiementEnCours : t.payer.replace('{montant}', montant(r.acompte))}
      </Bouton>
      {r.accepte_especes && r.total !== null && (
        <section aria-labelledby="paiement-especes" className="flex flex-col gap-3 rounded-xl border border-vert-fonce/15 bg-blanc p-4">
          <h2 id="paiement-especes" className="font-titre text-xl font-bold">{t.ouEspeces}</h2>
          <p className="text-sm">
            {t.especesExplication.replace('{loueur}', r.loueur_nom).replace('{montant}', montant(r.total))}
          </p>
          {erreurEspeces && <MessageErreur>{erreurEspeces}</MessageErreur>}
          <button type="button" className="btn-contour" onClick={() => void choisirEspeces()} disabled={envoi || envoiEspeces}>
            {envoiEspeces ? t.especesEnCours : t.payerEspeces}
          </button>
        </section>
      )}
    </>
  )
}
