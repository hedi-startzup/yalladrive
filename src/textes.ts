// Tous les libellés de l'interface, en français. Rien en dur dans les composants.
export const textes = {
  "nom": "YallaDrive",
  "promesse": "Louez une voiture partout en Algérie, auprès de loueurs vérifiés, au juste prix.",
  "etapes": [
    "Choisissez le lieu et les dates",
    "Réservez et payez l’acompte",
    "Récupérez les clés"
  ],
  "action": "Trouver une voiture",
  "pied": "Projet de hackathon · données fictives",
  "chargement": "Chargement…",
  "erreurConfiguration": "L’application n’est pas reliée à la base. Prévenez l’équipe.",
  "compte": {
    "seConnecter": "Se connecter",
    "creerCompte": "Créer un compte",
    "seDeconnecter": "Se déconnecter",
    "titreConnexion": "Connexion",
    "titreInscription": "Créer un compte",
    "pasDeCompte": "Pas encore de compte ?",
    "dejaUnCompte": "Déjà un compte ?",
    "nom": "Nom et prénom",
    "email": "E-mail",
    "motDePasse": "Mot de passe",
    "aideMotDePasse": "6 caractères au moins.",
    "telephone": "Téléphone",
    "aideTelephone": "Mobile algérien (05…, 06…, 07… ou +213) ou français (+33 6… ou +33 7…).",
    "roles": "Je veux…",
    "roleClient": "Louer une voiture (client)",
    "roleLoueur": "Proposer ma voiture (loueur)",
    "typeLoueur": "Je loue en tant que…",
    "particulier": "Particulier",
    "agence": "Agence",
    "accepteEspeces": "J’accepte le paiement en espèces",
    "envoiEnCours": "Un instant…",
    "verifierEmail": "Compte créé. Ouvrez le lien reçu par e-mail pour l’activer, puis connectez-vous.",
    "bonjour": "Bonjour",
    "vosRoles": "Votre compte :",
    "client": "client",
    "loueur": "loueur"
  },
  "erreurs": {
    "nom": "Indiquez votre nom.",
    "email": "Indiquez une adresse e-mail valide.",
    "motDePasse": "Le mot de passe doit faire 6 caractères au moins.",
    "telephone": "Numéro invalide. Format attendu : mobile algérien 05, 06 ou 07 suivi de 8 chiffres (ou +213 suivi de 9 chiffres), ou mobile français +33 6 ou +33 7 suivi de 8 chiffres.",
    "roles": "Choisissez au moins un rôle : client, loueur ou les deux.",
    "typeLoueur": "Indiquez si vous êtes un particulier ou une agence.",
    "identifiants": "E-mail ou mot de passe incorrect.",
    "emailNonConfirme": "Activez d’abord votre compte avec le lien reçu par e-mail.",
    "dejaInscrit": "Un compte existe déjà avec cet e-mail. Connectez-vous.",
    "motDePasseFaible": "Ce mot de passe est trop faible. Choisissez-en un plus long.",
    "tropDeTentatives": "Trop de tentatives. Réessayez dans quelques minutes.",
    "reseau": "Connexion impossible. Vérifiez votre réseau et réessayez.",
    "inconnue": "Une erreur est survenue. Réessayez."
  },

  // US07 · Publier une annonce
  "publier": {
    "titre": "Publier ma voiture",
    "retourAccueil": "YallaDrive, retour à l’accueil",
    "etapeSur": "Étape {n} sur {total}",
    "etapes": ["La voiture", "Le lieu", "Prix et conditions", "Les photos", "Les documents"],
    "retour": "Retour",
    "suivant": "Suivant",
    "envoyer": "Envoyer l’annonce",
    "envoiEnCours": "Envoi en cours…",
    "choisir": "Choisir…",
    "champs": {
      "marque": "Marque",
      "modele": "Modèle",
      "annee": "Année",
      "carburant": "Carburant",
      "boite": "Boîte de vitesses",
      "places": "Nombre de places",
      "categorie": "Catégorie",
      "wilaya": "Wilaya",
      "ville": "Ville ou quartier",
      "prixJour": "Prix par jour (DA)",
      "caution": "Caution (DA)",
      "assurance": "Assurance",
      "aeroport": "Je peux remettre la voiture à l’aéroport",
      "equipements": "Équipements proposés",
      "prixEquipement": "Prix par jour (DA, 0 = gratuit)",
      "message": "Message aux clients (facultatif)",
      "immatriculation": "Immatriculation"
    },
    "aides": {
      "ville": "Ex. Hydra, Bab Ezzouar",
      "prixJour": "Entre 1 000 et 50 000 DA, en dinars entiers.",
      "prixSuggere": "Le prix suggéré s’affichera ici (US08).",
      "immatriculation": "Format NNNNN TAA WW, ex. 12345 116 16",
      "photos": "5 photos obligatoires, le compteur est facultatif. Prenez-les au téléphone ou choisissez-les dans la galerie.",
      "documents": "Ces documents restent privés : seuls vous et l’équipe YallaDrive les voyez."
    },
    "assurances": {
      "loueur": "Ma propre assurance",
      "partenaire": "Assurance partenaire YallaDrive"
    },
    "photos": {
      "av34": "3/4 avant",
      "ar34": "3/4 arrière",
      "cote": "Côté",
      "int_av": "Intérieur avant",
      "int_ar": "Sièges arrière",
      "compteur": "Compteur (facultatif)"
    },
    "documents": {
      "cg": "Carte grise",
      "ct": "Contrôle technique",
      "plaque": "Photo de la plaque"
    },
    "ajouterPhoto": "Ajouter",
    "remplacerPhoto": "Remplacer",
    "apercu": "Aperçu : {nom}",
    "preparationImage": "Préparation de l’image…",
    "erreurImage": "Cette image n’a pas pu être lue. Essayez une autre photo.",
    "champsAVerifier": "À compléter ou corriger : {liste}.",
    "piecesManquantes": "Il manque : {liste}.",
    "plaque": {
      "format": "Immatriculation invalide : attendu NNNNN TAA WW (5 chiffres, 3 chiffres, 2 chiffres).",
      "wilaya_inconnue": "Le code wilaya de la plaque doit être entre 01 et 58.",
      "annee": "Attention : l’année de la plaque ne correspond pas à l’année de la voiture.",
      "wilaya": "Attention : la wilaya de la plaque ne correspond pas à celle de l’annonce."
    },
    "nonConnecte": "Connectez-vous avec votre compte loueur pour envoyer l’annonce (la connexion arrive avec US04).",
    "baseAbsente": "L’annonce est complète, mais la base de données n’est pas encore prête (US02) : l’envoi marchera dès qu’elle sera en place.",
    "erreurEnvoi": "L’annonce n’a pas pu être envoyée. Rien n’a été enregistré : réessayez dans un instant.",
    "envoyee": "Annonce envoyée : elle est en vérification par l’équipe YallaDrive et n’apparaîtra dans la recherche qu’après validation.",
    "voirMesAnnonces": "Voir mes annonces"
  },

  // US07 · Mes annonces
  "mesAnnonces": {
    "titre": "Mes annonces",
    "nouvelle": "Nouvelle annonce",
    "chargement": "Chargement de vos annonces…",
    "vide": "Vous n’avez pas encore publié d’annonce.",
    "nonConnecte": "Connectez-vous avec votre compte loueur pour voir vos annonces (la connexion arrive avec US04).",
    "baseAbsente": "Vos annonces s’afficheront ici dès que la base de données (US02) sera en place.",
    "erreur": "Vos annonces n’ont pas pu être chargées.",
    "reessayer": "Réessayer",
    "parJour": "DA / jour",
    "statuts": {
      "en_verification": "En vérification",
      "en_ligne": "En ligne",
      "refusee": "Refusée"
    }
  },

  // US09 · Rechercher une voiture par lieu et par dates
  "recherche": {
    "titre": "Trouver une voiture",
    "lieu": "Où ?",
    "aideLieu": "Wilaya, ville, quartier ou aéroport. Ex. hyd pour Hydra.",
    "depart": "Départ",
    "retour": "Retour",
    "rechercher": "Rechercher",
    "suggestionsChargement": "Recherche des lieux…",
    "suggestionsVide": "Aucun lieu ne correspond.",
    "suggestionsErreur": "Les lieux n’ont pas pu être chargés. Réessayez.",
    "voitures": { "zero": "aucune voiture", "une": "1 voiture", "plusieurs": "{n} voitures" },
    "types": { "wilaya": "Wilaya", "ville": "Ville", "quartier": "Quartier", "aeroport": "Aéroport" },
    "chargement": "Recherche des voitures disponibles…",
    "resultats": { "une": "1 voiture disponible", "plusieurs": "{n} voitures disponibles" },
    "vide": "Aucune voiture disponible à {lieu} du {depart} au {retour}. Essayez d’autres dates ou un lieu voisin.",
    "erreur": "La recherche n’a pas abouti. Vérifiez votre connexion et réessayez.",
    "baseAbsente": "La recherche sera disponible dès que la base de données sera à jour.",
    "reessayer": "Réessayer",
    "parJour": "DA / jour",
    "totalPour": "Total pour {n} jours : {montant} DA",
    "totalPourUn": "Total pour 1 jour : {montant} DA",
    "nouveau": "Nouveau",
    "avis": { "un": "1 avis", "plusieurs": "{n} avis" },
    "particulier": "Particulier",
    "agence": "Agence",
    "photoAbsente": "Pas de photo",
    "badges": {
      "bonne_affaire": "Bonne affaire",
      "prix_marche": "Prix du marché",
      "au_dessus": "Au-dessus du marché"
    },
    "erreurs": {
      "lieu": "Choisissez un lieu dans la liste.",
      "dates": "Choisissez vos dates de départ et de retour.",
      "departPasse": "Le départ ne peut pas être dans le passé.",
      "retourAvantDepart": "Le retour doit être au moins un jour après le départ."
    }
  }
} as const
