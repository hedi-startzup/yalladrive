import { useEffect, useState, type FormEvent } from 'react'
import { Bouton, Champ, MessageErreur } from '../composants/Formulaire.tsx'
import { reduireImage } from '../annonce/image.ts'
import { useSession } from '../lib/useSession.ts'
import {
  chargerDossier,
  enregistrerAgence,
  envoyerPiece,
  ErreurDossier,
  formatNif,
  formatRc,
  piecesDemandees,
  type Dossier,
  type DossierLoueur,
  type DossierRole,
  type Statut,
  type TypePiece,
} from '../dossier/dossier.ts'
import { textes } from '../textes.ts'

// US05 · Envoyer ses documents de vérification (route #documents).
// L'écran envoie les pièces ; la base dit ce qui manque et le statut du dossier.

const t = textes.documents
const dateCourte = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const remplir = (modele: string, valeurs: Record<string, string>) =>
  Object.entries(valeurs).reduce((s, [cle, v]) => s.replace(`{${cle}}`, v), modele)

const couleurStatut: Record<Statut, string> = {
  a_completer: 'bg-menthe/50 text-vert-fonce',
  en_attente: 'bg-vert-fonce/10 text-vert-fonce',
  verifie: 'bg-vert text-blanc',
  refuse: 'bg-rouge/15 text-rouge',
}

type Etat =
  | { genre: 'chargement' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; dossier: Dossier }

