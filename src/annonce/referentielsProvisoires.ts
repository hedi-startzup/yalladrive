// PROVISOIRE — à remplacer par la lecture des tables de référence quand US03 (YAL-13) sera fusionné.
// Le dossier veut ces listes dans la base, pas dans le code : ce fichier ne sert qu'à faire
// tourner le formulaire en attendant. Ne pas l'importer ailleurs que dans src/annonce/.

export type Option = { code: string; nom: string }

export const marquesModeles: Record<string, string[]> = {
  Renault: ['Clio', 'Symbol', 'Mégane', 'Kangoo'],
  Dacia: ['Logan', 'Sandero', 'Duster'],
  Peugeot: ['208', '301', '2008', 'Partner'],
  Hyundai: ['i10', 'Accent', 'Elantra', 'Tucson'],
  Kia: ['Picanto', 'Rio', 'Sportage'],
  Volkswagen: ['Polo', 'Golf', 'Caddy'],
  Toyota: ['Yaris', 'Corolla', 'Hilux'],
  Seat: ['Ibiza', 'Leon'],
  Fiat: ['Tipo', 'Doblo'],
  Chery: ['Tiggo 2', 'Tiggo 7'],
}

export const categories: Option[] = [
  { code: 'economique', nom: 'Économique' },
  { code: 'citadine', nom: 'Citadine' },
  { code: 'berline', nom: 'Berline' },
  { code: 'suv', nom: 'SUV' },
  { code: 'familiale', nom: 'Familiale' },
  { code: 'utilitaire', nom: 'Utilitaire' },
]

export const carburants: Option[] = [
  { code: 'essence', nom: 'Essence' },
  { code: 'diesel', nom: 'Diesel' },
  { code: 'gpl', nom: 'GPL' },
  { code: 'hybride', nom: 'Hybride' },
  { code: 'electrique', nom: 'Électrique' },
]

export const boites: Option[] = [
  { code: 'manuelle', nom: 'Manuelle' },
  { code: 'automatique', nom: 'Automatique' },
]

// Liste fournie par le cahier des charges (hors conducteur supplémentaire, lot 2).
export const equipements: Option[] = [
  { code: 'siege_bebe', nom: 'Siège bébé' },
  { code: 'siege_enfant', nom: 'Siège enfant' },
  { code: 'gps', nom: 'GPS' },
  { code: 'galerie', nom: 'Galerie de toit' },
  { code: 'chargeur', nom: 'Chargeur de téléphone' },
]

export const wilayas: Option[] = [
  'Adrar', 'Chlef', 'Laghouat', 'Oum El Bouaghi', 'Batna', 'Béjaïa', 'Biskra', 'Béchar', 'Blida', 'Bouira',
  'Tamanrasset', 'Tébessa', 'Tlemcen', 'Tiaret', 'Tizi Ouzou', 'Alger', 'Djelfa', 'Jijel', 'Sétif', 'Saïda',
  'Skikda', 'Sidi Bel Abbès', 'Annaba', 'Guelma', 'Constantine', 'Médéa', 'Mostaganem', "M'Sila", 'Mascara', 'Ouargla',
  'Oran', 'El Bayadh', 'Illizi', 'Bordj Bou Arréridj', 'Boumerdès', 'El Tarf', 'Tindouf', 'Tissemsilt', 'El Oued', 'Khenchela',
  'Souk Ahras', 'Tipaza', 'Mila', 'Aïn Defla', 'Naâma', 'Aïn Témouchent', 'Ghardaïa', 'Relizane', 'Timimoun', 'Bordj Badji Mokhtar',
  'Ouled Djellal', 'Béni Abbès', 'In Salah', 'In Guezzam', 'Touggourt', 'Djanet', "El M'Ghair", 'El Meniaa',
].map((nom, i) => ({ code: String(i + 1).padStart(2, '0'), nom }))
