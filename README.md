# YallaDrive

Place de marché de location de voitures en Algérie : des loueurs (particuliers et agences) publient leurs voitures, des clients (résidents, diaspora, touristes) les réservent. Projet 1 du hackathon : trois apprentis développeurs, trois jours, avec Claude Code. Données **fictives**.

## À lire d'abord

| Document | Où | Pour |
|---|---|---|
| Dossier du projet | `docs/Projet YallaDrive - dossier hackathon.pdf` | contexte, démo, périmètre, stories, règles RG01 à RG16, modèle de données, planning |
| Cahier des charges du fondateur | `docs/Cahier des charges du fondateur - YallaDrive.pdf` | la vision complète ; le dossier en retient ce qui tient en trois jours |
| Backlog | Jira, projet YAL, sprint « YallaDrive · Hackathon » | la story sur laquelle on travaille |
| Règles pour Claude Code | `CLAUDE.md` | ce que Claude applique à chaque conversation (à compléter par l'équipe, US01) |
| Règles de l'équipe | `CONTRIBUTING.md` | branches, pull requests, relecture, définition de « terminé » |

## Projet Supabase de l'équipe

https://umcvjhtszsxfuzbvmivy.supabase.co (adresse publique, déjà dans `.env.example`). Accès au tableau de bord : Dahmane, chef de projet, qui exécute `supabase/schema.sql` après chaque fusion qui le modifie.

## Remplir la base (US03)

Dans le SQL Editor de Supabase, dans cet ordre (chaque fichier se colle en entier, puis Run) :

1. `supabase/schema.sql` : tables, règles d'accès, fonctions.
2. `supabase/referentiels.sql` : 58 wilayas, villes, quartiers et aéroports, catégories, marques et modèles, équipements, paramètres de prix (RG10). Relançable.
3. `supabase/donnees_de_test.sql` : comptes de la démo (Sofia, Karim, Nadir, Lina), 15 loueurs, 19 clients vérifiés, 30 voitures en ligne avec photos d'illustration, 12 réservations terminées et notées. Avant Run, remplacer `A_REMPLACER` par le mot de passe des comptes de démo, sans l'enregistrer. Relançable : il recrée seulement les comptes `@demo.yalladrive.test`.

## Lien de démo

Préparation et répétition de la démo (comptes, scénario, plans B) : `docs/demo.md`.

https://yalladrive-hackathon.vercel.app : mis à jour à chaque fusion sur `main` (Vercel).

## Stack

React + Vite + TypeScript + Tailwind CSS · Supabase (Auth, Postgres + RLS, Storage, Realtime) · Vercel · GitHub Actions.

## Démarrer (US01)

Le squelette de l'application n'existe pas encore : il est créé par la story US01 (YAL-11).

```bash
npm install
cp .env.example .env    # l'adresse est déjà remplie ; ajouter la clé publique du projet
npm run dev             # http://localhost:5173
```

La clé secrète de Supabase ne sort **jamais** du tableau de bord de Supabase : ni dans `.env`, ni dans le code.

## Structure prévue

```
src/                  application React (parcours client, parcours loueur, back-office)
supabase/schema.sql   tables, règles d'accès, fonctions quote(), market(), changer_statut(), valider()
docs/                 dossier du projet, cahier des charges, backlog, décisions
```
