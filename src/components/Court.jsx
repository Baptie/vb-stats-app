import React from "react";
import CourtShell from "./CourtShell";

// Terrain de rotation : chaque zone affiche le joueur qui y est assigné,
// cliquable pour le sélectionner (saisie live) ou lecture seule (préparation).
export default function Court({ assignments = {}, onSelect, selectedZone }) {
  return (
    <CourtShell
      renderZone={(zone) => {
        const j = assignments[zone];
        const Wrapper = onSelect ? "button" : "div";
        return (
          <Wrapper
            type={onSelect ? "button" : undefined}
            onClick={onSelect && j ? () => onSelect(zone) : undefined}
            className={`absolute inset-0 flex flex-col items-center justify-center gap-0.5 transition-colors ${onSelect && j ? "hover:bg-white/10" : ""}`}
            style={{
              background: selectedZone === zone ? "rgba(255,255,255,0.28)" : "transparent",
              cursor: onSelect && j ? "pointer" : "default",
            }}
          >
            {j ? (
              <>
                <span className="text-sm font-semibold text-white" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}>
                  #{j.numero_maillot}
                </span>
                <span className="text-[9px] text-white/90 truncate max-w-[90%]">{j.nom}</span>
              </>
            ) : (
              <span className="text-xs text-white/50">—</span>
            )}
          </Wrapper>
        );
      }}
    />
  );
}
