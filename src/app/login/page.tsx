"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail, Store } from "lucide-react";

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(true);
  const [offlineReady, setOfflineReady] = useState(false);

  useEffect(() => {
    const updateConnectivity = () => {
      setOnline(navigator.onLine);
      try {
        const companyId = localStorage.getItem("afribusiness-last-company-id");
        setOfflineReady(Boolean(companyId &&
          localStorage.getItem(`afribusiness-products:${companyId}`) !== null &&
          localStorage.getItem(`afribusiness-sales:${companyId}`) !== null));
      } catch {
        setOfflineReady(false);
      }
    };
    updateConnectivity();
    window.addEventListener("online", updateConnectivity);
    window.addEventListener("offline", updateConnectivity);
    return () => {
      window.removeEventListener("online", updateConnectivity);
      window.removeEventListener("offline", updateConnectivity);
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error || "Connexion impossible.");
      else window.location.replace("/");
    } catch {
      setError("Le serveur est inaccessible. Si ce compte a déjà été utilisé sur cet appareil, continuez hors connexion.");
    } finally {
      setLoading(false);
    }
  }

  function continueOffline() {
    if (!offlineReady || navigator.onLine) return;
    window.location.replace("/");
  }

  return (
    <main className="auth-page">
      <section className="auth-brand"><Link href="/" className="auth-logo"><span><Store size={22} /></span><strong>AFRIBUSINESS <b>AI</b></strong></Link></section>
      <section className="auth-card">
        <div className="auth-heading"><h1>Bon retour</h1><p>Connectez-vous à votre espace AFRIBUSINESS.</p></div>
        <form onSubmit={submit}>
          <label>Adresse e-mail<div className="auth-input"><Mail size={17} /><input name="email" type="email" placeholder="vous@entreprise.com" required /></div></label>
          <label>Mot de passe<div className="auth-input"><LockKeyhole size={17} /><input name="password" type={showPassword ? "text" : "password"} placeholder="Votre mot de passe" required /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label="Afficher le mot de passe">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
          <Link className="auth-forgot" href="/forgot-password">Mot de passe oublié ?</Link>
          {error && <div className="auth-error">{error}</div>}
          <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Connexion..." : "Se connecter"}</button>
        </form>
        {!online && offlineReady && <button className="auth-submit" type="button" onClick={continueOffline}>Continuer hors connexion</button>}
        {!online && !offlineReady && <p className="auth-error">Connectez-vous une première fois en ligne sur cet appareil pour préparer le mode hors connexion.</p>}
        <p className="auth-switch">Pas encore de compte ? <Link href="/register">Créer un compte gratuit</Link></p>
        <p className="auth-switch"><Link href="/tarifs">Comparer les formules</Link></p>
      </section>
    </main>
  );
}
