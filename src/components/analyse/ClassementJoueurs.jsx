import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { NIVEAU_COULEUR } from "../../lib/fondamentaux";

const MIN_ACTIONS = 5;

function classer(joueurStats, fondamental, calcul) {
  return joueurStats
    .map((j) => {
      const stat = j.parFondamental[fondamental];
      if (!stat || stat.total < MIN_ACTIONS) return null;
      return { joueur: j, valeur: calcul(stat), stat };
    })
    .filter(Boolean)
    .sort((a, b) => b.valeur - a.valeur)
    .slice(0, 5);
}

function Classement({ titre, lignes, suffixe = "%" }) {
  if (lignes.length === 0) return null;
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1">{titre}</p>
      <ul className="space-y-0.5">
        {lignes.map(({ joueur, valeur, stat }, i) => (
          <li key={joueur.id} className="flex items-center justify-between text-xs px-1.5 py-1">
            <span className="text-ink-text">
              <span className="text-ink-faint mr-1">{i + 1}.</span>
              #{joueur.numero_maillot} {joueur.nom}
            </span>
            <span className="text-ink-muted">
              {valeur.toFixed(0)}{suffixe} <span className="text-ink-faint">({stat.total})</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ClassementJoueurs({ joueurStats }) {
  const [ouvert, setOuvert] = useState(null);

  const topAttaquants = classer(joueurStats, "Attaque", (s) => ((s.resultats.Point ?? 0) / s.total) * 100);
  const topServeurs = classer(joueurStats, "Service", (s) => ((s.resultats.Ace ?? 0) / s.total) * 100);
  const topReceptionneurs = classer(
    joueurStats,
    "Réception",
    (s) => (((s.resultats.Parfait ?? 0) + (s.resultats.Bon ?? 0)) / s.total) * 100
  );

  if (joueurStats.length === 0) {
    return <p className="text-xs text-ink-muted">Aucune action saisie.</p>;
  }

  return (
    <div className="space-y-4">
      <Classement titre="Top attaquants (% Point)" lignes={topAttaquants} />
      <Classement titre="Top serveurs (% Ace)" lignes={topServeurs} />
      <Classement titre="Top réceptionneurs (% Parfait + Bon)" lignes={topReceptionneurs} />

      <div>
        <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1">Fiches joueurs</p>
        <ul className="space-y-1">
          {joueurStats
            .slice()
            .sort((a, b) => a.numero_maillot - b.numero_maillot)
            .map((j) => (
              <li key={j.id} className="rounded bg-ink-surface2 overflow-hidden">
                <button
                  onClick={() => setOuvert(ouvert === j.id ? null : j.id)}
                  className="w-full flex items-center justify-between px-2 py-1.5 text-xs text-ink-text"
                >
                  <span>#{j.numero_maillot} {j.nom} <span className="text-[10px] text-ink-muted">{j.poste}</span></span>
                  <ChevronDown size={13} className={`text-ink-faint transition-transform ${ouvert === j.id ? "rotate-180" : ""}`} />
                </button>
                {ouvert === j.id && (
                  <div className="px-2 pb-2 space-y-1">
                    {Object.entries(j.parFondamental).map(([fond, stat]) => (
                      <div key={fond} className="flex items-center gap-2 text-[11px]">
                        <span className="w-16 text-ink-muted shrink-0">{fond}</span>
                        <div className="flex-1 h-2 rounded-full overflow-hidden bg-ink-border flex">
                          {["VF", "VC", "J", "R"].map((n) =>
                            stat[n] > 0 ? (
                              <div key={n} style={{ width: `${(stat[n] / stat.total) * 100}%`, background: NIVEAU_COULEUR[n] }} />
                            ) : null
                          )}
                        </div>
                        <span className="text-ink-faint w-8 text-right shrink-0">{stat.total}</span>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}
