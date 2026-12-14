import Link from "next/link";
import { Check, Store } from "lucide-react";

const plans = [
  { name: "Gratuit", price: "0", detail: "Pour commencer simplement", features: ["30 produits", "1 utilisateur", "Ventes de base", "Tableau de bord simple"] },
  { name: "Starter", price: "2 000", detail: "Pour les petites entreprises", features: ["200 produits", "Gestion des stocks", "Dépenses et clients", "Rapports simples"], popular: false },
  { name: "Pro", price: "5 000", detail: "Pour accélérer la croissance", features: ["Produits illimités", "Plusieurs utilisateurs", "Assistant AFRI AI", "Export PDF"], popular: true },
  { name: "Business", price: "10 000", detail: "Pour les groupes et réseaux", features: ["Multi-établissements", "Permissions personnalisées", "Rapports avancés", "Support prioritaire"] },
];

export default function PricingPage() {
  return (
    <main className="pricing-page">
      <nav className="pricing-nav"><Link href="/" className="auth-logo"><span><Store size={22} /></span><strong>AFRIBUSINESS <b>AI</b></strong></Link><div><Link href="/login">Connexion</Link><Link className="pricing-start" href="/register">Commencer</Link></div></nav>
      <section className="pricing-heading"><p>FORMULES SIMPLES</p><h1>Une formule adaptée à chaque étape</h1><span>Chaque entreprise commence automatiquement avec la formule Gratuit. Les paiements d&apos;abonnement ne sont pas encore activés.</span></section>
      <section className="plans-grid">{plans.map((plan) => (
        <article className={`plan-card ${plan.popular ? "popular" : ""}`} key={plan.name}>{plan.popular && <div className="popular-label">POPULAIRE</div>}<h2>{plan.name}</h2><p>{plan.detail}</p><div className="plan-price"><strong>{plan.price}</strong><span> FCFA / mois</span></div>{plan.name === "Gratuit" ? <Link href="/register">Créer gratuitement</Link> : <span className="pricing-start" aria-disabled="true">Bientôt disponible</span>}<ul>{plan.features.map((feature) => <li key={feature}><Check size={16} />{feature}</li>)}</ul></article>
      ))}</section>
    </main>
  );
}
