import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { Plus, Pencil, Trash2, Eye, EyeOff, Key } from "lucide-react";
import { messageErreur } from "../../lib/errors";

const ROLES = [
  { value: "admin", label: "Admin" },
  { value: "gerant", label: "Gérant" },
  { value: "coach", label: "Coach" },
  { value: "joueur", label: "Joueur" },
];

// Panel admin "Tous les utilisateurs" : liste globale (tous clubs confondus),
// création/suppression de comptes (via l'Edge Function admin-users, qui
// détient seule la clé service_role) et modification des affectations
// (club, rôle, équipes coachées, lien joueur).
export default function UtilisateursAdmin() {
  const [clubs, setClubs] = useState([]);
  const [equipes, setEquipes] = useState([]);
  const [joueurs, setJoueurs] = useState([]);
  const [membres, setMembres] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [confirmerSuppression, setConfirmerSuppression] = useState(null);
  const [nouveau, setNouveau] = useState(null);
  const [creation, setCreation] = useState(false);
  const [enAttente, setEnAttente] = useState([]);
  const [attribuantId, setAttribuantId] = useState(null);
  const [identifiants, setIdentifiants] = useState({});
  const [motDePasseVisible, setMotDePasseVisible] = useState(false);
  const [reinitId, setReinitId] = useState(null);
  const [reinitialisation, setReinitialisation] = useState(false);

  const chargerTout = () => {
    setLoading(true);
    Promise.all([
      supabase.from("clubs").select("id, nom").order("nom"),
      supabase.from("equipes").select("id, nom, club_id").order("nom"),
      supabase.from("joueurs").select("id, nom, numero_maillot, club_id").order("nom"),
      supabase.from("profiles").select("id, nom, role, club_id, joueur_id, coachs_equipes(equipe_id)").order("nom"),
    ]).then(([clubsRes, equipesRes, joueursRes, membresRes]) => {
      const err = clubsRes.error || equipesRes.error || joueursRes.error || membresRes.error;
      if (err) { setError(messageErreur(err.message)); setLoading(false); return; }
      setClubs(clubsRes.data ?? []);
      setEquipes(equipesRes.data ?? []);
      setJoueurs(joueursRes.data ?? []);
      setMembres(membresRes.data ?? []);
      setLoading(false);
    });
  };

  const chargerEnAttente = async () => {
    const { data, error: err } = await supabase.functions.invoke("admin-users", { method: "GET" });
    if (err) { setError(await messageErreurFonction(err)); return; }
    setEnAttente(data?.comptes ?? []);
    setIdentifiants(data?.identifiants ?? {});
  };

  useEffect(() => { chargerTout(); chargerEnAttente(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const clubNom = (id) => clubs.find((c) => c.id === id)?.nom ?? "?";
  const equipeNom = (id) => equipes.find((e) => e.id === id)?.nom ?? "?";

  // supabase-js ne remonte pas le corps JSON d'une réponse d'Edge Function
  // en erreur (data=null, error.message générique) : on va le relire dans
  // error.context pour afficher le vrai message ("Champs manquants", etc.).
  const messageErreurFonction = async (err) => {
    const body = await err?.context?.json?.().catch(() => null);
    return messageErreur(body?.error ?? err?.message ?? "Erreur inconnue.");
  };

  const creerUtilisateur = async () => {
    setError(null);
    if (!nouveau.username.trim() || !nouveau.password || !nouveau.nom.trim() || !nouveau.club_id) return;
    setCreation(true);
    const { error: err } = await supabase.functions.invoke("admin-users", {
      method: "POST",
      body: {
        username: nouveau.username.trim(),
        password: nouveau.password,
        nom: nouveau.nom.trim(),
        club_id: nouveau.club_id,
        role: nouveau.role,
        joueur_id: nouveau.role === "joueur" ? (nouveau.joueur_id || null) : null,
      },
    });
    setCreation(false);
    if (err) { setError(await messageErreurFonction(err)); return; }
    setNouveau(null);
    chargerTout();
  };

  const attribuerCompte = async (id, { nom, club_id, role, joueur_id }) => {
    setError(null);
    const { data, error: err } = await supabase
      .from("profiles")
      .insert({ id, nom, club_id, role, joueur_id: role === "joueur" ? (joueur_id || null) : null })
      .select()
      .single();
    if (err) {
      setError(messageErreur(err.message));
      return;
    }
    setEnAttente((c) => c.filter((x) => x.id !== id));
    setMembres((ms) => [...ms, { ...data, coachs_equipes: [] }].sort((a, b) => a.nom.localeCompare(b.nom)));
    setAttribuantId(null);
  };

  const rejeterCompte = async (id) => {
    setError(null);
    const { error: err } = await supabase.functions.invoke("admin-users", { method: "DELETE", body: { id } });
    if (err) { setError(await messageErreurFonction(err)); return; }
    setEnAttente((c) => c.filter((x) => x.id !== id));
  };

  const reinitialiserMotDePasse = async (id, password) => {
    setError(null);
    setReinitialisation(true);
    const { error: err } = await supabase.functions.invoke("admin-users", { method: "PATCH", body: { id, password } });
    setReinitialisation(false);
    if (err) { setError(await messageErreurFonction(err)); return; }
    setReinitId(null);
  };

  const supprimerUtilisateur = async (id) => {
    setError(null);
    const { error: err } = await supabase.functions.invoke("admin-users", { method: "DELETE", body: { id } });
    if (err) { setError(await messageErreurFonction(err)); return; }
    setConfirmerSuppression(null);
    setMembres((ms) => ms.filter((m) => m.id !== id));
  };

  const sauverUtilisateur = async (id, patch, equipesCoachees) => {
    setError(null);
    const { data, error: err } = await supabase.from("profiles").update(patch).eq("id", id).select().single();
    if (err) {
      setError(messageErreur(err.message));
      return;
    }
    await supabase.from("coachs_equipes").delete().eq("profile_id", id);
    if (equipesCoachees.length) {
      await supabase.from("coachs_equipes").insert(
        equipesCoachees.map((equipe_id) => ({ club_id: patch.club_id, profile_id: id, equipe_id }))
      );
    }
    setMembres((ms) => ms.map((m) => (m.id === id ? { ...data, coachs_equipes: equipesCoachees.map((equipe_id) => ({ equipe_id })) } : m)));
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      {enAttente.length > 0 && (
        <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
          <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-2">
            Comptes en attente ({enAttente.length})
          </p>
          <ul className="space-y-1">
            {enAttente.map((c) => (
              <li key={c.id}>
                {attribuantId === c.id ? (
                  <AttributionRow
                    compte={c}
                    clubs={clubs}
                    joueurs={joueurs}
                    onSave={(patch) => attribuerCompte(c.id, patch)}
                    onCancel={() => setAttribuantId(null)}
                  />
                ) : (
                  <div className="flex items-center justify-between text-sm px-2 py-1.5 rounded hover:bg-ink-surface2 transition-colors">
                    <span className="text-ink-text">{c.username}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAttribuantId(c.id)}
                        className="text-[11px] font-medium px-2 py-1 rounded bg-accent hover:bg-accent-hover text-[#04202a] transition-colors"
                      >
                        Attribuer
                      </button>
                      <button type="button" onClick={() => rejeterCompte(c.id)} className="text-ink-faint hover:text-red-400 transition-colors">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

    <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[10px] uppercase tracking-wide text-ink-muted">Tous les utilisateurs</p>
        <button
          type="button"
          onClick={() => setNouveau({ username: "", password: "", nom: "", club_id: clubs[0]?.id ?? "", role: "joueur", joueur_id: "" })}
          className="text-ink-muted hover:text-accent transition-colors"
        >
          <Plus size={15} />
        </button>
      </div>

      {nouveau && (
        <div className="flex flex-col gap-2 mb-3 pb-3 border-b border-ink-border animate-fadeIn">
          <div className="flex flex-wrap gap-2">
            <input
              value={nouveau.username}
              onChange={(e) => setNouveau((n) => ({ ...n, username: e.target.value }))}
              placeholder="Identifiant"
              type="text"
              className="flex-1 min-w-[140px] px-2 py-1.5 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
            />
            <div className="relative flex-1 min-w-[100px]">
              <input
                value={nouveau.password}
                onChange={(e) => setNouveau((n) => ({ ...n, password: e.target.value }))}
                placeholder="Mot de passe"
                type={motDePasseVisible ? "text" : "password"}
                minLength={10}
                className="w-full px-2 py-1.5 pr-8 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
              />
              <button
                type="button"
                onClick={() => setMotDePasseVisible((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink-text transition-colors"
                title={motDePasseVisible ? "Masquer" : "Afficher"}
              >
                {motDePasseVisible ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={nouveau.nom}
              onChange={(e) => setNouveau((n) => ({ ...n, nom: e.target.value }))}
              placeholder="Nom"
              className="flex-1 min-w-[100px] px-2 py-1.5 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
            />
            <select
              value={nouveau.club_id}
              onChange={(e) => setNouveau((n) => ({ ...n, club_id: e.target.value }))}
              className="px-2 py-1.5 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
            >
              {clubs.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </select>
            <select
              value={nouveau.role}
              onChange={(e) => setNouveau((n) => ({ ...n, role: e.target.value }))}
              className="px-2 py-1.5 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
            >
              {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            {nouveau.role === "joueur" && (
              <select
                value={nouveau.joueur_id}
                onChange={(e) => setNouveau((n) => ({ ...n, joueur_id: e.target.value }))}
                className="px-2 py-1.5 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text"
              >
                <option value="">Joueur...</option>
                {joueurs.filter((j) => j.club_id === nouveau.club_id).map((j) => (
                  <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>
                ))}
              </select>
            )}
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setNouveau(null)} className="text-xs text-ink-muted hover:text-ink-text px-2 py-1 transition-colors">Annuler</button>
            <button
              type="button"
              onClick={creerUtilisateur}
              disabled={creation || !nouveau.username.trim() || !nouveau.password || !nouveau.nom.trim() || !nouveau.club_id}
              className="px-3 py-1.5 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] transition-colors disabled:opacity-50"
            >
              {creation ? "Création..." : "Créer le compte"}
            </button>
          </div>
        </div>
      )}

      {loading && <p className="text-xs text-ink-muted">Chargement...</p>}
      {error && <p className="text-xs text-red-400 mb-2">{error}</p>}
      {!loading && membres.length === 0 && <p className="text-xs text-ink-muted">Aucun utilisateur.</p>}

      <ul className="space-y-1">
        {membres.map((m) => (
          <li key={m.id}>
            {editingId === m.id ? (
              <UtilisateurEditRow
                utilisateur={m}
                clubs={clubs}
                equipes={equipes}
                joueurs={joueurs}
                onSave={(patch, equipesCoachees) => sauverUtilisateur(m.id, patch, equipesCoachees)}
                onCancel={() => setEditingId(null)}
              />
            ) : reinitId === m.id ? (
              <ReinitialisationRow
                utilisateur={m}
                loading={reinitialisation}
                onSave={(password) => reinitialiserMotDePasse(m.id, password)}
                onCancel={() => setReinitId(null)}
              />
            ) : (
              <div className="flex items-center justify-between text-sm px-2 py-1.5 rounded hover:bg-ink-surface2 transition-colors">
                <div>
                  <span className="text-ink-text">{m.nom}</span>
                  {identifiants[m.id] && <span className="text-[11px] text-ink-faint"> ({identifiants[m.id]})</span>}
                  <div className="text-[11px] text-ink-muted">
                    {clubNom(m.club_id)} · {ROLES.find((r) => r.value === m.role)?.label ?? m.role}
                    {m.role === "joueur" && joueurs.find((j) => j.id === m.joueur_id) && ` — ${joueurs.find((j) => j.id === m.joueur_id).nom}`}
                    {m.coachs_equipes?.length > 0 && ` — coach : ${m.coachs_equipes.map((c) => equipeNom(c.equipe_id)).join(", ")}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {confirmerSuppression === m.id ? (
                    <>
                      <button onClick={() => supprimerUtilisateur(m.id)} className="text-[11px] font-semibold text-white px-2 py-1 rounded bg-red-600 hover:bg-red-500 transition-colors">Oui</button>
                      <button onClick={() => setConfirmerSuppression(null)} className="text-[11px] text-ink-muted hover:text-ink-text px-1">Annuler</button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => setReinitId(m.id)} title="Réinitialiser le mot de passe" className="text-ink-faint hover:text-accent transition-colors">
                        <Key size={13} />
                      </button>
                      <button type="button" onClick={() => setEditingId(m.id)} className="text-ink-faint hover:text-ink-text transition-colors">
                        <Pencil size={13} />
                      </button>
                      <button type="button" onClick={() => setConfirmerSuppression(m.id)} className="text-ink-faint hover:text-red-400 transition-colors">
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
    </div>
  );
}

function ReinitialisationRow({ utilisateur, loading, onSave, onCancel }) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2 px-2 py-2 rounded bg-ink-surface2">
      <span className="text-sm text-ink-text min-w-[100px]">{utilisateur.nom}</span>
      <div className="relative flex-1 min-w-[140px]">
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Nouveau mot de passe"
          type={visible ? "text" : "password"}
          minLength={10}
          className="w-full px-2 py-1 pr-8 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink-text transition-colors"
          title={visible ? "Masquer" : "Afficher"}
        >
          {visible ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
      </div>
      <div className="flex gap-1 ml-auto">
        <button type="button" onClick={onCancel} className="text-xs text-ink-muted hover:text-ink-text px-2 py-1 transition-colors">Annuler</button>
        <button
          type="button"
          onClick={() => onSave(password)}
          disabled={loading || password.length < 10}
          className="text-xs font-semibold px-3 py-1 rounded-md disabled:opacity-50 bg-accent hover:bg-accent-hover text-[#04202a] transition-colors"
        >
          {loading ? "..." : "Réinitialiser"}
        </button>
      </div>
    </div>
  );
}

function AttributionRow({ compte, clubs, joueurs, onSave, onCancel }) {
  const [nom, setNom] = useState("");
  const [clubId, setClubId] = useState(clubs[0]?.id ?? "");
  const [role, setRole] = useState("joueur");
  const [joueurId, setJoueurId] = useState("");

  const joueursDuClub = joueurs.filter((j) => j.club_id === clubId);

  return (
    <div className="flex flex-col gap-2 px-2 py-2 rounded bg-ink-surface2">
      <span className="text-[11px] text-ink-muted">{compte.username}</span>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          placeholder="Nom"
          className="flex-1 min-w-[100px] px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text"
        />
        <select value={clubId} onChange={(e) => setClubId(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
          {clubs.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
        <select value={role} onChange={(e) => setRole(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
          {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {role === "joueur" && (
          <select value={joueurId} onChange={(e) => setJoueurId(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
            <option value="">Joueur...</option>
            {joueursDuClub.map((j) => <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>)}
          </select>
        )}
      </div>
      <div className="flex gap-1 justify-end">
        <button type="button" onClick={onCancel} className="text-xs text-ink-muted hover:text-ink-text px-2 py-1 transition-colors">Annuler</button>
        <button
          type="button"
          onClick={() => onSave({ nom: nom.trim(), club_id: clubId, role, joueur_id: joueurId || null })}
          disabled={!nom.trim() || !clubId}
          className="text-xs font-semibold px-3 py-1 rounded-md bg-accent hover:bg-accent-hover text-[#04202a] transition-colors disabled:opacity-50"
        >
          Attribuer
        </button>
      </div>
    </div>
  );
}

function UtilisateurEditRow({ utilisateur, clubs, equipes, joueurs, onSave, onCancel }) {
  const [clubId, setClubId] = useState(utilisateur.club_id);
  const [role, setRole] = useState(utilisateur.role);
  const [joueurId, setJoueurId] = useState(utilisateur.joueur_id ?? "");
  const [equipesCoachees, setEquipesCoachees] = useState(new Set((utilisateur.coachs_equipes ?? []).map((c) => c.equipe_id)));

  const equipesDuClub = equipes.filter((e) => e.club_id === clubId);
  const joueursDuClub = joueurs.filter((j) => j.club_id === clubId);
  const toggleEquipe = (id) =>
    setEquipesCoachees((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <div className="flex flex-col gap-2 px-2 py-2 rounded bg-ink-surface2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-ink-text min-w-[100px]">{utilisateur.nom}</span>
        <select value={clubId} onChange={(e) => setClubId(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
          {clubs.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
        <select value={role} onChange={(e) => setRole(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
          {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {role === "joueur" && (
          <select value={joueurId} onChange={(e) => setJoueurId(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
            <option value="">Joueur...</option>
            {joueursDuClub.map((j) => <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>)}
          </select>
        )}
      </div>

      {equipesDuClub.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1">
          <span className="text-[11px] text-ink-muted">Coach de :</span>
          {equipesDuClub.map((e) => (
            <label key={e.id} className="flex items-center gap-1 text-[11px] text-ink-text">
              <input type="checkbox" checked={equipesCoachees.has(e.id)} onChange={() => toggleEquipe(e.id)} />
              {e.nom}
            </label>
          ))}
        </div>
      )}

      <div className="flex gap-1 justify-end">
        <button type="button" onClick={onCancel} className="text-xs text-ink-muted hover:text-ink-text px-2 py-1 transition-colors">Annuler</button>
        <button
          type="button"
          onClick={() => onSave({ club_id: clubId, role, joueur_id: role === "joueur" ? (joueurId || null) : null }, [...equipesCoachees])}
          className="text-xs font-semibold px-3 py-1 rounded-md bg-accent hover:bg-accent-hover text-[#04202a] transition-colors"
        >
          Enregistrer
        </button>
      </div>
    </div>
  );
}
