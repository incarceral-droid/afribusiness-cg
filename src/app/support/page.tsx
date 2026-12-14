import Link from "next/link";
import { BookOpen, ChevronRight, LifeBuoy, Mail, MessageCircle, Search, Store } from "lucide-react";

export default function SupportPage() {
  return (
    <main className="support-page">
      <nav className="support-nav"><Link href="/accueil" className="auth-logo"><span><Store size={22} /></span><strong>AFRIBUSINESS <b>AI</b></strong></Link><div><Link href="/tarifs">Tarifs</Link><Link href="/login">Connexion</Link></div></nav>
      <section className="support-hero"><LifeBuoy size={30} /><p>CENTRE D&apos;AIDE</p><h1>Comment pouvons-nous vous aider ?</h1><div><Search size={18} /><input placeholder="Rechercher dans l&apos;aide..." /></div></section>
      <section className="support-content">
        <article><span><BookOpen size={22} /></span><h2>Guides d&apos;utilisation</h2><p>Apprenez les bases pour gérer votre entreprise.</p><Link href="/register">Créer un compte <ChevronRight size={16} /></Link></article>
        <article><span><MessageCircle size={22} /></span><h2>Assistant support</h2><p>Identifiez-vous pour accéder à l&apos;assistant.</p><Link href="/login">Se connecter <ChevronRight size={16} /></Link></article>
        <article><span><Mail size={22} /></span><h2>Contacter l&apos;équipe</h2><p>Envoyez-nous une demande d&apos;assistance.</p><Link href="mailto:support@afribusines.ai">Écrire au support <ChevronRight size={16} /></Link></article>
      </section>
    </main>
  );
}
