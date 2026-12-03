-- =============================================================================
-- YallaDrive · données de référence (US03 · YAL-13)
-- =============================================================================
-- Comment l'exécuter : tableau de bord Supabase > SQL Editor > coller tout le
-- fichier > Run, après supabase/schema.sql. Une seule transaction.
--
-- Relançable sans risque : une ligne existante est mise à jour (wilayas,
-- catégories, modèles, équipements) ou laissée telle quelle (lieux, paramètres :
-- une valeur changée par l'admin n'est jamais écrasée).
--
-- Contenu :
--   1. Les 58 wilayas (code, nom FR, nom AR, coordonnées du chef-lieu)
--   2. Les villes, quartiers et aéroports proposés à la recherche (RG15)
--   3. Les catégories, marques et modèles
--   4. Les équipements
--   5. Les paramètres de prix (RG10)
--
-- Les fichiers du fondateur (lieux_algerie.json, referentiels.json) ne sont pas
-- dans le dossier reçu : les lieux sont une liste réduite (Alger en détail et
-- les grandes villes), à compléter ici quand les fichiers arrivent.
-- Les noms de ville des annonces doivent reprendre l'orthographe de nom_fr :
-- la recherche (section 10 du schéma) associe une voiture à un lieu par ce nom.
-- =============================================================================

begin;

-- 1. Wilayas ------------------------------------------------------------------
insert into public.wilayas (code, nom_fr, nom_ar, lat, lng) values
  ( 1, 'Adrar',               'أدرار',            27.874300, -0.293900),
  ( 2, 'Chlef',               'الشلف',            36.165300,  1.334500),
  ( 3, 'Laghouat',            'الأغواط',          33.800000,  2.865100),
  ( 4, 'Oum El Bouaghi',      'أم البواقي',       35.877500,  7.113500),
  ( 5, 'Batna',               'باتنة',            35.555900,  6.174100),
  ( 6, 'Béjaïa',              'بجاية',            36.750900,  5.056700),
  ( 7, 'Biskra',              'بسكرة',            34.850400,  5.728000),
  ( 8, 'Béchar',              'بشار',             31.617000, -2.216700),
  ( 9, 'Blida',               'البليدة',          36.470000,  2.828000),
  (10, 'Bouira',              'البويرة',          36.375000,  3.902000),
  (11, 'Tamanrasset',         'تمنراست',          22.785000,  5.522800),
  (12, 'Tébessa',             'تبسة',             35.404200,  8.124200),
  (13, 'Tlemcen',             'تلمسان',           34.878300, -1.315000),
  (14, 'Tiaret',              'تيارت',            35.371000,  1.317000),
  (15, 'Tizi Ouzou',          'تيزي وزو',         36.711800,  4.045900),
  (16, 'Alger',               'الجزائر',          36.753800,  3.058800),
  (17, 'Djelfa',              'الجلفة',           34.672900,  3.263000),
  (18, 'Jijel',               'جيجل',             36.820000,  5.766700),
  (19, 'Sétif',               'سطيف',             36.190000,  5.410000),
  (20, 'Saïda',               'سعيدة',            34.830300,  0.151700),
  (21, 'Skikda',              'سكيكدة',           36.876200,  6.909200),
  (22, 'Sidi Bel Abbès',      'سيدي بلعباس',      35.189900, -0.630800),
  (23, 'Annaba',              'عنابة',            36.900000,  7.766700),
  (24, 'Guelma',              'قالمة',            36.462100,  7.426100),
  (25, 'Constantine',         'قسنطينة',          36.365000,  6.614700),
  (26, 'Médéa',               'المدية',           36.264200,  2.753900),
  (27, 'Mostaganem',          'مستغانم',          35.931100,  0.089200),
  (28, 'M''Sila',             'المسيلة',          35.705800,  4.541900),
  (29, 'Mascara',             'معسكر',            35.396600,  0.140300),
  (30, 'Ouargla',             'ورقلة',            31.949300,  5.325000),
  (31, 'Oran',                'وهران',            35.697100, -0.630800),
  (32, 'El Bayadh',           'البيض',            33.683100,  1.019200),
  (33, 'Illizi',              'إليزي',            26.508000,  8.480000),
  (34, 'Bordj Bou Arréridj',  'برج بوعريريج',     36.073200,  4.761100),
  (35, 'Boumerdès',           'بومرداس',          36.766400,  3.477200),
  (36, 'El Tarf',             'الطارف',           36.767200,  8.313700),
  (37, 'Tindouf',             'تندوف',            27.671100, -8.147400),
  (38, 'Tissemsilt',          'تيسمسيلت',         35.607200,  1.811000),
  (39, 'El Oued',             'الوادي',           33.368300,  6.867400),
  (40, 'Khenchela',           'خنشلة',            35.435800,  7.143300),
  (41, 'Souk Ahras',          'سوق أهراس',        36.286400,  7.951100),
  (42, 'Tipaza',              'تيبازة',           36.589700,  2.447500),
  (43, 'Mila',                'ميلة',             36.450300,  6.264400),
  (44, 'Aïn Defla',           'عين الدفلى',       36.264100,  1.968000),
  (45, 'Naâma',               'النعامة',          33.266700, -0.313100),
  (46, 'Aïn Témouchent',      'عين تموشنت',       35.297300, -1.140400),
  (47, 'Ghardaïa',            'غرداية',           32.490900,  3.673500),
  (48, 'Relizane',            'غليزان',           35.737300,  0.555900),
  (49, 'Timimoun',            'تيميمون',          29.263900,  0.230800),
  (50, 'Bordj Badji Mokhtar', 'برج باجي مختار',   21.327500,  0.948400),
  (51, 'Ouled Djellal',       'أولاد جلال',       34.420000,  5.068000),
  (52, 'Béni Abbès',          'بني عباس',         30.131100, -2.166900),
  (53, 'In Salah',            'عين صالح',         27.196000,  2.483000),
  (54, 'In Guezzam',          'عين قزام',         19.572000,  5.770000),
  (55, 'Touggourt',           'تقرت',             33.105000,  6.058000),
  (56, 'Djanet',              'جانت',             24.554000,  9.484000),
  (57, 'El M''Ghair',         'المغير',           33.950000,  5.924000),
  (58, 'El Meniaa',           'المنيعة',          30.583000,  2.880000)
