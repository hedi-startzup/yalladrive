-- =============================================================================
-- YallaDrive · modèle de données, stockage et règles d'accès (US02 · YAL-12)
-- =============================================================================
-- Source : « Projet YallaDrive - dossier hackathon » (modèle de données, RG01 à RG16).
--
-- Comment l'exécuter : tableau de bord Supabase > SQL Editor > coller tout le fichier > Run.
-- À exécuter sur un projet vide. Le script est une seule transaction : en cas d'erreur,
-- rien n'est créé, on corrige et on relance.
--
-- Ce que contient ce fichier :
--   1. Extensions
--   2. Fonctions utilitaires (admin, téléphone RG02)
--   3. Les 19 tables, avec leurs contraintes
--   4. Déclencheurs (création du profil, documents renvoyés, position floutée, réservation)
--   5. Vues (loueurs_publics, notes_moyennes)
--   6. Fonctions métier changer_statut() et valider()
--   7. Sécurité au niveau des lignes (RLS) et droits par colonne
--   8. Stockage : photos-vehicules (public) et documents (privé, RG04)
--   9. Temps réel sur reservations (US17)
--
-- Ajouté par les stories suivantes, sections 10 et plus : recherche, fiche,
-- réservation, back-office, market() (RG08), quote() (RG10).
-- Données de référence et de test (US03) : dans des fichiers à part,
--     supabase/referentiels.sql et supabase/donnees_de_test.sql, exécutés après celui-ci.
--
-- Règles d'équipe rappelées par ce schéma :
--   - Un statut ne change jamais par UPDATE direct : changer_statut() pour une
--     réservation, valider() pour un dossier ou une annonce.
--   - Les droits sont accordés colonne par colonne : une colonne absente des
--     GRANT (statut, verif, est_admin, montants…) ne peut pas être écrite depuis
--     l'application.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Extensions
-- -----------------------------------------------------------------------------

-- btree_gist : interdit deux réservations acceptées qui se chevauchent (RG09).
create extension if not exists btree_gist with schema extensions;


-- -----------------------------------------------------------------------------
-- 2. Fonctions utilitaires
-- -----------------------------------------------------------------------------

