import { useEffect, useState } from 'react'
import { textes } from './textes.ts'
import PublierAnnonce from './pages/PublierAnnonce.tsx'
import MesAnnonces from './pages/MesAnnonces.tsx'

// Navigation provisoire par ancre (#publier) en attendant le routeur choisi par l'équipe.
function useAncre(): string {
  const [ancre, setAncre] = useState(() => window.location.hash)
  useEffect(() => {
    const suivre = () => setAncre(window.location.hash)
    window.addEventListener('hashchange', suivre)
    return () => window.removeEventListener('hashchange', suivre)
  }, [])
  return ancre
}

export default function App() {
  const ancre = useAncre()
  if (ancre === '#publier') return <PublierAnnonce />
  if (ancre === '#mes-annonces') return <MesAnnonces />

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="px-5 py-4 bg-vert text-blanc">
        <span className="font-titre text-xl font-semibold">{textes.nom}</span>
      </header>
      <main className="flex-1 px-5 py-10 max-w-xl w-full mx-auto">
        <h1 className="font-titre text-4xl font-semibold text-vert-fonce">{textes.nom}</h1>
        <p className="mt-3 text-lg">{textes.promesse}</p>
        <ol className="mt-8 space-y-3">
          {textes.etapes.map((etape, i) => (
            <li key={etape} className="flex items-center gap-3">
              <span aria-hidden="true" className="grid place-items-center size-8 rounded-full bg-menthe text-vert-fonce font-semibold">
                {i + 1}
              </span>
              {etape}
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <a
            href="#catalogue"
            className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-vert text-blanc font-semibold"
          >
            {textes.action}
          </a>
          <a
            href="#publier"
            className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg border border-vert text-vert font-semibold"
          >
            {textes.publier.titre}
          </a>
        </div>
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}
