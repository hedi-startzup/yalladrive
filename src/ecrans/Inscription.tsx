import { useState, type FormEvent } from 'react'
import { Bouton, Champ, MessageErreur } from '../composants/Formulaire.tsx'
import { inscrire, messageErreur, type TypeLoueur } from '../lib/compte.ts'
import { normaliserTelephone } from '../lib/telephone.ts'
import { textes } from '../textes.ts'

interface Props {
  versConnexion: () => void
  emailAConfirmer: () => void
}

type Erreurs = Partial<Record<'nom' | 'email' | 'motDePasse' | 'telephone' | 'roles' | 'typeLoueur', string>>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Inscription({ versConnexion, emailAConfirmer }: Props) {
  const t = textes.compte
  const e = textes.erreurs
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [telephone, setTelephone] = useState('')
  const [estClient, setEstClient] = useState(true)
  const [estLoueur, setEstLoueur] = useState(false)
  const [typeLoueur, setTypeLoueur] = useState<TypeLoueur | null>(null)
  const [accepteEspeces, setAccepteEspeces] = useState(true)
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const [erreurServeur, setErreurServeur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  async function soumettre(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    setErreurServeur(null)

    const tel = normaliserTelephone(telephone)
    const trouvees: Erreurs = {}
    if (!nom.trim()) trouvees.nom = e.nom
    if (!EMAIL.test(email.trim())) trouvees.email = e.email
    if (motDePasse.length < 6) trouvees.motDePasse = e.motDePasse
    if (!tel) trouvees.telephone = e.telephone
    if (!estClient && !estLoueur) trouvees.roles = e.roles
    if (estLoueur && !typeLoueur) trouvees.typeLoueur = e.typeLoueur
    setErreurs(trouvees)
    if (Object.keys(trouvees).length > 0 || !tel) return

    setEnvoi(true)
    try {
      const resultat = await inscrire({
        nom: nom.trim(),
        email: email.trim(),
        motDePasse,
        telephone: tel,
        estClient,
        estLoueur,
        typeLoueur: estLoueur ? typeLoueur : null,
        accepteEspeces,
      })
      // 'connecte' : useSession reçoit la session et App affiche l'accueil.
      if (resultat.etat === 'email_a_confirmer') emailAConfirmer()
    } catch (err) {
      setErreurServeur(messageErreur(err))
    } finally {
      setEnvoi(false)
    }
  }

  const caseACocher = 'flex items-center gap-3 min-h-11'

  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-titre text-4xl font-extrabold">{t.titreInscription}</h1>
      <form className="flex flex-col gap-4" onSubmit={soumettre} noValidate>
        <Champ id="inscription-nom" libelle={t.nom} autoComplete="name" required value={nom}
          onChange={(ev) => setNom(ev.target.value)} erreur={erreurs.nom} />
        <Champ id="inscription-email" libelle={t.email} type="email" inputMode="email" autoComplete="email" required
          value={email} onChange={(ev) => setEmail(ev.target.value)} erreur={erreurs.email} />
        <Champ id="inscription-mot-de-passe" libelle={t.motDePasse} type="password" autoComplete="new-password"
          required aide={t.aideMotDePasse} value={motDePasse} onChange={(ev) => setMotDePasse(ev.target.value)}
          erreur={erreurs.motDePasse} />
        <Champ id="inscription-telephone" libelle={t.telephone} type="tel" inputMode="tel" autoComplete="tel"
          required aide={t.aideTelephone} value={telephone} onChange={(ev) => setTelephone(ev.target.value)}
          erreur={erreurs.telephone} />

        <fieldset className="flex flex-col" aria-describedby={erreurs.roles ? 'inscription-roles-erreur' : undefined}>
          <legend className="font-semibold">{t.roles}</legend>
          <label className={caseACocher}>
            <input type="checkbox" className="size-5" checked={estClient} onChange={(ev) => setEstClient(ev.target.checked)} />
            {t.roleClient}
          </label>
          <label className={caseACocher}>
            <input type="checkbox" className="size-5" checked={estLoueur} onChange={(ev) => setEstLoueur(ev.target.checked)} />
            {t.roleLoueur}
          </label>
          {erreurs.roles && <p id="inscription-roles-erreur" className="text-sm text-rouge">{erreurs.roles}</p>}
        </fieldset>

        {estLoueur && (
          <fieldset className="flex flex-col rounded-lg border border-vert-fonce/20 p-3"
            aria-describedby={erreurs.typeLoueur ? 'inscription-type-erreur' : undefined}>
            <legend className="font-semibold px-1">{t.typeLoueur}</legend>
            <label className={caseACocher}>
              <input type="radio" name="type-loueur" className="size-5" checked={typeLoueur === 'part'}
                onChange={() => setTypeLoueur('part')} />
              {t.particulier}
            </label>
            <label className={caseACocher}>
              <input type="radio" name="type-loueur" className="size-5" checked={typeLoueur === 'pro'}
                onChange={() => setTypeLoueur('pro')} />
              {t.agence}
            </label>
            {erreurs.typeLoueur && <p id="inscription-type-erreur" className="text-sm text-rouge">{erreurs.typeLoueur}</p>}
            <label className={`${caseACocher} mt-2`}>
              <input type="checkbox" className="size-5" checked={accepteEspeces}
                onChange={(ev) => setAccepteEspeces(ev.target.checked)} />
              {t.accepteEspeces}
            </label>
          </fieldset>
        )}

        {erreurServeur && <MessageErreur>{erreurServeur}</MessageErreur>}
        <Bouton type="submit" disabled={envoi}>
          {envoi ? t.envoiEnCours : t.creerCompte}
        </Bouton>
      </form>
      <p>
        {t.dejaUnCompte}
        <Bouton variante="lien" onClick={versConnexion}>
          {t.seConnecter}
        </Bouton>
      </p>
    </section>
  )
}
