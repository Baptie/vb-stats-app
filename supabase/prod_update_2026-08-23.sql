-- ============================================================
-- Mise à jour de la base de données PRODUCTION — vb-stats
-- Généré le 23/08/2026, à exécuter une seule fois.
-- ============================================================
--
-- CONTEXTE : la pipeline CI/CD (GitHub Actions -> scp-action) ne
-- déploie que le frontend statique vers /var/www/vb-stats-app — elle
-- ne touche jamais la base de données. Ce script rassemble donc TOUTES
-- les migrations SQL appliquées en local depuis la création du projet
-- (supabase/migrations/) et jamais encore poussées en prod.
--
-- PRÉ-REQUIS : le schéma de base (tables clubs/equipes/joueurs/matchs/
-- sets/rotations/actions/profiles/saisons + fonctions my_role()/
-- my_club_id()) doit DÉJÀ exister en prod (créé manuellement au
-- démarrage du projet — voir supabase/migrations/20260817000000_base_schema.sql
-- pour la définition de référence si un doute existe). NE PAS exécuter
-- ce fichier de base sur la prod : il recréerait des tables déjà
-- existantes et échouerait.
--
-- APPLICATION :
--   1. Sauvegarder la base avant toute exécution (pg_dump, ou snapshot
--      VPS/volume Docker).
--   2. Exécuter ce fichier en une fois, par exemple :
--        psql "$DATABASE_URL" -f supabase/prod_update_2026-08-23.sql
--      ou coller le contenu dans Supabase Studio > SQL Editor (port 8000).
--   3. Déployer ensuite l'Edge Function (hors SQL, commande séparée) :
--        npx supabase functions deploy admin-users --project-ref <ref-prod>
--   4. NE PAS exécuter supabase/seed.sql sur la prod (jeu de données de
--      démo, pour le développement local uniquement).
--
-- Le script est enveloppé dans une transaction : en cas d'erreur, rien
-- n'est appliqué (ROLLBACK automatique).
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- Migration : 20260818120000_grant_authenticated_write.sql
-- ------------------------------------------------------------
-- Le rôle "authenticated" n'avait que SELECT sur ces tables : les policies RLS
-- "isolation club - *" (FOR ALL) existaient déjà mais restaient inopérantes en
-- écriture faute du GRANT de base. Sans ce correctif, la création de match
-- (matchs/sets/rotations) et la création d'équipe/joueurs échouent avec une
-- erreur de permission, quel que soit le contenu des policies RLS.

GRANT INSERT, UPDATE, DELETE ON TABLE "public"."equipes" TO "authenticated";
GRANT INSERT, UPDATE, DELETE ON TABLE "public"."joueurs" TO "authenticated";
GRANT INSERT, UPDATE, DELETE ON TABLE "public"."matchs" TO "authenticated";
GRANT INSERT, UPDATE, DELETE ON TABLE "public"."sets" TO "authenticated";
GRANT INSERT, UPDATE, DELETE ON TABLE "public"."rotations" TO "authenticated";
GRANT INSERT, UPDATE ON TABLE "public"."actions" TO "authenticated";

-- ------------------------------------------------------------
-- Migration : 20260818130000_joueurs_equipes_many_to_many.sql
-- ------------------------------------------------------------
-- Un joueur appartient désormais au club, indépendamment d'une équipe précise :
-- une table de liaison permet de le rattacher à 0, 1 ou plusieurs équipes
-- (ex. un joueur qui s'entraîne avec les U18 et complète l'effectif senior).

CREATE TABLE IF NOT EXISTS "public"."joueurs_equipes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "joueur_id" "uuid" NOT NULL,
    "equipe_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "joueurs_equipes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "joueurs_equipes_joueur_id_equipe_id_key" UNIQUE ("joueur_id", "equipe_id"),
    CONSTRAINT "joueurs_equipes_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    CONSTRAINT "joueurs_equipes_joueur_id_fkey" FOREIGN KEY ("joueur_id") REFERENCES "public"."joueurs"("id") ON DELETE CASCADE,
    CONSTRAINT "joueurs_equipes_equipe_id_fkey" FOREIGN KEY ("equipe_id") REFERENCES "public"."equipes"("id") ON DELETE CASCADE
);

