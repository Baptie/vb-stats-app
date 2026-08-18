-- La saisie live permet d'annuler la dernière action tapée par erreur. Le
-- schéma n'avait qu'INSERT/UPDATE/SELECT sur "actions" (pas de DELETE) :
-- sans cette policy, la suppression est bloquée par RLS malgré le GRANT.

CREATE POLICY "suppression actions par statisticien/admin" ON "public"."actions"
  FOR DELETE
  USING (("club_id" = "public"."my_club_id"()) AND ("public"."my_role"() = ANY (ARRAY['statisticien'::"text", 'admin'::"text"])));