-- RG02 : téléphone mobile algérien (+213 5/6/7 + 8 chiffres) ou français
-- (+33 6/7 + 8 chiffres), stocké au format international.
-- La saisie locale 05…, 06…, 07… est convertie en +213.
create or replace function public.normaliser_telephone(saisie text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text := regexp_replace(coalesce(saisie, ''), '[\s.\-()]', '', 'g');
begin
  if t like '00%' then
    t := '+' || substr(t, 3);
  end if;
  if t ~ '^0[567][0-9]{8}$' then
    t := '+213' || substr(t, 2);
  end if;
  if t ~ '^(213|33)[0-9]{9}$' then
    t := '+' || t;
  end if;
  -- Le numéro saisi n'apparaît jamais dans le message (pas de donnée personnelle).
  if t !~ '^\+213[567][0-9]{8}$' and t !~ '^\+33[67][0-9]{8}$' then
    raise exception 'Téléphone invalide : format attendu +213 suivi de 9 chiffres commençant par 5, 6 ou 7 (ou 05…, 06…, 07…), ou +33 suivi de 9 chiffres commençant par 6 ou 7.'
      using errcode = 'check_violation';
  end if;
  return t;
end;
$$;


-- -----------------------------------------------------------------------------
-- 3. Tables
-- -----------------------------------------------------------------------------

-- Référentiels (remplis par le script d'US03, en lecture pour tout le monde) --

create table public.wilayas (
  code    smallint primary key check (code between 1 and 58),
  nom_fr  text not null,
  nom_ar  text not null,
  lat     numeric(9, 6) not null,
  lng     numeric(9, 6) not null
);

create table public.lieux (
  id           bigint generated always as identity primary key,
  nom_fr       text not null,
  nom_ar       text not null,
  type         text not null check (type in ('ville', 'quartier', 'aeroport')),
  wilaya_code  smallint not null references public.wilayas (code),
  lat          numeric(9, 6) not null,
  lng          numeric(9, 6) not null
);
create index lieux_wilaya_idx on public.lieux (wilaya_code);

create table public.categories (
  code  text primary key,
  nom   text not null
);

create table public.modeles (
  id         bigint generated always as identity primary key,
  marque     text not null,
  modele     text not null,
  categorie  text references public.categories (code),
  unique (marque, modele)
);

create table public.equipements (
  code  text primary key,        -- siege_bebe, siege_enfant, gps, galerie, chargeur…
  nom   text not null
);

-- RG10 : commission, frais, prime_jour, aeroport. Jamais en dur dans le code.
create table public.parametres (
  cle          text primary key,
  valeur       numeric not null check (valeur >= 0),
  description  text
);

-- Comptes ---------------------------------------------------------------------

-- RG01 : un compte est client, loueur ou les deux ; admin donné à la main.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nom         text not null check (length(trim(nom)) between 1 and 100),
  est_client  boolean not null default false,
  est_loueur  boolean not null default false,
  est_admin   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- RG13 : le téléphone est isolé dans sa propre table pour que la base garantisse
-- qu'il n'est visible par l'autre partie qu'après acceptation.
create table public.contacts (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  telephone  text not null
    check (telephone ~ '^\+213[567][0-9]{8}$' or telephone ~ '^\+33[67][0-9]{8}$')
);

-- RG03 : dossier client = permis recto, permis verso, pièce d'identité.
create table public.clients (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  wilaya      smallint references public.wilayas (code),
  diaspora    boolean not null default false,
  verif       text not null default 'en_attente'
                check (verif in ('en_attente', 'verifie', 'refuse')),
  created_at  timestamptz not null default now()
);

-- RG03 : particulier = pièce d'identité ; agence = registre de commerce + RC + NIF.
-- rc et nif ne sont lisibles que par le loueur et l'admin : les autres passent
-- par la vue loueurs_publics.
create table public.loueurs (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  type             text not null check (type in ('part', 'pro')),
  nom_affiche      text not null check (length(trim(nom_affiche)) between 1 and 100),
  wilaya           smallint references public.wilayas (code),
  rc               text,
  nif              text,
  accepte_especes  boolean not null default false,
  verif            text not null default 'en_attente'
                     check (verif in ('en_attente', 'verifie', 'refuse')),
  created_at       timestamptz not null default now()
);

-- RG04 : documents du compte, dans l'espace de stockage privé « documents ».
-- Un seul document par type et par compte : un renvoi remplace le précédent.
create table public.documents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type        text not null check (type in ('permis_recto', 'permis_verso', 'identite', 'rc')),
  chemin      text not null,     -- chemin dans le stockage : {user_id}/…
  created_at  timestamptz not null default now(),
  unique (user_id, type)
);

-- Annonces --------------------------------------------------------------------

-- RG05 : en_verification -> en_ligne ou refusee, par l'admin seulement.
-- RG06 : immatriculation NNNNN TAA WW (format invalide = refus par la base).
-- RG07 : prix en dinars entiers, entre 1 000 et 50 000 DA par jour (proposition).
-- RG16 : lat / lng floutées à ± 500 m (déclencheur flouter_position).
create table public.vehicules (
  id               uuid primary key default gen_random_uuid(),
  loueur_id        uuid not null default auth.uid() references public.loueurs (user_id) on delete cascade,
  marque           text not null,
  modele           text not null,
  annee            smallint not null check (annee between 1980 and 2100),
  categorie        text not null references public.categories (code),
  carburant        text not null check (carburant in ('essence', 'diesel', 'gpl', 'hybride', 'electrique')),
  boite            text not null check (boite in ('manuelle', 'automatique')),
  places           smallint not null check (places between 2 and 9),
  wilaya           smallint not null references public.wilayas (code),
  ville            text not null,
  lat              numeric(9, 6) not null check (lat between -90 and 90),
  lng              numeric(9, 6) not null check (lng between -180 and 180),
  prix_jour        integer not null check (prix_jour between 1000 and 50000),
  caution          integer not null default 0 check (caution >= 0),
  assurance        text not null check (assurance in ('loueur', 'partenaire')),
  aeroport         boolean not null default false,
  message          text check (length(message) <= 1000),
  immatriculation  text not null
    check (immatriculation ~ '^[0-9]{5} [0-9]{3} (0[1-9]|[1-4][0-9]|5[0-8])$'),
  statut           text not null default 'en_verification'
                     check (statut in ('en_verification', 'en_ligne', 'refusee')),
  created_at       timestamptz not null default now()
);
create index vehicules_loueur_idx on public.vehicules (loueur_id);
create index vehicules_recherche_idx on public.vehicules (statut, wilaya, categorie);

-- RG05 : 5 photos obligatoires (av34, ar34, cote, int_av, int_ar ; compteur facultatif).
-- Espace public « photos-vehicules », chemin : {vehicule_id}/…
create table public.vehicule_photos (
  id           uuid primary key default gen_random_uuid(),
  vehicule_id  uuid not null references public.vehicules (id) on delete cascade,
  emplacement  text not null check (emplacement in ('av34', 'ar34', 'cote', 'int_av', 'int_ar', 'compteur')),
  chemin       text not null,
  unique (vehicule_id, emplacement)
);

-- RG05 : 3 documents obligatoires (carte grise, contrôle technique, photo de plaque).
-- Espace privé « documents », chemin : {loueur_id}/vehicules/{vehicule_id}/…
create table public.vehicule_documents (
  id           uuid primary key default gen_random_uuid(),
  vehicule_id  uuid not null references public.vehicules (id) on delete cascade,
  type         text not null check (type in ('cg', 'ct', 'plaque')),
  chemin       text not null,
  unique (vehicule_id, type)
);

create table public.vehicule_equipements (
  vehicule_id  uuid not null references public.vehicules (id) on delete cascade,
  code         text not null references public.equipements (code),
  prix_jour    integer not null default 0 check (prix_jour >= 0),   -- 0 = gratuit
  primary key (vehicule_id, code)
);

-- Réservations ----------------------------------------------------------------

-- RG12 : en_attente -> acceptee ou refusee -> en_cours -> terminee.
-- Les montants (RG10) seront calculés par quote() (US13), jamais repris de l'interface.
create table public.reservations (
  id             uuid primary key default gen_random_uuid(),
  vehicule_id    uuid not null references public.vehicules (id),
  client_id      uuid not null references public.clients (user_id),
  loueur_id      uuid not null references public.loueurs (user_id),
  depart         date not null,
  retour         date not null,
  remise         text not null default 'loueur' check (remise in ('loueur', 'aeroport')),
  equipements    text[] not null default '{}',     -- codes choisis parmi vehicule_equipements
  mode_paiement  text not null check (mode_paiement in ('carte', 'especes')),
  base           integer check (base >= 0),
  location       integer check (location >= 0),
  commission     integer check (commission >= 0),
  prime          integer check (prime >= 0),
  frais          integer check (frais >= 0),
  acompte        integer check (acompte >= 0),
  total          integer check (total >= 0),
  net            integer check (net >= 0),
  statut         text not null default 'en_attente'
                   check (statut in ('en_attente', 'acceptee', 'refusee', 'en_cours', 'terminee')),
  created_at     timestamptz not null default now(),
  -- RG09 : le retour est après le départ (au moins une nuit).
  check (retour > depart),
  -- RG09 : deux réservations acceptées ou en cours d'une même voiture ne se chevauchent pas.
  -- Le jour du retour peut être le jour de départ du client suivant.
  constraint reservations_sans_chevauchement exclude using gist (
    vehicule_id with =,
    daterange(depart, retour, '[)') with &&
  ) where (statut in ('acceptee', 'en_cours'))
);
create index reservations_client_idx on public.reservations (client_id);
create index reservations_loueur_idx on public.reservations (loueur_id);
create index reservations_vehicule_idx on public.reservations (vehicule_id);

-- RG11 : paiement de l'acompte simulé ; demande refusée = « rembourse ».
create table public.paiements (
  id              uuid primary key default gen_random_uuid(),
  reservation_id  uuid not null references public.reservations (id) on delete cascade,
  montant         integer not null check (montant >= 0),
  statut          text not null check (statut in ('reussi', 'rembourse')),
  reference       text not null,
  created_at      timestamptz not null default now()
);
create index paiements_reservation_idx on public.paiements (reservation_id);

-- RG14 : après une location terminee, le client note le loueur et la voiture,
-- le loueur note le client ; une seule note par réservation et par cible.
create table public.notes (
  id              uuid primary key default gen_random_uuid(),
  reservation_id  uuid not null references public.reservations (id) on delete cascade,
  auteur_id       uuid not null default auth.uid() references public.profiles (id),
  cible           text not null check (cible in ('loueur', 'vehicule', 'client')),
  note            smallint not null check (note between 1 and 5),
  commentaire     text check (length(commentaire) <= 300),
  created_at      timestamptz not null default now(),
  unique (reservation_id, cible)
);

-- Décisions de l'admin (US06), écrites seulement par valider().
create table public.journal_admin (
  id          bigint generated always as identity primary key,
  admin_id    uuid not null references public.profiles (id),
  objet       text not null check (objet in ('client', 'loueur', 'vehicule')),
  objet_id    uuid not null,
  decision    text not null check (decision in ('valide', 'refuse')),
  created_at  timestamptz not null default now()
);


-- -----------------------------------------------------------------------------
-- Fonctions d'aide pour les règles d'accès.
-- SECURITY DEFINER : elles lisent la base sans être bloquées par la RLS,
-- ce qui évite qu'une règle d'accès s'appelle elle-même en boucle.
-- -----------------------------------------------------------------------------

create or replace function public.est_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.est_admin from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

create or replace function public.loueur_verifie(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.loueurs l where l.user_id = uid and l.verif = 'verifie'
  );
$$;

create or replace function public.client_verifie(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.clients c where c.user_id = uid and c.verif = 'verifie'
  );
$$;


-- -----------------------------------------------------------------------------
-- 4. Déclencheurs
-- -----------------------------------------------------------------------------

-- Inscription (US04) : à la création d'un compte Supabase, crée le profil,
-- le contact et les fiches client / loueur à partir des données envoyées par
-- l'application dans options.data de signUp() :
--   nom, telephone, est_client, est_loueur,
--   et pour un loueur : type_loueur ('part' | 'pro'), accepte_especes.
-- Tout est fait dans la même transaction : si le téléphone est invalide (RG02),
-- le compte n'est pas créé.
-- Un compte créé à la main sans rôle (l'admin) n'a pas besoin de téléphone.
create or replace function public.creer_profil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  d           jsonb   := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  le_nom      text    := coalesce(nullif(trim(d ->> 'nom'), ''), split_part(new.email, '@', 1), 'Utilisateur');
  client      boolean := coalesce((d ->> 'est_client')::boolean, false);
  loueur      boolean := coalesce((d ->> 'est_loueur')::boolean, false);
begin
  insert into public.profiles (id, nom, est_client, est_loueur)
  values (new.id, le_nom, client, loueur);

  if client or loueur then
    insert into public.contacts (user_id, telephone)
    values (new.id, public.normaliser_telephone(d ->> 'telephone'));
  end if;

  if client then
    insert into public.clients (user_id) values (new.id);
  end if;

  if loueur then
    insert into public.loueurs (user_id, type, nom_affiche, accepte_especes)
    values (
      new.id,
      coalesce(d ->> 'type_loueur', 'part'),
      le_nom,
      coalesce((d ->> 'accepte_especes')::boolean, false)
    );
  end if;

  return new;
end;
$$;

create trigger creer_profil_apres_inscription
  after insert on auth.users
  for each row execute function public.creer_profil();

-- RG02 : le téléphone est toujours enregistré au format international.
create or replace function public.contacts_normaliser()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.telephone := public.normaliser_telephone(new.telephone);
  return new;
end;
$$;

create trigger contacts_normaliser
  before insert or update of telephone on public.contacts
  for each row execute function public.contacts_normaliser();

-- RG03 : un document renvoyé fait repasser le dossier concerné en_attente.
create or replace function public.document_renvoye()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.type in ('permis_recto', 'permis_verso', 'identite') then
    update public.clients set verif = 'en_attente'
    where user_id = new.user_id and verif <> 'en_attente';
  end if;
  if new.type in ('identite', 'rc') then
    update public.loueurs set verif = 'en_attente'
    where user_id = new.user_id and verif <> 'en_attente';
  end if;
  return new;
end;
$$;

create trigger document_renvoye
  after insert or update of chemin on public.documents
  for each row execute function public.document_renvoye();

-- RG16 : la position d'une annonce est floutée à ± 500 m environ.
-- On ne re-floute pas si la position n'a pas changé (sinon elle dériverait).
create or replace function public.flouter_position()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and new.lat is not distinct from old.lat
     and new.lng is not distinct from old.lng then
    return new;
  end if;
  -- 0,0045° de latitude ≈ 500 m ; en longitude, on corrige par cos(latitude).
  new.lat := round((new.lat + (random() * 2 - 1) * 0.0045)::numeric, 6);
  new.lng := round((new.lng + (random() * 2 - 1) * 0.0045 / greatest(cos(radians(new.lat)), 0.1))::numeric, 6);
  return new;
end;
$$;

create trigger vehicules_flouter_position
  before insert or update of lat, lng on public.vehicules
  for each row execute function public.flouter_position();

-- Création d'une réservation par le client : la base remplit et vérifie tout
-- ce que l'interface ne doit pas décider.
create or replace function public.preparer_reservation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vehicules%rowtype;
  l public.loueurs%rowtype;
  q record;
begin
  new.client_id := auth.uid();
  new.statut    := 'en_attente';

  -- RG12 : seul un client vérifié envoie une demande.
  if not public.client_verifie(new.client_id) then
    raise exception 'Votre dossier doit être vérifié avant de réserver.'
      using errcode = 'insufficient_privilege';
  end if;

  select * into v from public.vehicules where id = new.vehicule_id;
  if not found or v.statut <> 'en_ligne' or not public.loueur_verifie(v.loueur_id) then
    raise exception 'Cette voiture n''est pas disponible à la réservation.'
      using errcode = 'check_violation';
  end if;
  if v.loueur_id = new.client_id then
    raise exception 'Vous ne pouvez pas réserver votre propre voiture.'
      using errcode = 'check_violation';
  end if;
  new.loueur_id := v.loueur_id;

  -- RG09 : départ pas dans le passé, retour après le départ.
  if new.depart < current_date then
    raise exception 'La date de départ est déjà passée.' using errcode = 'check_violation';
  end if;
  if new.retour <= new.depart then
    raise exception 'Le retour doit être après le départ.' using errcode = 'check_violation';
  end if;

  -- RG09 : pas de chevauchement avec une réservation acceptée ou en cours.
  if exists (
    select 1 from public.reservations r
    where r.vehicule_id = new.vehicule_id
      and r.statut in ('acceptee', 'en_cours')
      and daterange(r.depart, r.retour, '[)') && daterange(new.depart, new.retour, '[)')
  ) then
    raise exception 'Cette voiture est déjà réservée sur ces dates.' using errcode = 'check_violation';
  end if;

  -- Remise à l'aéroport seulement si le loueur la propose.
  if new.remise = 'aeroport' and not v.aeroport then
    raise exception 'Ce loueur ne propose pas la remise à l''aéroport.' using errcode = 'check_violation';
  end if;

  -- Équipements : seulement ceux proposés pour cette voiture.
  if exists (
    select 1 from unnest(new.equipements) as e(code)
    where not exists (
      select 1 from public.vehicule_equipements ve
      where ve.vehicule_id = new.vehicule_id and ve.code = e.code
    )
  ) then
    raise exception 'Un équipement choisi n''est pas proposé pour cette voiture.' using errcode = 'check_violation';
  end if;

  -- RG11 : espèces seulement si le loueur les accepte.
  select * into l from public.loueurs where user_id = v.loueur_id;
  if new.mode_paiement = 'especes' and not l.accepte_especes then
    raise exception 'Ce loueur n''accepte pas les espèces.' using errcode = 'check_violation';
  end if;

  -- RG10 : montants recalculés ici par quote() (US13) ; ceux envoyés par
  -- l'interface sont écrasés. En espèces, rien n'est payé en ligne (RG11).
  select * into q from public.quote(new.vehicule_id, new.depart, new.retour, new.remise, new.equipements);
  new.base := q.base; new.location := q.location; new.commission := q.commission;
  new.prime := q.prime; new.frais := q.frais; new.total := q.total; new.net := q.net;
  new.acompte := case when new.mode_paiement = 'carte' then q.acompte else 0 end;

  return new;
end;
$$;

create trigger reservations_preparer
  before insert on public.reservations
  for each row execute function public.preparer_reservation();


-- -----------------------------------------------------------------------------
-- 5. Vues
-- -----------------------------------------------------------------------------

-- Ce que tout utilisateur connecté peut voir d'un loueur (sans rc ni nif).
-- La vue lit la table avec les droits de son propriétaire : elle ne montre
-- volontairement que des colonnes publiques.
create view public.loueurs_publics as
  select user_id, type, nom_affiche, wilaya, accepte_especes, verif
  from public.loueurs;

-- RG14 : moyenne arrondie au dixième et nombre d'avis, par loueur, par véhicule
-- et par client. Pas de ligne = aucun avis = « Nouveau ».
-- Ne montre que des moyennes, jamais les réservations elles-mêmes.
create view public.notes_moyennes as
  select n.cible, r.loueur_id as cible_id, round(avg(n.note), 1) as moyenne, count(*)::int as nombre
  from public.notes n join public.reservations r on r.id = n.reservation_id
  where n.cible = 'loueur'
  group by n.cible, r.loueur_id
  union all
  select n.cible, r.vehicule_id, round(avg(n.note), 1), count(*)::int
  from public.notes n join public.reservations r on r.id = n.reservation_id
  where n.cible = 'vehicule'
  group by n.cible, r.vehicule_id
  union all
  select n.cible, r.client_id, round(avg(n.note), 1), count(*)::int
  from public.notes n join public.reservations r on r.id = n.reservation_id
  where n.cible = 'client'
  group by n.cible, r.client_id;


-- -----------------------------------------------------------------------------
-- 6. Fonctions métier
-- -----------------------------------------------------------------------------

-- US16 (RG11) : une demande n'est envoyée au loueur qu'une fois l'acompte payé.
-- Vrai en espèces (rien à payer en ligne) ou si un paiement a été enregistré
-- (réussi, ou remboursé après un refus). SECURITY DEFINER : appelée par la règle
-- d'accès de reservations, elle lit paiements sans repasser par cette règle.
create or replace function public.acompte_regle(p_reservation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.reservations r
    where r.id = p_reservation_id
      and (r.mode_paiement = 'especes'
           or exists (select 1 from public.paiements p where p.reservation_id = r.id))
  );
$$;

-- RG12 : seul le loueur fait avancer sa réservation, et seulement par une
-- transition permise. Un refus rembourse l'acompte (simulation, RG11).
-- Une demande par carte dont l'acompte n'est pas payé n'existe pas pour lui (US16).
create or replace function public.changer_statut(reservation_id uuid, nouveau text)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reservations%rowtype;
begin
  select * into r from public.reservations where id = changer_statut.reservation_id for update;
  if not found or r.loueur_id is distinct from auth.uid() or not public.acompte_regle(r.id) then
    raise exception 'Réservation introuvable.' using errcode = 'insufficient_privilege';
  end if;

  if not (
       (r.statut = 'en_attente' and nouveau in ('acceptee', 'refusee'))
    or (r.statut = 'acceptee'   and nouveau = 'en_cours')
    or (r.statut = 'en_cours'   and nouveau = 'terminee')
  ) then
    raise exception 'Passage de « % » à « % » non autorisé.', r.statut, nouveau
      using errcode = 'check_violation';
  end if;

  -- La contrainte reservations_sans_chevauchement refuse d'accepter une
  -- demande dont les dates chevauchent une réservation déjà acceptée.
  update public.reservations set statut = changer_statut.nouveau where id = r.id
  returning * into r;

  if nouveau = 'refusee' then
    update public.paiements set statut = 'rembourse'
    where paiements.reservation_id = r.id and statut = 'reussi';
  end if;

  return r;
end;
$$;

-- RG03 (US05) : pièces qui manquent encore à un dossier, vide si complet.
--   client             : permis recto, permis verso, pièce d'identité ;
--   loueur particulier : pièce d'identité ;
--   agence             : registre de commerce (document) + numéros de RC et de NIF.
create or replace function public.pieces_manquantes(p_user uuid, p_role text)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  l        public.loueurs;
  requises text[];
  manque   text[] := '{}';
  piece    text;
begin
  if p_role = 'client' then
    requises := array['permis_recto', 'permis_verso', 'identite'];
  elsif p_role = 'loueur' then
    select * into l from public.loueurs where user_id = p_user;
    if not found then
      return manque;
    end if;
    requises := case l.type when 'pro' then array['rc'] else array['identite'] end;
  else
    return manque;
  end if;

  foreach piece in array requises loop
    if not exists (select 1 from public.documents d where d.user_id = p_user and d.type = piece) then
      manque := manque || piece;
    end if;
  end loop;

  if p_role = 'loueur' and l.type = 'pro' then
    if coalesce(trim(l.rc), '') = '' then
      manque := manque || 'numero_rc'::text;
    end if;
    if coalesce(trim(l.nif), '') = '' then
      manque := manque || 'numero_nif'::text;
    end if;
  end if;

  return manque;
end;
$$;

revoke execute on function public.pieces_manquantes(uuid, text) from public, anon, authenticated;

-- RG03, RG05 : l'admin valide ou refuse un dossier client, un dossier loueur ou
-- une annonce ; chaque décision est enregistrée dans journal_admin (US06).
create or replace function public.valider(objet text, id uuid, decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''admin.' using errcode = 'insufficient_privilege';
  end if;
  if valider.decision not in ('valide', 'refuse') then
    raise exception 'Décision inconnue : %.', valider.decision using errcode = 'check_violation';
  end if;

  -- RG03 (US05) : un dossier ne se valide qu'avec toutes ses pièces.
  if valider.decision = 'valide' and valider.objet in ('client', 'loueur')
     and cardinality(public.pieces_manquantes(valider.id, valider.objet)) > 0 then
    raise exception 'Dossier incomplet : toutes les pièces demandées sont obligatoires.'
      using errcode = 'check_violation';
  end if;

  if valider.objet = 'client' then
    update public.clients
    set verif = case valider.decision when 'valide' then 'verifie' else 'refuse' end
    where user_id = valider.id;
  elsif valider.objet = 'loueur' then
    update public.loueurs
    set verif = case valider.decision when 'valide' then 'verifie' else 'refuse' end
    where user_id = valider.id;
  elsif valider.objet = 'vehicule' then
    -- RG05 : une annonce ne passe en ligne qu'avec ses 5 photos et ses 3 documents.
    if valider.decision = 'valide' and (
         (select count(*) from public.vehicule_photos p
          where p.vehicule_id = valider.id and p.emplacement in ('av34', 'ar34', 'cote', 'int_av', 'int_ar')) < 5
      or (select count(*) from public.vehicule_documents d where d.vehicule_id = valider.id) < 3
    ) then
      raise exception 'Annonce incomplète : 5 photos et 3 documents sont obligatoires.'
        using errcode = 'check_violation';
    end if;
    update public.vehicules
    set statut = case valider.decision when 'valide' then 'en_ligne' else 'refusee' end
    where vehicules.id = valider.id;
  else
    raise exception 'Objet inconnu : %.', valider.objet using errcode = 'check_violation';
  end if;

  if not found then
    raise exception 'Élément introuvable.' using errcode = 'no_data_found';
  end if;

  insert into public.journal_admin (admin_id, objet, objet_id, decision)
  values (auth.uid(), valider.objet, valider.id, valider.decision);
end;
$$;


-- -----------------------------------------------------------------------------
-- 7. Sécurité au niveau des lignes (RLS) et droits par colonne
-- -----------------------------------------------------------------------------
-- Deux couches :
--   - GRANT : quelles colonnes un rôle peut lire ou écrire (anon = visiteur,
--     authenticated = utilisateur connecté). Ce qui n'est pas accordé est refusé.
--   - POLICY : quelles lignes il peut lire ou écrire.

alter table public.wilayas              enable row level security;
alter table public.lieux                enable row level security;
alter table public.categories           enable row level security;
alter table public.modeles              enable row level security;
alter table public.equipements          enable row level security;
alter table public.parametres           enable row level security;
alter table public.profiles             enable row level security;
alter table public.contacts             enable row level security;
alter table public.clients              enable row level security;
alter table public.loueurs              enable row level security;
alter table public.documents            enable row level security;
alter table public.vehicules            enable row level security;
alter table public.vehicule_photos      enable row level security;
alter table public.vehicule_documents   enable row level security;
alter table public.vehicule_equipements enable row level security;
alter table public.reservations         enable row level security;
alter table public.paiements            enable row level security;
alter table public.notes                enable row level security;
alter table public.journal_admin        enable row level security;

-- On part de zéro : Supabase accorde tout par défaut, on ne garde que l'utile.
revoke all on all tables in schema public from anon, authenticated;

-- Référentiels : lecture par tout le monde, écriture par personne (script US03).
grant select on public.wilayas, public.lieux, public.categories, public.modeles,
                public.equipements, public.parametres
  to anon, authenticated;

create policy "référentiel lisible par tous" on public.wilayas     for select using (true);
create policy "référentiel lisible par tous" on public.lieux       for select using (true);
create policy "référentiel lisible par tous" on public.categories  for select using (true);
create policy "référentiel lisible par tous" on public.modeles     for select using (true);
create policy "référentiel lisible par tous" on public.equipements for select using (true);
create policy "référentiel lisible par tous" on public.parametres  for select using (true);

-- parametres : modifiables par l'admin seulement.
grant update (valeur, description) on public.parametres to authenticated;
create policy "admin modifie les paramètres" on public.parametres
  for update to authenticated using (public.est_admin()) with check (public.est_admin());

-- profiles : lisibles par tout utilisateur connecté ; chacun modifie le sien,
-- sauf est_admin (aucun droit sur cette colonne). Création : déclencheur creer_profil.
grant select on public.profiles to authenticated;
grant update (nom, est_client, est_loueur) on public.profiles to authenticated;
create policy "profils lisibles par les connectés" on public.profiles
  for select to authenticated using (true);
create policy "chacun modifie son profil" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- contacts (RG13) : soi-même, l'admin, et l'autre partie d'une réservation
-- acceptee, en_cours ou terminee.
grant select on public.contacts to authenticated;
grant insert (user_id, telephone), update (telephone) on public.contacts to authenticated;
create policy "téléphone visible après acceptation" on public.contacts
  for select to authenticated using (
    user_id = auth.uid()
    or public.est_admin()
    or exists (
      select 1 from public.reservations r
      where r.statut in ('acceptee', 'en_cours', 'terminee')
        and (   (r.client_id = auth.uid() and r.loueur_id = contacts.user_id)
             or (r.loueur_id = auth.uid() and r.client_id = contacts.user_id))
    )
  );
create policy "chacun crée son contact" on public.contacts
  for insert to authenticated with check (user_id = auth.uid());
create policy "chacun modifie son contact" on public.contacts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- clients : soi-même, l'admin, et le loueur d'une demande qui le concerne.
-- verif n'est modifiable que par valider().
grant select on public.clients to authenticated;
grant insert (user_id, wilaya, diaspora), update (wilaya, diaspora) on public.clients to authenticated;
create policy "client lisible par lui, l'admin et ses loueurs" on public.clients
  for select to authenticated using (
    user_id = auth.uid()
    or public.est_admin()
    or exists (
      select 1 from public.reservations r
      where r.client_id = clients.user_id and r.loueur_id = auth.uid()
    )
  );
create policy "chacun crée sa fiche client" on public.clients
  for insert to authenticated with check (user_id = auth.uid());
create policy "chacun modifie sa fiche client" on public.clients
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- loueurs : la table complète (avec rc, nif) pour le loueur et l'admin ;
-- les autres connectés lisent la vue loueurs_publics.
grant select on public.loueurs to authenticated;
grant insert (user_id, type, nom_affiche, wilaya, rc, nif, accepte_especes),
      update (type, nom_affiche, wilaya, rc, nif, accepte_especes)
  on public.loueurs to authenticated;
grant select on public.loueurs_publics to authenticated;
create policy "loueur lisible par lui et l'admin" on public.loueurs
  for select to authenticated using (user_id = auth.uid() or public.est_admin());
create policy "chacun crée sa fiche loueur" on public.loueurs
  for insert to authenticated with check (user_id = auth.uid());
create policy "chacun modifie sa fiche loueur" on public.loueurs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- documents (RG04) : le propriétaire et l'admin seulement.
grant select, delete on public.documents to authenticated;
grant insert (user_id, type, chemin), update (user_id, type, chemin) on public.documents to authenticated;
create policy "documents lisibles par leur propriétaire et l'admin" on public.documents
  for select to authenticated using (user_id = auth.uid() or public.est_admin());
create policy "chacun envoie ses documents" on public.documents
  for insert to authenticated with check (user_id = auth.uid());
create policy "chacun remplace ses documents" on public.documents
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "chacun supprime ses documents" on public.documents
  for delete to authenticated using (user_id = auth.uid());

-- vehicules (RG05) : annonces en_ligne d'un loueur vérifié pour tous (visiteurs
-- compris) ; toutes ses annonces pour le loueur ; tout pour l'admin.
-- Le statut ne change que par valider().
grant select on public.vehicules to anon, authenticated;
grant insert (loueur_id, marque, modele, annee, categorie, carburant, boite, places, wilaya, ville,
              lat, lng, prix_jour, caution, assurance, aeroport, message, immatriculation),
      update (marque, modele, annee, categorie, carburant, boite, places, wilaya, ville,
              lat, lng, prix_jour, caution, assurance, aeroport, message, immatriculation)
  on public.vehicules to authenticated;
create policy "annonces en ligne visibles par tous" on public.vehicules
  for select using (
    (statut = 'en_ligne' and public.loueur_verifie(loueur_id))
    or loueur_id = auth.uid()
    or public.est_admin()
  );
create policy "le loueur publie ses annonces" on public.vehicules
  for insert to authenticated with check (loueur_id = auth.uid());
create policy "le loueur modifie ses annonces" on public.vehicules
  for update to authenticated using (loueur_id = auth.uid()) with check (loueur_id = auth.uid());

-- vehicule_photos et vehicule_equipements : visibles comme l'annonce,
-- écrits par le loueur de l'annonce.
grant select on public.vehicule_photos, public.vehicule_equipements to anon, authenticated;
grant delete on public.vehicule_photos, public.vehicule_equipements to authenticated;
grant insert (vehicule_id, emplacement, chemin), update (vehicule_id, emplacement, chemin)
  on public.vehicule_photos to authenticated;
grant insert (vehicule_id, code, prix_jour), update (vehicule_id, code, prix_jour)
  on public.vehicule_equipements to authenticated;

create policy "photos visibles comme l'annonce" on public.vehicule_photos
  for select using (exists (select 1 from public.vehicules v where v.id = vehicule_id));
create policy "le loueur gère ses photos" on public.vehicule_photos
  for all to authenticated
  using (exists (select 1 from public.vehicules v where v.id = vehicule_id and v.loueur_id = auth.uid()))
  with check (exists (select 1 from public.vehicules v where v.id = vehicule_id and v.loueur_id = auth.uid()));

create policy "équipements visibles comme l'annonce" on public.vehicule_equipements
  for select using (exists (select 1 from public.vehicules v where v.id = vehicule_id));
create policy "le loueur gère ses équipements" on public.vehicule_equipements
  for all to authenticated
  using (exists (select 1 from public.vehicules v where v.id = vehicule_id and v.loueur_id = auth.uid()))
  with check (exists (select 1 from public.vehicules v where v.id = vehicule_id and v.loueur_id = auth.uid()));

-- vehicule_documents (RG04) : le loueur et l'admin seulement.
grant select, delete on public.vehicule_documents to authenticated;
grant insert (vehicule_id, type, chemin), update (vehicule_id, type, chemin)
  on public.vehicule_documents to authenticated;
create policy "documents d'annonce lisibles par le loueur et l'admin" on public.vehicule_documents
  for select to authenticated using (
    public.est_admin()
    or exists (select 1 from public.vehicules v where v.id = vehicule_id and v.loueur_id = auth.uid())
  );
create policy "le loueur gère les documents de ses annonces" on public.vehicule_documents
  for all to authenticated
  using (exists (select 1 from public.vehicules v where v.id = vehicule_id and v.loueur_id = auth.uid()))
  with check (exists (select 1 from public.vehicules v where v.id = vehicule_id and v.loueur_id = auth.uid()));

-- reservations : lues par le client, le loueur et l'admin. Le client crée la
-- demande (le déclencheur preparer_reservation complète et vérifie) ; le statut
-- ne change que par changer_statut(). Aucun droit UPDATE ni DELETE.
-- US16 : le loueur ne voit une demande par carte qu'une fois l'acompte payé.
grant select on public.reservations to authenticated;
grant insert (vehicule_id, depart, retour, remise, equipements, mode_paiement)
  on public.reservations to authenticated;
drop policy if exists "réservation lisible par ses deux parties et l'admin" on public.reservations;
create policy "réservation lisible par ses deux parties et l'admin" on public.reservations
  for select to authenticated using (
    client_id = auth.uid()
    or (loueur_id = auth.uid() and public.acompte_regle(id))
    or public.est_admin()
  );
create policy "le client crée sa demande" on public.reservations
  for insert to authenticated with check (client_id = auth.uid());

-- paiements : lus comme la réservation ; écrits par fonction seulement (US16).
grant select on public.paiements to authenticated;
create policy "paiement lisible comme la réservation" on public.paiements
  for select to authenticated using (
    exists (select 1 from public.reservations r where r.id = reservation_id)
  );

-- notes (RG14) : lisibles par tout connecté ; l'auteur note une seule fois, sur
-- une réservation terminee qui le concerne, la cible qui lui revient.
grant select on public.notes to authenticated;
grant insert (reservation_id, cible, note, commentaire) on public.notes to authenticated;
grant select on public.notes_moyennes to anon, authenticated;
create policy "notes lisibles par les connectés" on public.notes
  for select to authenticated using (true);
create policy "on note l'autre partie après la location" on public.notes
  for insert to authenticated with check (
    auteur_id = auth.uid()
    and exists (
      select 1 from public.reservations r
      where r.id = reservation_id
        and r.statut = 'terminee'
        and (   (cible in ('loueur', 'vehicule') and r.client_id = auth.uid())
             or (cible = 'client' and r.loueur_id = auth.uid()))
    )
  );

-- journal_admin : lu par l'admin ; écrit par valider() seulement.
grant select on public.journal_admin to authenticated;
create policy "journal lisible par l'admin" on public.journal_admin
  for select to authenticated using (public.est_admin());

-- Fonctions : les visiteurs non connectés n'appellent pas les fonctions métier.
revoke execute on function public.changer_statut(uuid, text) from public, anon;
revoke execute on function public.valider(text, uuid, text) from public, anon;
grant execute on function public.changer_statut(uuid, text) to authenticated;
grant execute on function public.valider(text, uuid, text) to authenticated;
-- Les fonctions de déclencheur ne s'appellent pas directement.
revoke execute on function public.creer_profil() from public, anon, authenticated;
revoke execute on function public.contacts_normaliser() from public, anon, authenticated;
revoke execute on function public.document_renvoye() from public, anon, authenticated;
revoke execute on function public.flouter_position() from public, anon, authenticated;
revoke execute on function public.preparer_reservation() from public, anon, authenticated;


-- -----------------------------------------------------------------------------
-- 8. Stockage
-- -----------------------------------------------------------------------------
-- photos-vehicules : public. Chemin {vehicule_id}/{emplacement}.jpg
-- documents        : privé (RG04). Chemin {user_id}/{type}.jpg pour le compte,
--                    {loueur_id}/vehicules/{vehicule_id}/{type}.jpg pour une annonce.
-- Le premier dossier du chemin désigne toujours le propriétaire.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('photos-vehicules', 'photos-vehicules', true,  5242880,
     array['image/jpeg', 'image/png', 'image/webp']),
  ('documents',        'documents',        false, 5242880,
     array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "photos de voitures lisibles par tous" on storage.objects
  for select using (bucket_id = 'photos-vehicules');

create policy "le loueur envoie les photos de ses voitures" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'photos-vehicules'
    and exists (
      select 1 from public.vehicules v
      where v.id::text = (storage.foldername(name))[1] and v.loueur_id = auth.uid()
    )
  );

create policy "le loueur remplace les photos de ses voitures" on storage.objects
  for update to authenticated using (
    bucket_id = 'photos-vehicules'
    and exists (
      select 1 from public.vehicules v
      where v.id::text = (storage.foldername(name))[1] and v.loueur_id = auth.uid()
    )
  );

create policy "le loueur supprime les photos de ses voitures" on storage.objects
  for delete to authenticated using (
    bucket_id = 'photos-vehicules'
    and exists (
      select 1 from public.vehicules v
      where v.id::text = (storage.foldername(name))[1] and v.loueur_id = auth.uid()
    )
  );

create policy "documents lisibles par leur propriétaire et l'admin" on storage.objects
  for select to authenticated using (
    bucket_id = 'documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.est_admin())
  );

create policy "chacun envoie ses documents" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "chacun remplace ses documents" on storage.objects
  for update to authenticated using (
    bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "chacun supprime ses documents" on storage.objects
  for delete to authenticated using (
    bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text
  );


-- -----------------------------------------------------------------------------
-- 9. Temps réel (US17) : les changements de reservations sont diffusés.
-- Supabase Realtime applique la RLS : chacun ne reçoit que ses réservations.
-- -----------------------------------------------------------------------------

alter publication supabase_realtime add table public.reservations;


-- -----------------------------------------------------------------------------
-- 10. Recherche (US09, YAL-19)
-- Les visiteurs ne lisent ni les réservations ni les loueurs : la recherche passe
-- par des fonctions SECURITY DEFINER qui filtrent elles-mêmes (annonces en_ligne
-- d'un loueur vérifié, RG05) et ne renvoient que des colonnes publiques.
-- -----------------------------------------------------------------------------

-- RG15 : comparaison sans accents ni casse. Les apostrophes et tirets comptent
-- comme des espaces ; en arabe, les voyelles courtes et le tatouil sont ignorés
-- et les formes d'alif sont confondues.
create or replace function public.normaliser_lieu(texte text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(regexp_replace(
    regexp_replace(
      translate(lower(coalesce(texte, '')),
                'àâäáãåçéèêëíìîïñóòôöõúùûüýÿأإآ',
                'aaaaaaceeeeiiiinooooouuuuyyااا'),
      '[ً-ْٰـ]', '', 'g'),
    '[\s''’-]+', ' ', 'g'));
$$;

-- Annonces visibles dans la recherche pour un lieu : une wilaya (p_type
-- 'wilaya', p_id = code), une ville ou un quartier (même wilaya et même nom de
-- ville), ou un aéroport (même wilaya, remise à l'aéroport proposée).
-- Usage interne : elle renvoie toutes les colonnes, donc personne ne l'appelle.
create or replace function public.vehicules_du_lieu(p_type text, p_id bigint)
returns setof public.vehicules
language sql
stable
security definer
set search_path = ''
as $$
  select v.*
  from public.vehicules v
  where v.statut = 'en_ligne'
    and public.loueur_verifie(v.loueur_id)
    and case
      when p_type = 'wilaya' then v.wilaya = p_id
      else exists (
        select 1 from public.lieux l
        where l.id = p_id
          and l.type = p_type
          and v.wilaya = l.wilaya_code
          and (
            (l.type = 'aeroport' and v.aeroport)
            or (l.type <> 'aeroport'
                and public.normaliser_lieu(v.ville) in (public.normaliser_lieu(l.nom_fr),
                                                        public.normaliser_lieu(l.nom_ar)))
          )
      )
    end;
$$;

-- RG09 : disponible si aucune réservation acceptee ou en_cours ne chevauche les
-- dates. Le jour du retour peut être le jour de départ du client suivant.
-- Ne révèle qu'un oui ou un non, jamais la réservation.
create or replace function public.voiture_disponible(p_vehicule_id uuid, p_depart date, p_retour date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.reservations r
    where r.vehicule_id = p_vehicule_id
      and r.statut in ('acceptee', 'en_cours')
      and daterange(r.depart, r.retour, '[)') && daterange(p_depart, p_retour, '[)')
  );
$$;

-- RG15 : suggestions de lieux (wilayas, villes, quartiers, aéroports) avec le
-- nombre de voitures en ligne. D'abord la correspondance exacte (nom FR, nom AR
-- ou code wilaya), puis le début d'un mot, puis le contenu. « hyd » → Hydra.
create or replace function public.suggerer_lieux(saisie text)
returns table (
  type         text,
  id           bigint,
  nom_fr       text,
  nom_ar       text,
  wilaya_code  smallint,
  wilaya_nom   text,
  voitures     integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select public.normaliser_lieu(saisie) as t
  ),
  candidats as (
    select 'wilaya'::text as type, w.code::bigint as id, w.nom_fr, w.nom_ar,
           w.code as wilaya_code, w.nom_fr as wilaya_nom, w.code::text as code
    from public.wilayas w
    union all
    select l.type, l.id, l.nom_fr, l.nom_ar, l.wilaya_code, w.nom_fr, null::text
    from public.lieux l
    join public.wilayas w on w.code = l.wilaya_code
  ),
  classes as (
    select c.*,
      case
        when public.normaliser_lieu(c.nom_fr) = q.t
          or public.normaliser_lieu(c.nom_ar) = q.t
          or (c.code is not null and ltrim(q.t, '0') = c.code) then 0
        when strpos(' ' || public.normaliser_lieu(c.nom_fr), ' ' || q.t) > 0
          or strpos(' ' || public.normaliser_lieu(c.nom_ar), ' ' || q.t) > 0 then 1
        when strpos(public.normaliser_lieu(c.nom_fr), q.t) > 0
          or strpos(public.normaliser_lieu(c.nom_ar), q.t) > 0 then 2
      end as rang
    from candidats c, q
    where q.t <> ''
  )
  select c.type, c.id, c.nom_fr, c.nom_ar, c.wilaya_code, c.wilaya_nom,
         (select count(*)::int from public.vehicules_du_lieu(c.type, c.id)) as voitures
  from classes c
  where c.rang is not null
  order by c.rang, voitures desc, c.nom_fr
  limit 8;
$$;

-- US09 : voitures en ligne d'un lieu, disponibles sur les dates (RG09), avec ce
-- qu'affiche une carte de résultat. Les montants ne sont jamais calculés ici :
--   badge  : market() (US08, RG08), null sous 3 annonces comparables ;
--   total  : quote() (US13, RG10) pour ces dates, remise chez le loueur, sans
--            équipement : le prix de départ, frais et prime compris.
-- US10 : quatre colonnes en plus (categorie_nom, aeroport, especes, distance_km).
-- Postgres refuse de changer les colonnes d'une fonction : on la supprime d'abord.
drop function if exists public.rechercher_voitures(text, bigint, date, date);
create or replace function public.rechercher_voitures(p_type text, p_id bigint, p_depart date, p_retour date)
returns table (
  id           uuid,
  marque       text,
  modele       text,
  annee        smallint,
  categorie    text,
  boite        text,
  places       smallint,
  ville        text,
  wilaya       smallint,
  prix_jour    integer,
  photo        text,
  loueur_nom   text,
  loueur_type  text,
  note         numeric,
  avis         integer,
  jours        integer,
  badge        text,
  total        integer,
  categorie_nom text,
  aeroport     boolean,
  especes      boolean,
  distance_km  numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- RG09 : le départ n'est pas dans le passé, le retour est après le départ.
  if p_depart is null or p_retour is null or p_depart < current_date or p_retour <= p_depart then
    raise exception 'Dates invalides : le départ ne peut pas être passé et le retour doit suivre le départ.'
      using errcode = 'check_violation';
  end if;

  return query
  select v.id, v.marque, v.modele, v.annee, v.categorie, v.boite, v.places, v.ville, v.wilaya,
         v.prix_jour,
         (select p.chemin from public.vehicule_photos p
           where p.vehicule_id = v.id
           order by (p.emplacement = 'av34') desc, p.emplacement
           limit 1),
         l.nom_affiche, l.type,
         n.moyenne, coalesce(n.nombre, 0),
         p_retour - p_depart,
         (select m.badge from public.market(v.categorie, v.prix_jour, v.id) m),
         (select q.total from public.quote(v.id, p_depart, p_retour) q),
         c.nom, v.aeroport, l.accepte_especes,
         round(public.distance_km(d.lat, d.lng, v.lat, v.lng), 1) -- distance_km() : section 16
  from public.vehicules_du_lieu(p_type, p_id) v
  join public.loueurs l on l.user_id = v.loueur_id
  join public.categories c on c.code = v.categorie
  -- Point de départ de la distance : le centre du lieu cherché.
  left join (
    select w.lat, w.lng from public.wilayas w where p_type = 'wilaya' and w.code = p_id
    union all
    select x.lat, x.lng from public.lieux x where p_type <> 'wilaya' and x.id = p_id
  ) d on true
  left join public.notes_moyennes n on n.cible = 'loueur' and n.cible_id = v.loueur_id
  where public.voiture_disponible(v.id, p_depart, p_retour)
  order by v.prix_jour, v.id;
end;
$$;

revoke execute on function public.vehicules_du_lieu(text, bigint) from public, anon, authenticated;
grant execute on function public.normaliser_lieu(text) to anon, authenticated;
grant execute on function public.voiture_disponible(uuid, date, date) to anon, authenticated;
grant execute on function public.suggerer_lieux(text) to anon, authenticated;
grant execute on function public.rechercher_voitures(text, bigint, date, date) to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 11. Fiche d'une voiture (US11, YAL-21)
-- Même règle que la recherche : SECURITY DEFINER, seulement une annonce en_ligne
-- d'un loueur vérifié (RG05), seulement des colonnes publiques. Ni téléphone
-- (RG13), ni immatriculation, ni documents, ni identifiant du loueur.
-- Renvoie null si la voiture n'est pas (ou plus) visible.
-- -----------------------------------------------------------------------------
create or replace function public.fiche_voiture(p_id uuid, p_depart date default null, p_retour date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.vehicules%rowtype;
  l public.loueurs%rowtype;
  m record;
  avec_dates boolean := p_depart is not null and p_retour is not null;
begin
  -- RG09, comme rechercher_voitures() : dates facultatives, mais cohérentes.
  if (p_depart is null) <> (p_retour is null)
     or (avec_dates and (p_depart < current_date or p_retour <= p_depart)) then
    raise exception 'Dates invalides : le départ ne peut pas être passé et le retour doit suivre le départ.'
      using errcode = 'check_violation';
  end if;

  select * into v from public.vehicules where id = p_id and statut = 'en_ligne';
  if not found or not public.loueur_verifie(v.loueur_id) then
    return null;
  end if;
  select * into l from public.loueurs where user_id = v.loueur_id;
  select * into m from public.market(v.categorie, v.prix_jour, v.id);

  return jsonb_build_object(
    'id', v.id, 'marque', v.marque, 'modele', v.modele, 'annee', v.annee,
    'categorie', v.categorie,
    'categorie_nom', (select c.nom from public.categories c where c.code = v.categorie),
    'carburant', v.carburant, 'boite', v.boite, 'places', v.places,
    'ville', v.ville, 'wilaya', v.wilaya,
    'wilaya_nom', (select w.nom_fr from public.wilayas w where w.code = v.wilaya),
    'prix_jour', v.prix_jour, 'caution', v.caution, 'assurance', v.assurance,
    'aeroport', v.aeroport, 'message', v.message,
    -- RG05 : dans l'ordre 3/4 avant, 3/4 arrière, côté, intérieur avant, arrière, compteur.
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('emplacement', p.emplacement, 'chemin', p.chemin)
                       order by array_position(array['av34', 'ar34', 'cote', 'int_av', 'int_ar', 'compteur'], p.emplacement))
      from public.vehicule_photos p where p.vehicule_id = v.id), '[]'::jsonb),
    'equipements', coalesce((
      select jsonb_agg(jsonb_build_object('code', e.code, 'nom', e.nom, 'prix_jour', ve.prix_jour) order by e.nom)
      from public.vehicule_equipements ve join public.equipements e on e.code = ve.code
      where ve.vehicule_id = v.id), '[]'::jsonb),
    'loueur', jsonb_build_object(
      'nom', l.nom_affiche, 'type', l.type, 'accepte_especes', l.accepte_especes,
      'note', (select n.moyenne from public.notes_moyennes n where n.cible = 'loueur' and n.cible_id = l.user_id),
      'avis', coalesce((select n.nombre from public.notes_moyennes n where n.cible = 'loueur' and n.cible_id = l.user_id), 0)),
    -- RG14 : note de la voiture elle-même.
    'note', (select n.moyenne from public.notes_moyennes n where n.cible = 'vehicule' and n.cible_id = v.id),
    'avis', coalesce((select n.nombre from public.notes_moyennes n where n.cible = 'vehicule' and n.cible_id = v.id), 0),
    -- RG08 : badge et médiane de la catégorie, par market() (null sous 3 comparables).
    'badge', m.badge, 'mediane', m.mediane,
    'jours', case when avec_dates then p_retour - p_depart end,
    'disponible', case when avec_dates then public.voiture_disponible(v.id, p_depart, p_retour) end,
    -- RG10 : total de quote() pour les dates (remise chez le loueur, sans
    -- équipement) ; jamais calculé par l'interface.
    'total', case when avec_dates then (select q.total from public.quote(v.id, p_depart, p_retour) q) end
  );
end;
$$;

grant execute on function public.fiche_voiture(uuid, date, date) to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 12. Demande de réservation (US14, YAL-24)
-- La demande elle-même est un INSERT dans reservations : preparer_reservation()
-- vérifie le dossier (RG12), la voiture, les dates (RG09), la remise, les
-- équipements et le mode de paiement (RG11), et remplit les montants (quote(),
-- US13). Les montants du récapitulatif viennent aussi de quote() :
--   quote(p_vehicule_id uuid, p_depart date, p_retour date,
--         p_remise text, p_equipements text[])
--   → base, equipements, aeroport, location, commission, prime, frais,
--     total, acompte, net, jours (entiers, en DA)
-- Ici : la liste « Mes réservations » du client connecté.
-- paiement (US16) : null tant que l'acompte par carte n'est pas payé (et en
-- espèces), puis 'reussi', ou 'rembourse' après un refus ; net : le reste payé
-- au loueur à la remise des clés (quote(), RG10) ; accepte_especes : le loueur
-- accepte-t-il les espèces (RG11, pour proposer payer_en_especes()).
-- Le « drop » permet de relancer cette section : la liste des colonnes a changé.
-- -----------------------------------------------------------------------------
drop function if exists public.mes_reservations();
create or replace function public.mes_reservations()
returns table (
  id             uuid,
  vehicule_id    uuid,
  marque         text,
  modele         text,
  annee          smallint,
  photo          text,
  ville          text,
  wilaya_nom     text,
  loueur_nom     text,
  depart         date,
  retour         date,
  jours          integer,
  remise         text,
  equipements    text[],
  mode_paiement  text,
  statut         text,
  total          integer,
  acompte        integer,
  created_at     timestamptz,
  paiement       text,
  net            integer,
  accepte_especes boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, v.id, v.marque, v.modele, v.annee,
         (select p.chemin from public.vehicule_photos p
           where p.vehicule_id = v.id
           order by (p.emplacement = 'av34') desc, p.emplacement
           limit 1),
         v.ville, w.nom_fr, l.nom_affiche,
         r.depart, r.retour, r.retour - r.depart,
         r.remise, r.equipements, r.mode_paiement, r.statut, r.total, r.acompte, r.created_at,
         (select pa.statut from public.paiements pa
           where pa.reservation_id = r.id
           order by pa.created_at desc
           limit 1),
         r.net, l.accepte_especes
  from public.reservations r
  join public.vehicules v on v.id = r.vehicule_id
  join public.loueurs l on l.user_id = r.loueur_id
  left join public.wilayas w on w.code = v.wilaya
  where r.client_id = auth.uid()
  order by r.created_at desc, r.id;
$$;

revoke execute on function public.mes_reservations() from public, anon;
grant execute on function public.mes_reservations() to authenticated;


-- -----------------------------------------------------------------------------
-- 13. Back-office (US06, YAL-16)
-- L'admin lit les dossiers en attente et les annonces en vérification avec
-- leurs photos et documents (chemins ; les fichiers privés s'ouvrent par une
-- adresse signée que seul l'admin peut obtenir, RG04). Les décisions passent
-- par valider() (section 6), qui les inscrit dans journal_admin.
-- Pas de téléphone ici : l'admin n'en a pas besoin pour valider.
-- -----------------------------------------------------------------------------
create or replace function public.back_office()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''admin.' using errcode = 'insufficient_privilege';
  end if;

  return jsonb_build_object(
    -- RG03 : client = permis recto, permis verso, pièce d'identité.
    'clients', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.user_id, 'nom', p.nom, 'diaspora', c.diaspora,
        'wilaya_nom', (select w.nom_fr from public.wilayas w where w.code = c.wilaya),
        'depuis', c.created_at,
        'documents', coalesce((select jsonb_agg(jsonb_build_object('type', d.type, 'chemin', d.chemin) order by d.type)
                               from public.documents d where d.user_id = c.user_id), '[]'::jsonb)
      ) order by c.created_at, c.user_id)
      from public.clients c join public.profiles p on p.id = c.user_id
      where c.verif = 'en_attente'), '[]'::jsonb),
    -- RG03 : particulier = pièce d'identité ; agence = registre de commerce + RC + NIF.
    'loueurs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.user_id, 'nom', p.nom, 'nom_affiche', l.nom_affiche, 'type', l.type,
        'rc', l.rc, 'nif', l.nif,
        'wilaya_nom', (select w.nom_fr from public.wilayas w where w.code = l.wilaya),
        'depuis', l.created_at,
        'documents', coalesce((select jsonb_agg(jsonb_build_object('type', d.type, 'chemin', d.chemin) order by d.type)
                               from public.documents d where d.user_id = l.user_id), '[]'::jsonb)
      ) order by l.created_at, l.user_id)
      from public.loueurs l join public.profiles p on p.id = l.user_id
      where l.verif = 'en_attente'), '[]'::jsonb),
    -- RG05 : 5 photos, 3 documents (carte grise, contrôle technique, plaque), RG06 : plaque.
    'annonces', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'marque', v.marque, 'modele', v.modele, 'annee', v.annee,
        'categorie', v.categorie, 'ville', v.ville,
        'wilaya_nom', (select w.nom_fr from public.wilayas w where w.code = v.wilaya),
        'prix_jour', v.prix_jour, 'caution', v.caution, 'assurance', v.assurance,
        'immatriculation', v.immatriculation, 'message', v.message,
        'loueur_nom', l.nom_affiche, 'loueur_verif', l.verif,
        'depuis', v.created_at,
        'photos', coalesce((select jsonb_agg(jsonb_build_object('emplacement', ph.emplacement, 'chemin', ph.chemin)
                                             order by array_position(array['av34', 'ar34', 'cote', 'int_av', 'int_ar', 'compteur'], ph.emplacement))
                            from public.vehicule_photos ph where ph.vehicule_id = v.id), '[]'::jsonb),
        'documents', coalesce((select jsonb_agg(jsonb_build_object('type', d.type, 'chemin', d.chemin) order by d.type)
                               from public.vehicule_documents d where d.vehicule_id = v.id), '[]'::jsonb)
      ) order by v.created_at, v.id)
      from public.vehicules v join public.loueurs l on l.user_id = v.loueur_id
      where v.statut = 'en_verification'), '[]'::jsonb),
    -- Les 20 dernières décisions : qui, quoi, quand.
    'journal', coalesce((
      select jsonb_agg(x.ligne order by x.created_at desc, x.id desc)
      from (
        select j.id, j.created_at, jsonb_build_object(
          'id', j.id, 'admin_nom', a.nom, 'objet', j.objet, 'decision', j.decision, 'le', j.created_at,
          'cible', case j.objet
            when 'vehicule' then (select v.marque || ' ' || v.modele from public.vehicules v where v.id = j.objet_id)
            else (select p.nom from public.profiles p where p.id = j.objet_id) end
        ) as ligne
        from public.journal_admin j join public.profiles a on a.id = j.admin_id
        order by j.created_at desc, j.id desc
        limit 20
      ) x), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.back_office() from public, anon;
grant execute on function public.back_office() to authenticated;


-- -----------------------------------------------------------------------------
-- 14. Indicateur de marché (US08, YAL-18, RG08)
-- Seule source du badge et du prix suggéré : rechercher_voitures(), fiche_voiture()
-- et l'étape prix de la publication (US07) l'appellent ; l'interface ne calcule rien.
--   Comparables : annonces en_ligne d'un loueur vérifié (celles que voit la
--                 recherche, RG05), de la même catégorie, hors l'annonce elle-même.
--   Au moins 3 comparables, sinon médiane, Q1, Q3 et badge valent null.
--   Médiane, Q1 et Q3 arrondis à 100 DA ; le badge compare le prix à la médiane
--   arrondie, celle qu'affiche la fiche :
--     bonne_affaire si prix <= 0,90 × médiane ; au_dessus si prix >= 1,15 × médiane ;
--     sinon prix_marche. Sans prix (étape prix d'une nouvelle annonce) : pas de badge.
--   annonces : nombre de comparables, pour savoir pourquoi rien n'est renvoyé.
-- Ne renvoie que des agrégats de prix publics : appelable par tous.
-- -----------------------------------------------------------------------------
create or replace function public.market(p_categorie text, p_prix integer default null, p_vehicule_id uuid default null)
returns table (
  mediane   integer,
  q1        integer,
  q3        integer,
  badge     text,
  annonces  integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with comparables as (
    select v.prix_jour
    from public.vehicules v
    where v.categorie = p_categorie
      and v.statut = 'en_ligne'
      and v.id is distinct from p_vehicule_id
      and public.loueur_verifie(v.loueur_id)
  ),
  quartiles as (
    select count(*)::int as n,
           percentile_cont(array[0.25, 0.5, 0.75]) within group (order by c.prix_jour) as q
    from comparables c
  ),
  -- Arrondi en numeric : 0,5 s'arrondit vers le haut (pas d'arrondi bancaire).
  arrondis as (
    select qu.n,
           case when qu.n >= 3 then (round(qu.q[2]::numeric / 100) * 100)::int end as mediane,
           case when qu.n >= 3 then (round(qu.q[1]::numeric / 100) * 100)::int end as q1,
           case when qu.n >= 3 then (round(qu.q[3]::numeric / 100) * 100)::int end as q3
    from quartiles qu
  )
  select a.mediane, a.q1, a.q3,
         case
           when a.mediane is null or p_prix is null then null
           when p_prix <= 0.90 * a.mediane then 'bonne_affaire'
           when p_prix >= 1.15 * a.mediane then 'au_dessus'
           else 'prix_marche'
         end,
         a.n
  from arrondis a;
$$;

grant execute on function public.market(text, integer, uuid) to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 15. Calcul d'une réservation (US13, YAL-23, RG10)
-- Seule source de tout montant : le récapitulatif de la demande (US14), le total
-- des résultats et de la fiche, et preparer_reservation() qui enregistre les
-- montants de chaque réservation. Paramètres lus dans parametres, jamais en dur.
--   base         = prix_jour × jours
--   aeroport     = paramètre « aeroport » si remise à l'aéroport, sinon 0
--   equipements  = somme des prix_jour des équipements choisis × jours
--   location     = base + aeroport + equipements
--   commission   = base × « commission » %, arrondie au dinar
--   prime        = « prime_jour » × jours si assurance partenaire, sinon 0
--   frais        = « frais »
--   total        = location + frais + prime
--   acompte      = commission + frais + prime   (paiement par carte ; en espèces,
--                  preparer_reservation() enregistre un acompte de 0, RG11)
--   net          = location − commission        (le reste payé au loueur)
-- Exemple du dossier : Clio 4 500 DA, 3 jours, aéroport, siège bébé 300 DA/jour,
-- assurance partenaire → total 18 200 DA, acompte 4 325 DA, net 13 875 DA.
-- La date passée n'est pas contrôlée ici (preparer_reservation() le fait) : un
-- montant peut être recalculé pour une réservation déjà commencée.
-- -----------------------------------------------------------------------------
create or replace function public.quote(
  p_vehicule_id  uuid,
  p_depart       date,
  p_retour       date,
  p_remise       text default 'loueur',
  p_equipements  text[] default '{}'
)
returns table (
  jours        integer,
  base         integer,
  equipements  integer,
  aeroport     integer,
  location     integer,
  commission   integer,
  prime        integer,
  frais        integer,
  total        integer,
  acompte      integer,
  net          integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v public.vehicules%rowtype;
  n_jours integer;
  p_commission numeric;
  p_frais numeric;
  p_prime_jour numeric;
  p_aeroport numeric;
  m_base integer;
  m_equipements integer;
  m_aeroport integer;
  m_location integer;
  m_commission integer;
  m_prime integer;
  m_frais integer;
begin
  -- RG09 : au moins une nuit.
  if p_depart is null or p_retour is null or p_retour <= p_depart then
    raise exception 'Le retour doit être après le départ.' using errcode = 'check_violation';
  end if;
  n_jours := p_retour - p_depart;

  -- Seulement une annonce visible (RG05), comme la fiche et la recherche.
  select * into v from public.vehicules where id = p_vehicule_id;
  if not found or v.statut <> 'en_ligne' or not public.loueur_verifie(v.loueur_id) then
    raise exception 'Cette voiture n''est pas disponible à la réservation.' using errcode = 'check_violation';
  end if;

  if coalesce(p_remise, '') not in ('loueur', 'aeroport') then
    raise exception 'Mode de remise inconnu.' using errcode = 'check_violation';
  end if;
  if p_remise = 'aeroport' and not v.aeroport then
    raise exception 'Ce loueur ne propose pas la remise à l''aéroport.' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_equipements, '{}')) as e(code)
    where not exists (
      select 1 from public.vehicule_equipements ve
      where ve.vehicule_id = p_vehicule_id and ve.code = e.code
    )
  ) then
    raise exception 'Un équipement choisi n''est pas proposé pour cette voiture.' using errcode = 'check_violation';
  end if;

  select pa.valeur into p_commission from public.parametres pa where pa.cle = 'commission';
  select pa.valeur into p_frais      from public.parametres pa where pa.cle = 'frais';
  select pa.valeur into p_prime_jour from public.parametres pa where pa.cle = 'prime_jour';
  select pa.valeur into p_aeroport   from public.parametres pa where pa.cle = 'aeroport';
  if p_commission is null or p_frais is null or p_prime_jour is null or p_aeroport is null then
    raise exception 'Paramètres de prix manquants (commission, frais, prime_jour, aeroport).';
  end if;

  m_base := v.prix_jour * n_jours;
  m_aeroport := case when p_remise = 'aeroport' then round(p_aeroport)::int else 0 end;
  -- Un équipement choisi deux fois ne compte qu'une fois.
  select coalesce(sum(ve.prix_jour), 0)::int * n_jours into m_equipements
  from public.vehicule_equipements ve
  where ve.vehicule_id = p_vehicule_id
    and ve.code in (select distinct e from unnest(coalesce(p_equipements, '{}')) as e);
  m_location := m_base + m_aeroport + m_equipements;
  -- Arrondi en numeric : 0,5 s'arrondit vers le haut.
  m_commission := round(m_base * p_commission / 100)::int;
  m_prime := case when v.assurance = 'partenaire' then round(p_prime_jour * n_jours)::int else 0 end;
  m_frais := round(p_frais)::int;

  return query select
    n_jours,
    m_base,
    m_equipements,
    m_aeroport,
    m_location,
    m_commission,
    m_prime,
    m_frais,
    m_location + m_frais + m_prime,
    m_commission + m_frais + m_prime,
    m_location - m_commission;
