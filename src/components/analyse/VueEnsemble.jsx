import React from "react";

export default function VueEnsemble({ bilan, matchs }) {
  const tauxVictoire = bilan.totalMatchs > 0 ? Math.round((bilan.victoires / bilan.totalMatchs) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-ink-surface2 rounded-lg py-3">
          <div className="text-2xl font-bold text-green-400">{bilan.victoires}</div>
          <div className="text-[10px] text-green-400/70 uppercase tracking-wide">Victoires</div>
        </div>
        <div className="bg-ink-surface2 rounded-lg py-3">
          <div className="text-2xl font-bold text-red-400">{bilan.defaites}</div>
          <div className="text-[10px] text-red-400/70 uppercase tracking-wide">Défaites</div>
        </div>
        <div className="bg-ink-surface2 rounded-lg py-3">
          <div className="text-2xl font-bold text-ink-text">{bilan.totalMatchs}</div>
          <div className="text-[10px] text-ink-muted uppercase tracking-wide">Matchs</div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] text-ink-muted mb-1">
          <span>Taux de victoire</span>
          <span>{tauxVictoire}%</span>
        </div>
        <div className="h-2 rounded-full bg-red-400/20 overflow-hidden">
          <div className="h-full bg-green-400" style={{ width: `${tauxVictoire}%` }} />
        </div>
      </div>

      <div>
        <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1.5">Derniers matchs</p>
        <ul className="space-y-1">
          {matchs.slice(0, 6).map((m) => {
            const setsGagnes = m.sets.filter((s) => s.score_equipe > s.score_adversaire).length;
            const setsPerdus = m.sets.filter((s) => s.score_equipe < s.score_adversaire).length;
            const gagne = setsGagnes > setsPerdus;
            return (
              <li key={m.id} className="flex items-center justify-between text-xs px-2 py-1.5 rounded bg-ink-surface2">
                <span className="flex items-center gap-2 text-ink-text">
                  <span
                    className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                    style={{ background: gagne ? "#16a34a" : "#dc2626" }}
                  >
                    {gagne ? "V" : "D"}
                  </span>
                  {m.adversaire}
                </span>
                <span className="text-ink-muted">
                  {setsGagnes}-{setsPerdus} · {new Date(m.date_match).toLocaleDateString("fr-FR")}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
