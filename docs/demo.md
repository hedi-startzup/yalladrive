# Démo YallaDrive : préparation et répétition (US19 · YAL-29)

Le scénario vient du dossier du projet (section « La démo »). Il se joue **une fois en entier sur le lien en ligne** avant la présentation, et cette répétition est **filmée** : la vidéo sert de plan B.

Lien de démo : https://yalladrive-hackathon.vercel.app (mis à jour à chaque fusion sur `main`).

## 1. Préparer la base (Dahmane, tableau de bord Supabase)

Dans le SQL Editor, chaque fichier collé en entier, puis Run, **dans cet ordre** :

1. `supabase/schema.sql` (relu par Dev C).
2. `supabase/referentiels.sql`.
3. `supabase/donnees_de_test.sql`, après avoir remplacé `A_REMPLACER` par le mot de passe des comptes de démo. Ce mot de passe se transmet de vive voix ; il ne s'écrit ni dans le dépôt, ni dans Jira, ni dans un message.

Le dernier fichier affiche un bilan : 36 comptes, 15 loueurs et 19 clients vérifiés, 30 voitures en ligne, 12 réservations, 36 notes. Il se relance sans risque la veille et le matin de la démo pour repartir d'un état propre (seuls les comptes `@demo.yalladrive.test` sont recréés).

Réglages Supabase à vérifier :

- Authentication > Providers > Email : « Confirm email » désactivé pour la démo (les e-mails `@demo.yalladrive.test` ne reçoivent rien).
- La section 9 du schéma (temps réel sur `reservations`) a bien été exécutée.

## 2. Comptes du scénario

| Compte | E-mail | Rôle et état de départ |
|---|---|---|
| Lina | `lina@demo.yalladrive.test` | cliente de la diaspora (+33), dossier **en attente**, aucune note (« Nouveau ») |
| Sofia | `sofia@demo.yalladrive.test` | admin |
| Karim | `karim@demo.yalladrive.test` | loueur vérifié : Clio 4 500 DA/jour à Hydra (Alger), assurance partenaire, remise à l'aéroport, siège bébé 300 DA/jour |
| Nadir | `nadir@demo.yalladrive.test` | nouveau loueur vérifié, sans annonce |

Autres comptes pour s'entraîner : `sara@`, `yacine@`, `imane@`… (clients vérifiés), `amine@`, `sahel@`, `wahran@`… (loueurs). Tous fictifs, même mot de passe.

À l'étape 1, Lina **crée son compte en direct** dans le scénario : utiliser une adresse neuve, par exemple `lina.demo@demo.yalladrive.test`, et garder le compte `lina@` déjà prêt si l'inscription en direct pose problème.

## 3. Le scénario, étape par étape

Deux téléphones (ou deux fenêtres à 375 px) : Lina d'un côté, Karim de l'autre. Sofia sur un ordinateur.

| # | Qui | Action | Résultat attendu | Stories |
|---|---|---|---|---|
| 1 | Lina | Crée son compte avec un numéro +33, envoie permis recto, verso et pièce d'identité | Compte créé, dossier « en attente » | US04, US05 |
| 2 | Sofia | Valide le dossier de Lina dans le back-office | Dossier de Lina « vérifié » | US06 |
| 3 | Lina | Tape « hyd », choisit Hydra (Alger) et ses dates, filtre « Bonnes affaires » | Voitures disponibles, chacune avec son badge de marché | US09, US08, US10 |
| 4 | Lina | Ouvre la Clio de Karim, 3 jours, remise à l'aéroport, siège bébé, paie l'acompte | Total **18 200 DA**, dont **4 325 DA** d'acompte ; paiement simulé | US11, US13, US14, US16 |
| 5 | Karim | Voit la demande arriver sans recharger, avec la note de Lina (« Nouveau »), l'accepte | Lina voit l'acceptation et le numéro de Karim, ouvre WhatsApp | US15, US17 |
| 6 | Karim | Démarre la location, puis la clôture ; chacun note l'autre | Les notes apparaissent sur les profils | US15, US18 |
| 7 | Nadir | Publie une annonce avec 5 photos et 3 documents ; voit le prix suggéré | L'annonce n'apparaît dans la recherche qu'après validation par Sofia | US07, US08, US06 |

## 4. Plans B

- **Temps réel pas prêt (US17)** : Karim recharge sa liste de demandes, et Lina appuie sur **« Actualiser »** dans « Mes réservations ».
- **Inscription en direct qui échoue** : utiliser le compte `lina@demo.yalladrive.test`, déjà prêt (dossier en attente).
- **Réseau ou lien en panne** : passer la vidéo de la répétition.
- **Données abîmées pendant les essais** : relancer `supabase/donnees_de_test.sql`.

## 5. Ce que vérifie US19 avant la répétition

- [x] Toutes les pages s'utilisent à 375 px de large sans défilement horizontal : accueil, inscription, connexion, recherche et résultats, fiche, demande de réservation, Mes réservations, Publier, Mes annonces (vérifié le 3 décembre avec des données simulées, noms et prix longs compris).
- [x] Chaque photo a un texte alternatif. Le test `src/accessibilite.test.ts` le vérifie à chaque pull request, ainsi que l'absence de `alert`, `confirm` et `prompt`.
- [x] Les comptes du scénario existent avec des données fictives (`supabase/donnees_de_test.sql`, US03).
- [x] Retour aux résultats depuis une fiche sans tout ressaisir (la dernière recherche est reprise).
- [ ] Le scénario est joué une fois en entier sur le lien en ligne (toute l'équipe).
- [ ] La répétition est filmée ; la vidéo est rangée là où l'équipe la retrouve le jour J.

## 6. Le jour J, dans l'ordre

1. Fusionner `preprod` sur `main` (pull request relue), vérifier que Vercel a bien déployé.
2. Relancer `supabase/donnees_de_test.sql` pour repartir d'un état propre.
3. Se connecter à l'avance sur chaque appareil (Lina, Karim, Sofia, Nadir), luminosité au maximum, notifications coupées.
4. Garder la vidéo de la répétition ouverte dans un onglet.
