"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { Mail, Store } from "lucide-react";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email") }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error || "Impossible de traiter la demande.");
      else setMessage(data.message);
    } catch {
      setError("Impossible de joindre le serveur. Réessayez plus tard.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-brand"><Link href="/" className="auth-logo"><span><Store size={22} /></span><strong>AFRIBUSINESS <b>AI</b></strong></Link></section>
      <section className="auth-card">
        <div className="auth-heading"><h1>Mot de passe oublié ?</h1><p>Indiquez l’adresse e-mail associée à votre compte.</p></div>
        <form onSubmit={submit}>
          <label>Adresse e-mail<div className="auth-input"><Mail size={17} /><input name="email" type="email" placeholder="vous@entreprise.com" autoComplete="email" maxLength={254} required /></div></label>
          {error && <div className="auth-error" role="alert">{error}</div>}
          {message && <div className="auth-notice" role="status">{message}</div>}
          <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Envoi..." : "Envoyer le lien"}</button>
        </form>
        <p className="auth-switch"><Link href="/login">Retour à la connexion</Link></p>
      </section>
    </main>
  );
}
