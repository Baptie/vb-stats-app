import React, { useEffect, useMemo, useState } from "react";
import { BarChart2 } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { FONDAMENTAUX, FONDAMENTAL_PAR_CLE } from "../lib/fondamentaux";
import VueEnsemble from "../components/analyse/VueEnsemble";
import DetailMatch from "../components/analyse/DetailMatch";
import StatistiquesGlobalesModal from "../components/analyse/StatistiquesGlobalesModal";

export default function Analyse() {
  const [equipes, setEquipes] = useState([]);
  const [equipeId, setEquipeId] = useState(null);
  const [matchs, setMatchs] = useState([]);
  const [actions, setActions] = useState([]);
  const [zonePasseurInitialParSet, setZonePasseurInitialParSet] = useState({});
  const [loading, setLoading] = useState(true);
  const [statsOuvertes, setStatsOuvertes] = useState(false);

  useEffect(() => {
    supabase.from("equipes").select("id, nom").order("nom").then(({ data, error }) => {
      if (error) return console.error(error.message);
      setEquipes(data ?? []);
      if (data?.length) setEquipeId(data[0].id);
      else setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!equipeId) return;
    setLoading(true);
    supabase
      .from("matchs")
      .select("id, adversaire, date_match, domicile, sets(id, score_equipe, score_adversaire, numero)")
      .eq("equipe_id", equipeId)
      .eq("statut", "termine")
      .order("date_match", { ascending: false })
      .then(async ({ data: matchsData, error }) => {
        if (error) { console.error(error.message); setLoading(false); return; }
        const matchsAvecSets = (matchsData ?? []).map((m) => ({
          id: m.id,
          adversaire: m.adversaire,
          date_match: m.date_match,
          domicile: m.domicile,
          sets: (m.sets ?? []).slice().sort((a, b) => a.numero - b.numero),
        }));
        setMatchs(matchsAvecSets);

        const setIds = matchsAvecSets.flatMap((m) => m.sets.map((s) => s.id));
        if (setIds.length === 0) { setActions([]); setZonePasseurInitialParSet({}); setLoading(false); return; }

        // Zone initiale du passeur par set (numero_rotation=1), nécessaire pour
        // détecter la rotation P1 lors de la reconstruction des zones d'attaque.
        const { data: rotationsData, error: errR } = await supabase
          .from("rotations")
          .select("set_id, zone, joueurs(poste)")
          .in("set_id", setIds)
          .eq("numero_rotation", 1);
        if (errR) console.error(errR.message);
        const zonePasseur = {};
        (rotationsData ?? []).forEach((r) => {
          if (r.joueurs?.poste === "Passeur") zonePasseur[r.set_id] = r.zone;
        });
        setZonePasseurInitialParSet(zonePasseur);

        // PostgREST plafonne les réponses (max_rows) : on pagine tant qu'une
        // page pleine revient, pour ne pas tronquer silencieusement l'historique.
        const PAGE_SIZE = 1000;
        let actionsData = [];
        for (let offset = 0; ; offset += PAGE_SIZE) {
          const { data: page, error: errA } = await supabase
            .from("actions")
            .select("id, set_id, fondamental, resultat, zone, zone_cible, numero_rotation, horodatage_client, joueurs(id, nom, numero_maillot, poste)")
            .in("set_id", setIds)
            .range(offset, offset + PAGE_SIZE - 1);
          if (errA) { console.error(errA.message); break; }
          actionsData = actionsData.concat(page ?? []);
          if (!page || page.length < PAGE_SIZE) break;
        }
        setActions(
          (actionsData ?? []).map((a) => ({
            id: a.id,
            set_id: a.set_id,
            fondamental: a.fondamental,
            resultat: a.resultat,
            zone: a.zone,
            zone_cible: a.zone_cible,
            numero_rotation: a.numero_rotation,
            horodatage_client: a.horodatage_client,
            joueur: a.joueurs,
          }))
        );
        setLoading(false);
      });
  }, [equipeId]);

  // Un match se gagne à la majorité des sets (best of 5).
  const bilan = useMemo(() => {
    let victoires = 0;
    let defaites = 0;
    matchs.forEach((m) => {
      const sg = m.sets.filter((s) => s.score_equipe > s.score_adversaire).length;
      const sp = m.sets.filter((s) => s.score_equipe < s.score_adversaire).length;
      if (sg > sp) victoires++;
      else if (sp > sg) defaites++;
    });
    return { victoires, defaites, totalMatchs: matchs.length, totalActions: actions.length };
  }, [matchs, actions]);

  const fondamentalStats = useMemo(() => {
    return FONDAMENTAUX.map((f) => {
      const actionsF = actions.filter((a) => a.fondamental === f.key);
      const compte = { VF: 0, VC: 0, J: 0, R: 0 };
      actionsF.forEach((a) => {
        const r = f.resultats.find((res) => res.label === a.resultat);
        if (r) compte[r.niveau]++;
      });
      const total = actionsF.length;
      const efficacite = total > 0 ? Math.round(((compte.VF + compte.VC - compte.R) / total) * 100) : 0;
      return { key: f.key, icon: f.icon, total, ...compte, efficacite };
    });
  }, [actions]);

  const joueurStats = useMemo(() => {
    const map = new Map();
    actions.forEach((a) => {
      if (!a.joueur) return;
      if (!map.has(a.joueur.id)) map.set(a.joueur.id, { ...a.joueur, parFondamental: {} });
      const j = map.get(a.joueur.id);
      if (!j.parFondamental[a.fondamental]) {
        j.parFondamental[a.fondamental] = { total: 0, VF: 0, VC: 0, J: 0, R: 0, resultats: {} };
      }
      const stat = j.parFondamental[a.fondamental];
      stat.total++;
      const niveau = FONDAMENTAL_PAR_CLE[a.fondamental]?.resultats.find((r) => r.label === a.resultat)?.niveau;
      if (niveau) stat[niveau]++;
      stat.resultats[a.resultat] = (stat.resultats[a.resultat] ?? 0) + 1;
    });
    return Array.from(map.values());
  }, [actions]);

  if (equipes.length === 0 && !loading) {
    return <div className="bg-ink-surface border border-ink-border rounded-lg p-4 text-sm text-ink-muted">Aucune équipe créée pour l'instant.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ink-text">Analyse</h2>
        {equipes.length > 0 && (
          <select
            value={equipeId ?? ""}
            onChange={(e) => setEquipeId(e.target.value)}
            className="text-xs bg-ink-surface2 border border-ink-border rounded-md px-2 py-1.5 text-ink-text"
          >
            {equipes.map((e) => (
              <option key={e.id} value={e.id}>{e.nom}</option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">Chargement...</p>
      ) : matchs.length === 0 ? (
        <div className="bg-ink-surface border border-ink-border rounded-lg p-4 text-sm text-ink-muted">
          Aucun match terminé pour cette équipe.
        </div>
      ) : (
        <>
          <div className="lg:grid lg:grid-cols-[1fr_1.4fr] lg:gap-6 lg:items-start">
            {/* Overview — toujours visible en haut */}
            <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-ink-text">Vue d'ensemble</h3>
                <button
                  onClick={() => setStatsOuvertes(true)}
                  className="flex items-center gap-1.5 text-xs font-medium bg-accent hover:bg-accent-hover text-[#04202a] px-3 py-1.5 rounded-md transition-colors"
                >
                  <BarChart2 size={13} /> Statistiques globales
                </button>
              </div>
              <VueEnsemble bilan={bilan} matchs={matchs} />
            </div>

            {/* Détail d'un match — toujours visible */}
            <div className="bg-ink-surface border border-ink-border rounded-lg p-4 mt-4 lg:mt-0">
              <h3 className="text-sm font-semibold text-ink-text mb-3">Détail d'un match</h3>
              <DetailMatch
                key={equipeId}
                matchs={matchs}
                actions={actions}
                zonePasseurInitialParSet={zonePasseurInitialParSet}
              />
            </div>
          </div>

          {statsOuvertes && (
            <StatistiquesGlobalesModal
              fondamentalStats={fondamentalStats}
              joueurStats={joueurStats}
              onClose={() => setStatsOuvertes(false)}
            />
          )}
        </>
      )}
    </div>
  );
}
