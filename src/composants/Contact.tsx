import { lienWhatsApp } from '../demandes/demandes.ts'
import { textes } from '../textes.ts'

const t = textes.contact

/** RG13 : téléphone de l'autre partie et bouton WhatsApp, après acceptation. */
export default function Contact({ nom, telephone, message }: { nom: string; telephone: string | undefined; message: string }) {
  if (!telephone) return <p className="text-sm text-vert-fonce/70">{t.indisponible}</p>
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <a href={`tel:${telephone}`} aria-label={t.appeler.replace('{nom}', nom)} className="inline-flex min-h-11 items-center text-vert underline underline-offset-2">
        {telephone}
      </a>
      <a
        href={lienWhatsApp(telephone, message)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center rounded-full border border-vert px-4 font-semibold text-vert"
      >
        {t.whatsapp}
      </a>
    </div>
  )
}
