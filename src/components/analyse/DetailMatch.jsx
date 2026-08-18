import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { FONDAMENTAUX, FONDAMENTAL_PAR_CLE, NIVEAU_COULEUR } from "../../lib/fondamentaux";
import { posteLabel, zoneAttaque, zoneApresRotations } from "../../lib/postes";
import CourtHeatmap from "../CourtHeatmap";

// Service et Passe visent une zone différente de la position du joueur (zone
// d'arrivée / de destination) : la heatmap doit utiliser zone_cible pour ces
// deux fondamentaux, pas la zone du joueur.
const FONDAMENTAUX_ZONE_CIBLE = ["Service", "Passe"];

const SOUS_TITRE_HEATMAP = {
  Service: "zone d'arrivée chez l'adversaire",
  Passe: "zone de destination de la passe",
};

export default function DetailMatch({ matchs, actions, zonePasseurInitialParSet = {} }) {
  const [matchId, setMatchId] = useState(matchs[0]?.id ?? null);
  const [setNumero, setSetNumero] = useState(1);
  const [fondamental, setFondamental] = useState("Attaque");
  const [journalOuvert, setJournalOuvert] = useState(false);
  const [filtreJoueur, setFiltreJoueur] = useState("");

  const match = matchs.find((m) => m.id === matchId);
  const sets = useMemo(() => (match?.sets ?? []).slice().sort((a, b) => a.numero - b.numero), [match]);

  useEffect(() => { setSetNumero(sets[0]?.numero ?? 1); }, [matchId]); // eslint-disable-line react-hooks/exhaustive-deps

  const setCourant = sets.find((s) => s.numero === setNumero) ?? sets[0];
  const actionsSet = useMemo(
    () => actions.filter((a) => a.set_id === setCourant?.id),
    [actions, setCourant]
  );

  const zonePasseurInitiale = zonePasseurInitialParSet[setCourant?.id];

  // Zone affichée dans la heatmap : zone visée pour service/passe, zone
  // d'attaque reconstruite (poste + rotation P1) pour attaque, sinon la zone
  // réelle du joueur au moment de l'action.
  const actionsHeatmap = useMemo(() => {
    const brutes = actionsSet.filter((a) => a.fondamental === fondamental);
    if (FONDAMENTAUX_ZONE_CIBLE.includes(fondamental)) {
      return brutes.map((a) => ({ ...a, zone: a.zone_cible }));
    }
    if (fondamental === "Attaque") {
      return brutes.map((a) => {
        const enP1 = zonePasseurInitiale != null
          && zoneApresRotations(zonePasseurInitiale, a.numero_rotation - 1) === 1;
        return { ...a, zone: zoneAttaque(a.joueur?.poste, a.zone, enP1) };
      });
    }
    return brutes;
  }, [actionsSet, fondamental, zonePasseurInitiale]);

  const sansZoneRenseignee = FONDAMENTAUX_ZONE_CIBLE.includes(fondamental)
    ? actionsHeatmap.filter((a) => !a.zone).length
    : 0;

  const joueursSet = useMemo(() => {
    const map = new Map();
    actionsSet.forEach((a) => a.joueur && map.set(a.joueur.id, a.joueur));
    return Array.from(map.values()).sort((a, b) => a.numero_maillot - b.numero_maillot);
  }, [actionsSet]);

  const journalFiltre = actionsSet
    .filter((a) => !filtreJoueur || a.joueur?.id === filtreJoueur)
    .slice()
    .sort((a, b) => new Date(b.horodatage_client) - new Date(a.horodatage_client));

  if (!match) return <p className="text-xs text-ink-muted">Aucun match disponible.</p>;

  const setsGagnes = sets.filter((s) => s.score_equipe > s.score_adversaire).length;
  const setsPerdus = sets.length - setsGagnes;
  const matchGagne = setsGagnes > setsPerdus;

  const synthese = FONDAMENTAUX.map((f) => {
    const acts = actionsSet.filter((a) => a.fondamental === f.key);
    const compte = { VF: 0, VC: 0, J: 0, R: 0 };
    acts.forEach((a) => {
      const r = f.resultats.find((res) => res.label === a.resultat);
      if (r) compte[r.niveau]++;
    });
    const total = acts.length;
    const efficacite = total > 0 ? Math.round(((compte.VF + compte.VC - compte.R) / total) * 100) : null;
    return { key: f.key, icon: f.icon, total, efficacite };
  });

  return (
    <div className="space-y-4">
      <select
        value={matchId}
        onChange={(e) => setMatchId(e.target.value)}
        className="w-full text-sm bg-ink-surface2 border border-ink-border rounded-md px-2 py-1.5 text-ink-text"
      >
        {matchs.map((m) => {
          const sg = (m.sets ?? []).filter((s) => s.score_equipe > s.score_adversaire).length;
          const sp = (m.sets ?? []).length - sg;
          return (
            <option key={m.id} value={m.id}>
              {new Date(m.date_match).toLocaleDateString("fr-FR")} — vs {m.adversaire} ({sg}-{sp})
            </option>
          );
        })}
      </select>

      <div className="flex items-center gap-1.5 flex-wrap">
        {sets.map((s) => {
          const gagne = s.score_equipe > s.score_adversaire;
          const selectionne = s.numero === setNumero;
          return (
            <button
              key={s.id}
              onClick={() => setSetNumero(s.numero)}
              className="px-2 py-1 rounded-md text-[11px] font-medium border transition-colors"
              style={{
                borderColor: selectionne ? "#22d3ee" : "#232c3a",
                background: selectionne ? "rgba(34,211,238,0.10)" : "#131a24",
                color: gagne ? "#4ade80" : "#f87171",
              }}
            >
              S{s.numero}: {s.score_equipe}-{s.score_adversaire}
            </button>
          );
        })}
        <span
          className="ml-auto px-2 py-1 rounded-md text-[11px] font-semibold text-white"
          style={{ background: matchGagne ? "#16a34a" : "#dc2626" }}
        >
          {matchGagne ? "Victoire" : "Défaite"} {setsGagnes}-{setsPerdus}
        </span>
      </div>

      {/* Heatmap — visualisation principale */}
      <div>
        <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1.5">
          Heatmap — Set {setNumero} · {SOUS_TITRE_HEATMAP[fondamental] ?? "quel poste a touché, et où"}
        </p>
        <div className="flex mb-2">
          {FONDAMENTAUX.map((f) => (
            <button
              key={f.key}
              onClick={() => setFondamental(f.key)}
              className="flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded-md transition-colors"
              style={{ background: fondamental === f.key ? "rgba(34,211,238,0.10)" : "transparent" }}
            >
              <f.icon size={14} color={fondamental === f.key ? "#22d3ee" : "#7d8998"} />
              <span className="text-[9px]" style={{ color: fondamental === f.key ? "#22d3ee" : "#7d8998" }}>{f.key}</span>
            </button>
          ))}
        </div>
        <CourtHeatmap
          actions={actionsHeatmap}
          flip={fondamental === "Service"}
          libelleFn={FONDAMENTAUX_ZONE_CIBLE.includes(fondamental) ? (a) => posteLabel(a.joueur?.poste) : undefined}
        />
        <p className="text-[10px] text-ink-faint text-center mt-1">
          {actionsHeatmap.length} action{actionsHeatmap.length > 1 ? "s" : ""} de {fondamental.toLowerCase()} sur ce set
          {sansZoneRenseignee > 0 && ` (${sansZoneRenseignee} sans zone renseignée)`}
        </p>
      </div>

      {/* Résumé très synthétique */}
      <div>
        <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1.5">Résumé synthétique — Set {setNumero}</p>
        <div className="rounded-lg border border-ink-border overflow-hidden">
          {synthese.map((s, i) => (
            <div
              key={s.key}
              className="flex items-center justify-between px-3 py-1.5 text-xs"
              style={{ background: i % 2 === 0 ? "#131a24" : "#0f1520" }}
            >
              <span className="flex items-center gap-1.5 text-ink-text">
                <s.icon size={12} className="text-ink-muted" /> {s.key}
              </span>
              <span className="flex items-center gap-3 text-ink-muted">
                <span>{s.total} touche{s.total > 1 ? "s" : ""}</span>
                <span
                  className="font-semibold w-10 text-right"
                  style={{ color: s.efficacite === null ? "#4b5768" : s.efficacite >= 40 ? "#4ade80" : s.efficacite >= 15 ? "#eab308" : "#f87171" }}
                >
                  {s.efficacite === null ? "—" : `${s.efficacite}%`}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Journal — secondaire */}
      <div>
        <button
          onClick={() => setJournalOuvert((o) => !o)}
          className="w-full flex items-center justify-between text-[11px] text-ink-muted hover:text-ink-text transition-colors py-1"
        >
          Journal des actions ({actionsSet.length})
          <ChevronDown size={13} className={`transition-transform ${journalOuvert ? "rotate-180" : ""}`} />
        </button>
        {journalOuvert && (
          <div className="space-y-2 pt-1 animate-fadeIn">
            <select
              value={filtreJoueur}
              onChange={(e) => setFiltreJoueur(e.target.value)}
              className="w-full text-xs bg-ink-surface2 border border-ink-border rounded-md px-2 py-1.5 text-ink-text"
            >
              <option value="">Tous les joueurs</option>
              {joueursSet.map((j) => <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>)}
            </select>
            <ul className="max-h-56 overflow-y-auto space-y-0.5">
              {journalFiltre.map((a) => {
                const niveau = FONDAMENTAL_PAR_CLE[a.fondamental]?.resultats.find((r) => r.label === a.resultat)?.niveau;
                return (
                  <li key={a.id} className="flex items-center justify-between text-[11px] px-1.5 py-1 rounded hover:bg-ink-surface2 transition-colors">
                    <span className="text-ink-text">#{a.joueur?.numero_maillot} {a.joueur?.nom} — {a.fondamental}</span>
                    <span className="flex items-center gap-1 text-ink-muted">
                      {niveau && <span className="w-1.5 h-1.5 rounded-full" style={{ background: NIVEAU_COULEUR[niveau] }} />}
                      {a.resultat}
                    </span>
                  </li>
                );
              })}
              {journalFiltre.length === 0 && <p className="text-xs text-ink-muted py-2">Aucune action.</p>}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
