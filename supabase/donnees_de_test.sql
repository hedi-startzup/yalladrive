-- =============================================================================
-- YallaDrive · données de test et comptes de la démo (US03 · YAL-13)
-- =============================================================================
-- Données FICTIVES uniquement : noms inventés, e-mails en @demo.yalladrive.test
-- (domaine réservé, aucun courrier ne part), numéros de téléphone factices.
--
-- Comment l'exécuter (une seule commande) : après schema.sql et referentiels.sql,
-- tableau de bord Supabase > SQL Editor > coller tout le fichier, remplacer
-- A_REMPLACER ci-dessous par le mot de passe des comptes de démo > Run.
-- Le mot de passe n'est jamais enregistré dans le dépôt : on le tape dans
-- l'éditeur au moment de lancer le script, et on ne l'enregistre pas.
--
-- Relançable : le script supprime d'abord tout ce qui appartient aux comptes
-- @demo.yalladrive.test, puis recrée l'ensemble. Les autres comptes ne sont pas touchés.
--
-- Ce que le script crée :
--   - les 4 comptes du scénario de démo :
--       Sofia : admin ;
--       Karim : loueur vérifié, Clio 4 500 DA/jour à Hydra (Alger), assurance
--               partenaire, remise à l'aéroport, siège bébé 300 DA/jour ;
--       Nadir : nouveau loueur vérifié, sans annonce (il publie pendant la démo) ;
--       Lina  : cliente de la diaspora (+33), dossier en attente, sans note
--               (« Nouveau ») : Sofia la valide pendant la démo ;
--   - 13 autres loueurs vérifiés et 19 clients vérifiés ;
--   - 30 voitures en ligne, avec 5 photos d'illustration chacune (RG05) ;
--   - 12 réservations terminées, notées dans les deux sens (RG14).
--
-- Les montants des réservations restent vides : ils seront calculés par quote()
-- (US13), jamais écrits à la main.
-- Les photos d'illustration sont servies par l'application (public/demo/…),
-- pas par le stockage : leur chemin commence par « / ».
-- =============================================================================

begin;

create temporary table demo_reglages on commit drop as
select 'A_REMPLACER'::text as mot_de_passe;

do $$
begin
  if (select mot_de_passe from demo_reglages) = 'A_REMPLACER'
     or length((select mot_de_passe from demo_reglages)) < 10 then
    raise exception 'Remplacez A_REMPLACER en haut du script par le mot de passe des comptes de démo (10 caractères au moins).';
  end if;
  if (select count(*) from public.wilayas) < 58 or not exists (select 1 from public.lieux) then
    raise exception 'Exécutez d''abord supabase/referentiels.sql.';
  end if;
end;
$$;

-- 1. On repart de zéro pour les comptes de démo ----------------------------------
create temporary table demo_anciens on commit drop as
select id from auth.users where email like '%@demo.yalladrive.test';

delete from public.reservations
where client_id in (select id from demo_anciens) or loueur_id in (select id from demo_anciens);
delete from public.journal_admin where admin_id in (select id from demo_anciens);
-- Le reste suit par « on delete cascade » : profil, contact, fiches client et
-- loueur, voitures, photos, équipements, documents.
delete from auth.users where id in (select id from demo_anciens);

-- 2. Comptes ------------------------------------------------------------------------
-- Identifiants fixes : d3000000-0000-4000-8000-0000000000NN.
create temporary table demo_comptes (
  n               int primary key,
  identifiant     text not null,     -- partie avant @demo.yalladrive.test
  nom             text not null,
  telephone       text,
  est_client      boolean not null,
  est_loueur      boolean not null,
  type_loueur     text,
  accepte_especes boolean,
  wilaya          smallint,
  diaspora        boolean not null default false,
  verif           text
) on commit drop;

