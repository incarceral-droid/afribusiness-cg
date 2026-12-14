"use client";

import Link from "next/link";
import { Building2, CreditCard, LayoutDashboard, LifeBuoy, Search, Settings, Store, Users } from "lucide-react";

export default function AdminPage() {
  return (
    <div className="app-shell">
      <aside className="sidebar"><div className="brand"><div className="brand-mark"><Store size={22} /></div><div><strong>AFRIBUSINESS</strong><span>AI</span></div></div><nav className="nav-list"><span className="nav-title">ADMINISTRATION</span><Link className="nav-item active" href="/admin"><LayoutDashboard size={19} /><span>Vue générale</span></Link><button className="nav-item"><Users size={19} /><span>Utilisateurs</span></button><button className="nav-item"><Building2 size={19} /><span>Entreprises</span></button><button className="nav-item"><CreditCard size={19} /><span>Abonnements</span></button><button className="nav-item"><LifeBuoy size={19} /><span>Support</span></button><button className="nav-item"><Settings size={19} /><span>Paramètres</span></button></nav></aside>
      <main className="main"><header className="topbar"><div className="search"><Search size={18} /><input placeholder="Rechercher..." /></div></header><div className="content"><div className="page-heading"><div><p>Plateforme</p><h1>Administration générale</h1></div></div><section className="metrics-grid"><Metric title="Utilisateurs" value="0" detail="Comptes enregistrés" /><Metric title="Entreprises" value="0" detail="Données isolées" /><Metric title="Abonnements" value="0" detail="Aucun abonnement actif" /><Metric title="Revenus" value="0 FCFA" detail="Transactions réelles" /></section><section className="panel stock-panel"><div className="panel-heading"><div><h2>Activité de la plateforme</h2><p>Aucune donnée enregistrée pour le moment</p></div></div><div className="empty-products"><LifeBuoy size={22} /><div><strong>Aucune demande récente</strong><span>Les inscriptions et abonnements apparaîtront ici.</span></div></div></section></div></main>
    </div>
  );
}

function Metric({ title, value, detail }: { title: string; value: string; detail: string }) {
  return <div className="metric-card"><div className="metric-icon blue"><Building2 size={20} /></div><div className="metric-copy"><span>{title}</span><strong>{value}</strong><small>{detail}</small></div></div>;
}
