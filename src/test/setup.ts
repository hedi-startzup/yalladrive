import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// Les tests de la base (PGlite, US13) chargent la machine : un écran peut mettre
// plus d'une seconde à s'afficher quand tous les fichiers tournent en parallèle.
// On laisse 5 secondes aux findBy… et waitFor avant de conclure à un échec.
configure({ asyncUtilTimeout: 5000 })
