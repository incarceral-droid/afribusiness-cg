"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail, Store, User } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.get("name"), companyName: form.get("companyName"), email: form.get("email"), password: form.get("password") }),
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
        <div className="auth-heading"><h1>Créer votre entreprise</h1><p>Commencez gratuitement avec votre première entreprise.</p></div>
        <form onSubmit={submit}>
          <label>Nom complet<div className="auth-input"><User size={17} /><input name="name" placeholder="Votre nom" required /></div></label>
          <label>Nom de l&apos;entreprise<div className="auth-input"><Store size={17} /><input name="companyName" placeholder="Ex. Boutique Amina" required /></div></label>
          <label>Adresse e-mail<div className="auth-input"><Mail size={17} /><input name="email" type="email" placeholder="vous@entreprise.com" required /></div></label>
          <label>Mot de passe<div className="auth-input"><LockKeyhole size={17} /><input name="password" type={showPassword ? "text" : "password"} placeholder="Minimum 8 caractères" minLength={8} required /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label="Afficher le mot de passe">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
          {error && <div className="auth-error">{error}</div>}
          <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Création..." : "Créer mon compte"}</button>
        </form>
        <p className="auth-switch">Déjà inscrit ? <Link href="/login">Se connecter</Link></p>
      </section>
    </main>
  );
}
