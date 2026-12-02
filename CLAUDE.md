# YallaDrive

## Le projet
Place de marché de location de voitures en Algérie : un client trouve une voiture, la réserve, paie l'acompte (simulé) et note le loueur ; un loueur publie son annonce et gère ses demandes ; l'admin valide les comptes et les annonces. Hackathon de trois jours, trois développeurs apprentis. Données fictives.
Les règles viennent de `docs/Projet YallaDrive - dossier hackathon.pdf` (RG01 à RG16, modèle de données). En cas de doute sur une règle, demander plutôt que deviner.

## Stack
- TypeScript strict, React avec Vite, Tailwind CSS. Couleurs, polices et nom dans `src/theme.css` ; libellés dans `src/textes.ts`.
- Tests : Vitest et Testing Library (`npm run test`).
- Supabase : Auth par e-mail, Postgres avec RLS, Storage (photos-vehicules public, documents privé), Realtime sur reservations.
- Déploiement : Vercel ; intégration continue : GitHub Actions.

## Commandes
- `npm run dev` : lancer l'application.
- `npm run lint && npm run typecheck && npm run test && npm run build` : avant chaque pull request.
- Le schéma de la base est dans `supabase/schema.sql` : toute modification passe par ce fichier et par une pull request relue par Dev C.

## Architecture : les règles qui ne se discutent pas
- La base fait autorité : droits, statuts et calculs vivent dans Postgres. L'interface affiche, elle ne décide pas.
- Tout montant vient de la fonction `quote()` (RG10) ; l'indicateur de marché, de `market()` (RG08). Ne jamais recalculer un montant dans l'interface.
- Une réservation ne change de statut que par `changer_statut()`, un dossier ou une annonce que par `valider()`. Jamais de mise à jour directe d'une colonne de statut.
- Les paramètres de prix (commission, frais, prime, aéroport) sont dans la table `parametres`. Jamais en dur.
- Le téléphone (table `contacts`) n'est visible par l'autre partie qu'après acceptation (RG13) : c'est la base qui le garantit.
- Les documents (permis, identité, carte grise…) sont dans l'espace privé `documents` : lisibles par leur propriétaire et l'admin seulement (RG04).
- Prix en dinars entiers.

## Sécurité
- Ne jamais lire, afficher ni modifier `.env`. Ne jamais écrire de clé dans le code, un ticket ou un message.
- Côté interface : seulement l'adresse Supabase et la clé publique. La clé secrète ne sort jamais du tableau de bord.
- Aucune donnée personnelle dans les journaux ni dans les messages d'erreur. Données de démo fictives uniquement.
- Aucun `alert`, `confirm` ni `prompt` : utiliser les fenêtres de l'application.

## Qualité
- Chaque écran gère quatre états : chargement, vide, erreur, données. Aucune erreur avalée (`catch` vide interdit).
- Chaque écran s'utilise à 375 px de large ; boutons de 44 px au moins ; libellés reliés aux champs.
- Pour tout calcul (RG08, RG10), écrire d'abord le test avec l'exemple du dossier (18 200 DA de total, 4 325 DA d'acompte), puis la fonction.

## Travail en équipe
- Une branche par story : `YAL-24-demander-reservation` (clé du ticket Jira). Ne jamais travailler sur `main`.
- Message de commit : `type: description (YAL-24)`, type parmi feat, fix, refactor, docs, test, chore, perf, ci.
- Une pull request = une story, relue par un autre développeur. Une fois la pull request approuvée et l'intégration continue verte, l'équipe la fusionne elle-même sur `main` (commit de fusion) : chaque fusion part en production. Dahmane, chef de projet, a la main sur le dépôt, le Jira et Supabase.

## Erreurs à ne pas refaire
- (une ligne par erreur corrigée, ajoutée dans la pull request qui la corrige)
