import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Bouton, MessageErreur } from '../composants/Formulaire.tsx'
import { deconnecter, messageErreur } from '../lib/compte.ts'
import { estAdmin } from '../backoffice/backoffice.ts'
import { useDemandesEnAttente } from '../demandes/useDemandesEnAttente.ts'
import { textes } from '../textes.ts'

interface Props {
  session: Session
  apresDeconnexion: () => void
}

// Accueil de l'utilisateur connecté. Les écrans client (recherche) et loueur
// (annonces, demandes) s'y brancheront dans les stories suivantes.
export default function AccueilConnecte({ session, apresDeconnexion }: Props) {
  const t = textes.compte
  const meta = session.user.user_metadata as { nom?: string; est_client?: boolean; est_loueur?: boolean }
  const roles = [meta.est_client ? t.client : null, meta.est_loueur ? t.loueur : null].filter(Boolean).join(' · ')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [admin, setAdmin] = useState(false)
  const enAttente = useDemandesEnAttente(meta.est_loueur === true) // US17

  // US06 : le rôle admin vit dans la base (profiles.est_admin), pas dans la session.
  useEffect(() => {
    let encore = true
    estAdmin()
      .then((oui) => {
        if (encore) setAdmin(oui)
      })
      .catch((e: unknown) => {
        console.warn('Rôle admin illisible', e instanceof Error ? e.name : '')
      })
    return () => {
      encore = false
    }
  }, [])

  async function seDeconnecter() {
    setErreur(null)
    setEnvoi(true)
    try {
      await deconnecter()
      apresDeconnexion()
    } catch (err) {
      setErreur(messageErreur(err))
      setEnvoi(false)
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-titre text-3xl font-semibold">
        {t.bonjour}
        {meta.nom ? ` ${meta.nom}` : ''}
      </h1>
      {roles && (
        <p>
          {t.vosRoles} {roles}
        </p>
      )}
      <a
        href="#catalogue"
        className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-vert text-blanc font-semibold"
      >
        {textes.action}
      </a>
      {(meta.est_client || meta.est_loueur) && (
        <a
          href="#documents"
          className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg border border-vert text-vert font-semibold"
        >
          {textes.documents.lien}
        </a>
      )}
      {meta.est_client && (
        <a
          href="#mes-reservations"
          className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg border border-vert text-vert font-semibold"
        >
          {textes.mesReservations.titre}
        </a>
      )}
      {meta.est_loueur && (
        <>
          <a
            href="#mes-demandes"
            aria-label={enAttente > 0 ? `${textes.mesDemandes.titre}, ${enAttente} ${textes.mesDemandes.enAttente}` : undefined}
            className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg border border-vert text-vert font-semibold"
          >
            {textes.mesDemandes.titre}
            {enAttente > 0 && (
              <span className="ml-2 grid min-w-6 place-items-center rounded-full bg-rouge px-2 text-sm text-blanc">
                {enAttente}
              </span>
            )}
          </a>
          <a
            href="#publier"
            className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg border border-vert text-vert font-semibold"
          >
            {textes.publier.titre}
          </a>
          <a
            href="#mes-annonces"
            className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg border border-vert text-vert font-semibold"
          >
            {textes.mesAnnonces.titre}
          </a>
        </>
      )}
      {admin && (
        <a
          href="#admin"
          className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg border border-vert text-vert font-semibold"
        >
          {textes.backOffice.lien}
        </a>
      )}
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
      <Bouton variante="lien" onClick={seDeconnecter} disabled={envoi}>
        {envoi ? t.envoiEnCours : t.seDeconnecter}
      </Bouton>
    </section>
  )
}
