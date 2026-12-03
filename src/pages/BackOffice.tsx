import { useEffect, useState, type ReactNode } from 'react'
import { Bouton, MessageErreur } from '../composants/Formulaire.tsx'
import { useSession } from '../lib/useSession.ts'
import { urlPhoto } from '../recherche/recherche.ts'
import {
  adressesDocuments,
  chargerBackOffice,
  decider,
  ErreurBackOffice,
  type BackOffice as Donnees,
  type Document,
  type Objet,
} from '../backoffice/backoffice.ts'
import { textes } from '../textes.ts'

// US06 · Valider les comptes et les annonces dans le back-office (route #admin).
// L'écran affiche ; la base décide (back_office(), valider()) et refuse tout
// appel qui ne vient pas de l'admin.

const t = textes.backOffice
const dinars = new Intl.NumberFormat('fr-DZ')
const dateCourte = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const dateHeure = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const remplir = (modele: string, valeurs: Record<string, string>) =>
  Object.entries(valeurs).reduce((s, [cle, v]) => s.replace(`{${cle}}`, v), modele)
const typeDocument = (type: string) => (t.typesDocument as Record<string, string>)[type] ?? type

type Etat =
  | { genre: 'chargement' }
  | { genre: 'interdit' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; donnees: Donnees; adresses: Record<string, string> }

