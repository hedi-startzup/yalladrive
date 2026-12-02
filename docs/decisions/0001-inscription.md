# 0001 · Créer le profil à l'inscription par un déclencheur

- Date : 2026-12-02
- Statut : proposée (à relire par Dev C, à intégrer dans `supabase/schema.sql` avec US02)

## Contexte
US04 (YAL-14) crée le compte avec `supabase.auth.signUp`. Il faut aussi remplir
`profiles`, `contacts`, `clients` et `loueurs` (modèle de données du dossier),
et la base doit refuser un téléphone hors RG02 : « la base fait autorité ».
Si l'interface faisait ces insertions après `signUp`, elles échoueraient quand la
confirmation par e-mail est activée (pas encore de session, donc RLS refuse), et
un compte pourrait exister sans profil.

## Décision
L'interface envoie les informations d'inscription dans les métadonnées du compte
(`options.data` de `signUp`) :

| clé | valeur |
|---|---|
| `nom` | texte |
| `telephone` | format international, déjà normalisé par l'interface |
| `est_client`, `est_loueur` | booléens, au moins un vrai (RG01) |
| `loueur_type` | `part` ou `pro` si loueur, sinon `null` |
| `accepte_especes` | booléen si loueur, sinon `null` |

Un déclencheur `after insert on auth.users` recopie ces valeurs dans les tables,
dans la même transaction que la création du compte. S'il lève une erreur, le
compte n'est pas créé. `est_admin` n'est jamais lu des métadonnées : il reste
donné à la main (RG01).

```sql
create or replace function public.creer_profil()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  m jsonb := new.raw_user_meta_data;
  tel text := m->>'telephone';
  client boolean := coalesce((m->>'est_client')::boolean, false);
  loueur boolean := coalesce((m->>'est_loueur')::boolean, false);
begin
  if coalesce(trim(m->>'nom'), '') = '' then
    raise exception 'nom obligatoire';
  end if;
  -- RG02 : mobile algérien +213[567] ou français +33[67], 9 chiffres après l'indicatif
  if tel is null or tel !~ '^(\+213[567][0-9]{8}|\+33[67][0-9]{8})$' then
    raise exception 'telephone hors RG02';
  end if;
  if not (client or loueur) then
    raise exception 'au moins un role (RG01)';
  end if;
  if loueur and coalesce(m->>'loueur_type', '') not in ('part', 'pro') then
    raise exception 'type de loueur obligatoire';
  end if;

  insert into public.profiles (id, nom, est_client, est_loueur, est_admin)
  values (new.id, trim(m->>'nom'), client, loueur, false);

  insert into public.contacts (user_id, telephone) values (new.id, tel);

  if client then
    insert into public.clients (user_id) values (new.id); -- verif par défaut : en_attente
  end if;

  if loueur then
    insert into public.loueurs (user_id, type, nom_affiche, accepte_especes)
    values (new.id, m->>'loueur_type', trim(m->>'nom'),
            coalesce((m->>'accepte_especes')::boolean, false));
  end if;

  return new;
end;
$$;

create trigger creer_profil_apres_inscription
  after insert on auth.users
  for each row execute function public.creer_profil();
```

Le même contrôle RG02 peut aussi devenir une contrainte `check` sur
`contacts.telephone`, pour qu'un changement de numéro plus tard reste contrôlé.

## Conséquences
- Un compte a toujours son profil ; un téléphone invalide bloque l'inscription
  même si quelqu'un contourne l'interface.
- Supabase renvoie alors l'erreur générique « Database error saving new user »
  (`unexpected_failure`) : l'interface l'affiche comme un téléphone invalide,
  le seul cas réaliste puisque les autres contrôles sont faits avant l'envoi.
- À confirmer avec Dev C : valeurs par défaut de `clients.verif` et
  `loueurs.verif` (`en_attente` ?), wilaya demandée plus tard (US05 ?),
  et colonne `diaspora` (déduite d'un numéro +33 ou demandée ?).
- Tant que ce déclencheur n'est pas en place, l'inscription crée le compte
  Supabase et garde les informations dans ses métadonnées, sans profil.
