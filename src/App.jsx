import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import Login from "./pages/Login";
import Preparation from "./pages/Preparation";
import SaisieLive from "./pages/SaisieLive";
import Analyse from "./pages/Analyse";
import Gestion from "./pages/Gestion";
import { useSyncLoop } from "./lib/sync";
import { ListChecks, Grid3x3, BarChart2, Settings, LogOut } from "lucide-react";

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [tab, setTab] = useState("Préparation");
  const [currentMatch, setCurrentMatch] = useState(null);

  useSyncLoop();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setProfile(null); return; }
    setLoadingProfile(true);
    supabase
      .from("profiles")
      .select("id, club_id, nom, role, equipe_id, joueur_id")
      .eq("id", session.user.id)
      .single()
      .then(({ data, error }) => {
        if (error) console.error("Erreur chargement profil :", error.message);
        setProfile(data ?? null);
        if (data?.role === "joueur") setTab("Analyse");
        setLoadingProfile(false);
      });
  }, [session]);

  // Reprise d'une saisie en cours (ex. après un rechargement de page) : si le
  // club a un match "en_cours" avec un set non terminé, on le recharge.
  useEffect(() => {
    if (!profile) return;
    supabase
      .from("matchs")
      .select("id, sets(id, termine)")
      .eq("club_id", profile.club_id)
      .eq("statut", "en_cours")
      .order("date_match", { ascending: false })
      .then(({ data, error }) => {
        if (error || !data?.length) return;
        const setEnCours = data[0].sets?.find((s) => !s.termine);
        if (setEnCours) setCurrentMatch({ matchId: data[0].id, setId: setEnCours.id });
      });
  }, [profile]);

  if (!session) return <Login />;

  if (loadingProfile) {
    return <div className="min-h-screen bg-ink-bg flex items-center justify-center text-sm text-ink-muted">Chargement...</div>;
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-ink-bg flex items-center justify-center text-sm text-red-400 px-6 text-center">
        Ton compte est authentifié mais n'a pas encore de profil associé
        (table "profiles"). Demande à l'administrateur du club de le créer
        (voir étape 4 du script schema_v1.sql).
      </div>
    );
  }

  const tousLesOnglets = [
    { label: "Préparation", icon: ListChecks },
    { label: "Saisie live", icon: Grid3x3 },
    { label: "Analyse", icon: BarChart2 },
    { label: "Gestion", icon: Settings },
  ];
  // Le rôle joueur ne fait que consulter les matchs où il est impliqué.
  const tabs = profile.role === "joueur" ? tousLesOnglets.filter((t) => t.label === "Analyse") : tousLesOnglets;

  const activeIndex = Math.max(0, tabs.findIndex((t) => t.label === tab));

  return (
    <div className="min-h-screen bg-ink-bg">
      <div className="max-w-md mx-auto pb-16">
        <div className="px-4 pt-5 pb-3 flex items-center justify-between">
          <h1 className="text-base font-semibold text-ink-text tracking-tight">VB Stats</h1>
          <button
            onClick={() => supabase.auth.signOut()}
            className="flex items-center gap-1 text-xs text-ink-muted hover:text-red-400 transition-colors"
            title="Se déconnecter"
          >
            <LogOut size={14} />
            Déconnexion
          </button>
        </div>

        <div className="relative flex px-4 mb-4">
          {tabs.length > 1 && (
            <div
              className="absolute top-0 bottom-0 rounded-md bg-ink-surface border border-ink-border"
              style={{
                left: "1rem",
                width: `calc((100% - 2rem) / ${tabs.length})`,
                transform: `translateX(${activeIndex * 100}%)`,
                transition: "transform 320ms cubic-bezier(0.32, 0.72, 0, 1)",
              }}
            />
          )}
          {tabs.map((t) => (
            <button
              key={t.label}
              onClick={() => setTab(t.label)}
              className={`relative z-10 flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium transition-colors duration-200 ${
                tab === t.label ? "text-accent" : "text-ink-muted hover:text-ink-text"
              }`}
            >
              <t.icon size={13} /> {t.label}
            </button>
          ))}
        </div>

        <div className="px-4">
          <div key={tab} className="animate-fadeIn">
            {tab === "Préparation" && (
              <Preparation
                profile={profile}
                onMatchStarted={(m) => { setCurrentMatch(m); setTab("Saisie live"); }}
              />
            )}
            {tab === "Saisie live" && (
              <SaisieLive
                currentMatch={currentMatch}
                profile={profile}
                onMatchEnded={() => { setCurrentMatch(null); setTab("Préparation"); }}
              />
            )}
            {tab === "Analyse" && <Analyse />}
            {tab === "Gestion" && <Gestion profile={profile} />}
          </div>
        </div>
      </div>
    </div>
  );
}