insert into demo_comptes values
  -- Scénario de démo
  ( 1, 'sofia',  'Sofia',               null,           false, false, null,  null,  null, false, null),
  ( 2, 'karim',  'Karim',               '+213550000002', false, true, 'part', true,  16,  false, 'verifie'),
  ( 3, 'nadir',  'Nadir',               '+213550000003', false, true, 'part', false, 9,   false, 'verifie'),
  (17, 'lina',   'Lina',                '+33639980017',  true, false, null,  null,  null, true,  'en_attente'),
  -- Loueurs
  ( 4, 'amine',  'Amine',               '+213550000004', false, true, 'part', true,  16,  false, 'verifie'),
  ( 5, 'sahel',  'Location Sahel',      '+213550000005', false, true, 'pro',  true,  16,  false, 'verifie'),
  ( 6, 'yasmine','Yasmine',             '+213660000006', false, true, 'part', false, 16,  false, 'verifie'),
  ( 7, 'wahran', 'Wahran Location',     '+213550000007', false, true, 'pro',  true,  31,  false, 'verifie'),
  ( 8, 'sami',   'Sami',                '+213770000008', false, true, 'part', true,  31,  false, 'verifie'),
  ( 9, 'rhumel', 'Rhumel Auto',         '+213550000009', false, true, 'pro',  false, 25,  false, 'verifie'),
  (10, 'rania',  'Rania',               '+213660000010', false, true, 'part', true,  25,  false, 'verifie'),
  (11, 'seybouse','Seybouse Location',  '+213550000011', false, true, 'pro',  true,  23,  false, 'verifie'),
  (12, 'walid',  'Walid',               '+213770000012', false, true, 'part', true,  6,   false, 'verifie'),
  (13, 'farid',  'Farid',               '+213550000013', false, true, 'part', false, 19,  false, 'verifie'),
  (14, 'zianides','Zianides Location',  '+213550000014', false, true, 'pro',  true,  13,  false, 'verifie'),
  (15, 'meriem', 'Meriem',              '+213660000015', false, true, 'part', true,  9,   false, 'verifie'),
  (16, 'djurdjura','Djurdjura Location','+213550000016', false, true, 'pro',  false, 15,  false, 'verifie'),
  -- Clients vérifiés (dont quelques-uns de la diaspora)
  (18, 'sara',   'Sara',                '+213550000018', true, false, null,  null,  16,  false, 'verifie'),
  (19, 'yacine', 'Yacine',              '+33639980019',  true, false, null,  null,  null, true,  'verifie'),
  (20, 'imane',  'Imane',               '+213660000020', true, false, null,  null,  16,  false, 'verifie'),
  (21, 'mehdi',  'Mehdi',               '+213770000021', true, false, null,  null,  16,  false, 'verifie'),
  (22, 'nour',   'Nour',                '+33639980022',  true, false, null,  null,  null, true,  'verifie'),
  (23, 'ryad',   'Ryad',                '+213550000023', true, false, null,  null,  31,  false, 'verifie'),
  (24, 'amel',   'Amel',                '+213660000024', true, false, null,  null,  31,  false, 'verifie'),
  (25, 'bilal',  'Bilal',               '+213770000025', true, false, null,  null,  25,  false, 'verifie'),
  (26, 'kenza',  'Kenza',               '+33639980026',  true, false, null,  null,  null, true,  'verifie'),
  (27, 'hichem', 'Hichem',              '+213550000027', true, false, null,  null,  23,  false, 'verifie'),
  (28, 'selma',  'Selma',               '+213660000028', true, false, null,  null,  6,   false, 'verifie'),
  (29, 'adel',   'Adel',                '+213770000029', true, false, null,  null,  19,  false, 'verifie'),
  (30, 'lydia',  'Lydia',               '+213550000030', true, false, null,  null,  13,  false, 'verifie'),
  (31, 'anis',   'Anis',                '+213660000031', true, false, null,  null,  9,   false, 'verifie'),
  (32, 'ines',   'Inès',                '+33639980032',  true, false, null,  null,  null, true,  'verifie'),
  (33, 'mourad', 'Mourad',              '+213770000033', true, false, null,  null,  15,  false, 'verifie'),
  (34, 'chahinez','Chahinez',           '+213550000034', true, false, null,  null,  16,  false, 'verifie'),
  (35, 'omar',   'Omar',                '+213660000035', true, false, null,  null,  31,  false, 'verifie'),
  (36, 'nesrine','Nesrine',             '+213770000036', true, false, null,  null,  25,  false, 'verifie');

