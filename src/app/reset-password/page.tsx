"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { LockKeyhole, Store } from "lucide-react";

export default function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const initialToken = fragment.get("token") || "";
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(() => setToken(initialToken), 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    const confirmation = String(form.get("confirmation") || "");
    if (password !== confirmation) {
      setError("Les mots de passe ne correspondent pas.");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error || "Impossible de modifier le mot de passe.");
      else {
        setMessage(data.message);
        setToken("");
      }
    } catch {
      setError("Impossible de joindre le serveur. Réessayez plus tard.");
    } finally {
      setLoading(false);
    }
  }

  const completed = Boolean(message);

  return (
    <main className="auth-page">
      <section className="auth-brand"><Link href="/" className="auth-logo"><span><Store size={22} /></span><strong>AFRIBUSINESS <b>AI</b></strong></Link></section>
      <section className="auth-card">
        <div className="auth-heading"><h1>Nouveau mot de passe</h1><p>Choisissez un mot de passe d’au moins 8 caractères.</p></div>
        {completed ? (
          <>
            <div className="auth-notice" role="status">{message}</div>
            <p className="auth-switch"><Link href="/login">Se connecter</Link></p>
          </>
        ) : token === null ? (
          <p className="auth-switch">Vérification du lien...</p>
        ) : !token ? (
          <>
            <div className="auth-error" role="alert">Ce lien est manquant ou invalide. Ouvrez le lien reçu par e-mail ou demandez-en un nouveau.</div>
            <p className="auth-switch"><Link href="/forgot-password">Demander un nouveau lien</Link></p>
          </>
        ) : (
          <form onSubmit={submit}>
            <label>Nouveau mot de passe<div className="auth-input"><LockKeyhole size={17} /><input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={completed} /></div></label>
            <label>Confirmer le mot de passe<div className="auth-input"><LockKeyhole size={17} /><input name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={completed} /></div></label>
            {error && <div className="auth-error" role="alert">{error}</div>}
            {message && <div className="auth-notice" role="status">{message}</div>}
            {!completed && <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Modification..." : "Modifier le mot de passe"}</button>}
          </form>
        )}
      </section>
    </main>
  );
}
