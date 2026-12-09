import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from './App.tsx'
import { textes } from './textes.ts'
import { creerFauxSupabase, fausseSession } from './test/fauxSupabase.ts'
import { lienCompte } from './lib/retour.ts'

let faux: ReturnType<typeof creerFauxSupabase> | null
vi.mock('./lib/supabase.ts', () => ({
  supabase: () => {
    if (!faux) throw new Error('configuration absente')
    return faux
  },
}))

const t = textes.compte

function remplir(libelle: string, valeur: string) {
  fireEvent.change(screen.getByLabelText(libelle), { target: { value: valeur } })
}

async function ouvrirInscription() {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: t.creerCompte }))
  await screen.findByRole('heading', { name: t.titreInscription })
}

function remplirInscription(telephone: string) {
  remplir(t.nom, 'Lina Benali')
  remplir(t.email, 'lina@exemple.test')
  remplir(t.motDePasse, 'motdepasse-demo')
  remplir(t.telephone, telephone)
}

function soumettre(nom: string) {
  fireEvent.submit(screen.getByRole('button', { name: nom }).closest('form')!)
}

beforeEach(() => {
  faux = creerFauxSupabase()
})

describe('Accueil', () => {
  it('affiche l’accroche et la promesse de YallaDrive', async () => {
    render(<App />)
    expect(await screen.findByRole('heading', { level: 1, name: textes.accroche.join(' ') })).toBeInTheDocument()
    expect(screen.getByText(textes.promesse)).toBeInTheDocument()
  })

  it('propose une action principale', async () => {
    render(<App />)
    expect(await screen.findByRole('link', { name: textes.action })).toBeInTheDocument()
  })

  it('met les voitures en avant : une carte en photo par catégorie, vers la recherche', async () => {
    render(<App />)
    const section = (await screen.findByRole('heading', { name: textes.gamme.titre.join(' ') })).closest('section')!
    const cartes = within(section).getAllByRole('link')
    expect(cartes).toHaveLength(textes.gamme.categories.length)
    for (const carte of cartes) expect(carte).toHaveAttribute('href', '#catalogue')
    expect(section.querySelectorAll('img[src^="/photos/"]')).toHaveLength(textes.gamme.categories.length)
  })

  it('propose les villes dans un menu déroulant, chaque lieu menant à la recherche pré-remplie', async () => {
    render(<App />)
    const d = textes.destinations
    const section = (await screen.findByRole('heading', { name: d.titre.join(' ') })).closest('section')!
    const [alger, oran] = d.villes
    const menu = within(section).getByRole('button', { name: `${d.choisirVille} : ${alger.nom}` })
    for (const l of alger.lieux) {
      expect(within(section).getByRole('link', { name: l })).toHaveAttribute('href', `#catalogue?lieu=${encodeURIComponent(l)}`)
    }

    fireEvent.click(menu)
    fireEvent.click(within(within(section).getByRole('listbox')).getByRole('button', { name: new RegExp(oran.nom) }))

    expect(within(section).getByRole('button', { name: `${d.choisirVille} : ${oran.nom}` })).toHaveAttribute('aria-expanded', 'false')
    expect(within(section).getByRole('link', { name: oran.lieux[0] })).toBeInTheDocument()
  })

  it('signale une application non reliée à la base', async () => {
    faux = null
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent(textes.erreurConfiguration)
  })
})

