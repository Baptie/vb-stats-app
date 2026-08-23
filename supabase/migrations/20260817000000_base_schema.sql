-- Schéma de base, reconstruit après un incident de `supabase db reset` en
-- environnement local (la base initiale avait été créée hors du répertoire
-- migrations/, donc jamais trackée). Reconstitue l'état exact tel qu'il
-- existait juste avant la première migration trackée (20260818120000),
-- pour que toute la chaîne de migrations puisse se rejouer à l'identique.

CREATE TABLE "public"."clubs" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "nom" text NOT NULL,
    "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "public"."equipes" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "nom" text NOT NULL,
    "categorie" text,
    "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "public"."joueurs" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "equipe_id" uuid REFERENCES "public"."equipes"("id") ON DELETE SET NULL,
    "nom" text NOT NULL,
    "numero_maillot" integer NOT NULL,
    "poste" text CHECK ("poste" = ANY (ARRAY['Passeur', 'Central', 'Pointu', 'Réceptionneur-attaquant', 'Libéro'])),
    "actif" boolean NOT NULL DEFAULT true,
    "created_at" timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT "joueurs_equipe_id_numero_maillot_key" UNIQUE ("equipe_id", "numero_maillot")
);
CREATE INDEX "idx_joueurs_equipe" ON "public"."joueurs" USING btree ("equipe_id");

CREATE TABLE "public"."saisons" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "equipe_id" uuid NOT NULL REFERENCES "public"."equipes"("id") ON DELETE CASCADE,
    "nom" text NOT NULL,
    "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "public"."matchs" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "equipe_id" uuid NOT NULL REFERENCES "public"."equipes"("id") ON DELETE CASCADE,
    "saison_id" uuid REFERENCES "public"."saisons"("id") ON DELETE SET NULL,
    "adversaire" text NOT NULL,
    "date_match" timestamptz NOT NULL,
    "lieu" text,
    "domicile" boolean NOT NULL DEFAULT true,
    "statut" text NOT NULL DEFAULT 'a_venir' CHECK ("statut" = ANY (ARRAY['a_venir', 'en_cours', 'termine'])),
    "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "idx_matchs_equipe" ON "public"."matchs" USING btree ("equipe_id");

CREATE TABLE "public"."sets" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "match_id" uuid NOT NULL REFERENCES "public"."matchs"("id") ON DELETE CASCADE,
    "numero" integer NOT NULL,
    "score_equipe" integer NOT NULL DEFAULT 0,
    "score_adversaire" integer NOT NULL DEFAULT 0,
    "termine" boolean NOT NULL DEFAULT false,
    "created_at" timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT "sets_match_id_numero_key" UNIQUE ("match_id", "numero")
);
CREATE INDEX "idx_sets_match" ON "public"."sets" USING btree ("match_id");

CREATE TABLE "public"."rotations" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "set_id" uuid NOT NULL REFERENCES "public"."sets"("id") ON DELETE CASCADE,
    "numero_rotation" integer NOT NULL,
    "zone" integer NOT NULL CHECK ("zone" >= 1 AND "zone" <= 6),
    "joueur_id" uuid NOT NULL REFERENCES "public"."joueurs"("id"),
    "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "public"."actions" (
    "id" uuid PRIMARY KEY,
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "set_id" uuid NOT NULL REFERENCES "public"."sets"("id") ON DELETE CASCADE,
    "joueur_id" uuid NOT NULL REFERENCES "public"."joueurs"("id"),
    "fondamental" text NOT NULL CHECK ("fondamental" = ANY (ARRAY['Service', 'Réception', 'Passe', 'Attaque', 'Bloc', 'Défense', 'Erreur'])),
    "resultat" text NOT NULL,
    "qualite" text,
    "zone" integer CHECK ("zone" >= 1 AND "zone" <= 6),
    "numero_rotation" integer,
    "horodatage_client" timestamptz NOT NULL,
    "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "idx_actions_set" ON "public"."actions" USING btree ("set_id");

CREATE TABLE "public"."profiles" (
    "id" uuid PRIMARY KEY REFERENCES "auth"."users"("id") ON DELETE CASCADE,
    "club_id" uuid NOT NULL REFERENCES "public"."clubs"("id") ON DELETE CASCADE,
    "nom" text NOT NULL,
    "role" text NOT NULL,
    "created_at" timestamptz NOT NULL DEFAULT now()
);

-- Fonctions utilisées par toutes les policies RLS (créées ici puisque
-- réutilisées dès la toute première migration trackée).
CREATE OR REPLACE FUNCTION "public"."my_club_id"() RETURNS uuid
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  select club_id from profiles where id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION "public"."my_role"() RETURNS text
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  select role from profiles where id = auth.uid()
$$;

ALTER TABLE "public"."clubs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."equipes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."joueurs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."saisons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."matchs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."sets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."rotations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."actions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;

-- Policy de base minimale pour "saisons" (jamais retravaillée par la suite,
-- table non utilisée par le front actuel).
CREATE POLICY "isolation club - saisons" ON "public"."saisons"
  USING (("public"."my_role"() = 'admin') OR ("club_id" = "public"."my_club_id"()))
  WITH CHECK (("public"."my_role"() = 'admin') OR ("club_id" = "public"."my_club_id"()));

-- Policies de base ("isolation club - X") : reprises volontairement
-- minimales, la migration 20260819110000 les DROP IF EXISTS puis les
-- remplace intégralement par le modèle de rôles définitif.
CREATE POLICY "isolation club - equipes" ON "public"."equipes"
  USING (("club_id" = "public"."my_club_id"())) WITH CHECK (("club_id" = "public"."my_club_id"()));
CREATE POLICY "isolation club - joueurs" ON "public"."joueurs"
  USING (("club_id" = "public"."my_club_id"())) WITH CHECK (("club_id" = "public"."my_club_id"()));
CREATE POLICY "isolation club - matchs" ON "public"."matchs"
  USING (("club_id" = "public"."my_club_id"())) WITH CHECK (("club_id" = "public"."my_club_id"()));
CREATE POLICY "isolation club - sets" ON "public"."sets"
  USING (("club_id" = "public"."my_club_id"())) WITH CHECK (("club_id" = "public"."my_club_id"()));
CREATE POLICY "isolation club - rotations" ON "public"."rotations"
  USING (("club_id" = "public"."my_club_id"())) WITH CHECK (("club_id" = "public"."my_club_id"()));
CREATE POLICY "lecture actions du club" ON "public"."actions"
  FOR SELECT USING (("club_id" = "public"."my_club_id"()));
CREATE POLICY "voir son club" ON "public"."clubs"
  FOR SELECT USING (("id" = "public"."my_club_id"()));
CREATE POLICY "voir les profils de son club" ON "public"."profiles"
  FOR SELECT USING (("club_id" = "public"."my_club_id"()));

GRANT USAGE ON SCHEMA "public" TO "anon", "authenticated", "service_role";
GRANT ALL ON ALL TABLES IN SCHEMA "public" TO "service_role";
GRANT SELECT ON ALL TABLES IN SCHEMA "public" TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT ON TABLES TO "authenticated";
