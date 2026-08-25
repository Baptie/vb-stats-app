-- ============================================================
-- Mise à jour de la base de données PRODUCTION — vb-stats
-- Régénéré le 23/08/2026 après vérification de l'état réel de la prod.
-- ============================================================
--
-- CONTEXTE : la pipeline CI/CD (GitHub Actions -> scp-action) ne
-- déploie que le frontend statique — elle ne touche jamais la base de
-- données. Une première tentative de script (toutes les migrations
-- depuis le début) a échoué : la prod avait DÉJÀ ces migrations
-- appliquées (probablement via une intervention manuelle antérieure) :
--   20260818120000_grant_authenticated_write
--   20260818130000_joueurs_equipes_many_to_many
--   20260818140000_grant_all_tables_authenticated
--   20260818150000_actions_delete_policy (obsolète depuis, non rejouée ici)
--   20260819100000_actions_zone_cible
--   20260819110000_roles_permissions
--   20260819111000_fix_rotations_recursion
-- Vérifié par introspection directe de la prod (colonnes, fonctions,
-- contraintes) le 23/08/2026. Ce script ne contient donc QUE les 4
-- migrations restantes, confirmées absentes de la prod.
--
-- PRÉ-REQUIS déjà vérifié : aucun club n'a plusieurs gérants (la
-- migration coachs_multi_equipes ajoute une contrainte unique 'un seul
-- gérant par club' qui échouerait sinon).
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