describe('US04 · Inscription', () => {
  it('crée le compte (RG01) avec le téléphone au format international (RG02) et affiche l’accueil', async () => {
    await ouvrirInscription()
    remplirInscription('05 51 23 45 67')
    soumettre(t.creerCompte)

    expect(await screen.findByRole('heading', { name: `${t.bonjour} Lina Benali` })).toBeInTheDocument()
    expect(faux!.auth.signUp).toHaveBeenCalledWith({
      email: 'lina@exemple.test',
      password: 'motdepasse-demo',
      options: {
        data: {
          nom: 'Lina Benali',
          telephone: '+213551234567',
          est_client: true,
          est_loueur: false,
          type_loueur: null,
          accepte_especes: null,
        },
      },
    })
  })

  it('refuse un téléphone hors RG02 avec le format attendu, sans créer de compte', async () => {
    await ouvrirInscription()
    remplirInscription('0451234567')
    soumettre(t.creerCompte)

    expect(await screen.findByText(textes.erreurs.telephone)).toBeInTheDocument()
    expect(screen.getByLabelText(t.telephone)).toHaveAttribute('aria-invalid', 'true')
    expect(faux!.auth.signUp).not.toHaveBeenCalled()
  })

  it('exige au moins un rôle', async () => {
    await ouvrirInscription()
    remplirInscription('+33612345678')
    fireEvent.click(screen.getByLabelText(t.roleClient))
    soumettre(t.creerCompte)

    expect(await screen.findByText(textes.erreurs.roles)).toBeInTheDocument()
    expect(faux!.auth.signUp).not.toHaveBeenCalled()
  })

  it('demande au loueur s’il est particulier ou agence et s’il accepte les espèces', async () => {
    await ouvrirInscription()
    remplirInscription('+33 7 12 34 56 78')
    expect(screen.queryByLabelText(t.agence)).not.toBeInTheDocument()

    fireEvent.click(screen.getByLabelText(t.roleLoueur))
    soumettre(t.creerCompte)
    expect(await screen.findByText(textes.erreurs.typeLoueur)).toBeInTheDocument()
    expect(faux!.auth.signUp).not.toHaveBeenCalled()

    fireEvent.click(screen.getByLabelText(t.agence))
    fireEvent.click(screen.getByLabelText(t.accepteEspeces))
    soumettre(t.creerCompte)

    await screen.findByRole('heading', { name: `${t.bonjour} Lina Benali` })
    expect(faux!.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: {
          data: expect.objectContaining({
            telephone: '+33712345678',
            est_client: true,
            est_loueur: true,
            type_loueur: 'pro',
            accepte_especes: false,
          }),
        },
      }),
    )
  })

  it('renvoie vers la connexion quand l’e-mail doit être confirmé', async () => {
    faux!.auth.signUp.mockResolvedValueOnce({
      data: { user: { ...fausseSession().user, identities: [{}] }, session: null as never },
      error: null,
    })
    await ouvrirInscription()
    remplirInscription('0661234567')
    soumettre(t.creerCompte)

    expect(await screen.findByText(t.verifierEmail)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: t.titreConnexion })).toBeInTheDocument()
  })
})

describe('US04 · Connexion', () => {
  it('connecte l’utilisateur et affiche son accueil', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: t.seConnecter }))
    remplir(t.email, 'karim@exemple.test')
    remplir(t.motDePasse, 'motdepasse-demo')
    soumettre(t.seConnecter)

    expect(await screen.findByRole('heading', { name: `${t.bonjour} Karim` })).toBeInTheDocument()
    expect(faux!.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'karim@exemple.test',
      password: 'motdepasse-demo',
    })
  })

  it('affiche un message clair si les identifiants sont faux', async () => {
    faux!.auth.signInWithPassword.mockResolvedValueOnce({
      data: { session: null, user: null },
      error: { code: 'invalid_credentials', name: 'AuthApiError', status: 400 },
    } as never)
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: t.seConnecter }))
    remplir(t.email, 'karim@exemple.test')
    remplir(t.motDePasse, 'mauvais')
    soumettre(t.seConnecter)

    expect(await screen.findByRole('alert')).toHaveTextContent(textes.erreurs.identifiants)
  })

  it('reste connecté après un rechargement de la page', async () => {
    faux = creerFauxSupabase(fausseSession({ nom: 'Karim' }))
    render(<App />)
    expect(await screen.findByRole('heading', { name: `${t.bonjour} Karim` })).toBeInTheDocument()
  })

  it('revient à l’accueil après la déconnexion', async () => {
    faux = creerFauxSupabase(fausseSession({ nom: 'Karim' }))
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: t.seDeconnecter }))

    expect(await screen.findByRole('heading', { level: 1, name: textes.accroche.join(' ') })).toBeInTheDocument()
    expect(faux.auth.signOut).toHaveBeenCalled()
  })

  it('revient à l’accueil en cliquant sur le logo depuis la connexion', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: t.seConnecter }))
    await screen.findByRole('heading', { name: t.titreConnexion })

    fireEvent.click(screen.getByRole('link', { name: textes.publier.retourAccueil }))

    expect(await screen.findByRole('heading', { level: 1, name: textes.accroche.join(' ') })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: t.titreConnexion })).not.toBeInTheDocument()
  })
})

