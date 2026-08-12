import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import Login from "./pages/Login";
import Preparation from "./pages/Preparation";
import SaisieLive from "./pages/SaisieLive";
import Analyse from "./pages/Analyse";
import { ListChecks, Grid3x3, BarChart2, LogOut } from "lucide-react";

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [tab, setTab] = useState(0);
  const [currentMatch, setCurrentMatch] = useState(null);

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
      .select("id, club_id, nom, role")
      .eq("id", session.user.id)
      .single()
      .then(({ data, error }) => {
        if (error) console.error("Erreur chargement profil :", error.message);
        setProfile(data ?? null);
        setLoadingProfile(false);
      });
  }, [session]);

  if (!session) return <Login />;

  if (loadingProfile) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-gray-400">Chargement...</div>;
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-red-600 px-6 text-center">
        Ton compte est authentifié mais n'a pas encore de profil associé
        (table "profiles"). Demande à l'administrateur du club de le créer
        (voir étape 4 du script schema_v1.sql).
      </div>
    );
  }

  const tabs = [
    { label: "Préparation", icon: ListChecks },
    { label: "Saisie live", icon: Grid3x3 },
    { label: "Analyse", icon: BarChart2 },
  ];

  return (
    <div className="min-h-screen">
      <div className="max-w-md mx-auto pb-16">
        <div className="px-4 pt-5 pb-3 flex items-center justify-between">
          <h1 className="text-base font-semibold text-gray-800">App Volleyball — Club</h1>
          <button
            onClick={() => supabase.auth.signOut()}
            className="text-gray-400 hover:text-gray-600"
            title="Se déconnecter"
          >
            <LogOut size={16} />
          </button>
        </div>

        <div className="flex gap-1 px-4 mb-4">
          {tabs.map((t, i) => (
            <button
              key={t.label}
              onClick={() => setTab(i)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium"
              style={{
                background: tab === i ? "white" : "transparent",
                border: `1px solid ${tab === i ? "#b9b9b9" : "transparent"}`,
                color: tab === i ? "#3d3d3d" : "#9a9a9a",
              }}
            >
              <t.icon size={13} /> {t.label}
            </button>
          ))}
        </div>

        <div className="px-4">
          {tab === 0 && (
            <Preparation
              profile={profile}
              onMatchStarted={(m) => { setCurrentMatch(m); setTab(1); }}
            />
          )}
          {tab === 1 && <SaisieLive currentMatch={currentMatch} />}
          {tab === 2 && <Analyse />}
        </div>
      </div>
    </div>
  );
}
