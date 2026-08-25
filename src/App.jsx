import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import Login from "./pages/Login";
import Preparation from "./pages/Preparation";
import SaisieLive from "./pages/SaisieLive";
import Analyse from "./pages/Analyse";
import Gestion from "./pages/Gestion";
import Legal from "./pages/Legal";
import { useSyncLoop } from "./lib/sync";
import { ListChecks, Grid3x3, BarChart2, Settings, LogOut } from "lucide-react";

const APP_VERSION = "1.1";

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [estCoach, setEstCoach] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [tab, setTab] = useState("Préparation");
  const [currentMatch, setCurrentMatch] = useState(null);
  const [pageLegale, setPageLegale] = useState(null);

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
      .select("id, club_id, nom, role, joueur_id")
      .eq("id", session.user.id)
      .single()
      .then(async ({ data, error }) => {
        if (error) console.error("Erreur chargement profil :", error.message);
        setProfile(data ?? null);
        // Un joueur peut aussi coacher une ou plusieurs équipes : dans ce
        // cas il garde l'accès complet, pas seulement l'onglet Analyse.
        let coach = false;
        if (data) {
          const { count } = await supabase
            .from("coachs_equipes")
            .select("id", { count: "exact", head: true })
            .eq("profile_id", data.id);
          coach = (count ?? 0) > 0;
        }
        setEstCoach(coach);
        if (data?.role === "joueur" && !coach) setTab("Analyse");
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
      <div className="min-h-screen bg-ink-bg flex flex-col items-center justify-center text-sm text-ink-text px-6 text-center gap-4">
        <p className="max-w-sm text-ink-muted">
          Ton compte est créé mais en attente d'attribution à un club. Demande à un administrateur de valider ton accès.
        </p>
        <button
          onClick={() => supabase.auth.signOut()}
          className="flex items-center gap-1.5 text-xs text-ink-muted hover:text-red-400 transition-colors"
        >
          <LogOut size={13} /> Déconnexion
        </button>
      </div>
    );
  }

  const tousLesOnglets = [
    { label: "Préparation", icon: ListChecks },
    { label: "Saisie live", icon: Grid3x3 },
    { label: "Analyse", icon: BarChart2 },
    { label: "Gestion", icon: Settings },
  ];
  // Le rôle joueur ne fait que consulter les matchs où il est impliqué,
  // sauf s'il coache aussi une équipe (accès complet dans ce cas).
  const tabs = profile.role === "joueur" && !estCoach ? tousLesOnglets.filter((t) => t.label === "Analyse") : tousLesOnglets;

  const activeIndex = Math.max(0, tabs.findIndex((t) => t.label === tab));

  return (
    <div className="min-h-screen bg-ink-bg lg:flex">
      {/* Chrome : barre d'onglets horizontale en haut sur mobile, sidebar
          verticale à gauche sur desktop (>=1024px) — un seul jeu de pages est
          monté dans les deux cas, seule la navigation change de forme. */}
      <div className="lg:w-60 lg:shrink-0 lg:h-screen lg:sticky lg:top-0 lg:border-r lg:border-ink-border lg:flex lg:flex-col">
        <div className="lg:hidden px-4 pt-5 pb-3 flex items-center justify-between">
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

        <div className="lg:hidden relative flex px-4 mb-4">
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

        <div className="hidden lg:flex lg:flex-col lg:h-full lg:px-5 lg:py-6">
          <h1 className="text-base font-semibold text-ink-text tracking-tight mb-8">VB Stats</h1>
          <nav className="relative flex flex-col gap-1">
            {tabs.length > 1 && (
              <div
                className="absolute left-0 right-0 rounded-md bg-ink-surface border border-ink-border"
                style={{
                  top: 0,
                  height: `calc(100% / ${tabs.length})`,
                  transform: `translateY(${activeIndex * 100}%)`,
                  transition: "transform 320ms cubic-bezier(0.32, 0.72, 0, 1)",
                }}
              />
            )}
            {tabs.map((t) => (
              <button
                key={t.label}
                onClick={() => setTab(t.label)}
                className={`relative z-10 flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium transition-colors duration-200 ${
                  tab === t.label ? "text-accent" : "text-ink-muted hover:text-ink-text"
                }`}
              >
                <t.icon size={15} /> {t.label}
              </button>
            ))}
          </nav>
          <div className="flex-1" />
          <button
            onClick={() => supabase.auth.signOut()}
            className="flex items-center gap-2 text-xs text-ink-muted hover:text-red-400 transition-colors pt-4 mt-4 border-t border-ink-border"
            title="Se déconnecter"
          >
            <LogOut size={14} />
            Déconnexion
          </button>
          <button
            type="button"
            onClick={() => setPageLegale("confidentialite")}
            className="text-[10px] text-ink-faint hover:text-ink-muted transition-colors text-left pt-3"
          >
            v{APP_VERSION} · Baptiste CARON · {new Date().getFullYear()} · Confidentialité
          </button>
        </div>
      </div>

      {pageLegale && <Legal initialTab={pageLegale} onClose={() => setPageLegale(null)} />}

      <main className="lg:flex-1 lg:min-w-0">
        <div className="max-w-md mx-auto pb-16 px-4 lg:max-w-6xl lg:mx-0 lg:px-10 lg:py-10 lg:pb-10">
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
      </main>
    </div>
  );
}
