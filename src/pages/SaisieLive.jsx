import React, { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, Cloud, CloudOff, Undo2, Minus, Plus, Flag, RotateCw, Repeat2, SkipForward } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { db } from "../lib/db";
import { pushUnsyncedActions } from "../lib/sync";
import { useOnlineStatus } from "../lib/useOnlineStatus";
import Court from "../components/Court";
import CourtShell from "../components/CourtShell";
import { FONDAMENTAUX, FONDAMENTAL_PAR_CLE, NIVEAU_COULEUR } from "../lib/fondamentaux";

// Service (zone d'arrivée chez l'adversaire) et Passe (zone de destination)
// visent une zone distincte de la position du joueur : une étape de plus.
const NECESSITE_ZONE_CIBLE = ["Service", "Passe"];

function CercleAction({ label, onClick, icon: Icon, background, sousLabel }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1 flex-1 min-w-0 group"
    >
      <span
        className="w-10 h-10 rounded-full flex items-center justify-center shadow-sm transition-all duration-200 group-hover:scale-105 group-active:scale-95"
        style={{
          background: background ?? "#1a2330",
          backdropFilter: "blur(6px)",
          border: background ? "1px solid rgba(255,255,255,0.15)" : "1px solid #232c3a",
          boxShadow: background ? `0 3px 10px -2px ${background}66` : "0 1px 3px rgba(0,0,0,0.2)",
        }}
      >
        {Icon && <Icon size={15} color={background ? "#04202a" : "#7d8998"} />}
      </span>
      <span className="text-[8.5px] text-ink-muted text-center leading-tight">{label}</span>
      {sousLabel && <span className="text-[7px] text-ink-faint -mt-1">{sousLabel}</span>}
    </button>
  );
}