describe('US14 · Un visiteur qui réserve passe par la connexion', () => {
  const reservation = '#reserver/d3000000-0000-4000-9000-000000000001?depart=2026-12-20&retour=2026-12-23'
  const aller = (ancre: string) => act(() => {
    window.location.hash = ancre
  })
  afterEach(() => aller(''))

  it('ouvre la connexion, puis revient sur la réservation une fois connecté', async () => {
    aller(lienCompte('connexion', reservation))
    render(<App />)
    expect(await screen.findByRole('heading', { name: t.titreConnexion })).toBeInTheDocument()
    expect(screen.getByText(t.connexionPourReserver)).toBeInTheDocument()

    remplir(t.email, 'karim@exemple.test')
    remplir(t.motDePasse, 'motdepasse-demo')
    soumettre(t.seConnecter)
    await waitFor(() => expect(window.location.hash).toBe(reservation))
  })

  it('peut créer son compte à la place, puis revient sur la réservation', async () => {
    aller(lienCompte('connexion', reservation))
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: t.creerCompte }))
    await screen.findByRole('heading', { name: t.titreInscription })
    remplirInscription('0661234567')
    soumettre(t.creerCompte)
    await waitFor(() => expect(window.location.hash).toBe(reservation))
  })

  it('e-mail à confirmer : la connexion qui suit ramène toujours à la réservation', async () => {
    faux!.auth.signUp.mockResolvedValueOnce({
      data: { user: { ...fausseSession().user, identities: [{}] }, session: null as never },
      error: null,
    })
    aller(lienCompte('inscription', reservation))
    render(<App />)
    await screen.findByRole('heading', { name: t.titreInscription })
    remplirInscription('0661234567')
    soumettre(t.creerCompte)
    expect(await screen.findByText(t.verifierEmail)).toBeInTheDocument()

    remplir(t.email, 'lina@exemple.test')
    remplir(t.motDePasse, 'motdepasse-demo')
    soumettre(t.seConnecter)
    await waitFor(() => expect(window.location.hash).toBe(reservation))
  })

  it('déjà connecté : la page de connexion renvoie directement à la réservation', async () => {
    faux = creerFauxSupabase(fausseSession({ nom: 'Lina' }))
    aller(lienCompte('connexion', reservation))
    render(<App />)
    await waitFor(() => expect(window.location.hash).toBe(reservation))
  })
})

describe('US06 · Accès au back-office', () => {
  it('montre le lien du back-office à l’admin', async () => {
    faux = creerFauxSupabase(fausseSession({ nom: 'Sofia' }), true)
    render(<App />)
    expect(await screen.findByRole('link', { name: textes.backOffice.lien })).toHaveAttribute('href', '#admin')
  })

  it('ne le montre pas aux autres comptes', async () => {
    faux = creerFauxSupabase(fausseSession({ nom: 'Karim', est_loueur: true }))
    render(<App />)
    await screen.findByRole('heading', { name: `${t.bonjour} Karim` })
    // On attend la réponse de la base avant de vérifier que le lien reste absent.
    await waitFor(() => expect(faux!.rpc).toHaveBeenCalledWith('est_admin'))
    await act(async () => {
      await faux!.rpc.mock.results[0]?.value
    })
    expect(screen.queryByRole('link', { name: textes.backOffice.lien })).not.toBeInTheDocument()
  })
})

describe('US05 · Accès aux documents', () => {
  it('propose « Mes documents » au client et au loueur connectés', async () => {
    faux = creerFauxSupabase(fausseSession({ nom: 'Lina', est_client: true }))
    render(<App />)
    expect(await screen.findByRole('link', { name: textes.documents.lien })).toHaveAttribute('href', '#documents')
  })
})
