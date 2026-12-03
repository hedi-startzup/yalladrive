import { useEffect, useState, type ReactNode } from 'react'
import { Bouton, MessageErreur } from '../composants/Formulaire.tsx'
import { chargerFiche, type Dates, type Fiche } from '../fiche/fiche.ts'
import { ErreurRecherche, libelleBadge, libelleNote, urlPhoto } from '../recherche/recherche.ts'
import { lienReservation } from '../reservation/reservation.ts'
import { textes } from '../textes.ts'

const t = textes.fiche
const r = textes.recherche
const dinars = new Intl.NumberFormat('fr-DZ')
const dateLongue = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })
const afficherDate = (iso: string) => dateLongue.format(new Date(`${iso}T12:00:00`))
const nbJours = (n: number) => (n === 1 ? t.jours.un : t.jours.plusieurs.replace('{n}', String(n)))

type Etat =
  | { genre: 'chargement' }
  | { genre: 'introuvable' }
  | { genre: 'base_absente' }
  | { genre: 'erreur' }
  | { genre: 'donnees'; fiche: Fiche }

export default function FicheVoiture({ id, dates }: { id: string; dates: Dates | null }) {
  const [etat, setEtat] = useState<Etat>({ genre: 'chargement' })
  const [essai, setEssai] = useState(0)
  const depart = dates?.depart ?? null
  const retour = dates?.retour ?? null

  useEffect(() => {
    let encore = true
    chargerFiche(id, depart && retour ? { depart, retour } : null)
      .then((fiche) => {
        if (encore) setEtat(fiche ? { genre: 'donnees', fiche } : { genre: 'introuvable' })
      })
      .catch((e: unknown) => {
        if (!encore) return
        setEtat({ genre: e instanceof ErreurRecherche && e.raison === 'base_absente' ? 'base_absente' : 'erreur' })
      })
    return () => {
      encore = false
    }
  }, [id, depart, retour, essai])

  function reessayer() {
    setEtat({ genre: 'chargement' })
    setEssai((n) => n + 1)
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="px-5 py-4 bg-vert text-blanc flex items-center justify-between gap-3">
        <a href="#" aria-label={textes.publier.retourAccueil} className="inline-flex min-h-11 items-center font-titre text-xl font-semibold">
          {textes.nom}
        </a>
        <a href="#catalogue" className="inline-flex min-h-11 items-center underline underline-offset-2">
          {t.retour}
        </a>
      </header>
      <main className="flex-1 px-5 py-6 max-w-xl w-full mx-auto flex flex-col gap-6">
        {etat.genre === 'chargement' && <p role="status">{t.chargement}</p>}
        {etat.genre === 'introuvable' && (
          <p role="status" className="rounded-lg border border-vert-fonce/20 px-3 py-4">{t.introuvable}</p>
        )}
        {etat.genre === 'base_absente' && <p role="status" className="rounded-lg bg-menthe/40 px-3 py-2">{t.baseAbsente}</p>}
        {etat.genre === 'erreur' && (
          <div className="flex flex-col gap-3">
            <MessageErreur>{t.erreur}</MessageErreur>
            <Bouton variante="lien" onClick={reessayer}>{t.reessayer}</Bouton>
          </div>
        )}
        {etat.genre === 'donnees' && <Contenu fiche={etat.fiche} dates={dates} />}
      </main>
      <footer className="px-5 py-4 pb-28 text-sm text-vert-fonce/70">{textes.pied}</footer>
    </div>
  )
}

