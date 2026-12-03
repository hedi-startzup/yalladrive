# 0001 · Créer le profil à l'inscription par un déclencheur

- Date : 2026-12-02
- Statut : acceptée, mise en œuvre par Dev C dans `supabase/schema.sql` (US02, YAL-12) : fonction `creer_profil()`

## Contexte
US04 (YAL-14) crée le compte avec `supabase.auth.signUp`. Il faut aussi remplir
`profiles`, `contacts`, `clients` et `loueurs`, et la base doit refuser un
téléphone hors RG02 : « la base fait autorité ».
Si l'interface faisait ces insertions après `signUp`, elles échoueraient quand la
confirmation par e-mail est activée (pas encore de session, donc RLS refuse), et
un compte pourrait exister sans profil.

## Décision
L'interface envoie les informations d'inscription dans les métadonnées du compte
(`options.data` de `signUp`). Les clés sont celles que lit `creer_profil()` :

| clé | valeur |
|---|---|
| `nom` | texte |
| `telephone` | format international, déjà normalisé par l'interface |
| `est_client`, `est_loueur` | booléens, au moins un vrai (RG01, contrôlé par l'interface) |
| `type_loueur` | `part` ou `pro` si loueur, sinon `null` |
| `accepte_especes` | booléen si loueur, sinon `null` |

Le déclencheur `creer_profil_apres_inscription` (`after insert on auth.users`)
recopie ces valeurs dans la même transaction que la création du compte, et
renormalise le téléphone avec `normaliser_telephone()` (RG02). S'il lève une
erreur, le compte n'est pas créé. `est_admin` n'est jamais lu des métadonnées.

## Conséquences
- Un compte a toujours son profil ; un téléphone invalide bloque l'inscription
  même si quelqu'un contourne l'interface.
- Supabase renvoie alors l'erreur générique « Database error saving new user »
  (`unexpected_failure`) : l'interface l'affiche comme un téléphone invalide,
  le seul cas réaliste puisque les autres contrôles sont faits avant l'envoi.
- Toute nouvelle clé d'inscription doit être ajoutée des deux côtés :
  `src/lib/compte.ts` et `creer_profil()`. Le nom de clé `type_loueur` est fixé
  par le schéma ; une clé mal nommée serait ignorée sans erreur (un loueur
  agence deviendrait particulier).
- `clients.verif` et `loueurs.verif` valent `en_attente` par défaut ; wilaya et
  diaspora restent à leur valeur par défaut et se complètent plus tard.
