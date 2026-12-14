"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail, Store } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    const data = await response.json();
    setLoading(false);
    if (!response.ok) setError(data.error);
    else router.push("/");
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
        <p className="auth-switch">Pas encore de compte ? <Link href="/register">Créer un compte</Link></p>
      </section>
    </main>
  );
}