ALTER TABLE "public"."joueurs_equipes" OWNER TO "postgres";

CREATE INDEX IF NOT EXISTS "idx_joueurs_equipes_equipe" ON "public"."joueurs_equipes" USING "btree" ("equipe_id");
CREATE INDEX IF NOT EXISTS "idx_joueurs_equipes_joueur" ON "public"."joueurs_equipes" USING "btree" ("joueur_id");

-- Reprise des rattachements existants avant de retirer equipe_id de joueurs.
INSERT INTO "public"."joueurs_equipes" ("club_id", "joueur_id", "equipe_id")
SELECT "club_id", "id", "equipe_id" FROM "public"."joueurs" WHERE "equipe_id" IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE "public"."joueurs" DROP CONSTRAINT IF EXISTS "joueurs_equipe_id_fkey";
ALTER TABLE "public"."joueurs" DROP CONSTRAINT IF EXISTS "joueurs_equipe_id_numero_maillot_key";
DROP INDEX IF EXISTS "public"."idx_joueurs_equipe";
ALTER TABLE "public"."joueurs" DROP COLUMN IF EXISTS "equipe_id";

ALTER TABLE "public"."joueurs_equipes" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "isolation club - joueurs_equipes" ON "public"."joueurs_equipes" USING (("club_id" = "public"."my_club_id"())) WITH CHECK (("club_id" = "public"."my_club_id"()));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."joueurs_equipes" TO "authenticated";
GRANT REFERENCES, TRIGGER, TRUNCATE, MAINTAIN ON TABLE "public"."joueurs_equipes" TO "anon";
GRANT ALL ON TABLE "public"."joueurs_equipes" TO "service_role";

-- ------------------------------------------------------------
-- Migration : 20260818140000_grant_all_tables_authenticated.sql
-- ------------------------------------------------------------
-- Remplace l'octroi table par table (fastidieux et facile à oublier pour une
-- nouvelle table) par un GRANT global sur le schéma, plus un défaut pour les
-- tables futures. La sécurité réelle reste portée par les policies RLS
-- "isolation club - *" déjà en place ; ce GRANT ne fait que lever le verrou
-- de privilège Postgres qui bloquait ces policies en écriture.

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public" TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "authenticated";

-- ------------------------------------------------------------
-- Migration : 20260818150000_actions_delete_policy.sql
-- ------------------------------------------------------------
-- La saisie live permet d'annuler la dernière action tapée par erreur. Le
-- schéma n'avait qu'INSERT/UPDATE/SELECT sur "actions" (pas de DELETE) :
-- sans cette policy, la suppression est bloquée par RLS malgré le GRANT.

CREATE POLICY "suppression actions par statisticien/admin" ON "public"."actions"
  FOR DELETE
  USING (("club_id" = "public"."my_club_id"()) AND ("public"."my_role"() = ANY (ARRAY['statisticien'::"text", 'admin'::"text"])));

