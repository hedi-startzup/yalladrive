# Travailler sur YallaDrive

## Le cycle d'une story

1. Passer le ticket « En cours » dans Jira. Un développeur a au plus une story en cours.
2. Créer la branche depuis `main` à jour : `YAL-24-demander-reservation`.
3. Ouvrir une nouvelle conversation Claude Code (ou `/clear`) : une story = une conversation.
4. Passer en mode Plan, coller le texte du ticket avec ses critères d'acceptation, demander un plan. Le lire, le corriger, puis le valider.
5. Pour un calcul (RG08, RG10) : écrire le test d’abord avec l’exemple du dossier, le voir échouer, puis écrire le code.
6. Vérifier soi-même chaque critère d'acceptation dans le navigateur, à 375 px de large.
7. Lancer `npm run lint && npm run typecheck && npm run test && npm run build`.
8. Ouvrir la pull request avec le modèle, la lier au ticket, passer le ticket « En revue ». Un autre développeur la relit et l'approuve.
9. Quand l'intégration continue est verte et la relecture faite, l'équipe fusionne la pull request : chaque fusion sur `main` part en production. Vérifier ensuite le lien de démo, puis passer le ticket « Terminé ».

## Définition de « terminé »

- Les critères d'acceptation sont vérifiés un par un, sur le lien de démo, depuis un téléphone.
- La pull request est relue, approuvée et fusionnée ; l'intégration continue est verte.
- Si la base a changé : supabase/schema.sql est à jour et relu par Dev C, avec ses règles d’accès, et Dahmane l'a exécuté dans Supabase après la fusion.
- L'écran traite les états chargement, vide et erreur.

## Relecture : ce qu'on regarde

- La règle est-elle tenue par la base, et testée ?
- Un autre rôle peut-il lire ou écrire ce qu'il ne devrait pas ?
- Y a-t-il un secret, une donnée réelle, une valeur en dur, un `catch` vide, une fenêtre du navigateur ?
- Les montants viennent-ils de quote() et market(), jamais de l’interface ?
- L'auteur sait-il expliquer son code sans Claude ?

## Fusion et mise en production

- L'équipe fusionne elle-même sur `main`, avec « Create a merge commit » (les autres modes sont désactivés). Chaque fusion part en production.
- On passe toujours par une pull request relue : on ne code pas directement sur `main`.
- Si le lien de démo ne se met pas à jour après une fusion, prévenir Dahmane.
- Les branches de travail n'ont pas de lien de prévisualisation : on vérifie en local (`npm run dev`), puis sur le lien de démo après la fusion.

## Secrets

- `.env` n'est jamais commité. `.env.example` liste les noms, sans valeur.
- Aucune clé dans le code, un ticket, une capture d'écran ou une conversation avec Claude.
- Une clé exposée se signale tout de suite à Dahmane, qui la remplace.

## Blocage

Un blocage de plus de 20 minutes se signale tout de suite au chef de projet, Dahmane.
