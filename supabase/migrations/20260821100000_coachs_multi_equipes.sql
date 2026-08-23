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
