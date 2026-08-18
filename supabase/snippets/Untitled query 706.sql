grant usage on schema public to authenticated, anon;
grant select on all tables in schema public to authenticated;

-- Pour que les futures tables créées héritent aussi des droits automatiquement
alter default privileges in schema public grant select on tables to authenticated;