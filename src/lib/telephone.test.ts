import { normaliserTelephone } from './telephone.ts'

describe('normaliserTelephone (RG02)', () => {
  it.each([
    ['0551234567', '+213551234567'],
    ['0661234567', '+213661234567'],
    ['0771234567', '+213771234567'],
    ['+213 551 23 45 67', '+213551234567'],
    ['00213551234567', '+213551234567'],
    ['+33612345678', '+33612345678'],
    ['+33 7 12 34 56 78', '+33712345678'],
    ['0033612345678', '+33612345678'],
    ['06.12.34.56.78', '+213612345678'], // RG02 : la saisie 06… est un mobile algérien
    ['07-71-23-45-67', '+213771234567'],
  ])('%s → %s', (saisie, attendu) => {
    expect(normaliserTelephone(saisie)).toBe(attendu)
  })

  it.each([
    '',
    '0451234567', // fixe algérien : ne commence pas par 5, 6 ou 7
    '+213451234567',
    '+2135512345', // trop court
    '+21355123456789', // trop long
    '+33112345678', // fixe français
    '+33512345678',
    '0612345678x',
    '+44 7911 123456', // autre pays
  ])('refuse %s', (saisie) => {
    expect(normaliserTelephone(saisie)).toBeNull()
  })
})
