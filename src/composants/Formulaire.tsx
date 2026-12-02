import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

interface ChampProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  libelle: string
  aide?: string
  erreur?: string | null
}

/** Champ de saisie avec son libellé relié, une aide et un message d'erreur. */
export function Champ({ id, libelle, aide, erreur, ...attributs }: ChampProps) {
  const decrit = [aide ? `${id}-aide` : null, erreur ? `${id}-erreur` : null].filter(Boolean).join(' ')
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">
        {libelle}
      </label>
      <input
        id={id}
        className={`min-h-11 px-3 rounded-lg border bg-blanc ${erreur ? 'border-rouge' : 'border-vert-fonce/30'}`}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={decrit || undefined}
        {...attributs}
      />
      {aide && (
        <p id={`${id}-aide`} className="text-sm text-vert-fonce/70">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${id}-erreur`} className="text-sm text-rouge">
          {erreur}
        </p>
      )}
    </div>
  )
}

export function Bouton({
  children,
  variante = 'plein',
  ...attributs
}: { children: ReactNode; variante?: 'plein' | 'lien' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const style =
    variante === 'plein'
      ? 'bg-vert text-blanc font-semibold px-6 disabled:opacity-60'
      : 'text-vert underline underline-offset-2 px-2'
  return (
    <button type="button" className={`min-h-11 rounded-lg ${style}`} {...attributs}>
      {children}
    </button>
  )
}

export function MessageErreur({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-rouge px-3 py-2 text-rouge">
      {children}
    </p>
  )
}
