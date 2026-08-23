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
