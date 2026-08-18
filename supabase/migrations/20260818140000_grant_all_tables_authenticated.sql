-- Remplace l'octroi table par table (fastidieux et facile à oublier pour une
-- nouvelle table) par un GRANT global sur le schéma, plus un défaut pour les
-- tables futures. La sécurité réelle reste portée par les policies RLS
-- "isolation club - *" déjà en place ; ce GRANT ne fait que lever le verrou
-- de privilège Postgres qui bloquait ces policies en écriture.

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public" TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "authenticated";