export default function BackOffice() {
  const session = useSession()
  const connecte = session.etat === 'connecte'
  const [etat, setEtat] = useState<Etat>({ genre: 'chargement' })
  const [essai, setEssai] = useState(0)
  const [information, setInformation] = useState<string | null>(null)

  useEffect(() => {
    if (!connecte) return
    let encore = true
    chargerBackOffice()
      .then(async (donnees) => {
        const chemins = [...donnees.clients, ...donnees.loueurs, ...donnees.annonces].flatMap((d) => d.documents.map((doc) => doc.chemin))
        // Sans adresse signée, le document reste listé comme illisible : la décision reste possible.
        const adresses = await adressesDocuments(chemins).catch((e: unknown) => {
          console.warn('Adresses des documents indisponibles', e instanceof Error ? e.name : '')
          return {}
        })
        if (encore) setEtat({ genre: 'donnees', donnees, adresses })
      })
      .catch((e: unknown) => {
        if (!encore) return
        const raison = e instanceof ErreurBackOffice ? e.raison : 'erreur'
        setEtat({ genre: raison === 'interdit' ? 'interdit' : raison === 'base_absente' ? 'base_absente' : 'erreur' })
      })
    return () => {
      encore = false
    }
  }, [connecte, essai])

  function recharger() {
    setEtat({ genre: 'chargement' })
    setEssai((n) => n + 1)
  }

  async function trancher(objet: Objet, id: string, cible: string, decision: 'valide' | 'refuse') {
    await decider(objet, id, decision)
    setInformation(remplir(t.fait[decision], { cible }))
    setEssai((n) => n + 1) // recharge les listes et le journal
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
          {t.seConnecter}
        </a>
      </div>
    )
  } else if (etat.genre === 'interdit') {
    contenu = <MessageErreur>{t.interdit}</MessageErreur>
  } else if (etat.genre === 'base_absente') {
    contenu = <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{t.baseAbsente}</p>
  } else if (etat.genre === 'erreur') {
    contenu = (
      <div className="flex flex-col gap-3">
        <MessageErreur>{t.erreur}</MessageErreur>
        <Bouton variante="lien" onClick={recharger}>{t.reessayer}</Bouton>
      </div>
    )
  } else if (etat.genre === 'donnees') {
    const { donnees, adresses } = etat
    contenu = (
      <>
        <Section titre={t.clients} nombre={donnees.clients.length} vide={t.aucunClient}>
          {donnees.clients.map((c) => (
            <Carte key={c.id} titre={c.nom} decision={(d) => trancher('client', c.id, c.nom, d)}>
              <p className="text-sm text-vert-fonce/70">
                {[c.diaspora ? t.diaspora : null, c.wilaya_nom, remplir(t.depuis, { date: dateCourte.format(new Date(c.depuis)) })].filter(Boolean).join(' · ')}
              </p>
              <Documents documents={c.documents} adresses={adresses} />
            </Carte>
          ))}
        </Section>

        <Section titre={t.loueurs} nombre={donnees.loueurs.length} vide={t.aucunLoueur}>
          {donnees.loueurs.map((l) => (
            <Carte key={l.id} titre={`${l.nom_affiche} (${l.nom})`} decision={(d) => trancher('loueur', l.id, l.nom_affiche, d)}>
              <p className="text-sm text-vert-fonce/70">
                {[
                  l.type === 'pro' ? t.professionnel : t.particulier,
                  l.rc ? remplir(t.rc, { rc: l.rc }) : null,
                  l.nif ? remplir(t.nif, { nif: l.nif }) : null,
                  l.wilaya_nom,
                  remplir(t.depuis, { date: dateCourte.format(new Date(l.depuis)) }),
                ].filter(Boolean).join(' · ')}
              </p>
              <Documents documents={l.documents} adresses={adresses} />
            </Carte>
          ))}
        </Section>

        <Section titre={t.annonces} nombre={donnees.annonces.length} vide={t.aucuneAnnonce}>
          {donnees.annonces.map((a) => {
            const nom = `${a.marque} ${a.modele}`
            return (
              <Carte key={a.id} titre={`${nom} ${a.annee} · ${a.loueur_nom}`} decision={(d) => trancher('vehicule', a.id, nom, d)}>
                <p className="text-sm text-vert-fonce/70">
                  {[a.ville, a.wilaya_nom, a.immatriculation, t.assurance[a.assurance]].filter(Boolean).join(' · ')}
                </p>
                <p className="text-sm font-semibold whitespace-nowrap">
                  {remplir(t.prix, { prix: dinars.format(a.prix_jour), caution: dinars.format(a.caution) })}
                </p>
                {a.loueur_verif !== 'verifie' && (
                  <p className="text-sm text-rouge">{t.loueurNonVerifie}</p>
                )}
                {a.message && <p className="text-sm italic break-words">« {a.message} »</p>}
                <p className="text-sm">{remplir(t.photos, { n: String(a.photos.length) })}</p>
                {a.photos.length > 0 && (
                  <ul className="grid grid-cols-3 gap-2">
                    {a.photos.map((p) => (
                      <li key={p.emplacement} className="aspect-[4/3] overflow-hidden rounded-md bg-menthe/20">
                        <img src={urlPhoto(p.chemin)} alt={`${nom} ${a.annee}, ${p.emplacement}`} loading="lazy" className="size-full object-cover" />
                      </li>
                    ))}
                  </ul>
                )}
                <Documents documents={a.documents} adresses={adresses} />
              </Carte>
            )
          })}
        </Section>

        <section className="flex flex-col gap-3" aria-labelledby="journal">
          <h2 id="journal" className="font-titre text-xl font-semibold">{t.journal}</h2>
          {donnees.journal.length === 0 ? (
            <p className="text-sm text-vert-fonce/70">{t.aucuneDecision}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {donnees.journal.map((j) => (
                <li key={j.id}>
                  {remplir(t.ligneJournal, {
                    objet: t.objets[j.objet],
                    cible: j.cible ?? '',
                    decision: t.decisions[j.decision],
                    admin: j.admin_nom,
                    date: dateHeure.format(new Date(j.le)),
                  })}
                </li>
              ))}
            </ul>
          )}
        </section>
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
      <main className="flex-1 px-5 py-6 max-w-2xl w-full mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-titre text-3xl font-semibold">{t.titre}</h1>
          {etat.genre === 'donnees' && <Bouton variante="lien" onClick={recharger}>{t.actualiser}</Bouton>}
        </div>
        {information && etat.genre === 'donnees' && (
          <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{information}</p>
        )}
        {contenu}
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function Section({ titre, nombre, vide, children }: { titre: string; nombre: number; vide: string; children: ReactNode }) {
  const id = `section-${titre.replace(/\W+/g, '-')}`
  return (
    <section className="flex flex-col gap-3" aria-labelledby={id}>
      <h2 id={id} className="font-titre text-xl font-semibold">
        {titre} <span className="text-vert-fonce/60">({nombre})</span>
      </h2>
      {nombre === 0 ? <p className="text-sm text-vert-fonce/70">{vide}</p> : <ul className="flex flex-col gap-3">{children}</ul>}
    </section>
  )
}

// Une carte = un dossier, avec Valider et Refuser. Le refus demande une
// confirmation dans la page, jamais une boîte de dialogue du navigateur.
function Carte({ titre, decision, children }: { titre: string; decision: (d: 'valide' | 'refuse') => Promise<void>; children: ReactNode }) {
  const [envoi, setEnvoi] = useState(false)
  const [confirmer, setConfirmer] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function envoyer(d: 'valide' | 'refuse') {
    setErreur(null)
    setEnvoi(true)
    try {
      await decision(d)
    } catch (e) {
      // Le message de RG05 (annonce incomplète) vient de la base et ne contient aucune donnée personnelle.
      setErreur(e instanceof ErreurBackOffice && e.raison === 'refus' ? e.message : t.erreurDecision)
      setEnvoi(false)
      setConfirmer(false)
    }
  }

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-vert-fonce/15 p-3">
      <h3 className="font-semibold break-words">{titre}</h3>
      {children}
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
      {confirmer ? (
        <div role="group" aria-label={t.confirmerRefus} className="flex flex-col gap-2 rounded-lg bg-rouge/10 p-3">
          <p className="text-sm">{t.questionRefus}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={envoi}
              onClick={() => envoyer('refuse')}
              className="min-h-11 rounded-lg bg-rouge px-4 font-semibold text-blanc disabled:opacity-60"
            >
              {envoi ? t.enCours : t.confirmerRefus}
            </button>
            <Bouton variante="lien" disabled={envoi} onClick={() => setConfirmer(false)}>{t.annuler}</Bouton>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Bouton disabled={envoi} onClick={() => envoyer('valide')}>{envoi ? t.enCours : t.valider}</Bouton>
          <button
            type="button"
            disabled={envoi}
            onClick={() => setConfirmer(true)}
            className="min-h-11 rounded-lg border border-rouge px-4 font-semibold text-rouge disabled:opacity-60"
          >
            {t.refuser}
          </button>
        </div>
      )}
    </li>
  )
}

function Documents({ documents, adresses }: { documents: Document[]; adresses: Record<string, string> }) {
  if (documents.length === 0) return <p className="text-sm text-rouge">{t.aucunDocument}</p>
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-semibold">{t.documents}</p>
      <ul className="flex flex-wrap gap-2">
        {documents.map((d) => {
          const adresse = adresses[d.chemin]
          return (
            <li key={d.chemin}>
              {adresse ? (
                <a href={adresse} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-vert px-3 text-sm text-vert underline-offset-2 hover:underline">
                  {typeDocument(d.type)}
                </a>
              ) : (
                <span className="inline-flex min-h-11 items-center px-3 text-sm text-vert-fonce/70">
                  {remplir(t.documentIndisponible, { type: typeDocument(d.type) })}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