export default function MesDocuments() {
  const session = useSession()
  const userId = session.etat === 'connecte' ? session.session.user.id : null
  const [etat, setEtat] = useState<Etat>({ genre: 'chargement' })
  const [essai, setEssai] = useState(0)
  const [information, setInformation] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    let encore = true
    chargerDossier()
      .then((dossier) => {
        if (encore) setEtat({ genre: 'donnees', dossier })
      })
      .catch((e: unknown) => {
        if (encore) setEtat({ genre: e instanceof ErreurDossier && e.raison === 'base_absente' ? 'base_absente' : 'erreur' })
      })
    return () => {
      encore = false
    }
  }, [userId, essai])

  const recharger = (message: string) => {
    setInformation(message)
    setEssai((n) => n + 1)
  }

  let contenu
  if (session.etat === 'chargement' || (userId && etat.genre === 'chargement')) {
    contenu = <p role="status">{t.chargement}</p>
  } else if (session.etat === 'erreur') {
    contenu = <MessageErreur>{textes.erreurConfiguration}</MessageErreur>
  } else if (!userId) {
    contenu = (
      <div className="flex flex-col gap-3">
        <p>{t.connexion}</p>
        <a href="#" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-vert px-6 font-semibold text-blanc">
          {t.seConnecter}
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
  } else if (etat.genre === 'donnees') {
    const { dossier } = etat
    const pieces = piecesDemandees(dossier)
    contenu = !dossier.client && !dossier.loueur ? (
      <p role="status" className="rounded-lg border border-vert-fonce/20 px-3 py-4">{t.aucunRole}</p>
    ) : (
      <>
        <div className="flex flex-col gap-3">
          {dossier.client && <Statuts titre={t.dossierClient} role={dossier.client} />}
          {dossier.loueur && <Statuts titre={t.dossierLoueur} role={dossier.loueur} />}
        </div>

        {information && <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{information}</p>}

        <section className="flex flex-col gap-3" aria-labelledby="pieces">
          <h2 id="pieces" className="font-titre text-xl font-semibold">{t.pieces}</h2>
          <p className="text-sm text-vert-fonce/70">{t.aide}</p>
          <ul className="flex flex-col gap-3">
            {pieces.map((type) => (
              <Piece
                key={type}
                type={type}
                recue={dossier.documents.find((d) => d.type === type)?.le ?? null}
                userId={userId}
                apresEnvoi={() => recharger(remplir(t.envoye, { piece: t.types[type] }))}
              />
            ))}
          </ul>
        </section>

        {dossier.loueur?.type === 'pro' && (
          <Agence loueur={dossier.loueur} userId={userId} apresEnvoi={() => recharger(t.enregistre)} />
        )}

        {dossier.client?.statut === 'verifie' && (
          <a href="#catalogue" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-vert px-6 font-semibold text-blanc">
            {t.reserver}
          </a>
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
        <div className="flex flex-col gap-2">
          <h1 className="font-titre text-3xl font-semibold">{t.titre}</h1>
          <p className="text-sm">{t.intro}</p>
        </div>
        {contenu}
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function Statuts({ titre, role }: { titre: string; role: DossierRole }) {
  const numeros = role.manquantes.filter((m) => m === 'numero_rc' || m === 'numero_nif').map((m) => t.manque[m])
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-vert-fonce/15 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{titre}</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${couleurStatut[role.statut]}`}>{t.statuts[role.statut]}</span>
      </div>
      <p className="text-sm">{t.explications[role.statut]}</p>
      {role.statut === 'a_completer' && role.manquantes.length > 0 && (
        <p className="text-sm text-vert-fonce/70">
          {remplir(t.aFournir, {
            liste: [...role.manquantes.filter((m): m is TypePiece => m in t.types).map((m) => t.types[m].toLowerCase()), ...numeros].join(', '),
          })}
        </p>
      )}
    </div>
  )
}

function Piece({ type, recue, userId, apresEnvoi }: { type: TypePiece; recue: string | null; userId: string; apresEnvoi: () => void }) {
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const nom = t.types[type]
  const id = `piece-${type}`

  async function choisir(fichier: File) {
    setErreur(null)
    setEnvoi(true)
    let image: Blob
    try {
      image = await reduireImage(fichier) // 1 280 px au plus, WebP
    } catch (e) {
      console.warn('Image illisible', e instanceof Error ? e.name : '')
      setErreur(t.erreurImage)
      setEnvoi(false)
      return
    }
    try {
      await envoyerPiece(userId, type, image)
      setEnvoi(false)
      apresEnvoi()
    } catch (e) {
      setErreur(e instanceof ErreurDossier && e.raison === 'base_absente' ? t.baseAbsente : remplir(t.erreurEnvoi, { piece: nom }))
      setEnvoi(false)
    }
  }

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-vert-fonce/15 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{nom}</p>
        <span className={`text-sm ${recue ? 'text-vert' : 'text-vert-fonce/70'}`}>
          {recue ? remplir(t.recu, { date: dateCourte.format(new Date(recue)) }) : t.aEnvoyer}
        </span>
      </div>
      <label
        htmlFor={id}
        className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg font-semibold focus-within:outline-2 focus-within:outline-vert ${
          recue ? 'border border-vert text-vert' : 'bg-vert text-blanc'
        } ${envoi ? 'pointer-events-none opacity-60' : ''}`}
      >
        {envoi ? t.envoiEnCours : recue ? t.remplacer : t.envoyer}
        <span className="sr-only"> · {nom}</span>
        <input
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={envoi}
          onChange={(e) => {
            const choisi = e.target.files?.[0]
            e.target.value = ''
            if (choisi) void choisir(choisi)
          }}
        />
      </label>
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
    </li>
  )
}

function Agence({ loueur, userId, apresEnvoi }: { loueur: DossierLoueur; userId: string; apresEnvoi: () => void }) {
  const [rc, setRc] = useState(loueur.rc ?? '')
  const [nif, setNif] = useState(loueur.nif ?? '')
  const [erreurs, setErreurs] = useState<{ rc?: string; nif?: string }>({})
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function soumettre(e: FormEvent) {
    e.preventDefault()
    const controle = { rc: formatRc(rc) ? undefined : t.erreurRc, nif: formatNif(nif) ? undefined : t.erreurNif }
    setErreurs(controle)
    setErreur(null)
    if (controle.rc || controle.nif) return
    setEnvoi(true)
    try {
      await enregistrerAgence(userId, rc, nif)
      setEnvoi(false)
      apresEnvoi()
    } catch (err) {
      setErreur(err instanceof ErreurDossier && err.raison === 'base_absente' ? t.baseAbsente : t.erreurAgence)
      setEnvoi(false)
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="agence">
      <h2 id="agence" className="font-titre text-xl font-semibold">{t.agence}</h2>
      <p className="text-sm text-vert-fonce/70">{t.agenceAide}</p>
      <form noValidate onSubmit={soumettre} className="flex flex-col gap-3">
        <Champ id="rc" libelle={t.rc} aide={t.rcAide} value={rc} erreur={erreurs.rc} autoComplete="off" onChange={(e) => setRc(e.target.value)} />
        <Champ id="nif" libelle={t.nif} inputMode="numeric" value={nif} erreur={erreurs.nif} autoComplete="off" onChange={(e) => setNif(e.target.value)} />
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
        <Bouton type="submit" disabled={envoi}>{envoi ? t.envoiEnCours : t.enregistrer}</Bouton>
      </form>
    </section>
  )
}
