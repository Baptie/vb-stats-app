import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { X } from "lucide-react";
import { POSTES_BASE, posteLabel } from "../lib/postes";
import { messageErreur } from "../lib/errors";

// Popup de création/édition d'équipe : nommer l'équipe, puis y rattacher des
// joueurs du club (existants) ou en créer de nouveaux à la volée.
export default function EquipeModal({ clubId, equipe, onClose }) {
  const [equipeState, setEquipeState] = useState(equipe ?? null);
  const [nom, setNom] = useState(equipe?.nom ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [clubJoueurs, setClubJoueurs] = useState([]);
  const [memberIds, setMemberIds] = useState(new Set());

  const [newPlayer, setNewPlayer] = useState({ nom: "", numero_maillot: "", poste: POSTES_BASE[0].value });
  const [addingJoueur, setAddingJoueur] = useState(false);

  useEffect(() => {
    supabase
      .from("joueurs")
      .select("id, nom, numero_maillot, poste, actif")
      .eq("club_id", clubId)
      .order("nom")
      .then(({ data, error }) => {
        if (error) return setError(messageErreur(error.message));
        setClubJoueurs(data ?? []);
      });
  }, [clubId]);

  useEffect(() => {
    if (!equipeState) { setMemberIds(new Set()); return; }
    supabase
      .from("joueurs_equipes")
      .select("joueur_id")
      .eq("equipe_id", equipeState.id)
      .then(({ data, error }) => {
        if (error) return setError(messageErreur(error.message));
        setMemberIds(new Set((data ?? []).map((r) => r.joueur_id)));
      });
  }, [equipeState]);

  const close = () => onClose(equipeState);

  const creerEquipe = async () => {
    if (!nom.trim()) return;
    setSaving(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("equipes")
      .insert({ club_id: clubId, nom: nom.trim() })
      .select()
      .single();
    setSaving(false);
    if (err) { setError(messageErreur(err.message)); return; }
    setEquipeState(data);
  };

  const renommerEquipe = async () => {
    if (!equipeState || !nom.trim() || nom.trim() === equipeState.nom) return;
    setSaving(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("equipes")
      .update({ nom: nom.trim() })
      .eq("id", equipeState.id)
      .select()
      .single();
    setSaving(false);
    if (err) { setError(messageErreur(err.message)); return; }
    setEquipeState(data);
  };

  const ajouterExistant = async (joueurId) => {
    if (!joueurId || !equipeState) return;
    setError(null);
    const { error: err } = await supabase
      .from("joueurs_equipes")
      .insert({ club_id: clubId, joueur_id: joueurId, equipe_id: equipeState.id });
    if (err) { setError(messageErreur(err.message)); return; }
    setMemberIds((s) => new Set([...s, joueurId]));
  };

  const retirer = async (joueurId) => {
    setError(null);
    const { error: err } = await supabase
      .from("joueurs_equipes")
      .delete()
      .eq("joueur_id", joueurId)
      .eq("equipe_id", equipeState.id);
    if (err) { setError(messageErreur(err.message)); return; }
    setMemberIds((s) => { const n = new Set(s); n.delete(joueurId); return n; });
  };

  const creerEtAjouterJoueur = async () => {
    if (!newPlayer.nom.trim() || !newPlayer.numero_maillot || !equipeState) return;
    setAddingJoueur(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("joueurs")
      .insert({
        club_id: clubId,
        nom: newPlayer.nom.trim(),
        numero_maillot: Number(newPlayer.numero_maillot),
        poste: newPlayer.poste,
      })
      .select()
      .single();
    if (err) { setError(messageErreur(err.message)); setAddingJoueur(false); return; }

    const { error: errLink } = await supabase
      .from("joueurs_equipes")
      .insert({ club_id: clubId, joueur_id: data.id, equipe_id: equipeState.id });
    setAddingJoueur(false);
    if (errLink) { setError(messageErreur(errLink.message)); return; }

    setClubJoueurs((js) => [...js, data].sort((a, b) => a.nom.localeCompare(b.nom)));
    setMemberIds((s) => new Set([...s, data.id]));
    setNewPlayer({ nom: "", numero_maillot: "", poste: newPlayer.poste });
  };

  const membres = clubJoueurs.filter((j) => memberIds.has(j.id));
  const disponibles = clubJoueurs.filter((j) => !memberIds.has(j.id));

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={close}>
      <div
        className="bg-ink-surface border border-ink-border rounded-lg w-full max-w-sm max-h-[85vh] overflow-y-auto p-4 space-y-4 animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-text">{equipeState ? "Équipe" : "Nouvelle équipe"}</h3>
          <button onClick={close}><X size={16} className="text-ink-muted hover:text-ink-text transition-colors" /></button>
        </div>

        <div className="flex gap-2">
          <input
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (equipeState ? renommerEquipe() : creerEquipe())}
            placeholder="Nom de l'équipe"
            className="flex-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text placeholder:text-ink-faint focus:outline-none focus:border-accent transition-colors"
          />
          <button
            onClick={equipeState ? renommerEquipe : creerEquipe}
            disabled={saving || !nom.trim() || (equipeState && nom.trim() === equipeState.nom)}
            className="px-3 py-2 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] disabled:opacity-50 transition-colors"
          >
            {saving ? "..." : equipeState ? "Renommer" : "Créer"}
          </button>
        </div>

        {equipeState && (
          <>
            <div>
              <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1.5">
                Joueurs de l'équipe ({membres.length})
              </p>
              {membres.length === 0 && <p className="text-xs text-ink-muted">Aucun joueur pour l'instant.</p>}
              <ul className="space-y-1">
                {membres.map((j) => (
                  <li key={j.id} className="flex items-center justify-between text-sm px-2 py-1.5 rounded bg-ink-surface2">
                    <span className="text-ink-text">#{j.numero_maillot} {j.nom} <span className="text-[11px] text-ink-muted">{posteLabel(j.poste)}</span></span>
                    <button onClick={() => retirer(j.id)} title="Retirer de l'équipe" className="text-ink-faint hover:text-red-400 transition-colors">
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1.5">Ajouter un joueur existant</p>
              {disponibles.length === 0 ? (
                <p className="text-xs text-ink-muted">Tous les joueurs du club sont déjà dans cette équipe.</p>
              ) : (
                <select
                  value=""
                  onChange={(e) => e.target.value && ajouterExistant(e.target.value)}
                  className="w-full px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
                >
                  <option value="">Choisir un joueur du club…</option>
                  {disponibles.map((j) => (
                    <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom} — {posteLabel(j.poste)}</option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1.5">Créer un nouveau joueur</p>
              <div className="flex gap-2 mb-2">
                <input
                  value={newPlayer.nom}
                  onChange={(e) => setNewPlayer((n) => ({ ...n, nom: e.target.value }))}
                  placeholder="Nom"
                  className="flex-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text placeholder:text-ink-faint"
                />
                <input
                  value={newPlayer.numero_maillot}
                  onChange={(e) => setNewPlayer((n) => ({ ...n, numero_maillot: e.target.value }))}
                  type="number"
                  min="0"
                  placeholder="N°"
                  className="w-16 px-2 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text placeholder:text-ink-faint"
                />
              </div>
              <div className="flex gap-2">
                <select
                  value={newPlayer.poste}
                  onChange={(e) => setNewPlayer((n) => ({ ...n, poste: e.target.value }))}
                  className="flex-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
                >
                  {POSTES_BASE.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
                <button
                  onClick={creerEtAjouterJoueur}
                  disabled={addingJoueur || !newPlayer.nom.trim() || !newPlayer.numero_maillot}
                  className="px-3 py-2 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] disabled:opacity-50 transition-colors"
                >
                  {addingJoueur ? "..." : "Ajouter"}
                </button>
              </div>
            </div>
          </>
        )}

        {error && <p className="text-xs text-red-400">{error}</p>}

        <button onClick={close} className="w-full py-2 text-sm text-ink-muted hover:text-ink-text transition-colors">Fermer</button>
      </div>
    </div>
  );
}