on conflict (code) do update
  set nom_fr = excluded.nom_fr, nom_ar = excluded.nom_ar, lat = excluded.lat, lng = excluded.lng;

-- 2. Lieux (RG15) ---------------------------------------------------------------
-- Pas de clé naturelle dans la table : on n'ajoute que les lieux absents
-- (même nom, même type, même wilaya).
insert into public.lieux (nom_fr, nom_ar, type, wilaya_code, lat, lng)
select l.nom_fr, l.nom_ar, l.type, l.wilaya_code, l.lat, l.lng
from (values
  -- Alger (16)
  ('Hydra',              'حيدرة',            'quartier', 16, 36.741000,  3.036000),
  ('Alger-Centre',       'الجزائر الوسطى',   'quartier', 16, 36.773000,  3.059000),
  ('Bab El Oued',        'باب الوادي',       'quartier', 16, 36.790000,  3.050000),
  ('El Biar',            'الأبيار',          'quartier', 16, 36.766000,  3.031000),
  ('Ben Aknoun',         'بن عكنون',         'quartier', 16, 36.757000,  3.012000),
  ('Dely Ibrahim',       'دالي إبراهيم',     'quartier', 16, 36.752000,  2.983000),
  ('Cheraga',            'الشراقة',          'quartier', 16, 36.767000,  2.958000),
  ('Bir Mourad Raïs',    'بئر مراد رايس',    'quartier', 16, 36.733000,  3.050000),
  ('Kouba',              'القبة',            'quartier', 16, 36.723000,  3.087000),
  ('Hussein Dey',        'حسين داي',         'quartier', 16, 36.741000,  3.094000),
  ('Bab Ezzouar',        'باب الزوار',       'quartier', 16, 36.721000,  3.183000),
  ('Draria',             'الدرارية',         'quartier', 16, 36.716000,  2.993000),
  ('Zeralda',            'زرالدة',           'ville',    16, 36.711000,  2.842000),
  ('Rouiba',             'الرويبة',          'ville',    16, 36.738000,  3.282000),
  ('Aéroport d''Alger',  'مطار الجزائر',     'aeroport', 16, 36.691000,  3.215000),
  -- Oran (31)
  ('Oran',               'وهران',            'ville',    31, 35.697100, -0.630800),
  ('Bir El Djir',        'بئر الجير',        'ville',    31, 35.720000, -0.545000),
  ('Es Senia',           'السانية',          'ville',    31, 35.648000, -0.624000),
  ('Aéroport d''Oran',   'مطار وهران',       'aeroport', 31, 35.624000, -0.621000),
  -- Constantine (25)
  ('Constantine',        'قسنطينة',          'ville',    25, 36.365000,  6.614700),
  ('Ali Mendjeli',       'علي منجلي',        'ville',    25, 36.250000,  6.570000),
  ('Aéroport de Constantine', 'مطار قسنطينة', 'aeroport', 25, 36.276000,  6.620000),
  -- Annaba (23)
  ('Annaba',             'عنابة',            'ville',    23, 36.900000,  7.766700),
  ('Aéroport d''Annaba', 'مطار عنابة',       'aeroport', 23, 36.822000,  7.809000),
  -- Béjaïa (06)
  ('Béjaïa',             'بجاية',            'ville',     6, 36.750900,  5.056700),
  ('Aéroport de Béjaïa', 'مطار بجاية',       'aeroport',  6, 36.712000,  5.070000),
  -- Sétif (19)
  ('Sétif',              'سطيف',             'ville',    19, 36.190000,  5.410000),
  ('Aéroport de Sétif',  'مطار سطيف',        'aeroport', 19, 36.178000,  5.324000),
  -- Tlemcen (13)
  ('Tlemcen',            'تلمسان',           'ville',    13, 34.878300, -1.315000),
  ('Aéroport de Tlemcen', 'مطار تلمسان',     'aeroport', 13, 35.017000, -1.450000),
  -- Blida (09)
  ('Blida',              'البليدة',          'ville',     9, 36.470000,  2.828000),
  ('Boufarik',           'بوفاريك',          'ville',     9, 36.575000,  2.912000),
  -- Autres grandes villes
  ('Tizi Ouzou',         'تيزي وزو',         'ville',    15, 36.711800,  4.045900),
  ('Boumerdès',          'بومرداس',          'ville',    35, 36.766400,  3.477200),
  ('Tipaza',             'تيبازة',           'ville',    42, 36.589700,  2.447500),
  ('Batna',              'باتنة',            'ville',     5, 35.555900,  6.174100),
  ('Jijel',              'جيجل',             'ville',    18, 36.820000,  5.766700),
  ('Skikda',             'سكيكدة',           'ville',    21, 36.876200,  6.909200),
  ('Mostaganem',         'مستغانم',          'ville',    27, 35.931100,  0.089200),
  ('Ghardaïa',           'غرداية',           'ville',    47, 32.490900,  3.673500),
  ('Biskra',             'بسكرة',            'ville',     7, 34.850400,  5.728000),
  ('Chlef',              'الشلف',            'ville',     2, 36.165300,  1.334500)
) as l (nom_fr, nom_ar, type, wilaya_code, lat, lng)
where not exists (
  select 1 from public.lieux x
  where x.nom_fr = l.nom_fr and x.type = l.type and x.wilaya_code = l.wilaya_code
);

