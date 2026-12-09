import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Bouton, Champ, MessageErreur } from '../composants/Formulaire.tsx'
import { chargerFiche, lienFiche, type Dates, type Fiche } from '../fiche/fiche.ts'
import { useSession } from '../lib/useSession.ts'
import { ErreurRecherche, aujourdHui, verifierDates } from '../recherche/recherche.ts'
import {
  ErreurReservation,
  chargerDevis,
  envoyerDemande,
  estDisponible,
  lienPaiement,
  lienReservation,
  verificationClient,
  type Devis,
  type ModePaiement,
  type Remise,
  type Verification,
} from '../reservation/reservation.ts'
import { textes } from '../textes.ts'
import { lienCompte } from '../lib/retour.ts'

const t = textes.reservation
const dinars = new Intl.NumberFormat('fr-DZ')
const da = (n: number) => `${dinars.format(n)} DA`
const nbJours = (n: number) => (n === 1 ? textes.fiche.jours.un : textes.fiche.jours.plusieurs.replace('{n}', String(n)))

// Page « Mes documents » (US05) : le client y envoie ses pièces et suit son dossier.
export const ANCRE_DOCUMENTS = '#documents'

type EtatPage =
  | { genre: 'chargement' }
  | { genre: 'introuvable' }
  | { genre: 'pas_client' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; fiche: Fiche; verif: Verification }

type EtatDevis =
  | { genre: 'dates' }
  | { genre: 'chargement' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; devis: Devis | null; disponible: boolean }

