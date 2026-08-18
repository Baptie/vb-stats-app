import React, { useState } from "react";
import { supabase } from "../lib/supabaseClient";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) setError(error.message);
  };

  return (
    <div className="min-h-screen bg-ink-bg flex items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-ink-surface rounded-lg border border-ink-border p-6 space-y-4 animate-fadeIn"
      >
        <h1 className="text-lg font-semibold text-ink-text tracking-tight">VB Stats</h1>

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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full mt-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text focus:outline-none focus:border-accent transition-colors"
          />
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] shadow-[0_4px_16px_-4px_rgba(34,211,238,0.45)] transition-colors disabled:opacity-50"
        >
          {loading ? "Connexion..." : "Se connecter"}
        </button>

        <p className="text-[11px] text-ink-muted">
          Les comptes sont créés par l'administrateur du site.
        </p>
      </form>
    </div>
  );
}
