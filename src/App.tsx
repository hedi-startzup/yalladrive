import { textes } from './textes.ts'

export default function App() {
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
        <a
          href="#catalogue"
          className="mt-10 inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-vert text-blanc font-semibold"
        >
          {textes.action}
        </a>
      </main>
      <footer className="px-5 py-4 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}
