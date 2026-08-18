import React from "react";

// Coquille commune du terrain 9m x 9m vu de dessus, une seule moitié de
// terrain. Ligne des 3m continue à 1/3 de la profondeur, avec ses amorces
// pointillées dépassant des lignes de côté. Le rendu de chaque zone (couleur,
// contenu) est délégué à l'appelant via des props.
//
// `flip` : filet en bas au lieu d'en haut, comme si on prolongeait la vue
// au-delà du filet pour montrer le camp adverse (utilisé pour la heatmap du
// service — zone d'arrivée chez l'adversaire).
export const ZONE_GRID = [4, 3, 2, 5, 6, 1];
export const ZONE_GRID_FLIP = [5, 6, 1, 4, 3, 2];

const NET_TEXTURE = {
  backgroundImage:
    "repeating-linear-gradient(90deg, rgba(255,255,255,0.85) 0, rgba(255,255,255,0.85) 1px, transparent 1px, transparent 6px), " +
    "repeating-linear-gradient(0deg, rgba(255,255,255,0.85) 0, rgba(255,255,255,0.85) 1px, transparent 1px, transparent 6px)",
};

function Filet({ flip }) {
  return (
    <div className={`flex ${flip ? "items-start" : "items-end"}`}>
      <div style={{ width: 3, height: 20, background: "#e6ecef" }} />
      <div className="flex-1" style={{ height: 11, border: "1.5px solid rgba(255,255,255,0.9)", ...NET_TEXTURE }} />
      <div style={{ width: 3, height: 20, background: "#e6ecef" }} />
    </div>
  );
}

export default function CourtShell({ zoneBackground, renderZone, flip = false }) {
  const ligne3m = flip ? "66.666%" : "33.333%";
  const zones = flip ? ZONE_GRID_FLIP : ZONE_GRID;
  const gridTemplateRows = flip ? "2fr 1fr" : "1fr 2fr";

  return (
    <div className="w-full max-w-[220px] mx-auto rounded-lg p-3" style={{ background: "#1c6f96" }}>
      {!flip && <Filet flip={flip} />}

      {/* Amorces pointillées de la ligne des 3m, dans le prolongement des lignes de côté */}
      <div className="relative">
        <div className="absolute border-t-2 border-dashed border-white" style={{ top: ligne3m, left: -10, width: 8 }} />
        <div className="absolute border-t-2 border-dashed border-white" style={{ top: ligne3m, right: -10, width: 8 }} />

        {/* Terrain */}
        <div
          className="relative"
          style={{
            aspectRatio: "1 / 1",
            background: "#f2905c",
            borderLeft: "3px solid white",
            borderRight: "3px solid white",
            borderTop: flip ? "3px solid white" : undefined,
            borderBottom: flip ? undefined : "3px solid white",
          }}
        >
          <div className="absolute left-0 right-0 border-t-2 border-white" style={{ top: ligne3m }} />
          <div className="absolute top-0 bottom-0 border-l border-white/60" style={{ left: "33.333%" }} />
          <div className="absolute top-0 bottom-0 border-l border-white/60" style={{ left: "66.666%" }} />

          <div className="absolute inset-0 grid" style={{ gridTemplateRows, gridTemplateColumns: "1fr 1fr 1fr" }}>
            {zones.map((zone) => (
              <div key={zone} className="relative" style={{ background: zoneBackground ? zoneBackground(zone) : "transparent" }}>
                <span className="absolute top-0.5 left-1 text-[8px] text-white/70 z-10">Z{zone}</span>
                {renderZone(zone)}
              </div>
            ))}
          </div>
        </div>
      </div>

      {flip && <Filet flip={flip} />}
    </div>
  );
}
