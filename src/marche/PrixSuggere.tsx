import { useEffect, useState } from 'react'
import { textes } from '../textes.ts'
import { ErreurRecherche } from '../recherche/recherche.ts'
import { chargerMarche, libellePrixSuggere } from './marche.ts'

const t = textes.publier.prixSuggere

// Réponse reçue pour une catégorie ; tant qu'elle ne correspond pas à la catégorie
// choisie, c'est que le calcul est en cours.
type Etat =
  | { genre: 'erreur'; categorie: string }
  | { genre: 'donnees'; categorie: string; libelle: string | null }

/**
 * US08 · Étape prix de US07 : « Prix suggéré : médiane (fourchette Q1 – Q3) ».
 * Rien sans catégorie, sous 3 annonces comparables, ou tant que market() n'est pas dans la base.
 */
export default function PrixSuggere({ categorie }: { categorie: string }) {
  const [etat, setEtat] = useState<Etat | null>(null)

  useEffect(() => {
    if (!categorie) return
    let actif = true
    chargerMarche(categorie)
      .then((m) => {
        if (actif) setEtat({ genre: 'donnees', categorie, libelle: libellePrixSuggere(m) })
      })
      .catch((e: unknown) => {
        if (!actif) return
        // Base sans market() : comme sous 3 annonces, on n'affiche rien.
        const absente = e instanceof ErreurRecherche && e.raison === 'base_absente'
        setEtat(absente ? { genre: 'donnees', categorie, libelle: null } : { genre: 'erreur', categorie })
      })
    return () => {
      actif = false
    }
  }, [categorie])

  if (!categorie) return null

  // Pas encore de réponse pour cette catégorie (une réponse pour une autre ne s'affiche jamais).
  if (!etat || etat.categorie !== categorie) {
    return (
      <p role="status" className="px-3 py-2 text-sm">
        {t.chargement}
      </p>
    )
  }
  if (etat.genre === 'erreur') {
    return (
      <p role="status" className="rounded-lg bg-rouge/10 px-3 py-2 text-sm">
        {t.erreur}
      </p>
    )
  }
  if (!etat.libelle) return null
  return (
    <p role="status" className="rounded-lg bg-menthe/30 px-3 py-2 text-sm font-semibold">
      {etat.libelle}
    </p>
  )
}
