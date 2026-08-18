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
