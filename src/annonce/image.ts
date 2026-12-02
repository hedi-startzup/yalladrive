// Réduit une photo à 1 280 px au plus (plus grand côté) et la convertit en WebP avant l'envoi.
const COTE_MAX = 1280

export async function reduireImage(fichier: File): Promise<Blob> {
  const image = await createImageBitmap(fichier)
  try {
    const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height))
    const largeur = Math.round(image.width * echelle)
    const hauteur = Math.round(image.height * echelle)
    const canvas = document.createElement('canvas')
    canvas.width = largeur
    canvas.height = hauteur
    const contexte = canvas.getContext('2d')
    if (!contexte) throw new Error("Impossible de préparer l'image sur cet appareil.")
    contexte.drawImage(image, 0, 0, largeur, hauteur)
    return await new Promise<Blob>((resoudre, rejeter) => {
      canvas.toBlob(
        (blob) => (blob ? resoudre(blob) : rejeter(new Error("Impossible de convertir l'image."))),
        'image/webp',
        0.85,
      )
    })
  } finally {
    image.close()
  }
}
