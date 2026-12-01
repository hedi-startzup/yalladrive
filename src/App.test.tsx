import { render, screen } from '@testing-library/react'
import App from './App.tsx'
import { textes } from './textes.ts'

describe('Accueil', () => {
  it('affiche le nom et la promesse de YallaDrive', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: textes.nom })).toBeInTheDocument()
    expect(screen.getByText(textes.promesse)).toBeInTheDocument()
  })

  it('propose une action principale', () => {
    render(<App />)
    expect(screen.getByRole('link', { name: textes.action })).toBeInTheDocument()
  })
})