export default function SaisieLive({ currentMatch, profile, onMatchEnded }) {
  const [setActifId, setSetActifId] = useState(currentMatch?.setId ?? null);
  const [setNumero, setSetNumero] = useState(1);
  const [rotation, setRotation] = useState([]);
  const [effectif, setEffectif] = useState([]);
  const [historiqueSets, setHistoriqueSets] = useState([]);
  const [joueurId, setJoueurId] = useState(null);
  const [fondamental, setFondamental] = useState(null);
  const [zoneCible, setZoneCible] = useState(null);
  const [adversaire, setAdversaire] = useState("");
  const [scoreEquipe, setScoreEquipe] = useState(0);
  const [scoreAdversaire, setScoreAdversaire] = useState(0);
  const [confirmerFin, setConfirmerFin] = useState(false);
  const [numeroRotation, setNumeroRotation] = useState(1);
  const [notreService, setNotreService] = useState(null); // null = pas encore renseigné
  const [remplacementOuvert, setRemplacementOuvert] = useState(false);
  const [sortant, setSortant] = useState("");
  const [entrant, setEntrant] = useState("");
  const [changementSet, setChangementSet] = useState(false);
  const online = useOnlineStatus();

  useEffect(() => { setSetActifId(currentMatch?.setId ?? null); }, [currentMatch?.setId]);

  useEffect(() => {
    if (!setActifId) return;
    supabase
      .from("rotations")
      .select("zone, joueur_id, joueurs(nom, numero_maillot)")
      .eq("set_id", setActifId)
      .eq("numero_rotation", 1)
      .then(({ data, error }) => {
        if (error) return console.error("Erreur chargement rotation :", error.message);
        setRotation(
          (data ?? []).map((r) => ({
            zone: r.zone,
            joueur_id: r.joueur_id,
            nom: r.joueurs?.nom,
            numero_maillot: r.joueurs?.numero_maillot,
          }))
        );
        setNumeroRotation(1);
        setNotreService(null);
      });
    supabase.from("sets").select("numero, score_equipe, score_adversaire").eq("id", setActifId).single()
      .then(({ data }) => {
        setSetNumero(data?.numero ?? 1);
        setScoreEquipe(data?.score_equipe ?? 0);
        setScoreAdversaire(data?.score_adversaire ?? 0);
      });
  }, [setActifId]);

  useEffect(() => {
    if (!currentMatch) return;
    supabase.from("matchs").select("adversaire, equipe_id").eq("id", currentMatch.matchId).single()
      .then(({ data }) => {
        setAdversaire(data?.adversaire ?? "");
        if (!data?.equipe_id) return;
        supabase
          .from("joueurs")
          .select("id, nom, numero_maillot, joueurs_equipes!inner(equipe_id)")
          .eq("joueurs_equipes.equipe_id", data.equipe_id)
          .eq("actif", true)
          .order("numero_maillot")
          .then(({ data: js }) => setEffectif(js ?? []));
      });
    supabase.from("sets").select("id, numero, score_equipe, score_adversaire, termine").eq("match_id", currentMatch.matchId).order("numero")
      .then(({ data }) => setHistoriqueSets(data ?? []));
  }, [currentMatch?.matchId, setActifId]);

  // Rotation standard volley : chaque joueur recule d'une zone (2->1, 1->6, etc).
  const tourner = () => {
    setRotation((prev) => prev.map((r) => ({ ...r, zone: r.zone === 1 ? 6 : r.zone - 1 })));
    setNumeroRotation((n) => n + 1);
  };

  const assignmentsByZone = useMemo(() => {
    const m = {};
    rotation.forEach((r) => { m[r.zone] = { numero_maillot: r.numero_maillot, nom: r.nom }; });
    return m;
  }, [rotation]);

  const actionsDuSet = useLiveQuery(
    () => (setActifId ? db.actions.where("set_id").equals(setActifId).reverse().sortBy("horodatage_client") : []),
    [setActifId],
    []
  ) ?? [];
  const enAttente = actionsDuSet.filter((a) => !a.synced).length;

  if (!currentMatch) {
    return (
      <div className="bg-ink-surface border border-ink-border rounded-lg p-4 text-sm text-ink-muted">
        Aucun match en cours — démarre un match depuis l'onglet "Préparation".
      </div>
    );
  }

  const joueurSelectionne = rotation.find((r) => r.joueur_id === joueurId);

  const reset = () => { setJoueurId(null); setFondamental(null); setZoneCible(null); };
  const besoinZoneCible = fondamental && NECESSITE_ZONE_CIBLE.includes(fondamental);
  const panelIndex = !fondamental ? 0 : (besoinZoneCible && zoneCible === null ? 1 : 2);
  const retour = () => {
    if (besoinZoneCible && zoneCible !== null) { setZoneCible(null); return; }
    setFondamental(null);
  };

  const ajusterScore = async (cote, delta) => {
    const champ = cote === "equipe" ? "score_equipe" : "score_adversaire";
    const actuel = cote === "equipe" ? scoreEquipe : scoreAdversaire;
    const nouvelle = Math.max(0, actuel + delta);
    if (cote === "equipe") setScoreEquipe(nouvelle); else setScoreAdversaire(nouvelle);
    await supabase.from("sets").update({ [champ]: nouvelle }).eq("id", setActifId);
  };

  const enregistrer = async (resultatObj) => {
    await db.actions.add({
      id: crypto.randomUUID(),
      club_id: profile.club_id,
      set_id: setActifId,
      joueur_id: joueurId,
      fondamental,
      resultat: resultatObj.label,
      qualite: null,
      zone: joueurSelectionne?.zone ?? null,
      zone_cible: zoneCible > 0 ? zoneCible : null,
      numero_rotation: numeroRotation,
      horodatage_client: new Date().toISOString(),
      synced: 0,
    });
    reset();
    pushUnsyncedActions();

    if (resultatObj.score === "us") {
      ajusterScore("equipe", 1);
      // On tourne quand on récupère le service (on ne servait pas, on gagne l'échange).
      if (notreService === false) { tourner(); setNotreService(true); }
    } else if (resultatObj.score === "them") {
      ajusterScore("adversaire", 1);
      if (notreService === true) setNotreService(false);
    }
  };

  const annulerDerniere = async () => {
    const derniere = actionsDuSet[0];
    if (!derniere) return;
    await db.actions.delete(derniere.id);
    if (derniere.synced) await supabase.from("actions").delete().eq("id", derniere.id);
  };

  const choisirJoueur = (zone) => {
    const r = rotation.find((x) => x.zone === zone);
    if (!r) return;
    setJoueurId(r.joueur_id);
    setFondamental(null);
    setZoneCible(null);
  };

  const idsSurLeTerrain = new Set(rotation.map((r) => r.joueur_id));
  const banc = effectif.filter((j) => !idsSurLeTerrain.has(j.id));

  const remplacer = () => {
    if (!sortant || !entrant) return;
    const joueurEntrant = effectif.find((j) => j.id === entrant);
    setRotation((prev) =>
      prev.map((r) =>
        r.joueur_id === sortant
          ? { ...r, joueur_id: entrant, nom: joueurEntrant?.nom, numero_maillot: joueurEntrant?.numero_maillot }
          : r
      )
    );
    if (joueurId === sortant) setJoueurId(null);
    setSortant("");
    setEntrant("");
    setRemplacementOuvert(false);
  };

  const terminerMatch = async () => {
    await supabase.from("sets").update({ termine: true }).eq("id", setActifId);
    await supabase.from("matchs").update({ statut: "termine" }).eq("id", currentMatch.matchId);
    onMatchEnded?.();
  };

  const setSuivant = async () => {
    setChangementSet(true);
    await supabase.from("sets").update({ termine: true }).eq("id", setActifId);

    const { data: nouveauSet, error } = await supabase
      .from("sets")
      .insert({ club_id: profile.club_id, match_id: currentMatch.matchId, numero: setNumero + 1 })
      .select()
      .single();

    if (error) { setChangementSet(false); return; }

    // Reprend la composition actuelle (avec ses éventuels remplacements) comme départ du set suivant.
    const rotationsRows = rotation.map((r) => ({
      club_id: profile.club_id,
      set_id: nouveauSet.id,
      numero_rotation: 1,
      zone: r.zone,
      joueur_id: r.joueur_id,
    }));
    await supabase.from("rotations").insert(rotationsRows);

    setChangementSet(false);
    setSetActifId(nouveauSet.id);
  };

  const fondamentalCourant = fondamental ? FONDAMENTAL_PAR_CLE[fondamental] : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ink-text">Saisie live</h2>
        <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: online ? "#4ade80" : "#f87171" }}>
          {online ? <Cloud size={13} /> : <CloudOff size={13} />}
          {online ? (enAttente > 0 ? `Synchro… (${enAttente})` : "À jour") : `Hors ligne (${enAttente} en attente)`}
        </div>
      </div>

      {/* Historique des sets précédents */}
      {historiqueSets.filter((s) => s.id !== setActifId).length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {historiqueSets
            .filter((s) => s.id !== setActifId)
            .map((s) => (
              <span
                key={s.id}
                className="px-2 py-0.5 rounded text-[11px] font-medium border border-ink-border bg-ink-surface"
                style={{ color: s.score_equipe > s.score_adversaire ? "#4ade80" : "#f87171" }}
              >
                S{s.numero}: {s.score_equipe}-{s.score_adversaire}
              </span>
            ))}
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[300px_1fr] lg:gap-6 lg:items-start">
        <div className="space-y-4">
          {/* Score en direct */}
          <div className="bg-ink-surface border border-ink-border rounded-lg p-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button onClick={() => ajusterScore("equipe", -1)} className="w-6 h-6 rounded-full bg-ink-surface2 border border-ink-border flex items-center justify-center text-ink-muted hover:text-ink-text transition-colors">
                <Minus size={12} />
              </button>
              <span className="text-2xl font-bold text-ink-text w-8 text-center">{scoreEquipe}</span>
              <button onClick={() => ajusterScore("equipe", 1)} className="w-6 h-6 rounded-full bg-ink-surface2 border border-ink-border flex items-center justify-center text-ink-muted hover:text-ink-text transition-colors">
                <Plus size={12} />
              </button>
            </div>
            <div className="text-[10px] text-ink-muted text-center px-2">
              <div>Set {setNumero}</div>
              <div className="text-ink-faint">vs {adversaire || "Adversaire"}</div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => ajusterScore("adversaire", -1)} className="w-6 h-6 rounded-full bg-ink-surface2 border border-ink-border flex items-center justify-center text-ink-muted hover:text-ink-text transition-colors">
                <Minus size={12} />
              </button>
              <span className="text-2xl font-bold text-ink-text w-8 text-center">{scoreAdversaire}</span>
              <button onClick={() => ajusterScore("adversaire", 1)} className="w-6 h-6 rounded-full bg-ink-surface2 border border-ink-border flex items-center justify-center text-ink-muted hover:text-ink-text transition-colors">
                <Plus size={12} />
              </button>
            </div>
          </div>

          {/* Service / rotation */}
          <div className="flex items-center justify-between text-[11px] text-ink-muted px-1">
            <div className="flex items-center gap-1.5">
              <span>Service :</span>
              {notreService === null ? (
                <span className="flex gap-1">
                  <button onClick={() => setNotreService(true)} className="px-2 py-0.5 rounded bg-ink-surface2 hover:bg-ink-border text-ink-text font-medium transition-colors">Nous</button>
                  <button onClick={() => setNotreService(false)} className="px-2 py-0.5 rounded bg-ink-surface2 hover:bg-ink-border text-ink-text font-medium transition-colors">Eux</button>
                </span>
              ) : (
                <button
                  onClick={() => setNotreService((s) => !s)}
                  className="font-semibold"
                  style={{ color: notreService ? "#4ade80" : "#f87171" }}
                  title="Corriger si besoin"
                >
                  {notreService ? "Nous" : "Eux"}
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => setRemplacementOuvert((o) => !o)} className="flex items-center gap-1 hover:text-ink-text transition-colors" title="Remplacer un joueur">
                <Repeat2 size={11} /> Remplacement
              </button>
              <button onClick={tourner} className="flex items-center gap-1 hover:text-ink-text transition-colors" title="Forcer une rotation">
                <RotateCw size={11} /> Rotation {numeroRotation}
              </button>
            </div>
          </div>

          {remplacementOuvert && (
            <div className="bg-ink-surface border border-ink-border rounded-lg p-3 space-y-2 animate-fadeIn">
              <p className="text-[10px] uppercase tracking-wide text-ink-muted">Remplacement</p>
              <div className="flex items-center gap-2">
                <select value={sortant} onChange={(e) => setSortant(e.target.value)} className="flex-1 text-sm bg-ink-surface2 border border-ink-border rounded-md px-2 py-1.5 text-ink-text">
                  <option value="">Joueur sortant</option>
                  {rotation.map((r) => (
                    <option key={r.joueur_id} value={r.joueur_id}>#{r.numero_maillot} {r.nom} (Z{r.zone})</option>
                  ))}
                </select>
                <select value={entrant} onChange={(e) => setEntrant(e.target.value)} className="flex-1 text-sm bg-ink-surface2 border border-ink-border rounded-md px-2 py-1.5 text-ink-text">
                  <option value="">Joueur entrant</option>
                  {banc.map((j) => (
                    <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>
                  ))}
                </select>
              </div>
              <button
                onClick={remplacer}
                disabled={!sortant || !entrant}
                className="w-full py-2 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] transition-colors disabled:opacity-50"
              >
                Confirmer le remplacement
              </button>
            </div>
          )}

          <Court assignments={assignmentsByZone} onSelect={choisirJoueur} selectedZone={joueurSelectionne?.zone} />
        </div>

        <div className="space-y-4 mt-4 lg:mt-0">
          <div
            className="rounded-2xl p-4 min-h-[136px]"
            style={{
              background: "rgba(19,26,36,0.75)",
              backdropFilter: "blur(14px)",
              border: "1px solid rgba(255,255,255,0.08)",
              boxShadow: "0 4px 24px -8px rgba(0,0,0,0.4)",
            }}
          >
            {!joueurId && (
              <p className="text-xs text-ink-muted text-center py-6">Touche un joueur sur le terrain pour commencer.</p>
            )}

            {joueurId && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  {fondamental && (
                    <button onClick={retour} className="text-ink-faint hover:text-ink-text transition-colors">
                      <ChevronLeft size={16} />
                    </button>
                  )}
                  <button onClick={() => setJoueurId(null)} className="text-[11px] text-ink-muted hover:text-ink-text hover:underline transition-colors">
                    #{joueurSelectionne?.numero_maillot} {joueurSelectionne?.nom}
                  </button>
                  {fondamental && <span className="text-[11px] text-ink-faint">— {fondamental}</span>}
                  {zoneCible > 0 && <span className="text-[11px] text-ink-faint">→ Z{zoneCible}</span>}
                </div>

                <div className="overflow-hidden">
                  <div
                    className="flex"
                    style={{
                      width: "300%",
                      transform: `translateX(-${panelIndex * 33.333}%)`,
                      transition: "transform 320ms cubic-bezier(0.32, 0.72, 0, 1)",
                    }}
                  >
                    <div className="flex" style={{ width: "33.333%" }}>
                      {FONDAMENTAUX.map((f) => (
                        <CercleAction key={f.key} label={f.key} icon={f.icon} onClick={() => setFondamental(f.key)} />
                      ))}
                    </div>
                    <div className="flex items-center justify-center" style={{ width: "33.333%" }}>
                      {besoinZoneCible && (
                        <div className="w-full max-w-[170px] space-y-1.5">
                          <CourtShell
                            flip={fondamental === "Service"}
                            zoneBackground={() => "transparent"}
                            renderZone={(zone) => (
                              <button
                                type="button"
                                onClick={() => setZoneCible(zone)}
                                className="absolute inset-0 flex items-center justify-center hover:bg-white/10 transition-colors"
                              >
                                <span className="text-lg font-bold text-white" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.35)" }}>
                                  {zone}
                                </span>
                              </button>
                            )}
                          />
                          <button onClick={() => setZoneCible(-1)} className="w-full text-[10px] text-ink-muted hover:text-ink-text transition-colors">
                            Non vu / pas renseigné
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex" style={{ width: "33.333%" }}>
                      {fondamentalCourant?.resultats.map((r) => (
                        <CercleAction
                          key={r.label}
                          label={r.label}
                          background={NIVEAU_COULEUR[r.niveau]}
                          onClick={() => enregistrer(r)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] uppercase tracking-wide text-ink-muted">Dernières actions</p>
              {actionsDuSet.length > 0 && (
                <button onClick={annulerDerniere} className="flex items-center gap-1 text-[11px] text-ink-muted hover:text-red-400 transition-colors">
                  <Undo2 size={12} /> Annuler la dernière
                </button>
              )}
            </div>
            {actionsDuSet.length === 0 && <p className="text-xs text-ink-muted">Aucune action saisie pour ce set.</p>}
            <ul className="space-y-1">
              {actionsDuSet.slice(0, 8).map((a) => {
                const j = rotation.find((r) => r.joueur_id === a.joueur_id);
                const Icon = FONDAMENTAL_PAR_CLE[a.fondamental]?.icon;
                const niveau = FONDAMENTAL_PAR_CLE[a.fondamental]?.resultats.find((r) => r.label === a.resultat)?.niveau;
                return (
                  <li key={a.id} className="flex items-center justify-between text-xs px-1 py-1">
                    <span className="flex items-center gap-1.5 text-ink-text">
                      {Icon && <Icon size={12} className="text-ink-muted shrink-0" />}
                      #{j?.numero_maillot ?? "?"} {j?.nom ?? ""} — {a.fondamental} —{" "}
                      <span className="inline-flex items-center gap-1">
                        {niveau && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: NIVEAU_COULEUR[niveau] }} />}
                        {a.resultat}
                      </span>
                    </span>
                    {a.synced ? <Cloud size={12} className="text-accent shrink-0" /> : <Cloud size={12} className="text-ink-faint shrink-0" />}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex items-center justify-between">
            <button
              onClick={setSuivant}
              disabled={changementSet}
              className="flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink-text transition-colors disabled:opacity-50"
            >
              <SkipForward size={13} /> {changementSet ? "Création du set..." : "Set suivant"}
            </button>

            {!confirmerFin ? (
              <button onClick={() => setConfirmerFin(true)} className="flex items-center gap-1.5 text-xs text-ink-muted hover:text-red-400 transition-colors">
                <Flag size={13} /> Terminer le match
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-ink-muted">Terminer le match ?</span>
                <button onClick={terminerMatch} className="font-semibold text-white px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 transition-colors">Oui</button>
                <button onClick={() => setConfirmerFin(false)} className="text-ink-muted hover:text-ink-text px-2.5 py-1 transition-colors">Annuler</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
