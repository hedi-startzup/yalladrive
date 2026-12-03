import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { textes } from '../textes.ts'
import { controlerPlaque } from '../annonce/plaque.ts'
import { reduireImage } from '../annonce/image.ts'
import { envoyerAnnonce, ErreurEnvoi } from '../annonce/envoyer.ts'
import PrixSuggere from '../marche/PrixSuggere.tsx'
import {
  brouillonVide,
  champsManquants,
  DOCUMENTS_OBLIGATOIRES,
  piecesManquantes,
  PHOTOS,
  type Brouillon,
  type Champ,
  type EmplacementPhoto,
  type TypeDocument,
} from '../annonce/validation.ts'
import {
  boites,
  carburants,
  categories,
  equipements,
  marquesModeles,
  wilayas,
  type Option,
} from '../annonce/referentielsProvisoires.ts'

const t = textes.publier
const NB_ETAPES = t.etapes.length

function remplir(modele: string, valeurs: Record<string, string | number>): string {
  return modele.replace(/\{(\w+)\}/g, (_, cle: string) => String(valeurs[cle] ?? ''))
}

// Champs en nombres entiers : on ne garde que les chiffres (une lettre tapée ne donne jamais « NaN »).
function enNombre(valeur: string): number | null {
  const chiffres = valeur.replace(/\D/g, '')
  return chiffres === '' ? null : Number(chiffres)
}

const classeChamp =
  'w-full min-h-11 rounded-lg border border-vert-fonce/30 bg-blanc px-3 text-base focus:outline-2 focus:outline-vert aria-[invalid=true]:border-rouge'

type Message = { genre: 'erreur' | 'info'; texte: string } | null

