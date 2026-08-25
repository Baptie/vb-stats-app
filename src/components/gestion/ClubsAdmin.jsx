import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { Pencil } from "lucide-react";
import { messageErreur } from "../../lib/errors";

// Panel admin "Tous les clubs" : une ligne par club avec son gérant et ses
// effectifs, un crayon pour aller gérer ce club (ClubGestion, identique à la
// vue du gérant), la suppression du club étant réservée à cette vue-là.
export default function ClubsAdmin({ onSelectClub }) {
  const [clubs, setClubs] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      supabase.from("clubs").select("id, nom, equipes(count), joueurs(count)").order("nom"),
      supabase.from("profiles").select("club_id, nom").eq("role", "gerant"),
    ]).then(([clubsRes, gerantsRes]) => {
      if (clubsRes.error) { setError(messageErreur(clubsRes.error.message)); setLoading(false); return; }
      if (gerantsRes.error) { setError(messageErreur(gerantsRes.error.message)); setLoading(false); return; }
      const gerantParClub = Object.fromEntries((gerantsRes.data ?? []).map((g) => [g.club_id, g.nom]));
      setClubs(
        (clubsRes.data ?? []).map((c) => ({
          id: c.id,
          nom: c.nom,
          gerantNom: gerantParClub[c.id] ?? null,
          nbEquipes: c.equipes?.[0]?.count ?? 0,
          nbJoueurs: c.joueurs?.[0]?.count ?? 0,
        }))
      );
      setLoading(false);
    });
  }, []);

  return (
    <div className="bg-ink-surface border border-ink-border rounded-lg p-4">
      <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-2">Tous les clubs</p>
      {loading && <p className="text-xs text-ink-muted">Chargement...</p>}
      {error && <p className="text-xs text-red-400">{error}</p>}
      {!loading && clubs.length === 0 && <p className="text-xs text-ink-muted">Aucun club.</p>}
      <ul className="space-y-1">
        {clubs.map((c) => (
          <li key={c.id} className="flex items-center justify-between text-sm px-2 py-2 rounded hover:bg-ink-surface2 transition-colors">
            <div>
              <span className="text-ink-text">{c.nom}</span>
              <div className="text-[11px] text-ink-muted">
                {c.gerantNom ?? "sans gérant"} · {c.nbEquipes} équipe{c.nbEquipes > 1 ? "s" : ""} · {c.nbJoueurs} joueur{c.nbJoueurs > 1 ? "s" : ""}
              </div>
            </div>
            <button type="button" onClick={() => onSelectClub(c)} className="text-ink-faint hover:text-ink-text transition-colors">
              <Pencil size={13} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
