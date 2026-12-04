import { useState, type FormEvent } from 'react'
import { Bouton, Champ, MessageErreur } from '../composants/Formulaire.tsx'
import { connecter, messageErreur } from '../lib/compte.ts'
import { textes } from '../textes.ts'

interface Props {
  versInscription: () => void
  information?: string | null
}

// La redirection vers l'accueil vient de useSession : dès que Supabase signale
// la nouvelle session, App affiche l'accueil connecté.
export default function Connexion({ versInscription, information }: Props) {
  const t = textes.compte
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErreur(null)
    setEnvoi(true)
    try {
      await connecter(email.trim(), motDePasse)
    } catch (err) {
      setErreur(messageErreur(err))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-titre text-4xl font-extrabold">{t.titreConnexion}</h1>
      {information && <p className="rounded-lg bg-menthe/40 px-3 py-2">{information}</p>}
      <form className="flex flex-col gap-4" onSubmit={soumettre} noValidate>
        <Champ
          id="connexion-email"
          libelle={t.email}
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Champ
          id="connexion-mot-de-passe"
          libelle={t.motDePasse}
          type="password"
          autoComplete="current-password"
          required
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
        />
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
        <Bouton type="submit" disabled={envoi}>
          {envoi ? t.envoiEnCours : t.seConnecter}
        </Bouton>
      </form>
      <p>
        {t.pasDeCompte}
        <Bouton variante="lien" onClick={versInscription}>
          {t.creerCompte}
        </Bouton>
      </p>
    </section>
  )
}