function Contenu({ fiche: f, dates }: { fiche: Fiche; dates: Dates | null }) {
  const [annonce, setAnnonce] = useState<string | null>(null)
  const titre = `${f.marque} ${f.modele}`
  const badge = libelleBadge(f.badge)
  const lieu = `${f.ville} (${f.wilaya_nom})`

  return (
    <>
      <ul aria-label={t.photos} className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5">
        {f.photos.map((p) => (
          <li key={p.emplacement} className="w-[85%] shrink-0 snap-center">
            <img
              src={urlPhoto(p.chemin)}
              alt={`${titre} ${f.annee}, ${t.emplacements[p.emplacement]}`}
              className="aspect-[4/3] w-full rounded-xl object-cover"
            />
          </li>
        ))}
        {f.photos.length === 0 && (
          <li className="grid aspect-[4/3] w-full place-items-center rounded-xl bg-menthe/30 text-vert-fonce/70">{r.photoAbsente}</li>
        )}
      </ul>

      <section className="flex flex-col gap-2" aria-labelledby="fiche-titre">
        <div className="flex items-start justify-between gap-3">
          <h1 id="fiche-titre" className="font-titre text-3xl font-semibold">
            {titre} <span className="font-texte text-lg font-normal text-vert-fonce/70">{f.annee}</span>
          </h1>
          {badge && <span className="shrink-0 rounded-full bg-menthe px-3 py-1 text-sm font-semibold">{badge}</span>}
        </div>
        {f.mediane !== null && (
          <p className="text-sm">
            {t.mediane.replace('{categorie}', f.categorie_nom.toLowerCase()).replace('{montant}', dinars.format(f.mediane))}
          </p>
        )}
        <p>
          <span className="text-2xl font-semibold">{dinars.format(f.prix_jour)}</span> {r.parJour}
        </p>
        {dates && f.jours !== null ? (
          <>
            <p>
              {t.periode
                .replace('{depart}', afficherDate(dates.depart))
                .replace('{retour}', afficherDate(dates.retour))
                .replace('{jours}', nbJours(f.jours))}
            </p>
            {f.disponible === false && <MessageErreur>{t.indisponible}</MessageErreur>}
            {f.total !== null ? (
              <p className="text-lg font-semibold">
                {(f.jours === 1 ? r.totalPourUn : r.totalPour.replace('{n}', String(f.jours))).replace('{montant}', dinars.format(f.total))}
              </p>
            ) : (
              <p className="text-sm text-vert-fonce/70">{t.totalAVenir}</p>
            )}
          </>
        ) : (
          <p className="text-sm text-vert-fonce/70">{t.sansDates}</p>
        )}
      </section>

      <Bloc titre={t.loueur} id="fiche-loueur">
        <p className="font-semibold">{f.loueur.nom}</p>
        <p className="text-sm">
          {f.loueur.type === 'pro' ? r.agence : r.particulier} · {libelleNote(f.loueur.note, f.loueur.avis)}
        </p>
        {f.avis > 0 && <p className="text-sm">{t.noteVoiture.replace('{note}', libelleNote(f.note, f.avis))}</p>}
      </Bloc>

      <Bloc titre={t.caracteristiques} id="fiche-caracteristiques">
        <Liste
          lignes={[
            [t.categorie, f.categorie_nom],
            [t.carburant, t.carburants[f.carburant]],
            [t.boite, t.boites[f.boite]],
            [t.places, String(f.places)],
            [t.lieu, lieu],
          ]}
        />
      </Bloc>

      <Bloc titre={t.conditions} id="fiche-conditions">
        <Liste
          lignes={[
            [t.assurance, t.assurances[f.assurance]],
            [t.caution, f.caution > 0 ? `${dinars.format(f.caution)} DA` : t.sansCaution],
          ]}
        />
      </Bloc>

      <Bloc titre={t.equipements} id="fiche-equipements">
        {f.equipements.length === 0 ? (
          <p>{t.aucunEquipement}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {f.equipements.map((e) => (
              <li key={e.code} className="flex justify-between gap-3">
                <span>{e.nom}</span>
                <span>{e.prix_jour > 0 ? `${dinars.format(e.prix_jour)} ${r.parJour}` : t.gratuit}</span>
              </li>
            ))}
          </ul>
        )}
      </Bloc>

      {f.message && (
        <Bloc titre={t.message} id="fiche-message">
          <p className="whitespace-pre-line">{f.message}</p>
        </Bloc>
      )}

      <Bloc titre={t.remise} id="fiche-remise">
        <ul className="flex flex-col gap-1">
          <li>{t.remiseLoueur.replace('{lieu}', lieu)}</li>
          {f.aeroport && <li>{t.remiseAeroport}</li>}
        </ul>
      </Bloc>

      {/* Le bouton « Réserver » reste visible en bas de l'écran. */}
      <div className="fixed inset-x-0 bottom-0 border-t border-vert-fonce/15 bg-blanc px-5 py-3">
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          {annonce && <p role="status" className="text-sm">{annonce}</p>}
          <div className="flex items-center justify-between gap-3">
            <p>
              <span className="text-lg font-semibold">{dinars.format(f.prix_jour)}</span> {r.parJour}
            </p>
            {dates && f.disponible !== false ? (
              // US14 : la demande de réservation, avec les dates choisies.
              <a href={lienReservation(f.id, dates)} className="inline-flex min-h-11 items-center rounded-lg bg-vert px-6 font-semibold text-blanc">
                {t.reserver}
              </a>
            ) : (
              <Bouton disabled={f.disponible === false} onClick={() => setAnnonce(t.reserverSansDates)}>
                {t.reserver}
              </Bouton>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function Bloc({ titre, id, children }: { titre: string; id: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t border-vert-fonce/15 pt-4">
      <h2 id={id} className="font-titre text-xl font-semibold">{titre}</h2>
      {children}
    </section>
  )
}

function Liste({ lignes }: { lignes: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      {lignes.map(([nom, valeur]) => (
        <div key={nom} className="contents">
          <dt className="text-vert-fonce/70">{nom}</dt>
          <dd>{valeur}</dd>
        </div>
      ))}
    </dl>
  )
}