-- ------------------------------------------------------------
-- Migration : 20260819100000_actions_zone_cible.sql
-- ------------------------------------------------------------
-- Zone visée par l'action, distincte de la zone où se trouvait le joueur :
-- utile pour le service (zone d'arrivée chez l'adversaire) et la passe
-- (zone de destination du ballon pour l'attaquant). NULL pour les autres
-- fondamentaux, où seule la zone du joueur (colonne "zone") a du sens.

ALTER TABLE "public"."actions"
  ADD COLUMN "zone_cible" integer,
  ADD CONSTRAINT "actions_zone_cible_check" CHECK (("zone_cible" IS NULL) OR ("zone_cible" >= 1 AND "zone_cible" <= 6));

-- ------------------------------------------------------------
-- Migration : 20260819110000_roles_permissions.sql
-- ------------------------------------------------------------
-- Refonte des rôles : admin (tous les clubs) / gérant (son club) / coach (son
-- équipe) / joueur (lecture seule, ses matchs uniquement). Remplace
-- l'ancien trio admin/coach/statisticien où tout membre du club avait un
-- accès identique dès lors qu'il était authentifié.

-- Reprise des valeurs existantes avant de resserrer la contrainte : l'ancien
-- rôle "statisticien" (droit de saisie live) devient "coach".
UPDATE "public"."profiles" SET "role" = 'coach' WHERE "role" = 'statisticien';

ALTER TABLE "public"."profiles" DROP CONSTRAINT IF EXISTS "profiles_role_check";
ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_role_check"
  CHECK (("role" = ANY (ARRAY['admin'::"text", 'gerant'::"text", 'coach'::"text", 'joueur'::"text"])));

ALTER TABLE "public"."profiles"
  ADD COLUMN IF NOT EXISTS "equipe_id" "uuid" REFERENCES "public"."equipes"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "joueur_id" "uuid" REFERENCES "public"."joueurs"("id") ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION "public"."my_equipe_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  select equipe_id from profiles where id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION "public"."my_joueur_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  select joueur_id from profiles where id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- clubs
-- ---------------------------------------------------------------------
-- La policy existante ne laissait voir que son propre club, même à l'admin.
DROP POLICY IF EXISTS "voir son club" ON "public"."clubs";
CREATE POLICY "voir son club" ON "public"."clubs"
  FOR SELECT
  USING (("public"."my_role"() = 'admin') OR ("id" = "public"."my_club_id"()));

CREATE POLICY "modification club par admin/gerant" ON "public"."clubs"
  FOR UPDATE
  USING (("public"."my_role"() = 'admin') OR (("public"."my_role"() = 'gerant') AND ("id" = "public"."my_club_id"())));

-- ---------------------------------------------------------------------
-- equipes
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "isolation club - equipes" ON "public"."equipes";

CREATE POLICY "lecture equipes du club" ON "public"."equipes"
  FOR SELECT
  USING (("public"."my_role"() = 'admin') OR ("club_id" = "public"."my_club_id"()));

CREATE POLICY "creation equipes par admin/gerant" ON "public"."equipes"
  FOR INSERT
  WITH CHECK (("public"."my_role"() = 'admin') OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"())));

CREATE POLICY "modification equipes par admin/gerant/coach" ON "public"."equipes"
  FOR UPDATE
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND ("id" = "public"."my_equipe_id"()))
  );

CREATE POLICY "suppression equipes par admin/gerant" ON "public"."equipes"
  FOR DELETE
  USING (("public"."my_role"() = 'admin') OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"())));

-- ---------------------------------------------------------------------
-- joueurs
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "isolation club - joueurs" ON "public"."joueurs";

CREATE POLICY "lecture joueurs du club" ON "public"."joueurs"
  FOR SELECT
  USING (("public"."my_role"() = 'admin') OR ("club_id" = "public"."my_club_id"()));

CREATE POLICY "ecriture joueurs par admin/gerant/coach" ON "public"."joueurs"
  FOR ALL
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
  );

-- ---------------------------------------------------------------------
-- joueurs_equipes
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "isolation club - joueurs_equipes" ON "public"."joueurs_equipes";

CREATE POLICY "lecture joueurs_equipes du club" ON "public"."joueurs_equipes"
  FOR SELECT
  USING (("public"."my_role"() = 'admin') OR ("club_id" = "public"."my_club_id"()));

CREATE POLICY "ecriture joueurs_equipes par admin/gerant/coach" ON "public"."joueurs_equipes"
  FOR ALL
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND ("equipe_id" = "public"."my_equipe_id"()))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND ("equipe_id" = "public"."my_equipe_id"()))
  );

-- ---------------------------------------------------------------------
-- matchs
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "isolation club - matchs" ON "public"."matchs";

