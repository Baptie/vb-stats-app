import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { Plus, Pencil } from "lucide-react";
import { POSTES_BASE, posteLabel } from "../lib/postes";
import EquipeModal from "../components/EquipeModal";

const ROLES = [
  { value: "gerant", label: "Gérant" },
  { value: "coach", label: "Coach" },
  { value: "joueur", label: "Joueur" },
];

export default function Gestion({ profile }) {
  const [equipes, setEquipes] = useState([]);
  const [joueurs, setJoueurs] = useState([]);
  const [membres, setMembres] = useState([]);
  const [error, setError] = useState(null);
  const [modalEquipe, setModalEquipe] = useState(undefined); // undefined = fermée, null = création, objet = édition
  const [editingJoueurId, setEditingJoueurId] = useState(null);
  const [nouveauJoueur, setNouveauJoueur] = useState(null);
  const [editingMembreId, setEditingMembreId] = useState(null);
  const peutGererMembres = profile.role === "admin" || profile.role === "gerant";

  const chargerEquipes = () => {
    supabase
      .from("equipes")
      .select("id, nom")
      .order("nom")
      .then(({ data, error }) => (error ? setError(error.message) : setEquipes(data)));
  };

  const chargerJoueurs = () => {
    supabase
      .from("joueurs")
      .select("id, nom, numero_maillot, poste, actif")
      .eq("club_id", profile.club_id)
      .order("nom")
      .then(({ data, error }) => (error ? setError(error.message) : setJoueurs(data)));
  };

  const chargerMembres = () => {
    if (!peutGererMembres) return;
    supabase
      .from("profiles")
      .select("id, nom, role, equipe_id, joueur_id")
      .order("nom")
      .then(({ data, error }) => (error ? setError(error.message) : setMembres(data)));
  };

  useEffect(() => {
    chargerEquipes();
    chargerJoueurs();
    chargerMembres();
  }, []);

  const fermerModalEquipe = () => {
    setModalEquipe(undefined);
    chargerEquipes();
    chargerJoueurs();
  };

  const sauverJoueur = async (id, patch) => {
    setError(null);
    const { data, error: err } = await supabase.from("joueurs").update(patch).eq("id", id).select().single();
    if (err) { setError(err.message); return; }
    setJoueurs((js) => js.map((j) => (j.id === id ? data : j)));
  };

  const creerJoueur = async () => {
    if (!nouveauJoueur.nom.trim() || !nouveauJoueur.numero_maillot) return;
    setError(null);
    const { data, error: err } = await supabase
      .from("joueurs")
      .insert({
        club_id: profile.club_id,
        nom: nouveauJoueur.nom.trim(),
        numero_maillot: Number(nouveauJoueur.numero_maillot),
        poste: nouveauJoueur.poste,
      })
      .select()
      .single();
    if (err) { setError(err.message); return; }
    setJoueurs((js) => [...js, data].sort((a, b) => a.nom.localeCompare(b.nom)));
    setNouveauJoueur(null);
  };

  const sauverMembre = async (id, patch) => {
    setError(null);
    const { data, error: err } = await supabase.from("profiles").update(patch).eq("id", id).select().single();
    if (err) { setError(err.message); return; }
    setMembres((ms) => ms.map((m) => (m.id === id ? data : m)));
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-ink-text">Gestion du club</h2>
        <p className="text-[11px] text-ink-muted">Connecté en tant que {profile.nom} ({profile.role})</p>
      </div>

      <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[10px] uppercase tracking-wide text-ink-muted">Équipes</p>
          <button type="button" onClick={() => setModalEquipe(null)} className="text-ink-muted hover:text-accent transition-colors">
            <Plus size={15} />
          </button>
        </div>
        {equipes.length === 0 && <p className="text-xs text-ink-muted">Aucune équipe.</p>}
        <ul className="space-y-1">
          {equipes.map((e) => (
            <li key={e.id} className="flex items-center justify-between text-sm px-2 py-1.5 rounded hover:bg-ink-surface2 transition-colors">
              <span className="text-ink-text">{e.nom}</span>
              <button type="button" onClick={() => setModalEquipe(e)} className="text-ink-faint hover:text-ink-text transition-colors">
                <Pencil size={13} />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[10px] uppercase tracking-wide text-ink-muted">Joueurs du club</p>
          <button
            type="button"
            onClick={() => setNouveauJoueur({ nom: "", numero_maillot: "", poste: POSTES_BASE[0].value })}
            className="text-ink-muted hover:text-accent transition-colors"
          >
            <Plus size={15} />
          </button>
        </div>

        {nouveauJoueur && (
          <div className="flex flex-wrap gap-2 mb-3 pb-3 border-b border-ink-border animate-fadeIn">
            <input
              value={nouveauJoueur.nom}
              onChange={(e) => setNouveauJoueur((n) => ({ ...n, nom: e.target.value }))}
              placeholder="Nom"
              className="flex-1 min-w-[100px] px-2 py-1.5 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
            />
            <input
              value={nouveauJoueur.numero_maillot}
              onChange={(e) => setNouveauJoueur((n) => ({ ...n, numero_maillot: e.target.value }))}
              type="number"
              min="0"
              placeholder="N°"
              className="w-14 px-2 py-1.5 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
            />
            <select
              value={nouveauJoueur.poste}
              onChange={(e) => setNouveauJoueur((n) => ({ ...n, poste: e.target.value }))}
              className="px-2 py-1.5 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
            >
              {POSTES_BASE.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={creerJoueur}
              disabled={!nouveauJoueur.nom.trim() || !nouveauJoueur.numero_maillot}
              className="px-3 py-1.5 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] transition-colors disabled:opacity-50"
            >
              Ajouter
            </button>
          </div>
        )}

        {joueurs.length === 0 && <p className="text-xs text-ink-muted">Aucun joueur.</p>}
        <ul className="space-y-1">
          {joueurs.map((j) => (
            <li key={j.id}>
              {editingJoueurId === j.id ? (
                <JoueurEditRow
                  joueur={j}
                  onSave={(patch) => { sauverJoueur(j.id, patch); setEditingJoueurId(null); }}
                  onCancel={() => setEditingJoueurId(null)}
                />
              ) : (
                <div className="flex items-center justify-between text-sm px-2 py-1.5 rounded hover:bg-ink-surface2 transition-colors">
                  <span className={j.actif ? "text-ink-text" : "text-ink-faint line-through"}>
                    #{j.numero_maillot} {j.nom} <span className="text-[11px] text-ink-muted">{posteLabel(j.poste)}</span>
                  </span>
                  <button type="button" onClick={() => setEditingJoueurId(j.id)} className="text-ink-faint hover:text-ink-text transition-colors">
                    <Pencil size={13} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {peutGererMembres && (
        <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
          <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-2">Membres</p>
          {membres.length === 0 && <p className="text-xs text-ink-muted">Aucun membre.</p>}
          <ul className="space-y-1">
            {membres.map((m) => (
              <li key={m.id}>
                {editingMembreId === m.id ? (
                  <MembreEditRow
                    membre={m}
                    equipes={equipes}
                    joueurs={joueurs}
                    peutPromouvoirAdmin={profile.role === "admin"}
                    onSave={(patch) => { sauverMembre(m.id, patch); setEditingMembreId(null); }}
                    onCancel={() => setEditingMembreId(null)}
                  />
                ) : (
                  <div className="flex items-center justify-between text-sm px-2 py-1.5 rounded hover:bg-ink-surface2 transition-colors">
                    <span className="text-ink-text">
                      {m.nom} <span className="text-[11px] text-ink-muted">
                        {ROLES.find((r) => r.value === m.role)?.label ?? m.role}
                        {m.role === "coach" && equipes.find((e) => e.id === m.equipe_id) && ` — ${equipes.find((e) => e.id === m.equipe_id).nom}`}
                        {m.role === "joueur" && joueurs.find((j) => j.id === m.joueur_id) && ` — ${joueurs.find((j) => j.id === m.joueur_id).nom}`}
                      </span>
                    </span>
                    <button type="button" onClick={() => setEditingMembreId(m.id)} className="text-ink-faint hover:text-ink-text transition-colors">
                      <Pencil size={13} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}

      {modalEquipe !== undefined && (
        <EquipeModal clubId={profile.club_id} equipe={modalEquipe} onClose={fermerModalEquipe} />
      )}
    </div>
  );
}

function JoueurEditRow({ joueur, onSave, onCancel }) {
  const [nom, setNom] = useState(joueur.nom);
  const [numero, setNumero] = useState(String(joueur.numero_maillot));
  const [poste, setPoste] = useState(joueur.poste ?? POSTES_BASE[0].value);
  const [actif, setActif] = useState(joueur.actif);

  return (
    <div className="flex flex-wrap items-center gap-2 px-2 py-2 rounded bg-ink-surface2">
      <input value={nom} onChange={(e) => setNom(e.target.value)} className="flex-1 min-w-[100px] px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text" />
      <input value={numero} onChange={(e) => setNumero(e.target.value)} type="number" min="0" className="w-14 px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text" />
      <select value={poste} onChange={(e) => setPoste(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
        {POSTES_BASE.map((p) => (
          <option key={p.value} value={p.value}>{p.label}</option>
        ))}
      </select>
      <label className="flex items-center gap-1 text-xs text-ink-muted">
        <input type="checkbox" checked={actif} onChange={(e) => setActif(e.target.checked)} /> Actif
      </label>
      <div className="flex gap-1 ml-auto">
        <button type="button" onClick={onCancel} className="text-xs text-ink-muted hover:text-ink-text px-2 py-1 transition-colors">Annuler</button>
        <button
          type="button"
          onClick={() => onSave({ nom: nom.trim(), numero_maillot: Number(numero), poste, actif })}
          disabled={!nom.trim() || !numero}
          className="text-xs font-semibold px-3 py-1 rounded-md disabled:opacity-50 bg-accent hover:bg-accent-hover text-[#04202a] transition-colors"
        >
          Enregistrer
        </button>
      </div>
    </div>
  );
}

function MembreEditRow({ membre, equipes, joueurs, peutPromouvoirAdmin, onSave, onCancel }) {
  const [role, setRole] = useState(membre.role);
  const [equipeId, setEquipeId] = useState(membre.equipe_id ?? "");
  const [joueurId, setJoueurId] = useState(membre.joueur_id ?? "");

  const options = peutPromouvoirAdmin ? [{ value: "admin", label: "Admin" }, ...ROLES] : ROLES;

  return (
    <div className="flex flex-wrap items-center gap-2 px-2 py-2 rounded bg-ink-surface2">
      <span className="text-sm text-ink-text min-w-[100px]">{membre.nom}</span>
      <select value={role} onChange={(e) => setRole(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
        {options.map((r) => (
          <option key={r.value} value={r.value}>{r.label}</option>
        ))}
      </select>
      {role === "coach" && (
        <select value={equipeId} onChange={(e) => setEquipeId(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
          <option value="">Équipe...</option>
          {equipes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
        </select>
      )}
      {role === "joueur" && (
        <select value={joueurId} onChange={(e) => setJoueurId(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
          <option value="">Joueur...</option>
          {joueurs.map((j) => <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>)}
        </select>
      )}
      <div className="flex gap-1 ml-auto">
        <button type="button" onClick={onCancel} className="text-xs text-ink-muted hover:text-ink-text px-2 py-1 transition-colors">Annuler</button>
        <button
          type="button"
          onClick={() => onSave({
            role,
            equipe_id: role === "coach" ? (equipeId || null) : null,
            joueur_id: role === "joueur" ? (joueurId || null) : null,
          })}
          className="text-xs font-semibold px-3 py-1 rounded-md bg-accent hover:bg-accent-hover text-[#04202a] transition-colors"
        >
          Enregistrer
        </button>
      </div>
    </div>
  );
}
