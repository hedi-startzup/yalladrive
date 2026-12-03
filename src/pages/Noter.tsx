import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Bouton, MessageErreur } from '../composants/Formulaire.tsx'
import { useSession } from '../lib/useSession.ts'
import { COMMENTAIRE_MAX, maNotation, noter, type ANoter } from '../notes/notes.ts'
import { ErreurReservation } from '../reservation/reservation.ts'
import { textes } from '../textes.ts'

// US18 · Se noter après la location (RG14). Un même écran pour le client (il
// note le loueur et la voiture) et pour le loueur (il note le client) : la base
// dit ce que chacun peut noter (ma_notation()).

const t = textes.notation
const dateLongue = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })
const afficherDate = (iso: string) => dateLongue.format(new Date(`${iso.slice(0, 10)}T12:00:00`))
const nbEtoiles = (n: number) => (n === 1 ? t.etoile.un : t.etoile.plusieurs.replace('{n}', String(n)))

type Etat =
  | { genre: 'chargement' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; liste: ANoter[] }

export default function Noter({ id }: { id: string }) {
  const session = useSession()
  const connecte = session.etat === 'connecte'
  const [etat, setEtat] = useState<Etat>({ genre: 'chargement' })
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    if (!connecte) return
    let encore = true
    maNotation(id)
      .then((liste) => {
        if (encore) setEtat({ genre: 'donnees', liste })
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
          setEssai((n) => n + 1)
        }}>{t.reessayer}</Bouton>
      </div>
    )
  } else if (etat.genre === 'donnees' && etat.liste.length === 0) {
    contenu = <p role="status" className="rounded-lg border border-vert-fonce/20 px-3 py-4">{t.introuvable}</p>
  } else if (etat.genre === 'donnees') {
    const [premier] = etat.liste
    contenu = (
      <>
        <p>
          {t.intro
            .replace('{voiture}', () => premier.voiture)
            .replace('{depart}', afficherDate(premier.depart))
            .replace('{retour}', afficherDate(premier.retour))}
        </p>
        {premier.statut !== 'terminee' ? (
          <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{t.pasTerminee}</p>
        ) : (
          etat.liste.map((a) => <FormulaireNote key={a.cible} reservationId={id} aNoter={a} />)
        )}
      </>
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
        <h1 className="font-titre text-3xl font-semibold">{t.titre}</h1>
        {contenu}
        <Bouton variante="lien" onClick={() => window.history.back()}>{t.retour}</Bouton>
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function FormulaireNote({ reservationId, aNoter }: { reservationId: string; aNoter: ANoter }) {
  const ids = useId()
  const [note, setNote] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [donnee, setDonnee] = useState<number | null>(aNoter.note)
  const titre = t.cibles[aNoter.cible].replace('{nom}', () => aNoter.nom)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (note < 1) {
      setErreur(t.choisir)
      return
    }
    setErreur(null)
    setEnvoi(true)
    try {
      await noter(reservationId, aNoter.cible, note, commentaire)
      setDonnee(note)
    } catch (err) {
      // Message écrit par la base (déjà noté, pas terminée…), sinon message générique.
      setErreur(err instanceof ErreurReservation && err.raison === 'refus' ? err.message : t.echec)
    } finally {
      setEnvoi(false)
    }
  }

  if (donnee !== null) {
    return (
      <section aria-label={titre} className="flex flex-col gap-1 rounded-xl border border-vert-fonce/15 p-4">
        <h2 className="font-titre text-xl font-semibold">{titre}</h2>
        <p role="status" className="font-semibold">
          <span aria-hidden="true" className="text-vert">{'★'.repeat(donnee)}{'☆'.repeat(5 - donnee)} </span>
          {t.donnee.replace('{n}', String(donnee))}
        </p>
        {aNoter.note === null && <p className="text-sm">{t.merci}</p>}
        {aNoter.commentaire && <p className="text-sm text-vert-fonce/70">« {aNoter.commentaire} »</p>}
      </section>
    )
  }

  return (
    <form aria-label={titre} onSubmit={(e) => void envoyer(e)} className="flex flex-col gap-3 rounded-xl border-2 border-vert p-4">
      <h2 className="font-titre text-xl font-semibold">{titre}</h2>
      <fieldset className="flex flex-col gap-1">
        <legend className="font-semibold">{t.etoiles}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-lg text-3xl text-vert has-[:focus-visible]:outline-2">
              <input
                type="radio"
                name={`${ids}-note`}
                value={n}
                checked={note === n}
                onChange={() => setNote(n)}
                aria-label={nbEtoiles(n)}
                className="sr-only"
              />
              <span aria-hidden="true">{n <= note ? '★' : '☆'}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${ids}-commentaire`} className="font-semibold">{t.commentaire}</label>
        <textarea
          id={`${ids}-commentaire`}
          aria-describedby={`${ids}-aide`}
          rows={3}
          maxLength={COMMENTAIRE_MAX}
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          className="rounded-lg border border-vert-fonce/30 px-3 py-2"
        />
        <p id={`${ids}-aide`} className="text-sm text-vert-fonce/70">
          {t.aideCommentaire.replace('{n}', String(commentaire.length))}
        </p>
      </div>
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
      <Bouton type="submit" disabled={envoi}>{envoi ? t.envoi : t.envoyer}</Bouton>
    </form>
  )
}
