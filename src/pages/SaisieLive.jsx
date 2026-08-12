import React from "react";
import { Info } from "lucide-react";

// SQUELETTE — la logique de saisie + stockage local (Dexie) + synchro
// sera ajoutée à l'étape "POC de synchronisation hors-ligne" (prochaine étape).
// Ce composant reçoit déjà le match/set en cours pour être prêt à être branché.
export default function SaisieLive({ currentMatch }) {
  if (!currentMatch) {
    return (
      <div className="bg-white border border-gray-200 rounded-lg p-4 text-sm text-gray-500">
        Aucun match en cours — démarre un match depuis l'onglet "Préparation".
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-gray-800">Saisie live</h2>
      <div className="bg-white border border-gray-200 rounded-lg p-4 text-sm text-gray-600 space-y-2">
        <p>Match en cours : <code className="text-xs">{currentMatch.matchId}</code></p>
        <p>Set en cours : <code className="text-xs">{currentMatch.setId}</code></p>
        <div className="flex items-start gap-2 text-[11px] text-gray-400 pt-2 border-t border-gray-100">
          <Info size={14} className="shrink-0 mt-0.5" />
          Écran de saisie en attente du POC hors-ligne (stockage local + file de
          synchronisation). La structure de l'écran reprendra le parcours validé
          dans la maquette basse fidélité (joueur → fondamental → résultat/qualité).
        </div>
      </div>
    </div>
  );
}
