-- Zone visée par l'action, distincte de la zone où se trouvait le joueur :
-- utile pour le service (zone d'arrivée chez l'adversaire) et la passe
-- (zone de destination du ballon pour l'attaquant). NULL pour les autres
-- fondamentaux, où seule la zone du joueur (colonne "zone") a du sens.

ALTER TABLE "public"."actions"
  ADD COLUMN "zone_cible" integer,
  ADD CONSTRAINT "actions_zone_cible_check" CHECK (("zone_cible" IS NULL) OR ("zone_cible" >= 1 AND "zone_cible" <= 6));