function Cadre({ id, dates, children }: { id: string; dates: Dates | null; children: ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="entete">
        <a href="#" aria-label={textes.publier.retourAccueil} className="logo">
          {textes.nom}
        </a>
        <a href={lienFiche(id, dates)} className="inline-flex min-h-11 items-center underline underline-offset-2">
          {t.retourFiche}
        </a>
      </header>
      <main className="flex-1 px-5 py-6 max-w-xl w-full mx-auto flex flex-col gap-6">
        <h1 className="font-titre text-4xl font-extrabold">{t.titre}</h1>
        {children}
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

export default function DemanderReservation({ id, dates }: { id: string; dates: Dates | null }) {
  const session = useSession()
  const userId = session.etat === 'connecte' ? session.session.user.id : null
  const [etat, setEtat] = useState<EtatPage>({ genre: 'chargement' })
  const [essai, setEssai] = useState(0)
  const visiteur = session.etat === 'visiteur'
  // Retour sur cette réservation (dates comprises) une fois connecté.
  const ici = lienReservation(id, dates ?? { depart: '', retour: '' })

  // US14 : un visiteur qui veut réserver est envoyé vers la connexion.
  useEffect(() => {
    if (visiteur) window.location.replace(lienCompte('connexion', window.location.hash || ici))
  }, [visiteur, ici])

  useEffect(() => {
    if (!userId) return
    let encore = true
    Promise.all([chargerFiche(id, null), verificationClient(userId)])
      .then(([fiche, verif]) => {
        if (!encore) return
        if (!fiche) setEtat({ genre: 'introuvable' })
        else if (!verif) setEtat({ genre: 'pas_client' })
        else setEtat({ genre: 'donnees', fiche, verif })
      })
      .catch((e: unknown) => {
        if (!encore) return
        const absente = (e instanceof ErreurRecherche || e instanceof ErreurReservation) && e.raison === 'base_absente'
        setEtat({ genre: absente ? 'base_absente' : 'erreur' })
      })
    return () => {
      encore = false
    }
  }, [id, userId, essai])

  let contenu: ReactNode
  if (session.etat === 'chargement' || (userId && etat.genre === 'chargement')) {
    contenu = <p role="status">{t.chargement}</p>
  } else if (session.etat === 'erreur') {
    contenu = <MessageErreur>{textes.erreurConfiguration}</MessageErreur>
  } else if (session.etat === 'visiteur') {
    contenu = (
      <div className="flex flex-col gap-3">
        <p>{t.connexion}</p>
        <a href={lienCompte('connexion', ici)} className="btn-plein">
          {t.seConnecter}
        </a>
        <a href={lienCompte('inscription', ici)} className="btn-contour">
          {textes.compte.creerCompte}
        </a>
      </div>
    )
  } else if (etat.genre === 'introuvable') {
    contenu = <p role="status" className="rounded-2xl border border-vert-fonce/10 bg-blanc px-4 py-5">{t.introuvable}</p>
  } else if (etat.genre === 'pas_client') {
    contenu = <p role="status" className="rounded-2xl border border-vert-fonce/10 bg-blanc px-4 py-5">{t.pasClient}</p>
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
    contenu = <Formulaire fiche={etat.fiche} verif={etat.verif} datesInitiales={dates} />
  }

  return <Cadre id={id} dates={dates}>{contenu}</Cadre>
}

function Formulaire({ fiche: f, verif, datesInitiales }: { fiche: Fiche; verif: Verification; datesInitiales: Dates | null }) {
  const [depart, setDepart] = useState(datesInitiales?.depart ?? '')
  const [retour, setRetour] = useState(datesInitiales?.retour ?? '')
  const [remise, setRemise] = useState<Remise>('loueur')
  const [equipements, setEquipements] = useState<string[]>([])
  const [paiement, setPaiement] = useState<ModePaiement>('carte')
  const [resultat, setResultat] = useState<{ cle: string; etat: EtatDevis } | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null)

  const pbDates = verifierDates(depart, retour)
  const cleEquipements = equipements.join(',')

  // Récapitulatif : quote() et voiture_disponible() à chaque changement de choix.
  // Tant que la réponse ne correspond pas aux choix affichés, on montre « Calcul… ».
  const cle = pbDates ? null : [depart, retour, remise, cleEquipements].join('|')
  useEffect(() => {
    if (!cle) return
    let encore = true
    const [d, r, rem, eq] = cle.split('|')
    const disponible = estDisponible(f.id, { depart: d, retour: r })
    const montants = chargerDevis(f.id, { depart: d, retour: r, remise: rem as Remise, equipements: eq ? eq.split(',') : [] })
      .catch((e: unknown) => {
        // quote() pas encore exécutée dans Supabase : pas de montants, mais les dates restent vérifiées.
        if (e instanceof ErreurReservation && e.raison === 'base_absente') return null
        throw e
      })
    Promise.all([montants, disponible])
      .then(([m, libre]) => {
        if (encore) setResultat({ cle, etat: { genre: 'donnees', devis: m, disponible: libre } })
      })
      .catch(() => {
        if (encore) setResultat({ cle, etat: { genre: 'erreur' } })
      })
    return () => {
      encore = false
    }
  }, [f.id, cle])
  const devis: EtatDevis = !cle ? { genre: 'dates' } : resultat?.cle === cle ? resultat.etat : { genre: 'chargement' }

  const indisponible = devis.genre === 'donnees' && !devis.disponible
  const dossierOk = verif === 'verifie'
  const lieu = `${f.ville} (${f.wilaya_nom})`

  function basculer(code: string) {
    setEquipements((liste) => (liste.includes(code) ? liste.filter((c) => c !== code) : [...liste, code].sort()))
  }

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!dossierOk || pbDates || indisponible) return
    setErreurEnvoi(null)
    setEnvoi(true)
    try {
      const reservationId = await envoyerDemande(f.id, { depart, retour, remise, equipements, mode_paiement: paiement })
      // US16 : par carte, la demande ne part chez le loueur qu'une fois l'acompte payé.
      window.location.hash = paiement === 'carte' ? lienPaiement(reservationId) : '#mes-reservations'
    } catch (err) {
      if (err instanceof ErreurReservation && err.raison === 'refus') setErreurEnvoi(err.message)
      else if (err instanceof ErreurReservation && err.raison === 'deja_reservee') setErreurEnvoi(t.dejaReservee)
      else setErreurEnvoi(t.envoiErreur)
      setEnvoi(false)
    }
  }

  const jour = aujourdHui()

  return (
    <form className="flex flex-col gap-6" onSubmit={soumettre} noValidate>
      <p className="font-semibold">
        {f.marque} {f.modele} {f.annee} · {f.loueur.nom}
      </p>

      {/* RG12 : l'envoi est bloqué tant que le dossier n'est pas vérifié. */}
      {!dossierOk && (
        <div role="alert" className="flex flex-col gap-2 rounded-lg border border-rouge px-3 py-3">
          <p className="text-rouge">{verif === 'refuse' ? t.dossierRefuse : t.dossier}</p>
          <a href={ANCRE_DOCUMENTS} className="inline-flex min-h-11 items-center font-semibold text-vert underline underline-offset-2">
            {t.versDocuments}
          </a>
        </div>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="font-titre text-xl font-bold">{t.dates}</legend>
        <div className="grid grid-cols-2 gap-3">
          <Champ id="reservation-depart" libelle={textes.recherche.depart} type="date" min={jour} value={depart}
            onChange={(e) => setDepart(e.target.value)}
            erreur={pbDates && pbDates !== 'retourAvantDepart' && (depart || retour) ? textes.recherche.erreurs[pbDates] : null} />
          <Champ id="reservation-retour" libelle={textes.recherche.retour} type="date" min={depart || jour} value={retour}
            onChange={(e) => setRetour(e.target.value)}
            erreur={pbDates === 'retourAvantDepart' ? textes.recherche.erreurs.retourAvantDepart : null} />
        </div>
        {indisponible && <MessageErreur>{t.indisponible}</MessageErreur>}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="font-titre text-xl font-bold">{t.remise}</legend>
        <Option nom="remise" checked={remise === 'loueur'} onChange={() => setRemise('loueur')}>
          {t.remiseLoueur.replace('{lieu}', lieu)}
        </Option>
        {f.aeroport && (
          <Option nom="remise" checked={remise === 'aeroport'} onChange={() => setRemise('aeroport')}>
            {t.remiseAeroport}
          </Option>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="font-titre text-xl font-bold">{t.equipements}</legend>
        {f.equipements.length === 0 && <p>{t.aucunEquipement}</p>}
        {f.equipements.map((e) => (
          <Option key={e.code} type="checkbox" nom="equipements" checked={equipements.includes(e.code)} onChange={() => basculer(e.code)}>
            {e.nom} · {e.prix_jour > 0 ? `${dinars.format(e.prix_jour)} ${textes.recherche.parJour}` : textes.fiche.gratuit}
          </Option>
        ))}
      </fieldset>

      {/* RG11 : espèces seulement si le loueur les accepte. */}
      <fieldset className="flex flex-col gap-2">
        <legend className="font-titre text-xl font-bold">{t.paiement}</legend>
        <Option nom="paiement" checked={paiement === 'carte'} onChange={() => setPaiement('carte')}>{t.carte}</Option>
        {f.loueur.accepte_especes ? (
          <Option nom="paiement" checked={paiement === 'especes'} onChange={() => setPaiement('especes')}>{t.especes}</Option>
        ) : (
          <p className="text-sm text-vert-fonce/70">{t.sansEspeces}</p>
        )}
      </fieldset>

      <section aria-labelledby="reservation-recap" className="flex flex-col gap-2 rounded-2xl border border-vert-fonce/10 bg-blanc p-4">
        <h2 id="reservation-recap" className="font-titre text-xl font-bold">{t.recapitulatif}</h2>
        <Recapitulatif etat={devis} paiement={paiement} />
      </section>

      {erreurEnvoi && <MessageErreur>{erreurEnvoi}</MessageErreur>}
      <Bouton type="submit" disabled={!dossierOk || !!pbDates || indisponible || envoi || devis.genre === 'chargement'}>
        {envoi ? t.envoi : t.envoyer}
      </Bouton>
    </form>
  )
}

function Option({ nom, type = 'radio', checked, onChange, children }: {
  nom: string; type?: 'radio' | 'checkbox'; checked: boolean; onChange: () => void; children: ReactNode
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type={type} name={nom} checked={checked} onChange={onChange} className="size-5 accent-vert" />
      <span>{children}</span>
    </label>
  )
}

function Recapitulatif({ etat, paiement }: { etat: EtatDevis; paiement: ModePaiement }) {
  if (etat.genre === 'dates') return <p className="text-sm">{t.devisDates}</p>
  if (etat.genre === 'chargement') return <p role="status">{t.devisChargement}</p>
  if (etat.genre === 'erreur') return <MessageErreur>{t.devisErreur}</MessageErreur>
  const d = etat.devis
  if (!d) return <p className="text-sm text-vert-fonce/70">{t.devisAbsent}</p>
  const l = t.lignes
  const lignes: [string, number][] = [
    [l.base.replace('{jours}', nbJours(d.jours)), d.base],
    ...(d.equipements > 0 ? [[l.equipements, d.equipements] as [string, number]] : []),
    ...(d.aeroport > 0 ? [[l.aeroport, d.aeroport] as [string, number]] : []),
    ...(d.prime > 0 ? [[l.prime, d.prime] as [string, number]] : []),
    [l.frais, d.frais],
  ]
  return (
    <dl className="flex flex-col gap-1">
      {lignes.map(([nom, montant]) => (
        <div key={nom} className="flex justify-between gap-3">
          <dt>{nom}</dt>
          <dd className="whitespace-nowrap">{da(montant)}</dd>
        </div>
      ))}
      <div className="mt-2 flex justify-between gap-3 border-t border-vert-fonce/15 pt-2 text-lg font-semibold">
        <dt>{l.total}</dt>
        <dd className="whitespace-nowrap">{da(d.total)}</dd>
      </div>
      {paiement === 'carte' ? (
        <>
          <div className="flex justify-between gap-3 font-semibold">
            <dt>{l.acompte}</dt>
            <dd className="whitespace-nowrap">{da(d.acompte)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>{l.reste}</dt>
            <dd className="whitespace-nowrap">{da(d.net)}</dd>
          </div>
        </>
      ) : (
        <div className="flex justify-between gap-3 font-semibold">
          <dt>{l.toutAuLoueur}</dt>
          <dd className="whitespace-nowrap">{da(d.total)}</dd>
        </div>
      )}
    </dl>
  )
}