end;
$$;

grant execute on function public.quote(uuid, date, date, text, text[]) to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 16. Autour de moi (US12, YAL-22, RG16)
-- Distance à vol d'oiseau (haversine, rayon terrestre 6 371 km) entre le client
-- et la position floutée de l'annonce (± 500 m, flouter_position()). Le client
-- donne sa position (avec son accord) ou choisit un lieu : centre_du_lieu()
-- renvoie alors le chef-lieu de la wilaya ou les coordonnées du lieu.
-- Même règle que la recherche : annonces en_ligne d'un loueur vérifié (RG05),
-- colonnes publiques seulement ; la position de la voiture n'est pas renvoyée.
-- -----------------------------------------------------------------------------
create or replace function public.distance_km(lat1 numeric, lng1 numeric, lat2 numeric, lng2 numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select (2 * 6371 * asin(least(1, sqrt(
    power(sin(radians((lat2 - lat1)::float8) / 2), 2)
    + cos(radians(lat1::float8)) * cos(radians(lat2::float8))
      * power(sin(radians((lng2 - lng1)::float8) / 2), 2)
  ))))::numeric;
$$;

create or replace function public.centre_du_lieu(p_type text, p_id bigint)
returns table (lat numeric, lng numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select w.lat, w.lng from public.wilayas w where p_type = 'wilaya' and w.code = p_id
  union all
  select l.lat, l.lng from public.lieux l where p_type <> 'wilaya' and l.type = p_type and l.id = p_id;
$$;

create or replace function public.voitures_autour(p_lat numeric, p_lng numeric, p_rayon_km numeric)
returns table (
  id           uuid,
  marque       text,
  modele       text,
  annee        smallint,
  categorie    text,
  boite        text,
  places       smallint,
  ville        text,
  wilaya       smallint,
  prix_jour    integer,
  photo        text,
  loueur_nom   text,
  loueur_type  text,
  note         numeric,
  avis         integer,
  badge        text,
  distance_km  numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- RG16 : rayon de 2 à 300 km.
  if p_rayon_km is null or p_rayon_km < 2 or p_rayon_km > 300 then
    raise exception 'Le rayon doit être compris entre 2 et 300 km.' using errcode = 'check_violation';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Position invalide.' using errcode = 'check_violation';
  end if;

  return query
  select v.id, v.marque, v.modele, v.annee, v.categorie, v.boite, v.places, v.ville, v.wilaya,
         v.prix_jour,
         (select p.chemin from public.vehicule_photos p
           where p.vehicule_id = v.id
           order by (p.emplacement = 'av34') desc, p.emplacement
           limit 1),
         l.nom_affiche, l.type,
         n.moyenne, coalesce(n.nombre, 0),
         (select m.badge from public.market(v.categorie, v.prix_jour, v.id) m),
         round(d.km, 1)
  from public.vehicules v
  cross join lateral (select public.distance_km(p_lat, p_lng, v.lat, v.lng) as km) d
  join public.loueurs l on l.user_id = v.loueur_id
  left join public.notes_moyennes n on n.cible = 'loueur' and n.cible_id = v.loueur_id
  where v.statut = 'en_ligne'
    and public.loueur_verifie(v.loueur_id)
    and d.km <= p_rayon_km
  order by d.km, v.id;
end;
$$;

grant execute on function public.distance_km(numeric, numeric, numeric, numeric) to anon, authenticated;
grant execute on function public.centre_du_lieu(text, bigint) to anon, authenticated;
grant execute on function public.voitures_autour(numeric, numeric, numeric) to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 17. Paiement simulé de l'acompte (US16, YAL-26, RG11)
-- Exercice de formation : aucun argent n'est débité, aucune donnée de carte
-- n'est demandée ni enregistrée. Le client d'une demande par carte en attente
-- « paie » son acompte : un paiement réussi est enregistré, du montant calculé
-- par quote() à l'enregistrement de la demande. À partir de là seulement, le
-- loueur voit la demande (acompte_regle(), section 6). Un refus du loueur passe
-- le paiement à « rembourse » (changer_statut(), section 6).
-- -----------------------------------------------------------------------------
create or replace function public.payer_acompte(p_reservation_id uuid)
returns public.paiements
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reservations%rowtype;
  p public.paiements%rowtype;
begin
  select * into r from public.reservations where id = p_reservation_id for update;
  if not found or r.client_id is distinct from auth.uid() then
    raise exception 'Réservation introuvable.' using errcode = 'insufficient_privilege';
  end if;
  if r.mode_paiement <> 'carte' then
    raise exception 'En espèces, tout est payé au loueur à la remise des clés : rien à payer en ligne.'
      using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.paiements pa where pa.reservation_id = r.id) then
    raise exception 'L''acompte de cette demande est déjà payé.' using errcode = 'check_violation';
  end if;
  if r.statut <> 'en_attente' then
    raise exception 'Cette demande n''attend plus de paiement.' using errcode = 'check_violation';
  end if;
  if r.acompte is null then
    raise exception 'Le montant de l''acompte n''est pas calculé.' using errcode = 'check_violation';
  end if;

  insert into public.paiements (reservation_id, montant, statut, reference)
  values (r.id, r.acompte, 'reussi',
          'SIM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
  returning * into p;
  return p;
end;
$$;

revoke execute on function public.payer_acompte(uuid) from public, anon;
grant execute on function public.payer_acompte(uuid) to authenticated;

-- RG11 : tant que l'acompte par carte n'est pas payé, le client peut choisir de
-- tout payer en espèces au loueur, à la remise des clés, si le loueur les
-- accepte. Plus d'acompte en ligne (acompte = 0, comme une demande faite en
-- espèces) : la demande part aussitôt chez le loueur (acompte_regle()). Les
-- autres montants restent ceux de quote() ; le statut ne change pas.
create or replace function public.payer_en_especes(p_reservation_id uuid)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reservations%rowtype;
begin
  select * into r from public.reservations where id = p_reservation_id for update;
  if not found or r.client_id is distinct from auth.uid() then
    raise exception 'Réservation introuvable.' using errcode = 'insufficient_privilege';
  end if;
  if r.mode_paiement = 'especes' then
    raise exception 'Cette demande est déjà en espèces : tout est payé au loueur à la remise des clés.'
      using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.paiements pa where pa.reservation_id = r.id) then
    raise exception 'L''acompte de cette demande est déjà payé.' using errcode = 'check_violation';
  end if;
  if r.statut <> 'en_attente' then
    raise exception 'Cette demande n''attend plus de paiement.' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.loueurs l where l.user_id = r.loueur_id and l.accepte_especes) then
    raise exception 'Ce loueur n''accepte pas les espèces.' using errcode = 'check_violation';
  end if;

  update public.reservations
     set mode_paiement = 'especes', acompte = 0
   where id = r.id
  returning * into r;
  return r;