CREATE POLICY "lecture matchs selon role" ON "public"."matchs"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
    OR (
      ("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"())
      AND (
        EXISTS (SELECT 1 FROM "public"."sets" s JOIN "public"."rotations" r ON r."set_id" = s."id" WHERE s."match_id" = "matchs"."id" AND r."joueur_id" = "public"."my_joueur_id"())
        OR EXISTS (SELECT 1 FROM "public"."sets" s JOIN "public"."actions" a ON a."set_id" = s."id" WHERE s."match_id" = "matchs"."id" AND a."joueur_id" = "public"."my_joueur_id"())
      )
    )
  );

CREATE POLICY "ecriture matchs par admin/gerant/coach" ON "public"."matchs"
  FOR INSERT
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND ("equipe_id" = "public"."my_equipe_id"()))
  );

CREATE POLICY "modification matchs par admin/gerant/coach" ON "public"."matchs"
  FOR UPDATE
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND ("equipe_id" = "public"."my_equipe_id"()))
  );

CREATE POLICY "suppression matchs par admin/gerant" ON "public"."matchs"
  FOR DELETE
  USING (("public"."my_role"() = 'admin') OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"())));

-- ---------------------------------------------------------------------
-- sets
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "isolation club - sets" ON "public"."sets";

CREATE POLICY "lecture sets selon role" ON "public"."sets"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
    OR (
      ("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"())
      AND (
        EXISTS (SELECT 1 FROM "public"."rotations" r WHERE r."set_id" = "sets"."id" AND r."joueur_id" = "public"."my_joueur_id"())
        OR EXISTS (SELECT 1 FROM "public"."actions" a WHERE a."set_id" = "sets"."id" AND a."joueur_id" = "public"."my_joueur_id"())
      )
    )
  );

CREATE POLICY "ecriture sets par admin/gerant/coach" ON "public"."sets"
  FOR ALL
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND EXISTS (SELECT 1 FROM "public"."matchs" m WHERE m."id" = "sets"."match_id" AND m."equipe_id" = "public"."my_equipe_id"()))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND EXISTS (SELECT 1 FROM "public"."matchs" m WHERE m."id" = "sets"."match_id" AND m."equipe_id" = "public"."my_equipe_id"()))
  );

-- ---------------------------------------------------------------------
-- rotations
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "isolation club - rotations" ON "public"."rotations";

CREATE POLICY "lecture rotations selon role" ON "public"."rotations"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND EXISTS (
          SELECT 1 FROM "public"."rotations" r2 WHERE r2."set_id" = "rotations"."set_id" AND r2."joueur_id" = "public"."my_joueur_id"()
        ))
  );

CREATE POLICY "ecriture rotations par admin/gerant/coach" ON "public"."rotations"
  FOR ALL
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND EXISTS (
          SELECT 1 FROM "public"."sets" s JOIN "public"."matchs" m ON m."id" = s."match_id"
          WHERE s."id" = "rotations"."set_id" AND m."equipe_id" = "public"."my_equipe_id"()
        ))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND EXISTS (
          SELECT 1 FROM "public"."sets" s JOIN "public"."matchs" m ON m."id" = s."match_id"
          WHERE s."id" = "rotations"."set_id" AND m."equipe_id" = "public"."my_equipe_id"()
        ))
  );

-- ---------------------------------------------------------------------
-- actions (remplace les policies "par statisticien/admin")
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "lecture actions du club" ON "public"."actions";
DROP POLICY IF EXISTS "ecriture actions par statisticien/admin" ON "public"."actions";
DROP POLICY IF EXISTS "correction actions par statisticien/admin" ON "public"."actions";
DROP POLICY IF EXISTS "suppression actions par statisticien/admin" ON "public"."actions";

CREATE POLICY "lecture actions selon role" ON "public"."actions"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND ("joueur_id" = "public"."my_joueur_id"()))
  );

