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
      <label htmlFor={id} className="text-sm font-semibold">
        {libelle}
      </label>
      <input
        id={id}
        className={`min-h-12 px-4 rounded-xl border bg-blanc transition focus:border-vert focus:outline-none focus:ring-4 focus:ring-menthe/40 ${erreur ? 'border-rouge' : 'border-vert-fonce/15'}`}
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
      ? 'btn-plein'
      : 'min-h-11 rounded-full px-2 font-semibold text-vert underline underline-offset-4'
  return (
    <button type="button" className={style} {...attributs}>
      {children}
    </button>
  )
}

export function MessageErreur({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-rouge/40 bg-rouge/5 px-4 py-3 text-rouge">
      {children}
    </p>
  )
}
