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