CREATE POLICY "ecriture actions par admin/gerant/coach" ON "public"."actions"
  FOR ALL
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND EXISTS (
          SELECT 1 FROM "public"."sets" s JOIN "public"."matchs" m ON m."id" = s."match_id"
          WHERE s."id" = "actions"."set_id" AND m."equipe_id" = "public"."my_equipe_id"()
        ))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'coach') AND EXISTS (
          SELECT 1 FROM "public"."sets" s JOIN "public"."matchs" m ON m."id" = s."match_id"
          WHERE s."id" = "actions"."set_id" AND m."equipe_id" = "public"."my_equipe_id"()
        ))
  );

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "voir les profils de son club" ON "public"."profiles";
CREATE POLICY "voir les profils de son club" ON "public"."profiles"
  FOR SELECT
  USING (("public"."my_role"() = 'admin') OR ("club_id" = "public"."my_club_id"()));

CREATE POLICY "modification profils par admin/gerant" ON "public"."profiles"
  FOR UPDATE
  USING (("public"."my_role"() = 'admin') OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"())))
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()) AND ("role" <> 'admin'))
  );

-- ------------------------------------------------------------
-- Migration : 20260819111000_fix_rotations_recursion.sql
-- ------------------------------------------------------------
-- La policy de lecture "joueur" sur rotations se référençait elle-même
-- (sous-requête sur "rotations" à l'intérieur de sa propre policy), ce qui
-- déclenche une récursion infinie détectée par Postgres. Comme pour
-- my_club_id(), on encapsule la vérification dans une fonction
-- SECURITY DEFINER : elle s'exécute avec les droits du propriétaire et
-- contourne donc la RLS de la table qu'elle interroge en interne.

CREATE OR REPLACE FUNCTION "public"."joueur_implique_set"("cible_set_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT EXISTS (SELECT 1 FROM "public"."rotations" WHERE "set_id" = "cible_set_id" AND "joueur_id" = "public"."my_joueur_id"())
      OR EXISTS (SELECT 1 FROM "public"."actions" WHERE "set_id" = "cible_set_id" AND "joueur_id" = "public"."my_joueur_id"())
$$;

CREATE OR REPLACE FUNCTION "public"."joueur_implique_match"("cible_match_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT EXISTS (SELECT 1 FROM "public"."sets" WHERE "match_id" = "cible_match_id" AND "public"."joueur_implique_set"("id"))
$$;

DROP POLICY IF EXISTS "lecture matchs selon role" ON "public"."matchs";
CREATE POLICY "lecture matchs selon role" ON "public"."matchs"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND "public"."joueur_implique_match"("id"))
  );

DROP POLICY IF EXISTS "lecture sets selon role" ON "public"."sets";
CREATE POLICY "lecture sets selon role" ON "public"."sets"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND "public"."joueur_implique_set"("id"))
  );

DROP POLICY IF EXISTS "lecture rotations selon role" ON "public"."rotations";
CREATE POLICY "lecture rotations selon role" ON "public"."rotations"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::"text", 'coach'::"text"])) AND ("club_id" = "public"."my_club_id"()))
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND "public"."joueur_implique_set"("set_id"))
  );

-- ------------------------------------------------------------
-- Migration : 20260821100000_coachs_multi_equipes.sql
-- ------------------------------------------------------------
-- Un coach peut désormais coacher plusieurs équipes, une équipe peut avoir
-- plusieurs coachs, et un joueur peut être aussi coach d'une équipe (les
-- deux capacités sont indépendantes). L'ancien modèle (profiles.equipe_id,
-- un seul coach par équipe) est remplacé par une table de liaison
-- many-to-many, dont l'appartenance donne les droits d'écriture "coach" —
-- indépendamment du rôle primaire (profiles.role) du compte.