-- 3. Catégories, marques et modèles -------------------------------------------
insert into public.categories (code, nom) values
  ('economique', 'Économique'),
  ('citadine',   'Citadine'),
  ('berline',    'Berline'),
  ('suv',        'SUV'),
  ('familiale',  'Familiale'),
  ('utilitaire', 'Utilitaire')
on conflict (code) do update set nom = excluded.nom;

insert into public.modeles (marque, modele, categorie) values
  ('Renault',    'Clio',    'citadine'),
  ('Renault',    'Symbol',  'berline'),
  ('Renault',    'Mégane',  'berline'),
  ('Renault',    'Kangoo',  'utilitaire'),
  ('Dacia',      'Logan',   'economique'),
  ('Dacia',      'Sandero', 'economique'),
  ('Dacia',      'Duster',  'suv'),
  ('Peugeot',    '208',     'citadine'),
  ('Peugeot',    '301',     'berline'),
  ('Peugeot',    '2008',    'suv'),
  ('Peugeot',    'Partner', 'utilitaire'),
  ('Hyundai',    'i10',     'economique'),
  ('Hyundai',    'Accent',  'berline'),
  ('Hyundai',    'Elantra', 'berline'),
  ('Hyundai',    'Tucson',  'suv'),
  ('Kia',        'Picanto', 'economique'),
  ('Kia',        'Rio',     'citadine'),
  ('Kia',        'Sportage','suv'),
  ('Volkswagen', 'Polo',    'citadine'),
  ('Volkswagen', 'Golf',    'citadine'),
  ('Volkswagen', 'Caddy',   'utilitaire'),
  ('Toyota',     'Yaris',   'citadine'),
  ('Toyota',     'Corolla', 'berline'),
  ('Toyota',     'Hilux',   'utilitaire'),
  ('Seat',       'Ibiza',   'citadine'),
  ('Seat',       'Leon',    'berline'),
  ('Fiat',       'Tipo',    'berline'),
  ('Fiat',       'Doblo',   'familiale'),
  ('Chery',      'Tiggo 2', 'suv'),
  ('Chery',      'Tiggo 7', 'suv')
on conflict (marque, modele) do update set categorie = excluded.categorie;

-- 4. Équipements (cahier des charges, hors conducteur supplémentaire : lot 2) ---
insert into public.equipements (code, nom) values
  ('siege_bebe',   'Siège bébé'),
  ('siege_enfant', 'Siège enfant'),
  ('gps',          'GPS'),
  ('galerie',      'Galerie de toit'),
  ('chargeur',     'Chargeur de téléphone')
on conflict (code) do update set nom = excluded.nom;

-- 5. Paramètres de prix (RG10) --------------------------------------------------
-- Lus par quote() (US13) ; modifiables par l'admin seulement. Jamais écrasés ici.
insert into public.parametres (cle, valeur, description) values
  ('commission', 15,   'Commission YallaDrive, en % de la base (prix par jour × jours)'),
  ('frais',      500,  'Frais de service par réservation, en DA'),
  ('prime_jour', 600,  'Prime d''assurance partenaire, en DA par jour'),
  ('aeroport',   1500, 'Remise à l''aéroport, en DA par réservation')
on conflict (cle) do nothing;

commit;
