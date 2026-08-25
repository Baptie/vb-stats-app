import React, { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import Legal from "./Legal";
import { messageErreur } from "../lib/errors";

// Supabase Auth exige un email en interne, mais l'app expose un login
// classique (identifiant, sans @) : on synthétise un email non-délivrable
// (TLD .invalid réservé par la RFC 2606) pour les nouveaux comptes. Les
// comptes existants créés avec une vraie adresse continuent de fonctionner
// tels quels (l'identifiant tapé est utilisé directement s'il contient "@").
const LOGIN_DOMAIN = "vbstats.invalid";
const USERNAME_RE = /^[a-z0-9](?:[a-z0-9._-]{1,30}[a-z0-9])?$/i;
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

const emailDeIdentifiant = (identifiant) => {
  const v = identifiant.trim();
  return v.includes("@") ? v : `${v.toLowerCase()}@${LOGIN_DOMAIN}`;
};

export default function Login() {
  const [mode, setMode] = useState("connexion"); // "connexion" | "inscription"
  const [identifiant, setIdentifiant] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [inscritOk, setInscritOk] = useState(false);
  const [accepteConfidentialite, setAccepteConfidentialite] = useState(false);
  const [pageLegale, setPageLegale] = useState(null);
  const [captchaToken, setCaptchaToken] = useState("");
  const turnstileRef = useRef(null);
  const widgetId = useRef(null);

  // Widget Turnstile rendu une seule fois (le même jeton sert pour connexion
  // ou inscription) ; le script est chargé en <script async> dans index.html
  // et peut ne pas être prêt au montage, d'où le petit polling.
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    const tryRender = () => {
      if (cancelled) return;
      if (window.turnstile && turnstileRef.current && widgetId.current === null) {
        widgetId.current = window.turnstile.render(turnstileRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (token) => setCaptchaToken(token),
          "expired-callback": () => setCaptchaToken(""),
          "error-callback": () => setCaptchaToken(""),
        });
      } else if (!window.turnstile) {
        setTimeout(tryRender, 200);
      }
    };
    tryRender();
    return () => {
      cancelled = true;
      if (window.turnstile && widgetId.current !== null) {
        window.turnstile.remove(widgetId.current);
        widgetId.current = null;
      }
    };
  }, []);

  const resetCaptcha = () => {
    setCaptchaToken("");
    if (window.turnstile && widgetId.current !== null) window.turnstile.reset(widgetId.current);
  };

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
    const { error } = await supabase.auth.signInWithPassword({
      email: emailDeIdentifiant(identifiant),
      password,
      options: { captchaToken },
    });
    setLoading(false);
    resetCaptcha();
    if (error) setError(messageErreur(error.message));
  };

  const handleInscription = async (e) => {
    e.preventDefault();
    setError(null);
    if (!USERNAME_RE.test(identifiant.trim())) {
      setError("Identifiant invalide (lettres, chiffres, points/tirets/underscores, 3 à 32 caractères).");
      return;
    }
    if (password !== passwordConfirm) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }
    if (!accepteConfidentialite) {
      setError("Merci d'accepter la politique de confidentialité pour continuer.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: emailDeIdentifiant(identifiant),
      password,
      options: { captchaToken },
    });
    setLoading(false);
    resetCaptcha();
    if (error) {
      setError(messageErreur(error.message));
      return;
    }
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
          <label className="text-xs text-ink-muted">Identifiant</label>
          <input
            type="text"
            required
            autoComplete="username"
            value={identifiant}
            onChange={(e) => setIdentifiant(e.target.value)}
            className="w-full mt-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text focus:outline-none focus:border-accent transition-colors"
          />
        </div>

        <div>
          <label className="text-xs text-ink-muted">Mot de passe</label>
          <input
            type="password"
            required
            minLength={10}
            autoComplete={mode === "connexion" ? "current-password" : "new-password"}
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
              minLength={10}
              autoComplete="new-password"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              className="w-full mt-1 px-3 py-2 bg-ink-surface2 border border-ink-border rounded-md text-sm text-ink-text focus:outline-none focus:border-accent transition-colors"
            />
          </div>
        )}

        {mode === "inscription" && (
          <label className="flex items-start gap-2 text-[11px] text-ink-muted animate-fadeIn">
            <input
              type="checkbox"
              checked={accepteConfidentialite}
              onChange={(e) => setAccepteConfidentialite(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              J'accepte la{" "}
              <button type="button" onClick={() => setPageLegale("confidentialite")} className="text-accent hover:underline">
                politique de confidentialité
              </button>
              .
            </span>
          </label>
        )}

        {TURNSTILE_SITE_KEY && <div ref={turnstileRef} />}

        {error && <p className="text-xs text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={loading || (TURNSTILE_SITE_KEY && !captchaToken)}
          className="w-full py-2.5 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-[#04202a] shadow-[0_4px_16px_-4px_rgba(34,211,238,0.45)] transition-colors disabled:opacity-50"
        >
          {loading ? "..." : mode === "connexion" ? "Se connecter" : "Créer mon compte"}
        </button>

        <p className="text-[11px] text-ink-muted">
          {mode === "connexion"
            ? "Pas encore de compte ? Crée-en un puis attends la validation d'un administrateur."
            : "Après inscription, un administrateur doit t'attribuer à un club avant que tu puisses accéder à l'application."}
        </p>

        <button
          type="button"
          onClick={() => setPageLegale("mentions")}
          className="text-[11px] text-ink-faint hover:text-ink-muted transition-colors underline"
        >
          Mentions légales
        </button>
      </form>

      {pageLegale && <Legal initialTab={pageLegale} onClose={() => setPageLegale(null)} />}
    </div>
  );
}