CREATE TABLE "public"."coachs_equipes" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "profile_id" uuid NOT NULL REFERENCES "public"."profiles"("id") ON DELETE CASCADE,
    "equipe_id" uuid NOT NULL REFERENCES "public"."equipes"("id") ON DELETE CASCADE,
    "created_at" timestamptz NOT NULL DEFAULT now(),
    UNIQUE ("profile_id", "equipe_id")
);

ALTER TABLE "public"."coachs_equipes" ENABLE ROW LEVEL SECURITY;
GRANT ALL ON "public"."coachs_equipes" TO authenticated;

-- Reprend les affectations coach existantes (profiles.role='coach' + equipe_id)
-- dans la nouvelle table avant de supprimer l'ancienne colonne.
INSERT INTO "public"."coachs_equipes" ("club_id", "profile_id", "equipe_id")
SELECT "club_id", "id", "equipe_id" FROM "public"."profiles"
WHERE "role" = 'coach' AND "equipe_id" IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION "public"."est_coach_de_equipe"("cible_equipe_id" uuid) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM "public"."coachs_equipes"
    WHERE "equipe_id" = "cible_equipe_id" AND "profile_id" = auth.uid()
  )
$$;

CREATE POLICY "lecture coachs_equipes selon role" ON "public"."coachs_equipes"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR ("profile_id" = auth.uid())
  );

CREATE POLICY "gestion coachs_equipes par admin/gerant" ON "public"."coachs_equipes"
  FOR ALL
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
  );

-- Remplace toutes les vérifications "role='coach' AND X=my_equipe_id()" par
-- "est_coach_de_equipe(X)", qui ne dépend plus du rôle primaire du compte.

DROP POLICY IF EXISTS "modification equipes par admin/gerant/coach" ON "public"."equipes";
CREATE POLICY "modification equipes par admin/gerant/coach" ON "public"."equipes"
  FOR UPDATE
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR "public"."est_coach_de_equipe"("id")
  );

DROP POLICY IF EXISTS "ecriture joueurs_equipes par admin/gerant/coach" ON "public"."joueurs_equipes";
CREATE POLICY "ecriture joueurs_equipes par admin/gerant/coach" ON "public"."joueurs_equipes"
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR "public"."est_coach_de_equipe"("equipe_id")
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR "public"."est_coach_de_equipe"("equipe_id")
  );

DROP POLICY IF EXISTS "ecriture matchs par admin/gerant/coach" ON "public"."matchs";
CREATE POLICY "ecriture matchs par admin/gerant/coach" ON "public"."matchs"
  FOR INSERT
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR "public"."est_coach_de_equipe"("equipe_id")
  );

DROP POLICY IF EXISTS "modification matchs par admin/gerant/coach" ON "public"."matchs";
CREATE POLICY "modification matchs par admin/gerant/coach" ON "public"."matchs"
  FOR UPDATE
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR "public"."est_coach_de_equipe"("equipe_id")
  );

DROP POLICY IF EXISTS "ecriture sets par admin/gerant/coach" ON "public"."sets";
CREATE POLICY "ecriture sets par admin/gerant/coach" ON "public"."sets"
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."matchs" "m" WHERE "m"."id" = "sets"."match_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."matchs" "m" WHERE "m"."id" = "sets"."match_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
  );

DROP POLICY IF EXISTS "ecriture rotations par admin/gerant/coach" ON "public"."rotations";
CREATE POLICY "ecriture rotations par admin/gerant/coach" ON "public"."rotations"
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."sets" "s" JOIN "public"."matchs" "m" ON "m"."id" = "s"."match_id" WHERE "s"."id" = "rotations"."set_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."sets" "s" JOIN "public"."matchs" "m" ON "m"."id" = "s"."match_id" WHERE "s"."id" = "rotations"."set_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
  );

DROP POLICY IF EXISTS "ecriture actions par admin/gerant/coach" ON "public"."actions";
CREATE POLICY "ecriture actions par admin/gerant/coach" ON "public"."actions"
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."sets" "s" JOIN "public"."matchs" "m" ON "m"."id" = "s"."match_id" WHERE "s"."id" = "actions"."set_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
  )
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."sets" "s" JOIN "public"."matchs" "m" ON "m"."id" = "s"."match_id" WHERE "s"."id" = "actions"."set_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
  );

