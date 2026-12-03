import type { ReactNode } from 'react'
import { AUCUN_FILTRE, categoriesPresentes, donneesFournies, nombreFiltres, type Filtres, type Tri } from '../recherche/filtres.ts'
import type { Voiture } from '../recherche/recherche.ts'
import { textes } from '../textes.ts'
import { Bouton } from './Formulaire.tsx'

const t = textes.filtres
const TRIS: Tri[] = ['prix', 'note', 'proche']

interface Props {
  voitures: Voiture[] // tous les résultats, avant filtre
  filtres: Filtres
  tri: Tri
  changerFiltres: (f: Filtres) => void
  changerTri: (tri: Tri) => void
}

// US10 : pastilles de filtre et tri au-dessus des résultats.
export default function FiltresRecherche({ voitures, filtres: f, tri, changerFiltres, changerTri }: Props) {
  const fournies = donneesFournies(voitures)
  const maj = (morceau: Partial<Filtres>) => changerFiltres({ ...f, ...morceau })
  const indisponible = !fournies.aeroport || !fournies.especes || !fournies.distance || !fournies.badge

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t.titre} className="flex flex-wrap gap-2">
        <Pastille active={f.loueur === 'part'} basculer={() => maj({ loueur: f.loueur === 'part' ? null : 'part' })}>{t.particuliers}</Pastille>
        <Pastille active={f.loueur === 'pro'} basculer={() => maj({ loueur: f.loueur === 'pro' ? null : 'pro' })}>{t.agences}</Pastille>
        <Pastille active={f.aeroport} inactive={!fournies.aeroport} basculer={() => maj({ aeroport: !f.aeroport })}>{t.aeroport}</Pastille>
        <Pastille active={f.especes} inactive={!fournies.especes} basculer={() => maj({ especes: !f.especes })}>{t.especes}</Pastille>
        <Pastille active={f.bonnesAffaires} inactive={!fournies.badge} basculer={() => maj({ bonnesAffaires: !f.bonnesAffaires })}>{t.bonnesAffaires}</Pastille>
        <Pastille active={f.boite === 'manuelle'} basculer={() => maj({ boite: f.boite === 'manuelle' ? null : 'manuelle' })}>{t.manuelle}</Pastille>
        <Pastille active={f.boite === 'automatique'} basculer={() => maj({ boite: f.boite === 'automatique' ? null : 'automatique' })}>{t.automatique}</Pastille>
        {categoriesPresentes(voitures).map((c) => {
          const active = f.categories.includes(c.code)
          return (
            <Pastille key={c.code} active={active}
              basculer={() => maj({ categories: active ? f.categories.filter((x) => x !== c.code) : [...f.categories, c.code] })}>
              {c.nom}
            </Pastille>
          )
        })}
      </div>
      {indisponible && <p className="text-sm text-vert-fonce/70">{t.indisponible}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="recherche-tri" className="font-semibold">{t.trier}</label>
        <select id="recherche-tri" value={tri} onChange={(e) => changerTri(e.target.value as Tri)}
          className="min-h-11 rounded-lg border border-vert-fonce/30 bg-blanc px-3">
          {TRIS.map((x) => (
            <option key={x} value={x} disabled={x === 'proche' && !fournies.distance}>{t.tris[x]}</option>
          ))}
        </select>
        {nombreFiltres(f) > 0 && <Bouton variante="lien" onClick={() => changerFiltres(AUCUN_FILTRE)}>{t.effacer}</Bouton>}
      </div>
    </div>
  )
}

interface PastilleProps {
  active: boolean
  inactive?: boolean
  basculer: () => void
  children: ReactNode
}

function Pastille({ active, inactive = false, basculer, children }: PastilleProps) {
  return (
    <button type="button" aria-pressed={active} disabled={inactive} onClick={basculer}
      className={`min-h-11 rounded-full border px-4 text-sm font-semibold disabled:opacity-50 ${
        active ? 'border-vert bg-vert text-blanc' : 'border-vert-fonce/30 bg-blanc text-vert-fonce'
      }`}>
      {children}
    </button>
  )
}
