import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { Check, ChevronRight } from "lucide-react";

const ZONES = [4, 3, 2, 5, 6, 1];

export default function Preparation({ profile, onMatchStarted }) {
  const [equipes, setEquipes] = useState([]);
  const [equipeId, setEquipeId] = useState(null);
  const [joueurs, setJoueurs] = useState([]);
  const [titulaires, setTitulaires] = useState({});
  const [rotation, setRotation] = useState({});
  const [adversaire, setAdversaire] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Charger les équipes du club
  useEffect(() => {
    supabase
      .from("equipes")
      .select("id, nom")
      .then(({ data, error }) => {
        if (error) return setError(error.message);
        setEquipes(data);
        if (data?.length) setEquipeId(data[0].id);
      });
  }, []);

  // Charger les joueurs de l'équipe sélectionnée
  useEffect(() => {
    if (!equipeId) return;
    supabase
      .from("joueurs")
      .select("id, nom, numero_maillot, poste")
      .eq("equipe_id", equipeId)
      .eq("actif", true)
      .order("numero_maillot")
      .then(({ data, error }) => {
        if (error) return setError(error.message);
        setJoueurs(data);
        // Les 6 premiers cochés par défaut comme titulaires
        const t = {};
        data.forEach((j, i) => (t[j.id] = i < 6));
        setTitulaires(t);
      });
  }, [equipeId]);

  const toggle = (id) => setTitulaires((t) => ({ ...t, [id]: !t[id] }));

  const titulairesListe = joueurs.filter((j) => titulaires[j.id]);

  const demarrerMatch = async () => {
    setError(null);
    if (Object.values(rotation).filter(Boolean).length < 6) {
      setError("Assigne un joueur à chacune des 6 zones avant de démarrer.");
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

    if (errMatch) { setError(errMatch.message); setSaving(false); return; }

    const { data: set, error: errSet } = await supabase
      .from("sets")
      .insert({ club_id: profile.club_id, match_id: match.id, numero: 1 })
      .select()
      .single();

    if (errSet) { setError(errSet.message); setSaving(false); return; }

    const rotationsRows = ZONES.map((z) => ({
      club_id: profile.club_id,
      set_id: set.id,
      numero_rotation: 1,
      zone: z,
      joueur_id: rotation[z],
    }));
    const { error: errRot } = await supabase.from("rotations").insert(rotationsRows);
    if (errRot) { setError(errRot.message); setSaving(false); return; }

    setSaving(false);
    onMatchStarted({ matchId: match.id, setId: set.id });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gray-800">Préparation de match</h2>
        <p className="text-[11px] text-gray-400">Connecté en tant que {profile.nom} ({profile.role})</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
        <div>
          <label className="text-xs text-gray-500">Équipe</label>
          <select
            value={equipeId ?? ""}
            onChange={(e) => setEquipeId(e.target.value)}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md text-sm"
          >
            {equipes.map((e) => (
              <option key={e.id} value={e.id}>{e.nom}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500">Adversaire</label>
          <input
            value={adversaire}
            onChange={(e) => setAdversaire(e.target.value)}
            placeholder="ex. US Rivière"
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md text-sm"
          />
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <p className="text-[10px] uppercase tracking-wide text-gray-400 mb-2">Feuille de match</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {joueurs.map((j) => (
            <button
              key={j.id}
              onClick={() => toggle(j.id)}
              className="flex items-center justify-between py-1.5 px-2 rounded text-sm text-left"
              style={{ background: titulaires[j.id] ? "#eef1fc" : "transparent" }}
            >
              <span>#{j.numero_maillot} {j.nom} <span className="text-[11px] text-gray-400">{j.poste}</span></span>
              <span
                className="w-4 h-4 rounded-sm flex items-center justify-center"
                style={{ border: `1.5px solid ${titulaires[j.id] ? "#3b5bdb" : "#ccc"}` }}
              >
                {titulaires[j.id] && <Check size={11} color="#3b5bdb" />}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <p className="text-[10px] uppercase tracking-wide text-gray-400 mb-2">Rotation de départ</p>
        <div className="grid grid-cols-3 gap-2 max-w-sm">
          {ZONES.map((z) => (
            <div key={z} className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-gray-400">Zone {z}</span>
              <select
                value={rotation[z] ?? ""}
                onChange={(e) => setRotation((r) => ({ ...r, [z]: e.target.value }))}
                className="w-full text-sm text-center py-2 border border-gray-300 rounded-md"
              >
                <option value="">—</option>
                {titulairesListe.map((j) => (
                  <option key={j.id} value={j.id}>#{j.numero_maillot}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      <button
        onClick={demarrerMatch}
        disabled={saving || !adversaire || !equipeId}
        className="flex items-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold text-white ml-auto disabled:opacity-50"
        style={{ background: "#3b5bdb" }}
      >
        {saving ? "Création..." : "Démarrer le match"} <ChevronRight size={16} />
      </button>
    </div>
  );
}
