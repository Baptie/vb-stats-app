import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { Check, ChevronRight, AlertTriangle } from "lucide-react";
import { posteLabel } from "../lib/postes";
import { messageErreur } from "../lib/errors";
import Court from "../components/Court";

// Ordre fixe des postes sur le terrain autour du passeur (sens de rotation).
// offset = décalage de zone par rapport à la zone du passeur.
const POSTES_ROTATION = [
  { key: "passeur", label: "Passeur", offset: 0, baseAttendu: "Passeur" },
  { key: "r4_avant", label: "R4 Avant", offset: 1, baseAttendu: "Réceptionneur-attaquant" },
  { key: "central_avant", label: "Central Avant", offset: 2, baseAttendu: "Central" },
  { key: "pointu", label: "Pointu", offset: 3, baseAttendu: "Pointu" },
  { key: "r4_arriere", label: "R4 Arrière", offset: 4, baseAttendu: "Réceptionneur-attaquant" },
  { key: "central_arriere", label: "Central Arrière", offset: 5, baseAttendu: "Central" },
];
const zonePourOffset = (zonePasseur, offset) => (((zonePasseur - 1 + offset) % 6) + 6) % 6 + 1;

export default function Preparation({ profile, onMatchStarted }) {
  const [equipes, setEquipes] = useState([]);
  const [equipeId, setEquipeId] = useState(null);
  const [joueurs, setJoueurs] = useState([]);
  const [titulaires, setTitulaires] = useState({});
  const [zonePasseur, setZonePasseur] = useState(1);
  const [posteAssignments, setPosteAssignments] = useState({});
  const [liberoId, setLiberoId] = useState("");
  const [adversaire, setAdversaire] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const chargerEquipes = (selectionnerPremiere) => {
    supabase
      .from("equipes")
      .select("id, nom")
      .order("nom")
      .then(({ data, error }) => {
        if (error) return setError(messageErreur(error.message));
        setEquipes(data);
        if (selectionnerPremiere && data?.length) setEquipeId(data[0].id);
      });
  };

  // Charger les équipes du club
  useEffect(() => {
    chargerEquipes(true);
  }, []);

  // Charger les joueurs de l'équipe sélectionnée (rattachement via joueurs_equipes)
  useEffect(() => {
    if (!equipeId) { setJoueurs([]); return; }
    supabase
      .from("joueurs")
      .select("id, nom, numero_maillot, poste, actif, joueurs_equipes!inner(equipe_id)")
      .eq("joueurs_equipes.equipe_id", equipeId)
      .eq("actif", true)
      .order("numero_maillot")
      .then(({ data, error }) => {
        if (error) return setError(messageErreur(error.message));
        setJoueurs(data);
        // Les 6 premiers cochés par défaut comme titulaires
        const t = {};
        data.forEach((j, i) => (t[j.id] = i < 6));
        setTitulaires(t);
        setPosteAssignments({});
        setLiberoId("");
        setZonePasseur(1);
      });
  }, [equipeId]);

  const toggle = (id) => setTitulaires((t) => ({ ...t, [id]: !t[id] }));

  const assignerPoste = (key, joueurId) =>
    setPosteAssignments((p) => ({ ...p, [key]: joueurId }));

  const titulairesListe = joueurs.filter((j) => titulaires[j.id]);
  const joueursParId = Object.fromEntries(joueurs.map((j) => [j.id, j]));

  const centralArrierePoste = POSTES_ROTATION.find((p) => p.key === "central_arriere");
  const zoneCentralArriere = zonePourOffset(zonePasseur, centralArrierePoste.offset);
  const centralArriereDoitServir = zoneCentralArriere === 1;
  const utiliserLibero = Boolean(liberoId) && !centralArriereDoitServir;

  const assignmentsByZone = Object.fromEntries(
    POSTES_ROTATION.map((p) => {
      const zone = zonePourOffset(zonePasseur, p.offset);
      const joueurId = p.key === "central_arriere" && utiliserLibero ? liberoId : posteAssignments[p.key];
      return [zone, joueursParId[joueurId] ?? null];
    })
  );

  const demarrerMatch = async () => {
    setError(null);
    const assignes = POSTES_ROTATION.map((p) => posteAssignments[p.key]);
    if (assignes.some((id) => !id)) {
      setError("Assigne un joueur à chacun des 6 postes avant de démarrer.");
      return;
    }
    if (new Set(assignes).size !== assignes.length) {
      setError("Un même joueur ne peut pas occuper deux postes.");
      return;
    }
    setSaving(true);

    const { data: match, error: errMatch } = await supabase
      .from("matchs")
      .insert({
        club_id: profile.club_id,
        equipe_id: equipeId,
        adversaire,
        date_match: new Date().toISOString(),
        statut: "en_cours",
      })
      .select()
      .single();

    if (errMatch) { setError(messageErreur(errMatch.message)); setSaving(false); return; }

    const { data: set, error: errSet } = await supabase
      .from("sets")
      .insert({ club_id: profile.club_id, match_id: match.id, numero: 1 })
      .select()
      .single();

    if (errSet) { setError(messageErreur(errSet.message)); setSaving(false); return; }

    const rotationsRows = POSTES_ROTATION.map((p) => ({
      club_id: profile.club_id,
      set_id: set.id,
      numero_rotation: 1,
      zone: zonePourOffset(zonePasseur, p.offset),
      joueur_id: p.key === "central_arriere" && utiliserLibero ? liberoId : posteAssignments[p.key],
    }));
    const { error: errRot } = await supabase.from("rotations").insert(rotationsRows);
    if (errRot) { setError(messageErreur(errRot.message)); setSaving(false); return; }

    setSaving(false);
    onMatchStarted({ matchId: match.id, setId: set.id });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-ink-text">Préparation de match</h2>
        <p className="text-[11px] text-ink-muted">Connecté en tant que {profile.nom} ({profile.role})</p>
      </div>

      <div className="lg:grid lg:grid-cols-[1fr_1.3fr] lg:gap-6 lg:items-start">
        <div className="space-y-5">
          <div className="bg-ink-surface border border-ink-border rounded-lg p-4 space-y-3">
            <div>
              <label className="text-xs text-ink-muted">Équipe</label>
              <select
                value={equipeId ?? ""}
                onChange={(e) => setEquipeId(e.target.value)}
                className="w-full mt-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text focus:outline-none focus:border-accent transition-colors"
              >
                {equipes.length === 0 && <option value="">Aucune équipe — crée-la depuis l'onglet Gestion</option>}
                {equipes.map((e) => (
                  <option key={e.id} value={e.id}>{e.nom}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-ink-muted">Adversaire</label>
              <input
                value={adversaire}
                onChange={(e) => setAdversaire(e.target.value)}
                placeholder="ex. US Rivière"
                className="w-full mt-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text placeholder:text-ink-faint focus:outline-none focus:border-accent transition-colors"
              />
            </div>
          </div>

          <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
            <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-2">Feuille de match</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              {joueurs.map((j) => (
                <button
                  key={j.id}
                  onClick={() => toggle(j.id)}
                  className="flex items-center justify-between py-1.5 px-2 rounded text-sm text-left transition-colors"
                  style={{ background: titulaires[j.id] ? "rgba(34,211,238,0.10)" : "transparent" }}
                >
                  <span className="text-ink-text">#{j.numero_maillot} {j.nom} <span className="text-[11px] text-ink-muted">{posteLabel(j.poste)}</span></span>
                  <span
                    className="w-4 h-4 rounded-sm flex items-center justify-center"
                    style={{ border: `1.5px solid ${titulaires[j.id] ? "#22d3ee" : "#4b5768"}` }}
                  >
                    {titulaires[j.id] && <Check size={11} color="#22d3ee" />}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5 mt-5 lg:mt-0">
          <div className="bg-ink-surface border border-ink-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-wide text-ink-muted">Rotation de départ</p>
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] text-ink-muted">Zone du passeur</label>
                <select
                  value={zonePasseur}
                  onChange={(e) => setZonePasseur(Number(e.target.value))}
                  className="text-sm py-1 px-1.5 bg-ink-surface2 border border-ink-border rounded-md text-ink-text"
                >
                  {[1, 2, 3, 4, 5, 6].map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </div>
            </div>

            <Court assignments={assignmentsByZone} />

            <div className="grid grid-cols-2 gap-3">
              {POSTES_ROTATION.map((p) => {
                const joueurId = posteAssignments[p.key] ?? "";
                const joueur = joueursParId[joueurId];
                const zone = zonePourOffset(zonePasseur, p.offset);
                const mismatch = joueur && joueur.poste !== p.baseAttendu;
                return (
                  <div key={p.key} className="flex flex-col gap-1">
                    <span className="text-[11px] text-ink-muted">{p.label} <span className="text-ink-faint">— zone {zone}</span></span>
                    <select
                      value={joueurId}
                      onChange={(e) => assignerPoste(p.key, e.target.value)}
                      className="w-full text-sm py-2 px-2 rounded-md bg-ink-surface2 text-ink-text"
                      style={{ border: `1.5px solid ${mismatch ? "#f59e0b" : "#232c3a"}` }}
                    >
                      <option value="">—</option>
                      {titulairesListe.map((j) => (
                        <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>
                      ))}
                    </select>
                    {mismatch && (
                      <span className="flex items-center gap-1 text-[11px] text-amber-400">
                        <AlertTriangle size={11} /> {joueur.nom} joue habituellement {posteLabel(joueur.poste)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-1 pt-1 border-t border-ink-border">
              <span className="text-[11px] text-ink-muted pt-2">
                Libéro
                {liberoId && (
                  <span className="text-ink-faint">
                    {" — "}
                    {utiliserLibero
                      ? `entre à la place du central arrière (zone ${zoneCentralArriere})`
                      : "n'entre pas (le central arrière sert)"}
                  </span>
                )}
              </span>
              <select
                value={liberoId}
                onChange={(e) => setLiberoId(e.target.value)}
                className="w-full text-sm py-2 px-2 rounded-md bg-ink-surface2 text-ink-text"
                style={{
                  border: `1.5px solid ${liberoId && joueursParId[liberoId]?.poste !== "Libéro" ? "#f59e0b" : "#232c3a"}`,
                }}
              >
                <option value="">Aucun</option>
                {joueurs.map((j) => (
                  <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>
                ))}
              </select>
              {liberoId && joueursParId[liberoId]?.poste !== "Libéro" && (
                <span className="flex items-center gap-1 text-[11px] text-amber-400">
                  <AlertTriangle size={11} /> {joueursParId[liberoId].nom} n'est pas habituellement libéro
                </span>
              )}
            </div>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <button
            onClick={demarrerMatch}
            disabled={saving || !adversaire || !equipeId}
            className="flex items-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold ml-auto bg-accent hover:bg-accent-hover text-[#04202a] shadow-[0_4px_16px_-4px_rgba(34,211,238,0.45)] transition-colors disabled:opacity-50"
          >
            {saving ? "Création..." : "Démarrer le match"} <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
