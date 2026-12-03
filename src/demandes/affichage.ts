import type { Statut } from '../reservation/reservation.ts'
import { textes } from '../textes.ts'

// Affichage partagé par « Mes réservations » (client) et « Mes demandes » (loueur).
const dateLongue = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

export const afficherDate = (iso: string) => dateLongue.format(new Date(`${iso.slice(0, 10)}T12:00:00`))

export const nbJours = (n: number) => (n === 1 ? textes.fiche.jours.un : textes.fiche.jours.plusieurs.replace('{n}', String(n)))

export const couleurStatut: Record<Statut, string> = {
  en_attente: 'bg-menthe/50 text-vert-fonce',
  acceptee: 'bg-vert text-blanc',
  refusee: 'bg-rouge/15 text-rouge',
  en_cours: 'bg-vert-fonce text-blanc',
  terminee: 'bg-vert-fonce/10 text-vert-fonce',
}
