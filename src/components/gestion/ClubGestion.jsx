import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { Plus, Pencil, ArrowLeft, Trash2 } from "lucide-react";
import { POSTES_BASE, posteLabel } from "../../lib/postes";
import { messageErreur } from "../../lib/errors";
import EquipeModal from "../EquipeModal";

const ROLES = [
  { value: "gerant", label: "Gérant" },
  { value: "coach", label: "Coach" },
  { value: "joueur", label: "Joueur" },
];

// Vue de gestion d'UN club (équipes / joueurs / membres). Utilisée telle
// quelle par le gérant pour son propre club, et par l'admin en "vue" d'un
// club choisi depuis le panel "Tous les clubs" (mêmes fonctionnalités, plus
// le bouton retour et la suppression du club).
export default function ClubGestion({ clubId, clubNom, profile, surAdmin, onRetour, onClubSupprime }) {
  const [equipes, setEquipes] = useState([]);
  const [joueurs, setJoueurs] = useState([]);
  const [membres, setMembres] = useState([]);
  const [error, setError] = useState(null);
  const [modalEquipe, setModalEquipe] = useState(undefined);
  const [editingJoueurId, setEditingJoueurId] = useState(null);
  const [nouveauJoueur, setNouveauJoueur] = useState(null);
  const [editingMembreId, setEditingMembreId] = useState(null);
  const [confirmerSuppressionClub, setConfirmerSuppressionClub] = useState(false);
  const peutGererMembres = profile.role === "admin" || profile.role === "gerant";

  const chargerEquipes = () => {
    supabase
      .from("equipes")
      .select("id, nom")
      .eq("club_id", clubId)
      .order("nom")
      .then(({ data, error }) => (error ? setError(messageErreur(error.message)) : setEquipes(data)));
  };

  const chargerJoueurs = () => {
    supabase
      .from("joueurs")
      .select("id, nom, numero_maillot, poste, actif")
      .eq("club_id", clubId)
      .order("nom")
      .then(({ data, error }) => (error ? setError(messageErreur(error.message)) : setJoueurs(data)));
  };

  const chargerMembres = () => {
    if (!peutGererMembres) return;
    supabase
      .from("profiles")
      .select("id, nom, role, joueur_id, coachs_equipes(equipe_id)")
      .eq("club_id", clubId)
      .order("nom")
      .then(({ data, error }) => (error ? setError(messageErreur(error.message)) : setMembres(data)));
  };

  useEffect(() => {
    chargerEquipes();
    chargerJoueurs();
    chargerMembres();
  }, [clubId]); // eslint-disable-line react-hooks/exhaustive-deps

  const fermerModalEquipe = () => {
    setModalEquipe(undefined);
    chargerEquipes();
    chargerJoueurs();
  };

  const sauverJoueur = async (id, patch) => {
    setError(null);
    const { data, error: err } = await supabase.from("joueurs").update(patch).eq("id", id).select().single();
    if (err) { setError(messageErreur(err.message)); return; }
    setJoueurs((js) => js.map((j) => (j.id === id ? data : j)));
  };

  const creerJoueur = async () => {
    if (!nouveauJoueur.nom.trim() || !nouveauJoueur.numero_maillot) return;
    setError(null);
    const { data, error: err } = await supabase
      .from("joueurs")
      .insert({
        club_id: clubId,
        nom: nouveauJoueur.nom.trim(),
        numero_maillot: Number(nouveauJoueur.numero_maillot),
        poste: nouveauJoueur.poste,
      })
      .select()
      .single();
    if (err) { setError(messageErreur(err.message)); return; }
    setJoueurs((js) => [...js, data].sort((a, b) => a.nom.localeCompare(b.nom)));
    setNouveauJoueur(null);
  };

  const sauverMembre = async (id, patch, equipesCoachees) => {
    setError(null);
    const { role, joueur_id } = patch;
    const { data, error: err } = await supabase
      .from("profiles")
      .update({ role, joueur_id })
      .eq("id", id)
      .select()
      .single();
    if (err) {
      setError(messageErreur(err.message));
      return;
    }

    const avant = new Set((membres.find((m) => m.id === id)?.coachs_equipes ?? []).map((c) => c.equipe_id));
    const apres = new Set(equipesCoachees);
    const aAjouter = [...apres].filter((e) => !avant.has(e));
    const aRetirer = [...avant].filter((e) => !apres.has(e));
    if (aAjouter.length) {
      await supabase.from("coachs_equipes").insert(aAjouter.map((equipe_id) => ({ club_id: clubId, profile_id: id, equipe_id })));
    }
    if (aRetirer.length) {
      await supabase.from("coachs_equipes").delete().eq("profile_id", id).in("equipe_id", aRetirer);
    }

    setMembres((ms) => ms.map((m) => (m.id === id ? { ...data, coachs_equipes: [...apres].map((equipe_id) => ({ equipe_id })) } : m)));
  };

  const anonymiserJoueur = async (id) => {
    setError(null);
    // Droit à l'effacement (RGPD) : rotations/actions référencent joueur_id
    // sans cascade de suppression (intégrité des stats historiques), donc
    // une ligne "joueurs" avec des matchs joués ne peut jamais être DELETE.
    // On anonymise à la place : le nom identifiant disparaît, les stats
    // agrégées (poste, zones, résultats) restent exploitables sans lien à
    // la personne.
    const { data, error: err } = await supabase
      .from("joueurs")
      .update({ nom: "Joueur anonymisé", actif: false })
      .eq("id", id)
      .select()
      .single();
    if (err) { setError(messageErreur(err.message)); return; }
    setJoueurs((js) => js.map((j) => (j.id === id ? data : j)));
  };

  const supprimerClub = async () => {
    setError(null);
    const { error: err } = await supabase.from("clubs").delete().eq("id", clubId);
    if (err) { setError(messageErreur(err.message)); return; }
    // La suppression du club cascade sur "profiles" (club_id NOT NULL), mais
    // pas sur "auth.users" : sans ce nettoyage, les comptes des membres
    // deviennent des comptes fantômes (login valide, plus aucun profil).
    for (const m of membres) {
      await supabase.functions.invoke("admin-users", { method: "DELETE", body: { id: m.id } });
    }
    onClubSupprime?.();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          {surAdmin ? (
            <button onClick={onRetour} className="flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink-text transition-colors mb-1">
              <ArrowLeft size={12} /> Tous les clubs
            </button>
          ) : null}
          <h2 className="text-lg font-semibold text-ink-text">{surAdmin ? clubNom : "Gestion du club"}</h2>
          {!surAdmin && <p className="text-[11px] text-ink-muted">Connecté en tant que {profile.nom} ({profile.role})</p>}
        </div>
        {surAdmin && (
          !confirmerSuppressionClub ? (
            <button onClick={() => setConfirmerSuppressionClub(true)} className="flex items-center gap-1.5 text-xs text-ink-muted hover:text-red-400 transition-colors">
              <Trash2 size={13} /> Supprimer le club
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-ink-muted">
                Supprimer définitivement{membres.length > 0 ? ` (+ ${membres.length} compte${membres.length > 1 ? "s" : ""} utilisateur${membres.length > 1 ? "s" : ""})` : ""} ?
              </span>
              <button onClick={supprimerClub} className="font-semibold text-white px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 transition-colors">Oui</button>
              <button onClick={() => setConfirmerSuppressionClub(false)} className="text-ink-muted hover:text-ink-text px-2.5 py-1 transition-colors">Annuler</button>
            </div>
          )
        )}
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      <div className="lg:grid lg:grid-cols-[1fr_1.4fr] lg:gap-6 lg:items-start">
        <div className="space-y-5">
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
                        onSave={(patch, equipesCoachees) => { sauverMembre(m.id, patch, equipesCoachees); setEditingMembreId(null); }}
                        onCancel={() => setEditingMembreId(null)}
                      />
                    ) : (
                      <div className="flex items-center justify-between text-sm px-2 py-1.5 rounded hover:bg-ink-surface2 transition-colors">
                        <span className="text-ink-text">
                          {m.nom} <span className="text-[11px] text-ink-muted">
                            {ROLES.find((r) => r.value === m.role)?.label ?? m.role}
                            {m.role === "joueur" && joueurs.find((j) => j.id === m.joueur_id) && ` — ${joueurs.find((j) => j.id === m.joueur_id).nom}`}
                            {m.coachs_equipes?.length > 0 && ` — coach : ${m.coachs_equipes.map((c) => equipes.find((e) => e.id === c.equipe_id)?.nom).filter(Boolean).join(", ")}`}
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
        </div>

        <div className="bg-ink-surface border border-ink-border rounded-lg p-4 mt-5 lg:mt-0">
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
          <ul className="space-y-1 lg:grid lg:grid-cols-2 lg:gap-x-3 lg:space-y-0">
            {joueurs.map((j) => (
              <li key={j.id}>
                {editingJoueurId === j.id ? (
                  <JoueurEditRow
                    joueur={j}
                    onSave={(patch) => { sauverJoueur(j.id, patch); setEditingJoueurId(null); }}
                    onAnonymiser={() => { anonymiserJoueur(j.id); setEditingJoueurId(null); }}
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
      </div>

      {modalEquipe !== undefined && (
        <EquipeModal clubId={clubId} equipe={modalEquipe} onClose={fermerModalEquipe} />
      )}
    </div>
  );
}

function JoueurEditRow({ joueur, onSave, onAnonymiser, onCancel }) {
  const [nom, setNom] = useState(joueur.nom);
  const [numero, setNumero] = useState(String(joueur.numero_maillot));
  const [poste, setPoste] = useState(joueur.poste ?? POSTES_BASE[0].value);
  const [actif, setActif] = useState(joueur.actif);
  const [confirmerAnonymisation, setConfirmerAnonymisation] = useState(false);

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
      <div className="flex items-center gap-1 ml-auto">
        {confirmerAnonymisation ? (
          <>
            <span className="text-[11px] text-ink-muted">Effacer le nom définitivement ?</span>
            <button type="button" onClick={onAnonymiser} className="text-xs font-semibold text-white px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 transition-colors">Oui</button>
            <button type="button" onClick={() => setConfirmerAnonymisation(false)} className="text-xs text-ink-muted hover:text-ink-text px-1">Annuler</button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setConfirmerAnonymisation(true)}
              title="Anonymiser (droit à l'effacement RGPD) — irréversible"
              className="text-[11px] text-ink-faint hover:text-red-400 transition-colors"
            >
              Anonymiser
            </button>
            <button type="button" onClick={onCancel} className="text-xs text-ink-muted hover:text-ink-text px-2 py-1 transition-colors">Annuler</button>
            <button
              type="button"
              onClick={() => onSave({ nom: nom.trim(), numero_maillot: Number(numero), poste, actif })}
              disabled={!nom.trim() || !numero}
              className="text-xs font-semibold px-3 py-1 rounded-md disabled:opacity-50 bg-accent hover:bg-accent-hover text-[#04202a] transition-colors"
            >
              Enregistrer
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function MembreEditRow({ membre, equipes, joueurs, peutPromouvoirAdmin, onSave, onCancel }) {
  const [role, setRole] = useState(membre.role);
  const [joueurId, setJoueurId] = useState(membre.joueur_id ?? "");
  const [equipesCoachees, setEquipesCoachees] = useState(new Set((membre.coachs_equipes ?? []).map((c) => c.equipe_id)));

  const options = peutPromouvoirAdmin ? [{ value: "admin", label: "Admin" }, ...ROLES] : ROLES;
  const toggleEquipe = (id) =>
    setEquipesCoachees((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <div className="flex flex-col gap-2 px-2 py-2 rounded bg-ink-surface2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-ink-text min-w-[100px]">{membre.nom}</span>
        <select value={role} onChange={(e) => setRole(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
          {options.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
        {role === "joueur" && (
          <select value={joueurId} onChange={(e) => setJoueurId(e.target.value)} className="px-2 py-1 bg-ink-surface border border-ink-border rounded-md text-sm text-ink-text">
            <option value="">Joueur...</option>
            {joueurs.map((j) => <option key={j.id} value={j.id}>#{j.numero_maillot} {j.nom}</option>)}
          </select>
        )}
      </div>

      {equipes.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1">
          <span className="text-[11px] text-ink-muted">Coach de :</span>
          {equipes.map((e) => (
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
          onClick={() => onSave({ role, joueur_id: role === "joueur" ? (joueurId || null) : null }, [...equipesCoachees])}
          className="text-xs font-semibold px-3 py-1 rounded-md bg-accent hover:bg-accent-hover text-[#04202a] transition-colors"
        >
          Enregistrer
        </button>
      </div>
    </div>
  );
}
