import Link from "next/link";
import { ArrowRight, BarChart3, Box, BrainCircuit, ShieldCheck, Store, Users } from "lucide-react";

export default function LandingPage() {
  return (
    <main className="landing-page">
      <nav className="landing-nav">
        <Link href="/accueil" className="auth-logo"><span><Store size={22} /></span><strong>AFRIBUSINESS <b>AI</b></strong></Link>
        <div><Link href="/tarifs">Tarifs</Link><Link href="/support">Support</Link><Link href="/login">Connexion</Link><Link className="landing-cta" href="/register">Créer un compte</Link></div>
      </nav>
      <section className="hero">
        <div className="hero-copy"><p>PLATEFORME DE GESTION AFRICAINE</p><h1>Votre entreprise,<br /><span>plus intelligente.</span></h1><h2>Gérez vos ventes, votre stock, vos dépenses et vos clients depuis un seul espace simple et sécurisé.</h2><div><Link href="/register">Commencer gratuitement <ArrowRight size={17} /></Link><Link href="/tarifs">Voir les tarifs</Link></div></div>
        <div className="hero-visual"><div className="hero-card"><div className="hero-card-top"><span>Aperçu de l&apos;activité</span><b>AUJOURD&apos;HUI</b></div><strong>0 FCFA</strong><p>Aucune vente enregistrée</p><div className="hero-chart"><i /><i /><i /><i /><i /><i /><i /></div></div><div className="floating-card"><BrainCircuit size={18} /><div><strong>AFRI AI</strong><span>Prêt à analyser vos données</span></div></div></div>
      </section>
      <section className="feature-band">
        <article><span><ShoppingIcon /></span><div><strong>Ventes & caisse</strong><p>Encaissez et suivez chaque transaction.</p></div></article>
        <article><span><Box size={20} /></span><div><strong>Stocks intelligents</strong><p>Anticipez les ruptures et réapprovisionnements.</p></div></article>
        <article><span><BarChart3 size={20} /></span><div><strong>Rapports clairs</strong><p>Comprenez réellement votre performance.</p></div></article>
        <article><span><ShieldCheck size={20} /></span><div><strong>Données protégées</strong><p>Accès isolés et sessions sécurisées.</p></div></article>
      </section>
    </main>
  );
}

function ShoppingIcon() {
  return <Users size={20} />;
}