export default function PublierAnnonce() {
  const [etape, setEtape] = useState(0)
  const [brouillon, setBrouillon] = useState<Brouillon>(brouillonVide)
  const [photos, setPhotos] = useState<Partial<Record<EmplacementPhoto, Blob>>>({})
  const [documents, setDocuments] = useState<Partial<Record<TypeDocument, Blob>>>({})
  const [enErreur, setEnErreur] = useState<Champ[]>([])
  const [message, setMessage] = useState<Message>(null)
  const [envoiEnCours, setEnvoiEnCours] = useState(false)
  const [envoyee, setEnvoyee] = useState(false)

  const maj = <K extends keyof Brouillon>(champ: K, valeur: Brouillon[K]) => {
    setBrouillon((b) => ({ ...b, [champ]: valeur }))
    setEnErreur((liste) => liste.filter((c) => c !== champ))
  }

  const plaque = controlerPlaque(brouillon.immatriculation, { annee: brouillon.annee, wilaya: brouillon.wilaya })

  // Contrôle l'étape affichée ; renvoie le message à afficher, ou null si tout est bon.
  function controlerEtape(n: number): string | null {
    if (n <= 2) {
      const manquants = champsManquants((['voiture', 'lieu', 'prix'] as const)[n], brouillon)
      setEnErreur(manquants)
      if (manquants.length === 0) return null
      return remplir(t.champsAVerifier, { liste: manquants.map((c) => t.champs[c]).join(', ') })
    }
    const pieces = piecesManquantes(photos, documents)
    if (n === 3) {
      if (pieces.photos.length === 0) return null
      return remplir(t.piecesManquantes, { liste: pieces.photos.map((p) => t.photos[p]).join(', ') })
    }
    const manques = pieces.documents.map((d) => t.documents[d])
    if (!plaque.valide) setEnErreur(['immatriculation'])
    if (manques.length > 0) return remplir(t.piecesManquantes, { liste: manques.join(', ') })
    if (!plaque.valide) return t.plaque[plaque.erreur]
    return null
  }

  function suivant() {
    const probleme = controlerEtape(etape)
    setMessage(probleme ? { genre: 'erreur', texte: probleme } : null)
    if (!probleme) setEtape((e) => e + 1)
  }

  function retour() {
    setMessage(null)
    setEnErreur([])
    setEtape((e) => e - 1)
  }

  async function envoyer() {
    // Revérifie toutes les étapes : on revient sur la première qui pose problème.
    for (let n = 0; n < NB_ETAPES; n++) {
      const probleme = controlerEtape(n)
      if (probleme) {
        setEtape(n)
        setMessage({ genre: 'erreur', texte: probleme })
        return
      }
    }
    setEnvoiEnCours(true)
    setMessage(null)
    try {
      // Un prix d'équipement laissé vide vaut 0 (gratuit).
      const equipementsPrix = Object.fromEntries(Object.entries(brouillon.equipements).map(([code, prix]) => [code, prix ?? 0]))
      await envoyerAnnonce({
        brouillon: { ...brouillon, equipements: equipementsPrix, immatriculation: plaque.valide ? plaque.normalisee : '' },
        photos,
        documents,
      })
      setEnvoyee(true)
    } catch (erreur) {
      const raison = erreur instanceof ErreurEnvoi ? erreur.raison : 'echec'
      if (raison === 'echec') console.warn("Envoi de l'annonce impossible", erreur instanceof Error ? erreur.message : erreur)
      setMessage(
        raison === 'non_connecte'
          ? { genre: 'info', texte: t.nonConnecte }
          : raison === 'base_absente'
            ? { genre: 'info', texte: t.baseAbsente }
            : { genre: 'erreur', texte: t.erreurEnvoi },
      )
    } finally {
      setEnvoiEnCours(false)
    }
  }

  const invalide = (champ: Champ) => enErreur.includes(champ)

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="px-5 py-4 bg-vert text-blanc">
        <a href="#" aria-label={t.retourAccueil} className="inline-flex min-h-11 items-center font-titre text-xl font-semibold">
          {textes.nom}
        </a>
      </header>

      <main className="flex-1 px-5 py-6 max-w-xl w-full mx-auto">
        <h1 className="font-titre text-2xl font-semibold text-vert-fonce">{t.titre}</h1>
        {envoyee ? (
          <div role="status" className="mt-6 rounded-lg bg-menthe/40 px-4 py-4">
            <p>{t.envoyee}</p>
            <a
              href="#mes-annonces"
              className="mt-4 flex min-h-11 items-center justify-center rounded-lg bg-vert px-4 font-semibold text-blanc"
            >
              {t.voirMesAnnonces}
            </a>
          </div>
        ) : (
        <>
        <p className="mt-1 text-sm">
          {remplir(t.etapeSur, { n: etape + 1, total: NB_ETAPES })} · <strong>{t.etapes[etape]}</strong>
        </p>
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {t.etapes.map((nom, i) => (
            <span key={nom} className={`h-1.5 flex-1 rounded-full ${i <= etape ? 'bg-vert' : 'bg-menthe/50'}`} />
          ))}
        </div>

        <form
          className="mt-6 space-y-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (etape < NB_ETAPES - 1) suivant()
            else void envoyer()
          }}
        >
          {etape === 0 && (
            <>
              <Liste
                label={t.champs.marque}
                valeur={brouillon.marque}
                invalide={invalide('marque')}
                options={Object.keys(marquesModeles).map((m) => ({ code: m, nom: m }))}
                onChange={(v) => {
                  maj('marque', v)
                  maj('modele', '')
                }}
              />
              <Liste
                label={t.champs.modele}
                valeur={brouillon.modele}
                invalide={invalide('modele')}
                options={(marquesModeles[brouillon.marque] ?? []).map((m) => ({ code: m, nom: m }))}
                onChange={(v) => maj('modele', v)}
              />
              <Saisie label={t.champs.annee} invalide={invalide('annee')}>
                {(id) => (
                  <input
                    id={id}
                    className={classeChamp}
                    inputMode="numeric"
                    value={brouillon.annee ?? ''}
                    aria-invalid={invalide('annee')}
                    onChange={(e) => maj('annee', enNombre(e.target.value))}
                  />
                )}
              </Saisie>
              <Liste label={t.champs.carburant} valeur={brouillon.carburant} invalide={invalide('carburant')} options={carburants} onChange={(v) => maj('carburant', v)} />
              <Liste label={t.champs.boite} valeur={brouillon.boite} invalide={invalide('boite')} options={boites} onChange={(v) => maj('boite', v)} />
              <Saisie label={t.champs.places} invalide={invalide('places')}>
                {(id) => (
                  <input
                    id={id}
                    className={classeChamp}
                    inputMode="numeric"
                    value={brouillon.places ?? ''}
                    aria-invalid={invalide('places')}
                    onChange={(e) => maj('places', enNombre(e.target.value))}
                  />
                )}
              </Saisie>
              <Liste label={t.champs.categorie} valeur={brouillon.categorie} invalide={invalide('categorie')} options={categories} onChange={(v) => maj('categorie', v)} />
            </>
          )}

          {etape === 1 && (
            <>
              <Liste
                label={t.champs.wilaya}
                valeur={brouillon.wilaya}
                invalide={invalide('wilaya')}
                options={wilayas.map((w) => ({ code: w.code, nom: `${w.code} · ${w.nom}` }))}
                onChange={(v) => maj('wilaya', v)}
              />
              <Saisie label={t.champs.ville} aide={t.aides.ville} invalide={invalide('ville')}>
                {(id, aideId) => (
                  <input
                    id={id}
                    className={classeChamp}
                    value={brouillon.ville}
                    aria-invalid={invalide('ville')}
                    aria-describedby={aideId}
                    onChange={(e) => maj('ville', e.target.value)}
                  />
                )}
              </Saisie>
            </>
          )}

          {etape === 2 && (
            <>
              <Saisie label={t.champs.prixJour} aide={t.aides.prixJour} invalide={invalide('prixJour')}>
                {(id, aideId) => (
                  <input
                    id={id}
                    className={classeChamp}
                    inputMode="numeric"
                    value={brouillon.prixJour ?? ''}
                    aria-invalid={invalide('prixJour')}
                    aria-describedby={aideId}
                    onChange={(e) => maj('prixJour', enNombre(e.target.value))}
                  />
                )}
              </Saisie>
              <PrixSuggere categorie={brouillon.categorie} />
              <Saisie label={t.champs.caution} invalide={invalide('caution')}>
                {(id) => (
                  <input
                    id={id}
                    className={classeChamp}
                    inputMode="numeric"
                    value={brouillon.caution ?? ''}
                    aria-invalid={invalide('caution')}
                    onChange={(e) => maj('caution', enNombre(e.target.value))}
                  />
                )}
              </Saisie>
              <fieldset aria-invalid={invalide('assurance')}>
                <legend className={`font-semibold ${invalide('assurance') ? 'text-rouge' : ''}`}>{t.champs.assurance}</legend>
                {(['loueur', 'partenaire'] as const).map((choix) => (
                  <label key={choix} className="mt-2 flex min-h-11 items-center gap-3">
                    <input
                      type="radio"
                      name="assurance"
                      className="size-5 accent-vert"
                      checked={brouillon.assurance === choix}
                      onChange={() => maj('assurance', choix)}
                    />
                    {t.assurances[choix]}
                  </label>
                ))}
              </fieldset>
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 accent-vert"
                  checked={brouillon.aeroport}
                  onChange={(e) => maj('aeroport', e.target.checked)}
                />
                {t.champs.aeroport}
              </label>
              <fieldset>
                <legend className="font-semibold">{t.champs.equipements}</legend>
                {equipements.map((eq) => {
                  const coche = eq.code in brouillon.equipements
                  return (
                    <div key={eq.code} className="mt-2">
                      <label className="flex min-h-11 items-center gap-3">
                        <input
                          type="checkbox"
                          className="size-5 accent-vert"
                          checked={coche}
                          onChange={(e) => {
                            const suite = { ...brouillon.equipements }
                            if (e.target.checked) suite[eq.code] = null
                            else delete suite[eq.code]
                            maj('equipements', suite)
                          }}
                        />
                        {eq.nom}
                      </label>
                      {coche && (
                        <label className="ml-8 block text-sm">
                          {t.champs.prixEquipement}
                          <input
                            className={`${classeChamp} mt-1`}
                            inputMode="numeric"
                            placeholder="0"
                            value={brouillon.equipements[eq.code] ?? ''}
                            onChange={(e) => {
                              // Champ vide autorisé pendant la saisie : on peut effacer sans tout sélectionner.
                              const saisi = enNombre(e.target.value)
                              const prix = saisi === null ? null : Math.max(0, Math.trunc(saisi) || 0)
                              maj('equipements', { ...brouillon.equipements, [eq.code]: prix })
                            }}
                          />
                        </label>
                      )}
                    </div>
                  )
                })}
              </fieldset>
              <Saisie label={t.champs.message}>
                {(id) => (
                  <textarea
                    id={id}
                    className={`${classeChamp} py-2`}
                    rows={3}
                    maxLength={500}
                    value={brouillon.message}
                    onChange={(e) => maj('message', e.target.value)}
                  />
                )}
              </Saisie>
            </>
          )}

          {etape === 3 && (
            <>
              <p className="text-sm">{t.aides.photos}</p>
              <div className="grid grid-cols-2 gap-3">
                {PHOTOS.map((emplacement) => (
                  <ChampFichier
                    key={emplacement}
                    label={t.photos[emplacement]}
                    fichier={photos[emplacement]}
                    onChange={(blob) => setPhotos((p) => ({ ...p, [emplacement]: blob }))}
                  />
                ))}
              </div>
            </>
          )}

          {etape === 4 && (
            <>
              <p className="text-sm">{t.aides.documents}</p>
              <div className="grid grid-cols-2 gap-3">
                {DOCUMENTS_OBLIGATOIRES.map((type) => (
                  <ChampFichier
                    key={type}
                    label={t.documents[type]}
                    fichier={documents[type]}
                    onChange={(blob) => setDocuments((d) => ({ ...d, [type]: blob }))}
                  />
                ))}
              </div>
              <Saisie label={t.champs.immatriculation} aide={t.aides.immatriculation} invalide={invalide('immatriculation')}>
                {(id, aideId) => (
                  <input
                    id={id}
                    className={classeChamp}
                    inputMode="numeric"
                    autoComplete="off"
                    value={brouillon.immatriculation}
                    aria-invalid={invalide('immatriculation')}
                    aria-describedby={aideId}
                    onChange={(e) => maj('immatriculation', e.target.value)}
                  />
                )}
              </Saisie>
              {brouillon.immatriculation !== '' && plaque.valide && plaque.avertissements.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-vert-fonce/30 bg-menthe/20 px-3 py-2 text-sm">
                  {plaque.avertissements.map((a) => (
                    <li key={a}>{t.plaque[a]}</li>
                  ))}
                </ul>
              )}
            </>
          )}

          {message && (
            <p
              role={message.genre === 'erreur' ? 'alert' : 'status'}
              className={`rounded-lg px-3 py-2 text-sm ${message.genre === 'erreur' ? 'border border-rouge text-rouge' : 'bg-menthe/40'}`}
            >
              {message.texte}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            {etape > 0 && (
              <button
                type="button"
                onClick={retour}
                className="min-h-11 flex-1 rounded-lg border border-vert px-4 font-semibold text-vert"
              >
                {t.retour}
              </button>
            )}
            <button
              type="submit"
              disabled={envoiEnCours}
              className="min-h-11 flex-[2] rounded-lg bg-vert px-4 font-semibold text-blanc disabled:opacity-60"
            >
              {etape < NB_ETAPES - 1 ? t.suivant : envoiEnCours ? t.envoiEnCours : t.envoyer}
            </button>
          </div>
        </form>
        </>
        )}
      </main>
    </div>
  )
}