end;
$$;

revoke execute on function public.payer_en_especes(uuid) from public, anon;
grant execute on function public.payer_en_especes(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 17. Dossier de vérification (US05, YAL-15, RG03, RG04)
-- -----------------------------------------------------------------------------
-- Les documents s'envoient dans l'espace privé « documents » (chemin
-- {user_id}/{type}.webp) puis dans la table documents : les règles d'accès des
-- sections 7 et 8 les réservent au propriétaire et à l'admin (RG04).
-- mon_dossier() donne à l'utilisateur connecté le statut de chacun de ses
-- dossiers : a_completer (pièces manquantes), en_attente, verifie ou refuse.

-- RG03 : une agence qui change son type, son RC ou son NIF repasse en attente.
create or replace function public.loueur_identite_modifiee()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.type is distinct from old.type
     or new.rc is distinct from old.rc
     or new.nif is distinct from old.nif then
    new.verif := 'en_attente';
  end if;
  return new;
end;
$$;

drop trigger if exists loueur_identite_modifiee on public.loueurs;
create trigger loueur_identite_modifiee
  before update of type, rc, nif on public.loueurs
  for each row execute function public.loueur_identite_modifiee();

create or replace function public.mon_dossier()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'client', (
      select jsonb_build_object(
        'verif', c.verif,
        'statut', case
          when c.verif = 'en_attente' and cardinality(public.pieces_manquantes(c.user_id, 'client')) > 0 then 'a_completer'
          else c.verif end,
        'manquantes', to_jsonb(public.pieces_manquantes(c.user_id, 'client')),
        'requises', '["permis_recto", "permis_verso", "identite"]'::jsonb
      )
      from public.clients c where c.user_id = auth.uid()),
    'loueur', (
      select jsonb_build_object(
        'type', l.type, 'rc', l.rc, 'nif', l.nif, 'verif', l.verif,
        'statut', case
          when l.verif = 'en_attente' and cardinality(public.pieces_manquantes(l.user_id, 'loueur')) > 0 then 'a_completer'
          else l.verif end,
        'manquantes', to_jsonb(public.pieces_manquantes(l.user_id, 'loueur')),
        'requises', case l.type when 'pro' then '["rc"]'::jsonb else '["identite"]'::jsonb end
      )
      from public.loueurs l where l.user_id = auth.uid()),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object('type', d.type, 'le', d.created_at) order by d.type)
      from public.documents d where d.user_id = auth.uid()), '[]'::jsonb)
  )
  where auth.uid() is not null;