-- Un club ne peut avoir qu'un seul gérant.
CREATE UNIQUE INDEX "profiles_un_gerant_par_club" ON "public"."profiles" ("club_id") WHERE ("role" = 'gerant');

-- Colonne devenue obsolète (remplacée par coachs_equipes) : plus aucune
-- policy ne s'appuie dessus après les DROP/CREATE ci-dessus.
DROP FUNCTION "public"."my_equipe_id"();
ALTER TABLE "public"."profiles" DROP COLUMN "equipe_id";

-- Suppression d'un club réservée à l'admin (aucune policy DELETE n'existait
-- jusqu'ici, la table était donc protégée par défaut).
CREATE POLICY "suppression clubs par admin" ON "public"."clubs"
  FOR DELETE
  USING ("public"."my_role"() = 'admin');

-- ------------------------------------------------------------
-- Migration : 20260821101000_grant_service_role.sql
-- ------------------------------------------------------------
-- service_role a l'attribut BYPASSRLS mais a quand même besoin des GRANTs
-- Postgres standards sur les tables (l'un ne dispense pas de l'autre). Sans
-- ça, la clé service_role (utilisée par les Edge Functions, ex. création de
-- comptes admin) se heurte à "permission denied for table" malgré le
-- contournement RLS.

GRANT USAGE ON SCHEMA "public" TO "service_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "service_role";

-- ------------------------------------------------------------
-- Migration : 20260823100000_scope_lecture_coach_joueur.sql
-- ------------------------------------------------------------
-- Audit : les policies de LECTURE sur equipes/joueurs/joueurs_equipes/
-- matchs/sets/rotations/actions donnaient encore un accès à tout le club
-- pour coach (et, pire, equipes/joueurs/joueurs_equipes ne vérifiaient même
-- pas le rôle : n'importe quel profil du club, y compris joueur, voyait
-- l'intégralité des équipes et joueurs du club). On restreint coach et
-- joueur à leurs équipes réelles (coachs_equipes / joueurs_equipes),
-- conformément à "chaque utilisateur ne consulte que ce à quoi il est
-- attribué". Le gérant garde une vue club entière (son périmètre EST le
-- club). L'admin n'est pas concerné (bypass total).

CREATE OR REPLACE FUNCTION "public"."est_mon_equipe"("cible_equipe_id" uuid) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM "public"."joueurs_equipes"
    WHERE "equipe_id" = "cible_equipe_id" AND "joueur_id" = "public"."my_joueur_id"()
  )
$$;

DROP POLICY IF EXISTS "lecture equipes du club" ON "public"."equipes";
CREATE POLICY "lecture equipes selon role" ON "public"."equipes"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR "public"."est_coach_de_equipe"("id")
    OR "public"."est_mon_equipe"("id")
  );

DROP POLICY IF EXISTS "lecture joueurs du club" ON "public"."joueurs";
CREATE POLICY "lecture joueurs selon role" ON "public"."joueurs"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (
      SELECT 1 FROM "public"."joueurs_equipes" "je"
      WHERE "je"."joueur_id" = "joueurs"."id"
        AND ("public"."est_coach_de_equipe"("je"."equipe_id") OR "public"."est_mon_equipe"("je"."equipe_id"))
    ))
  );

-- L'ancienne policy "ecriture joueurs par admin/gerant/coach" était FOR ALL,
-- donc couvrait aussi SELECT avec une condition coach club-entière — elle
-- rendait la policy de lecture ci-dessus inopérante pour coach (les policies
-- RLS permissives se combinent en OR). On la remplace par des policies par
-- commande, en alignant UPDATE/DELETE sur l'équipe réellement coachée
-- (l'INSERT reste club-entier : un nouveau joueur n'a pas encore de lien
-- joueurs_equipes au moment de sa création).
DROP POLICY IF EXISTS "ecriture joueurs par admin/gerant/coach" ON "public"."joueurs";

