-- service_role a l'attribut BYPASSRLS mais a quand même besoin des GRANTs
-- Postgres standards sur les tables (l'un ne dispense pas de l'autre). Sans
-- ça, la clé service_role (utilisée par les Edge Functions, ex. création de
-- comptes admin) se heurte à "permission denied for table" malgré le
-- contournement RLS.

GRANT USAGE ON SCHEMA "public" TO "service_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "service_role";
