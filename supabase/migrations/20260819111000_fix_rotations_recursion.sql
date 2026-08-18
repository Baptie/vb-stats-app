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
