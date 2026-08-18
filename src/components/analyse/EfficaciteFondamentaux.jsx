import React from "react";
import { NIVEAU_COULEUR } from "../../lib/fondamentaux";

const NIVEAUX = ["VF", "VC", "J", "R"];

export default function EfficaciteFondamentaux({ stats }) {
  return (
    <div className="space-y-3">
      {stats.map((s) => (
        <div key={s.key}>
          <div className="flex items-center justify-between mb-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-ink-text">
              <s.icon size={13} className="text-ink-muted" /> {s.key}
            </span>
            <span
              className="text-xs font-semibold"
              style={{ color: s.efficacite >= 40 ? "#4ade80" : s.efficacite >= 15 ? "#eab308" : "#f87171" }}
            >
              {s.total > 0 ? `${s.efficacite}%` : "—"}
            </span>
          </div>
          <div className="h-3 rounded-full overflow-hidden bg-ink-surface2 flex">
            {s.total === 0 ? (
              <div className="w-full h-full" />
            ) : (
              NIVEAUX.map((n) =>
                s[n] > 0 ? (
                  <div key={n} style={{ width: `${(s[n] / s.total) * 100}%`, background: NIVEAU_COULEUR[n] }} />
                ) : null
              )
            )}
          </div>
          <div className="text-[10px] text-ink-faint mt-0.5">{s.total} action{s.total > 1 ? "s" : ""}</div>
        </div>
      ))}
    </div>
  );
}