function Saisie({
  label,
  aide,
  invalide = false,
  children,
}: {
  label: string
  aide?: string
  invalide?: boolean
  children: (id: string, aideId: string | undefined) => ReactNode
}) {
  const id = useId()
  const aideId = aide ? `${id}-aide` : undefined
  return (
    <div>
      <label htmlFor={id} className={`mb-1 block font-semibold ${invalide ? 'text-rouge' : ''}`}>
        {label}
      </label>
      {children(id, aideId)}
      {aide && (
        <p id={aideId} className="mt-1 text-sm text-vert-fonce/80">
          {aide}
        </p>
      )}
    </div>
  )
}

function Liste({
  label,
  valeur,
  options,
  invalide,
  onChange,
}: {
  label: string
  valeur: string
  options: Option[]
  invalide: boolean
  onChange: (valeur: string) => void
}) {
  return (
    <Saisie label={label} invalide={invalide}>
      {(id) => (
        <select id={id} className={classeChamp} value={valeur} aria-invalid={invalide} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.choisir}</option>
          {options.map((o) => (
            <option key={o.code} value={o.code}>
              {o.nom}
            </option>
          ))}
        </select>
      )}
    </Saisie>
  )
}

function ChampFichier({ label, fichier, onChange }: { label: string; fichier: Blob | undefined; onChange: (blob: Blob) => void }) {
  const id = useId()
  const [etat, setEtat] = useState<'repos' | 'preparation' | 'erreur'>('repos')
  const apercu = useMemo(() => (fichier ? URL.createObjectURL(fichier) : null), [fichier])

  // Libère l'aperçu précédent quand la photo change ou que l'écran se ferme.
  useEffect(() => {
    if (!apercu) return
    return () => URL.revokeObjectURL(apercu)
  }, [apercu])

  return (
    <div className="rounded-lg border border-vert-fonce/20 p-2">
      <div className="aspect-[4/3] overflow-hidden rounded-md bg-menthe/20">
        {fichier && apercu && <img src={apercu} alt={remplir(t.apercu, { nom: label })} className="size-full object-cover" />}
      </div>
      <p className="mt-2 text-sm font-semibold">{label}</p>
      {etat === 'preparation' && <p className="text-xs">{t.preparationImage}</p>}
      {etat === 'erreur' && (
        <p role="alert" className="text-xs text-rouge">
          {t.erreurImage}
        </p>
      )}
      <label
        htmlFor={id}
        className="mt-2 flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-vert text-sm font-semibold text-vert focus-within:outline-2 focus-within:outline-vert"
      >
        {fichier ? t.remplacerPhoto : t.ajouterPhoto}
        <span className="sr-only"> · {label}</span>
        <input
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={async (e) => {
            const choisi = e.target.files?.[0]
            e.target.value = ''
            if (!choisi) return
            setEtat('preparation')
            try {
              onChange(await reduireImage(choisi))
              setEtat('repos')
            } catch (erreur) {
              console.warn("Image illisible pour l'emplacement", label, erreur instanceof Error ? erreur.message : erreur)
              setEtat('erreur')
            }
          }}
        />
      </label>
    </div>
  )
}
