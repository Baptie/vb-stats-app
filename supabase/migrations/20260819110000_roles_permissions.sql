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