CREATE POLICY "creation joueurs par admin/gerant/coach" ON "public"."joueurs"
  FOR INSERT
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = ANY (ARRAY['gerant'::text, 'coach'::text])) AND ("club_id" = "public"."my_club_id"()))
  );

CREATE POLICY "modification joueurs par admin/gerant/coach" ON "public"."joueurs"
  FOR UPDATE
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."joueurs_equipes" "je" WHERE "je"."joueur_id" = "joueurs"."id" AND "public"."est_coach_de_equipe"("je"."equipe_id")))
  );

CREATE POLICY "suppression joueurs par admin/gerant/coach" ON "public"."joueurs"
  FOR DELETE
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."joueurs_equipes" "je" WHERE "je"."joueur_id" = "joueurs"."id" AND "public"."est_coach_de_equipe"("je"."equipe_id")))
  );

DROP POLICY IF EXISTS "lecture joueurs_equipes du club" ON "public"."joueurs_equipes";
CREATE POLICY "lecture joueurs_equipes selon role" ON "public"."joueurs_equipes"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR "public"."est_coach_de_equipe"("equipe_id")
    OR "public"."est_mon_equipe"("equipe_id")
  );

DROP POLICY IF EXISTS "lecture matchs selon role" ON "public"."matchs";
CREATE POLICY "lecture matchs selon role" ON "public"."matchs"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR "public"."est_coach_de_equipe"("equipe_id")
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND "public"."joueur_implique_match"("id"))
  );

DROP POLICY IF EXISTS "lecture sets selon role" ON "public"."sets";
CREATE POLICY "lecture sets selon role" ON "public"."sets"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."matchs" "m" WHERE "m"."id" = "sets"."match_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND "public"."joueur_implique_set"("id"))
  );

DROP POLICY IF EXISTS "lecture rotations selon role" ON "public"."rotations";
CREATE POLICY "lecture rotations selon role" ON "public"."rotations"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."sets" "s" JOIN "public"."matchs" "m" ON "m"."id" = "s"."match_id" WHERE "s"."id" = "rotations"."set_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND "public"."joueur_implique_set"("set_id"))
  );

DROP POLICY IF EXISTS "lecture actions selon role" ON "public"."actions";
CREATE POLICY "lecture actions selon role" ON "public"."actions"
  FOR SELECT
  USING (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()))
    OR (EXISTS (SELECT 1 FROM "public"."sets" "s" JOIN "public"."matchs" "m" ON "m"."id" = "s"."match_id" WHERE "s"."id" = "actions"."set_id" AND "public"."est_coach_de_equipe"("m"."equipe_id")))
    OR (("public"."my_role"() = 'joueur') AND ("club_id" = "public"."my_club_id"()) AND ("joueur_id" = "public"."my_joueur_id"()))
  );

-- ------------------------------------------------------------
-- Migration : 20260823110000_profiles_insert_attribution.sql
-- ------------------------------------------------------------
-- Inscription libre (auth.signUp côté client) : le compte auth existe mais
-- n'a pas encore de ligne "profiles" (club_id y est NOT NULL, on ne peut pas
-- deviner l'attribution). Un admin (ou un gérant, sur son propre club)
-- attribue ensuite le compte à un club/rôle depuis le panel, ce qui insère
-- la ligne profiles directement — d'où le besoin d'une policy INSERT, qui
-- n'existait pas jusqu'ici (les créations passaient uniquement par l'Edge
-- Function admin-users, en service_role, donc hors RLS).
CREATE POLICY "creation profils par admin/gerant" ON "public"."profiles"
  FOR INSERT
  WITH CHECK (
    ("public"."my_role"() = 'admin')
    OR (("public"."my_role"() = 'gerant') AND ("club_id" = "public"."my_club_id"()) AND ("role" <> 'admin'))
  );

COMMIT;