create or replace function pg_temp.demo_id(n int) returns uuid language sql immutable as
$$ select ('d3000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- Le déclencheur creer_profil() (US04) crée profil, contact, fiche client et
-- fiche loueur à partir des métadonnées, comme pour une vraie inscription.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', pg_temp.demo_id(c.n), 'authenticated', 'authenticated',
  c.identifiant || '@demo.yalladrive.test',
  extensions.crypt((select mot_de_passe from demo_reglages), extensions.gen_salt('bf')),
  now(),
  '{"provider": "email", "providers": ["email"]}'::jsonb,
  jsonb_strip_nulls(jsonb_build_object(
    'nom', c.nom, 'telephone', c.telephone,
    'est_client', c.est_client, 'est_loueur', c.est_loueur,
    'type_loueur', c.type_loueur, 'accepte_especes', c.accepte_especes
  )),
  now(), now(), '', '', '', ''
from demo_comptes c;

-- Connexion par e-mail et mot de passe : une identité « email » par compte.
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  gen_random_uuid(), u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.id in (select pg_temp.demo_id(n) from demo_comptes);

-- Ce que l'application ne peut pas écrire elle-même (droits par colonne) :
-- admin, vérification des dossiers, wilaya et diaspora.
update public.profiles set est_admin = true where id = pg_temp.demo_id(1);

update public.clients c
set verif = d.verif, wilaya = d.wilaya, diaspora = d.diaspora
from demo_comptes d
where c.user_id = pg_temp.demo_id(d.n);

update public.loueurs l
set verif = d.verif, wilaya = d.wilaya
from demo_comptes d
where l.user_id = pg_temp.demo_id(d.n);

-- 3. Voitures en ligne ------------------------------------------------------------
-- La ville reprend le nom d'un lieu (referentiels.sql) : la wilaya et la
-- position viennent de ce lieu ; flouter_position() les floute (RG16).
create temporary table demo_voitures (
  n          int primary key,
  loueur     int not null,
  marque     text not null,
  modele     text not null,
  annee      smallint not null,
  carburant  text not null,
  boite      text not null,
  places     smallint not null,
  ville      text not null,
  prix_jour  int not null,
  caution    int not null,
  assurance  text not null,
  aeroport   boolean not null,
  message    text
) on commit drop;

insert into demo_voitures values
  ( 1,  2, 'Renault',    'Clio',     2021, 'essence',  'manuelle',    5, 'Hydra',          4500, 30000, 'partenaire', true,  'Voiture entretenue, non-fumeur. Remise possible à l''aéroport.'),
  ( 2,  2, 'Renault',    'Symbol',   2019, 'diesel',   'manuelle',    5, 'Bab Ezzouar',    3800, 25000, 'loueur',     false, null),
  ( 3,  4, 'Dacia',      'Sandero',  2020, 'essence',  'manuelle',    5, 'Kouba',          3200, 20000, 'loueur',     false, null),
  ( 4,  4, 'Volkswagen', 'Polo',     2022, 'essence',  'manuelle',    5, 'El Biar',        5200, 35000, 'partenaire', false, null),
  ( 5,  5, 'Dacia',      'Duster',   2022, 'diesel',   'manuelle',    5, 'Hydra',          6500, 40000, 'loueur',     true,  'Agence ouverte 7 j/7.'),
  ( 6,  5, 'Hyundai',    'Tucson',   2023, 'diesel',   'automatique', 5, 'Dely Ibrahim',   9500, 60000, 'loueur',     true,  'Agence ouverte 7 j/7.'),
  ( 7,  5, 'Hyundai',    'Accent',   2021, 'essence',  'manuelle',    5, 'Ben Aknoun',     4800, 30000, 'loueur',     true,  null),
  ( 8,  5, 'Renault',    'Kangoo',   2019, 'diesel',   'manuelle',    5, 'Cheraga',        5000, 30000, 'loueur',     false, null),
  ( 9,  6, 'Peugeot',    '208',      2022, 'essence',  'manuelle',    5, 'Hydra',          5500, 35000, 'partenaire', false, null),
  (10,  6, 'Hyundai',    'i10',      2020, 'essence',  'manuelle',    4, 'Alger-Centre',   2800, 15000, 'partenaire', false, 'Idéale pour la ville.'),
  (11,  7, 'Dacia',      'Logan',    2020, 'gpl',      'manuelle',    5, 'Oran',           3000, 20000, 'loueur',     true,  null),
  (12,  7, 'Toyota',     'Corolla',  2022, 'hybride',  'automatique', 5, 'Bir El Djir',    7000, 50000, 'loueur',     true,  null),
  (13,  7, 'Kia',        'Sportage', 2021, 'diesel',   'automatique', 5, 'Es Senia',       8500, 55000, 'loueur',     true,  null),
  (14,  8, 'Kia',        'Rio',      2019, 'essence',  'manuelle',    5, 'Oran',           3500, 20000, 'partenaire', false, null),
  (15,  8, 'Seat',       'Ibiza',    2021, 'essence',  'manuelle',    5, 'Oran',           4200, 25000, 'partenaire', false, null),
  (16,  9, 'Renault',    'Symbol',   2020, 'essence',  'manuelle',    5, 'Constantine',    3600, 20000, 'loueur',     true,  null),
  (17,  9, 'Chery',      'Tiggo 7',  2023, 'essence',  'automatique', 5, 'Ali Mendjeli',   8000, 50000, 'loueur',     true,  null),
  (18,  9, 'Fiat',       'Doblo',    2020, 'diesel',   'manuelle',    7, 'Constantine',    6000, 35000, 'loueur',     false, 'Sept places, pratique pour les familles.'),
  (19, 10, 'Kia',        'Picanto',  2021, 'essence',  'manuelle',    4, 'Constantine',    2600, 15000, 'partenaire', false, null),
  (20, 11, 'Volkswagen', 'Golf',     2021, 'diesel',   'automatique', 5, 'Annaba',         6800, 45000, 'loueur',     true,  null),
  (21, 11, 'Peugeot',    '2008',     2022, 'essence',  'automatique', 5, 'Annaba',         7500, 50000, 'loueur',     true,  null),
  (22, 12, 'Renault',    'Clio',     2020, 'essence',  'manuelle',    5, 'Béjaïa',         4000, 25000, 'partenaire', false, null),
  (23, 12, 'Chery',      'Tiggo 2',  2022, 'essence',  'manuelle',    5, 'Béjaïa',         4600, 30000, 'partenaire', false, null),
  (24, 13, 'Peugeot',    '301',      2019, 'diesel',   'manuelle',    5, 'Sétif',          3900, 25000, 'loueur',     false, null),
  (25, 13, 'Hyundai',    'Elantra',  2021, 'essence',  'automatique', 5, 'Sétif',          5600, 35000, 'loueur',     false, null),
  (26, 14, 'Toyota',     'Yaris',    2022, 'hybride',  'automatique', 5, 'Tlemcen',        4400, 30000, 'loueur',     true,  null),
  (27, 14, 'Toyota',     'Hilux',    2020, 'diesel',   'manuelle',    5, 'Tlemcen',        9000, 60000, 'loueur',     false, null),
  (28, 15, 'Seat',       'Leon',     2021, 'essence',  'manuelle',    5, 'Blida',          5300, 35000, 'partenaire', false, null),
  (29, 15, 'Fiat',       'Tipo',     2020, 'diesel',   'manuelle',    5, 'Boufarik',       3700, 20000, 'partenaire', false, null),
  (30, 16, 'Renault',    'Mégane',   2020, 'diesel',   'manuelle',    5, 'Tizi Ouzou',     4700, 30000, 'loueur',     false, null);

create or replace function pg_temp.demo_voiture(n int) returns uuid language sql immutable as
$$ select ('d3000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid $$;

-- Immatriculation RG06 : NNNNN, puis type (1) et année (2 chiffres), puis wilaya.
insert into public.vehicules (
  id, loueur_id, marque, modele, annee, categorie, carburant, boite, places, wilaya, ville,
  lat, lng, prix_jour, caution, assurance, aeroport, message, immatriculation, statut
)
select
  pg_temp.demo_voiture(v.n), pg_temp.demo_id(v.loueur), v.marque, v.modele, v.annee, m.categorie,
  v.carburant, v.boite, v.places, l.wilaya_code, v.ville, l.lat, l.lng, v.prix_jour, v.caution,
  v.assurance, v.aeroport, v.message,
  lpad((10000 + v.n * 2711)::text, 5, '0') || ' 1' || right(v.annee::text, 2) || ' ' || lpad(l.wilaya_code::text, 2, '0'),
  'en_ligne'
from demo_voitures v
join public.modeles m on m.marque = v.marque and m.modele = v.modele
join public.lieux l on l.nom_fr = v.ville and l.type <> 'aeroport';

do $$
begin
  if (select count(*) from public.vehicules where id in (select pg_temp.demo_voiture(n) from demo_voitures))
     <> (select count(*) from demo_voitures) then
    raise exception 'Une voiture de démo n''a pas de modèle ou de ville connus : vérifiez referentiels.sql.';
  end if;
end;
$$;

-- 5 photos d'illustration par voiture (RG05). La photo principale (av34) est
-- une vraie photo du modèle quand on en a une (public/demo/modeles, photos
-- libres de Wikimedia Commons, auteurs cités dans CREDITS.md) ; les autres
-- extérieurs suivent la catégorie, l'intérieur est commun.
insert into public.vehicule_photos (vehicule_id, emplacement, chemin)
select v.id, e.emplacement,
       case
         when e.emplacement like 'int_%' then '/demo/interieur.svg'
         when e.emplacement = 'av34' and m.code is not null then '/demo/modeles/' || m.code || '.jpg'
         else '/demo/' || v.categorie || '.svg'
       end
from public.vehicules v
cross join (values ('av34'), ('ar34'), ('cote'), ('int_av'), ('int_ar')) as e (emplacement)
left join (values
  ('renault-clio'), ('renault-symbol'), ('renault-kangoo'), ('renault-megane'),
  ('dacia-sandero'), ('dacia-duster'), ('dacia-logan'),
  ('volkswagen-polo'), ('volkswagen-golf'),
  ('hyundai-tucson'), ('hyundai-accent'), ('hyundai-i10'), ('hyundai-elantra'),
  ('peugeot-208'), ('peugeot-2008'), ('peugeot-301'),
  ('toyota-corolla'), ('toyota-yaris'), ('toyota-hilux'),
  ('kia-sportage'), ('kia-rio'), ('kia-picanto'),
  ('seat-ibiza'), ('seat-leon'), ('fiat-doblo'), ('fiat-tipo'), ('chery-tiggo-7')
) as m (code) on m.code = lower(translate(v.marque || '-' || v.modele, 'éèêë ', 'eeee-'))
where v.id in (select pg_temp.demo_voiture(n) from demo_voitures);

-- Équipements proposés (prix par jour, 0 = gratuit).
insert into public.vehicule_equipements (vehicule_id, code, prix_jour) values
  (pg_temp.demo_voiture(1),  'siege_bebe',   300),
  (pg_temp.demo_voiture(1),  'chargeur',     0),
  (pg_temp.demo_voiture(5),  'gps',          200),
  (pg_temp.demo_voiture(6),  'gps',          200),
  (pg_temp.demo_voiture(6),  'siege_enfant', 250),
  (pg_temp.demo_voiture(12), 'siege_bebe',   300),
  (pg_temp.demo_voiture(13), 'galerie',      400),
  (pg_temp.demo_voiture(18), 'siege_enfant', 250),
  (pg_temp.demo_voiture(18), 'galerie',      0),
  (pg_temp.demo_voiture(20), 'gps',          150),
  (pg_temp.demo_voiture(26), 'chargeur',     0);

-- 4. Réservations terminées et notées -----------------------------------------------
-- preparer_reservation() refuse, à raison, une demande dans le passé et force le
-- statut en_attente : on la suspend le temps d'écrire l'historique, dans cette
-- même transaction (en cas d'erreur, elle reste active).
alter table public.reservations disable trigger reservations_preparer;

create temporary table demo_locations (
  n             int primary key,
  voiture       int not null,
  client        int not null,
  il_y_a        int not null,   -- départ, en jours avant aujourd'hui
  jours         int not null,
  note_loueur   smallint not null,
  note_voiture  smallint not null,
  note_client   smallint not null,
  commentaire   text
) on commit drop;

insert into demo_locations values
  ( 1,  1, 18, 40, 3, 5, 5, 5, 'Voiture propre, Karim très ponctuel.'),
  ( 2,  1, 19, 25, 2, 4, 5, 5, null),
  ( 3,  2, 20, 30, 4, 5, 4, 4, 'Bon contact, je recommande.'),
  ( 4,  5, 21, 50, 5, 4, 4, 5, null),
  ( 5,  6, 22, 20, 3, 5, 5, 5, 'Parfait pour un séjour en famille.'),
  ( 6, 11, 23, 35, 2, 3, 4, 4, 'Remise des clés un peu en retard.'),
  ( 7, 12, 24, 15, 4, 5, 5, 5, null),
  ( 8, 16, 25, 45, 3, 4, 4, 5, null),
  ( 9, 19, 26, 28, 6, 5, 5, 4, 'Très bonne expérience.'),
  (10, 22, 27, 60, 2, 4, 3, 5, null),
  (11, 24, 28, 18, 3, 5, 4, 5, null),
  (12, 28, 29, 33, 5, 4, 5, 4, 'Voiture conforme à l''annonce.');

create or replace function pg_temp.demo_location(n int) returns uuid language sql immutable as
$$ select ('d3000000-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid $$;

insert into public.reservations (id, vehicule_id, client_id, loueur_id, depart, retour, mode_paiement, statut, created_at)
select
  pg_temp.demo_location(r.n), v.id, pg_temp.demo_id(r.client), v.loueur_id,
  current_date - r.il_y_a, current_date - r.il_y_a + r.jours,
  case when r.n % 3 = 0 then 'especes' else 'carte' end, 'terminee',
  now() - make_interval(days => r.il_y_a + 7)
from demo_locations r
join public.vehicules v on v.id = pg_temp.demo_voiture(r.voiture);

alter table public.reservations enable trigger reservations_preparer;

-- RG14 : le client note le loueur et la voiture, le loueur note le client.
insert into public.notes (reservation_id, auteur_id, cible, note, commentaire, created_at)
select pg_temp.demo_location(r.n), x.auteur, x.cible, x.note, x.commentaire,
       now() - make_interval(days => r.il_y_a - r.jours)
from demo_locations r
join public.reservations res on res.id = pg_temp.demo_location(r.n)
cross join lateral (values
  (res.client_id, 'loueur',   r.note_loueur,  r.commentaire),
  (res.client_id, 'vehicule', r.note_voiture, null),
  (res.loueur_id, 'client',   r.note_client,  null)
) as x (auteur, cible, note, commentaire);

-- 5. Bilan ---------------------------------------------------------------------------
select
  (select count(*) from auth.users where email like '%@demo.yalladrive.test') as comptes,
  (select count(*) from public.loueurs where user_id in (select pg_temp.demo_id(n) from demo_comptes) and verif = 'verifie') as loueurs_verifies,
  (select count(*) from public.clients where user_id in (select pg_temp.demo_id(n) from demo_comptes) and verif = 'verifie') as clients_verifies,
  (select count(*) from public.vehicules where id in (select pg_temp.demo_voiture(n) from demo_voitures) and statut = 'en_ligne') as voitures_en_ligne,
  (select count(*) from public.reservations where id in (select pg_temp.demo_location(n) from demo_locations)) as reservations_terminees,
  (select count(*) from public.notes where reservation_id in (select pg_temp.demo_location(n) from demo_locations)) as notes;

commit;
