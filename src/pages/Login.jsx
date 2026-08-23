import React, { useState } from "react";
import { supabase } from "../lib/supabaseClient";

export default function Login() {
  const [mode, setMode] = useState("connexion"); // "connexion" | "inscription"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [inscritOk, setInscritOk] = useState(false);

  const changerMode = (m) => {
    setMode(m);
    setError(null);
    setInscritOk(false);
    setPassword("");
    setPasswordConfirm("");
  };

  const handleConnexion = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) setError(error.message);
  };

  const handleInscription = async (e) => {
    e.preventDefault();
    setError(null);
    if (password !== passwordConfirm) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signUp({ email, password });
    setLoading(false);
    if (error) { setError(error.message); return; }
    setInscritOk(true);
  };

  if (mode === "inscription" && inscritOk) {
    return (
      <div className="min-h-screen bg-ink-bg flex items-center justify-center px-4">
        <div className="w-full max-w-sm bg-ink-surface rounded-lg border border-ink-border p-6 space-y-4 animate-fadeIn text-center">
          <h1 className="text-lg font-semibold text-ink-text tracking-tight">Compte créé</h1>
          <p className="text-sm text-ink-muted">
            Ton compte a bien été créé. Un administrateur doit maintenant t'attribuer à un club avant que tu puisses accéder à l'application.
          </p>
          <button
            onClick={() => changerMode("connexion")}
            className="w-full py-2.5 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] transition-colors"
          >
            Retour à la connexion
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ink-bg flex items-center justify-center px-4">
      <form
        onSubmit={mode === "connexion" ? handleConnexion : handleInscription}
        className="w-full max-w-sm bg-ink-surface rounded-lg border border-ink-border p-6 space-y-4 animate-fadeIn"
      >
        <h1 className="text-lg font-semibold text-ink-text tracking-tight">VB Stats</h1>

        <div className="flex gap-1 p-0.5 rounded-md bg-ink-surface2">
          <button
            type="button"
            onClick={() => changerMode("connexion")}
            className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
              mode === "connexion" ? "bg-ink-surface text-accent" : "text-ink-muted hover:text-ink-text"
            }`}
          >
            Se connecter
          </button>
          <button
            type="button"
            onClick={() => changerMode("inscription")}
            className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
              mode === "inscription" ? "bg-ink-surface text-accent" : "text-ink-muted hover:text-ink-text"
            }`}
          >
            Créer un compte
          </button>
        </div>

        <div>
          <label className="text-xs text-ink-muted">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full mt-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text focus:outline-none focus:border-accent transition-colors"
          />
        </div>

        <div>
          <label className="text-xs text-ink-muted">Mot de passe</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full mt-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text focus:outline-none focus:border-accent transition-colors"
          />
        </div>

        {mode === "inscription" && (
          <div className="animate-fadeIn">
            <label className="text-xs text-ink-muted">Confirmer le mot de passe</label>
            <input
              type="password"
              required
              minLength={6}
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              className="w-full mt-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text focus:outline-none focus:border-accent transition-colors"
            />
          </div>
        )}

        {error && <p className="text-xs text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] shadow-[0_4px_16px_-4px_rgba(34,211,238,0.45)] transition-colors disabled:opacity-50"
        >
          {loading ? "..." : mode === "connexion" ? "Se connecter" : "Créer mon compte"}
        </button>

        <p className="text-[11px] text-ink-muted">
          {mode === "connexion"
            ? "Pas encore de compte ? Crée-en un puis attends la validation d'un administrateur."
            : "Après inscription, un administrateur doit t'attribuer à un club avant que tu puisses accéder à l'application."}
        </p>
      </form>
    </div>
  );
}
