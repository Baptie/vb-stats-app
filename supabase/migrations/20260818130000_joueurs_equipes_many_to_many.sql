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