$$;

revoke execute on function public.mon_dossier() from public, anon;
grant execute on function public.mon_dossier() to authenticated;

-- Un renvoi remplace le document (même chemin) : la date affichée est celle du dernier envoi.
create or replace function public.document_date_envoi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists document_date_envoi on public.documents;
create trigger document_date_envoi
  before update of chemin on public.documents
  for each row execute function public.document_date_envoi();


-- -----------------------------------------------------------------------------
-- 18. Demandes du loueur (US15, YAL-25, RG12, RG13)
-- Les statuts changent par changer_statut() (section 6). Ici : la liste « Mes
-- demandes » et le téléphone de l'autre partie.
-- -----------------------------------------------------------------------------
create or replace function public.mes_demandes()
returns table (
  id             uuid,
  marque         text,
  modele         text,
  annee          smallint,
  photo          text,
  client_nom     text,
  client_note    numeric,
  client_avis    integer,
  depart         date,
  retour         date,
  jours          integer,
  remise         text,
  mode_paiement  text,
  statut         text,
  net            integer,
  created_at     timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, v.marque, v.modele, v.annee,
         (select p.chemin from public.vehicule_photos p
           where p.vehicule_id = v.id
           order by (p.emplacement = 'av34') desc, p.emplacement
           limit 1),
         c.nom, n.moyenne, coalesce(n.nombre, 0),
         r.depart, r.retour, r.retour - r.depart,
         r.remise, r.mode_paiement, r.statut, r.net, r.created_at
  from public.reservations r
  join public.vehicules v on v.id = r.vehicule_id
  join public.profiles c on c.id = r.client_id
  left join public.notes_moyennes n on n.cible = 'client' and n.cible_id = r.client_id
  where r.loueur_id = auth.uid()
    and public.acompte_regle(r.id)  -- US16 : pas avant le paiement de l'acompte
  order by array_position(array['en_attente', 'en_cours', 'acceptee', 'terminee', 'refusee'], r.statut),
           r.depart, r.id;
$$;

-- RG13 : téléphone de l'autre partie, réservation par réservation, seulement
-- après acceptation. Pas de security definer : la règle d'accès de contacts
-- (section 7) s'applique en plus.
create or replace function public.contacts_reservations()
returns table (reservation_id uuid, telephone text)
language sql
stable
set search_path = ''
as $$
  select r.id, c.telephone
  from public.reservations r
  join public.contacts c
    on c.user_id = case when r.client_id = auth.uid() then r.loueur_id else r.client_id end
  where auth.uid() in (r.client_id, r.loueur_id)
    and r.statut in ('acceptee', 'en_cours', 'terminee');
$$;

revoke execute on function public.mes_demandes() from public, anon;
revoke execute on function public.contacts_reservations() from public, anon;
grant execute on function public.mes_demandes() to authenticated;
grant execute on function public.contacts_reservations() to authenticated;

-- -----------------------------------------------------------------------------
-- 19. Se noter après la location (US18, YAL-28, RG14)
-- Une fois la location terminee, le client note le loueur et la voiture, le
-- loueur note le client : une seule fois chacun (unique (reservation_id, cible)),
-- de 1 à 5 étoiles, commentaire facultatif de 300 caractères au plus.
-- Les moyennes (vue notes_moyennes, section 5) se mettent à jour d'elles-mêmes
-- sur la fiche, les résultats et « Mes demandes ».
-- -----------------------------------------------------------------------------

-- Ce que l'utilisateur connecté peut noter sur une réservation : une ligne par
-- cible qui lui revient, avec sa note si elle est déjà donnée. Aucune ligne si
-- la réservation n'est pas à lui.
create or replace function public.ma_notation(p_reservation_id uuid)
returns table (
  cible        text,
  nom          text,
  voiture      text,
  depart       date,
  retour       date,
  statut       text,
  note         smallint,
  commentaire  text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.cible, c.nom, v.marque || ' ' || v.modele, r.depart, r.retour, r.statut,
         n.note, n.commentaire
  from public.reservations r
  join public.vehicules v on v.id = r.vehicule_id
  join public.loueurs l on l.user_id = r.loueur_id
  join public.profiles pc on pc.id = r.client_id
  cross join lateral (values
    ('loueur',   l.nom_affiche,                 r.client_id, 1),
    ('vehicule', v.marque || ' ' || v.modele,   r.client_id, 2),
    ('client',   pc.nom,                        r.loueur_id, 3)
  ) as c (cible, nom, auteur, ordre)
  left join public.notes n on n.reservation_id = r.id and n.cible = c.cible
  where r.id = p_reservation_id
    and c.auteur = auth.uid()
  order by c.ordre;
$$;

-- Donne une note. Les messages d'erreur sont affichés tels quels à l'utilisateur.
create or replace function public.noter(
  p_reservation_id uuid,
  p_cible          text,
  p_note           integer,
  p_commentaire    text default null
)
returns public.notes
language plpgsql
security definer
set search_path = ''
as $$
declare
  r  public.reservations%rowtype;
  n  public.notes%rowtype;
  c  text := nullif(btrim(coalesce(p_commentaire, '')), '');
begin
  select * into r from public.reservations where id = p_reservation_id;
  if not found or auth.uid() is null or auth.uid() not in (r.client_id, r.loueur_id) then
    raise exception 'Réservation introuvable.' using errcode = 'insufficient_privilege';
  end if;
  if p_cible is null
     or not ((p_cible in ('loueur', 'vehicule') and r.client_id = auth.uid())
          or (p_cible = 'client' and r.loueur_id = auth.uid())) then
    raise exception 'Vous ne pouvez pas donner cette note.' using errcode = 'insufficient_privilege';
  end if;
  if r.statut <> 'terminee' then
    raise exception 'On note seulement après une location terminée.' using errcode = 'check_violation';
  end if;
  if p_note is null or p_note not between 1 and 5 then
    raise exception 'La note va de 1 à 5 étoiles.' using errcode = 'check_violation';
  end if;
  if length(c) > 300 then
    raise exception 'Le commentaire fait 300 caractères au plus.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.notes x where x.reservation_id = r.id and x.cible = p_cible) then
    raise exception 'Cette note est déjà donnée : on ne note qu''une fois.' using errcode = 'check_violation';
  end if;

  begin
    insert into public.notes (reservation_id, auteur_id, cible, note, commentaire)
    values (r.id, auth.uid(), p_cible, p_note, c)
    returning * into n;
  exception when unique_violation then
    raise exception 'Cette note est déjà donnée : on ne note qu''une fois.' using errcode = 'check_violation';
  end;
  return n;
end;
$$;

revoke execute on function public.ma_notation(uuid) from public, anon;
revoke execute on function public.noter(uuid, text, integer, text) from public, anon;
grant execute on function public.ma_notation(uuid) to authenticated;
grant execute on function public.noter(uuid, text, integer, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 20. Temps réel des paiements (US17, YAL-27)
-- En carte, le loueur ne voit une demande qu'une fois l'acompte payé (US16) :
-- rien ne change alors dans reservations, c'est la ligne de paiements qui
-- arrive. La RLS de paiements s'applique : chacun ne reçoit que les siens.
-- Se relance sans erreur.
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'paiements'
  ) then
    alter publication supabase_realtime add table public.paiements;
  end if;
end;
$$;

commit;
