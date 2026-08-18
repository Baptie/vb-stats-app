import React, { useMemo } from "react";
import CourtShell, { ZONE_GRID } from "./CourtShell";
import { roleRotation } from "../lib/postes";

// Heatmap terrain : pour un set + un fondamental donnés, montre uniquement
// QUEL POSTE a touché le ballon et OÙ (fréquence par zone), pas le résultat
// de l'action. `actions` doit déjà porter le bon champ "zone" pour le
// fondamental affiché (zone du joueur, ou zone visée pour service/passe) ;
// `libelleFn` personnalise le libellé affiché par touche (rôle de rotation
// par défaut). `flip` bascule sur le rendu "terrain adverse" (filet en bas).
export default function CourtHeatmap({ actions, libelleFn, flip = false }) {
  const libelle = libelleFn ?? ((a) => roleRotation(a.joueur?.poste, a.zone));

  const parZone = useMemo(() => {
    const map = {};
    ZONE_GRID.forEach((z) => { map[z] = { total: 0, roles: new Map() }; });
    actions.forEach((a) => {
      if (!a.zone || !map[a.zone]) return;
      map[a.zone].total++;
      const role = libelle(a);
      map[a.zone].roles.set(role, (map[a.zone].roles.get(role) ?? 0) + 1);
    });
    return map;
  }, [actions, libelle]);

  const maxTotal = Math.max(1, ...Object.values(parZone).map((z) => z.total));

  return (
    <CourtShell
      flip={flip}
      zoneBackground={(zone) => {
        const total = parZone[zone]?.total ?? 0;
        if (total === 0) return "transparent";
        const intensite = total / maxTotal;
        return `rgba(153, 27, 27, ${0.2 + intensite * 0.65})`;
      }}
      renderZone={(zone) => {
        const info = parZone[zone];
        const rolesTries = info ? [...info.roles.entries()].sort((a, b) => b[1] - a[1]) : [];
        return (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
            {info?.total ? (
              <>
                <span className="text-base font-bold text-white" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.4)" }}>
                  {info.total}
                </span>
                <span className="text-[8px] text-white/90 text-center leading-tight max-w-[95%] px-0.5">
                  {rolesTries.slice(0, 2).map(([role, n]) => `${role} ×${n}`).join(", ")}
                  {rolesTries.length > 2 ? " …" : ""}
                </span>
              </>
            ) : (
              <span className="text-xs text-white/40">—</span>
            )}
          </div>
        );
      }}
    />
  );
}
