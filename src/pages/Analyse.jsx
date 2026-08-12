import React from "react";
import { Info } from "lucide-react";

// SQUELETTE — les vraies requêtes d'agrégation (efficacité attaque,
// % réception, répartition par rotation/zone) seront ajoutées une fois
// que des actions réelles existent en base (après l'écran de saisie live).
export default function Analyse() {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-gray-800">Analyse post-match</h2>
      <div className="bg-white border border-gray-200 rounded-lg p-4 text-sm text-gray-500">
        <div className="flex items-start gap-2 text-[11px] text-gray-400">
          <Info size={14} className="shrink-0 mt-0.5" />
          Écran à brancher une fois que des actions réelles auront été saisies
          (dépend de l'écran de saisie live). Reprendra la structure de la
          maquette basse fidélité : indicateurs par fondamental, répartition
          par rotation et par zone.
        </div>
      </div>
    </div>
  );
}
