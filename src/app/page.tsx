"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Bell,
  Box,
  ChevronDown,
  CircleHelp,
  ContactRound,
  LayoutDashboard,
  Menu,
  MessageCircle,
  MoreHorizontal,
  PackagePlus,
  Plus,
  ReceiptText,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  TriangleAlert,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import { enqueueOperation, getQueuedOperations } from "@/lib/offline-sync";
import LoginPage from "./login/page";

type Product = { id: string; name: string; buy: number; sell: number; stock: number; lowStockThreshold?: number };
type Sale = { id: string; total: number; date: string; productId: string; productName: string; quantity: number; unitPrice: number; unitCost: number };
type DashboardSummary = {
  revenueToday: number;
  revenueMonth: number;
  salesCountMonth: number;
  expensesMonth: number;
  costOfGoodsMonth: number;
  estimatedProfitMonth: number;
  stockValue: number;
  lowStockCount: number;
  customerCount: number;
};

const nav = [
  { label: "Tableau de bord", icon: LayoutDashboard, active: true, href: "/" },
  { label: "Ventes", icon: ShoppingBag, href: "/ventes" },
  { label: "Produits", icon: Box, href: "/produits" },
  { label: "Stocks", icon: PackagePlus, href: "/stocks" },
  { label: "Dépenses", icon: WalletCards, href: "/depenses" },
  { label: "Clients", icon: Users, href: "/clients" },
  { label: "Factures", icon: ReceiptText, href: "/factures" },
  { label: "Approvisionnements", icon: Truck, href: "/approvisionnements" },
  { label: "Fournisseurs", icon: ContactRound, href: "/fournisseurs" },
];

export default function Home() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [period, setPeriod] = useState("Ce mois");
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [profile, setProfile] = useState({ name: "", companyName: "Mon entreprise", plan: "FREE" });
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [modal, setModal] = useState<"sale" | "product" | null>(null);
  const [saleError, setSaleError] = useState("");
  const [operationError, setOperationError] = useState("");
  const [authRequired, setAuthRequired] = useState(true);

  useEffect(() => {
    let refreshInProgress = false;
    const refresh = async () => {
      if (refreshInProgress) return;
      refreshInProgress = true;
      try {
        const sessionResponse = await fetch("/api/auth/me", { cache: "no-store" });
        if (sessionResponse.status === 401) {
          setAuthRequired(true);
          setCompanyId("");
          setProducts([]);
          setSales([]);
          setSummary(null);
          return;
        }
        if (!sessionResponse.ok) throw new Error("Impossible de vérifier la session.");
        const sessionData = await sessionResponse.json() as { user: { id: string; name: string; email: string; companyId: string; companyName: string; plan: string } };
        const currentCompanyId = sessionData.user.companyId;
        setCompanyId(currentCompanyId);
        setProfile({
          name: sessionData.user.name,
          companyName: sessionData.user.companyName,
          plan: sessionData.user.plan,
        });
        setAuthRequired(false);
        localStorage.setItem("afribusiness-last-company-id", currentCompanyId);
        localStorage.setItem(`afribusiness-user:${currentCompanyId}`, JSON.stringify({
          name: sessionData.user.name,
          companyName: sessionData.user.companyName,
          plan: sessionData.user.plan,
        }));
        const cachedProducts = localStorage.getItem(`afribusiness-products:${currentCompanyId}`);
        const cachedSales = localStorage.getItem(`afribusiness-sales:${currentCompanyId}`);
        const cachedSummary = localStorage.getItem(`afribusiness-summary:${currentCompanyId}`);
        setProducts(cachedProducts ? JSON.parse(cachedProducts) : []);
        setSales(cachedSales ? JSON.parse(cachedSales) : []);
        setSummary(cachedSummary ? JSON.parse(cachedSummary) : null);
        if (getQueuedOperations().some((operation) => operation.companyId === currentCompanyId)) return;
        const [productResponse, salesResponse, summaryResponse] = await Promise.all([
          fetch("/api/products", { cache: "no-store" }),
          fetch("/api/sales", { cache: "no-store" }),
          fetch("/api/dashboard/summary", { cache: "no-store" }),
        ]);
        if (productResponse.status === 401 || salesResponse.status === 401 || summaryResponse.status === 401) {
          setAuthRequired(true);
          setCompanyId("");
          setProducts([]);
          setSales([]);
          setSummary(null);
          return;
        }
        if (!productResponse.ok || !salesResponse.ok || !summaryResponse.ok) {
          throw new Error("Impossible de charger les données de l’entreprise.");
        }
        const [productData, salesData, summaryData] = await Promise.all([
          productResponse.json(), salesResponse.json(), summaryResponse.json(),
        ]);
        setProducts(productData.products);
        setSales(salesData.sales);
        setSummary(summaryData.summary);
        localStorage.setItem(`afribusiness-summary:${currentCompanyId}`, JSON.stringify(summaryData.summary));
        setAuthRequired(false);
      } catch (error) {
        if (!navigator.onLine) {
          try {
            const cachedCompanyId = localStorage.getItem("afribusiness-last-company-id") || "";
            if (!cachedCompanyId) {
              setAuthRequired(true);
              return;
            }
            setCompanyId(cachedCompanyId);
            const cachedProfile = localStorage.getItem(`afribusiness-user:${cachedCompanyId}`);
            if (cachedProfile) setProfile(JSON.parse(cachedProfile));
            const cachedProducts = localStorage.getItem(`afribusiness-products:${cachedCompanyId}`);
            const cachedSales = localStorage.getItem(`afribusiness-sales:${cachedCompanyId}`);
            const cachedSummary = localStorage.getItem(`afribusiness-summary:${cachedCompanyId}`);
            setProducts(cachedProducts ? JSON.parse(cachedProducts) : []);
            setSales(cachedSales ? JSON.parse(cachedSales) : []);
            setSummary(cachedSummary ? JSON.parse(cachedSummary) : null);
            setAuthRequired(false);
          } catch (cacheError) {
            setAuthRequired(true);
            setOperationError(cacheError instanceof Error ? cacheError.message : "Les données locales sont illisibles.");
          }
        } else {
          setAuthRequired(true);
          setOperationError(error instanceof Error ? error.message : "Erreur de chargement des données.");
        }
      } finally {
        refreshInProgress = false;
      }
    };
    void refresh();
    window.addEventListener("afribusiness:sync-complete", refresh);
    const refreshWhenOnline = () => {
      if (navigator.onLine && document.visibilityState === "visible") void refresh();
    };
    const intervalId = window.setInterval(refreshWhenOnline, 15000);
    window.addEventListener("online", refreshWhenOnline);
    document.addEventListener("visibilitychange", refreshWhenOnline);
    return () => {
      window.removeEventListener("afribusiness:sync-complete", refresh);
      window.removeEventListener("online", refreshWhenOnline);
      document.removeEventListener("visibilitychange", refreshWhenOnline);
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (companyId) localStorage.setItem(`afribusiness-products:${companyId}`, JSON.stringify(products));
  }, [companyId, products]);

  useEffect(() => {
    if (companyId) localStorage.setItem(`afribusiness-sales:${companyId}`, JSON.stringify(sales));
  }, [companyId, sales]);

  useEffect(() => {
    if (!companyId || !navigator.onLine) return;
    void Promise.resolve()
      .then(() => {
        if (getQueuedOperations().some((operation) => operation.companyId === companyId)) return null;
        return fetch("/api/dashboard/summary", { cache: "no-store" });
      })
      .then(async (response) => {
        if (!response) return;
        if (!response.ok) throw new Error("Impossible d’actualiser les indicateurs financiers.");
        const data = await response.json();
        setSummary(data.summary);
        localStorage.setItem(`afribusiness-summary:${companyId}`, JSON.stringify(data.summary));
      })
      .catch((error: unknown) => {
        setOperationError(error instanceof Error ? error.message : "Erreur d’actualisation du tableau de bord.");
      });
  }, [companyId, sales, products]);

  const revenue = useMemo(() => sales.reduce((sum, sale) => sum + sale.total, 0), [sales]);
  const stockValue = useMemo(
    () => products.reduce((sum, product) => sum + product.stock * product.buy, 0),
    [products],
  );
  const revenueMonth = summary?.revenueMonth ?? revenue;
  const estimatedProfit = summary?.estimatedProfitMonth ?? 0;
  const currentStockValue = summary?.stockValue ?? stockValue;
  const lowStockProducts = useMemo(
    () => products.filter((product) => product.stock <= (product.lowStockThreshold ?? 5)),
    [products],
  );

  const chartData = useMemo(() => {
    const map = new Map<string, number>();
    sales.forEach((sale) => {
      const date = new Date(sale.date);
      const key = date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
      map.set(key, (map.get(key) || 0) + sale.total);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [sales]);

  if (authRequired) return <LoginPage />;

  async function addProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profile.plan === "FREE" && products.length >= 30) {
      setOperationError("La formule Gratuit est limitée à 30 produits. Consultez les offres pour évoluer.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const product: Product = {
      id: crypto.randomUUID(),
      name: String(form.get("name")),
      buy: Number(form.get("buy")),
      sell: Number(form.get("sell")),
      stock: Number(form.get("stock")),
    };
    if (!companyId) {
      setOperationError("Connectez-vous une première fois pour associer les opérations à votre entreprise.");
      return;
    }
    setOperationError("");
    if (navigator.onLine) {
      try {
        const response = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(product),
        });
        const data = await response.json();
        if (!response.ok) {
          setOperationError(data.error || "Impossible d’enregistrer le produit.");
          return;
        }
        setProducts((items) => [data.product, ...items.filter((item) => item.id !== data.product.id)]);
        setModal(null);
        return;
      } catch {
        enqueueOperation({ id: product.id, companyId, method: "POST", path: "/api/products", body: product });
      }
    } else {
      enqueueOperation({ id: product.id, companyId, method: "POST", path: "/api/products", body: product });
    }
    setProducts((items) => [product, ...items]);
    setModal(null);
  }

  async function addSale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const productId = String(form.get("productId"));
    const quantity = Number(form.get("quantity"));
    const product = products.find((item) => item.id === productId);
    if (!companyId) {
      setSaleError("Connectez-vous une première fois pour associer les opérations à votre entreprise.");
      return;
    }
    if (!product) {
      setSaleError("Sélectionnez un produit.");
      return;
    }
    if (quantity < 1) {
      setSaleError("La quantité doit être supérieure à zéro.");
      return;
    }
    if (quantity > product.stock) {
      setSaleError(`Stock insuffisant. Disponible : ${product.stock}.`);
      return;
    }
    const discount = Math.max(Number(form.get("discount") || 0), 0);
    if (!Number.isSafeInteger(discount) || discount > product.sell * quantity) {
      setSaleError("La réduction ne peut pas dépasser le montant de la vente.");
      return;
    }
    const total = product.sell * quantity - discount;
    const sale: Sale = {
      id: crypto.randomUUID(),
      total,
      date: new Date().toISOString(),
      productId: product.id,
      productName: product.name,
      quantity,
      unitPrice: product.sell,
      unitCost: product.buy,
    };
    const body = {
      id: sale.id,
      productId: product.id,
      quantity,
      discount,
      paymentMethod: String(form.get("payment")),
    };
    setSaleError("");
    if (navigator.onLine) {
      try {
        const response = await fetch("/api/sales", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await response.json();
        if (!response.ok) {
          setSaleError(data.error || "Impossible d’enregistrer la vente.");
          return;
        }
        setSales((items) => [data.sale, ...items]);
        setProducts((items) => items.map((item) =>
          item.id === product.id ? { ...item, stock: item.stock - quantity } : item,
        ));
        setModal(null);
        return;
      } catch {
        enqueueOperation({ id: sale.id, companyId, method: "POST", path: "/api/sales", body });
      }
    } else {
      enqueueOperation({ id: sale.id, companyId, method: "POST", path: "/api/sales", body });
    }
    setSales((items) => [
      sale,
      ...items,
    ]);
    setProducts((items) =>
      items.map((item) =>
        item.id === product.id ? { ...item, stock: item.stock - quantity } : item,
      ),
    );
    setSaleError("");
    setModal(null);
  }

  return (
    <div className={dark ? "dark-app" : ""}>
      <div className="app-shell">
        <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
          <div className="brand">
            <div className="brand-mark"><Store size={22} strokeWidth={2.4} /></div>
            <div>
              <strong>AFRIBUSINESS</strong>
              <span>AI</span>
            </div>
            <button className="close-mobile" onClick={() => setMobileOpen(false)} aria-label="Fermer">
              <X size={20} />
            </button>
          </div>

          <button className="company-switcher">
            <div className="company-avatar">AB</div>
            <div className="company-copy">
              <strong>{profile.companyName}</strong>
              <span>Établissement principal</span>
            </div>
            <ChevronDown size={16} />
          </button>

          <nav className="nav-list">
            <span className="nav-title">MENU PRINCIPAL</span>
            {nav.map((item) => (
              <Link href={item.href} className={`nav-item ${item.active ? "active" : ""}`} key={item.label}>
                <item.icon size={19} />
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>

          <div className="sidebar-bottom">
            <button className="nav-item"><BarChart3 size={19} /><span>Rapports</span></button>
            <button className="nav-item"><Settings size={19} /><span>Paramètres</span></button>
            <button className="nav-item"><CircleHelp size={19} /><span>Centre d&apos;aide</span></button>
            <Link href="/tarifs" className="nav-item"><Store size={19} /><span>Offre {profile.plan === "FREE" ? "Gratuit" : profile.plan}</span></Link>
            <div className="user-card">
              <div className="user-avatar">{profile.name.slice(0, 2).toUpperCase() || "AF"}</div>
              <div><strong>{profile.name || "Utilisateur"}</strong><span>Propriétaire</span></div>
              <MoreHorizontal size={18} />
            </div>
          </div>
        </aside>

        {mobileOpen && <button className="backdrop" onClick={() => setMobileOpen(false)} aria-label="Fermer" />}

        <main className="main">
          <header className="topbar">
            <button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Ouvrir le menu">
              <Menu size={22} />
            </button>
            <div className="search">
              <Search size={18} />
              <input placeholder="Rechercher..." aria-label="Rechercher" />
              <kbd>⌘ K</kbd>
            </div>
            <div className="top-actions">
              <button
                className="icon-button theme-button"
                onClick={() => setDark((value) => !value)}
                aria-label="Changer de thème"
              >
                {dark ? "☀" : "◐"}
              </button>
              <button
                className="icon-button"
                aria-label={lowStockProducts.length
                  ? `${lowStockProducts.length} alerte${lowStockProducts.length > 1 ? "s" : ""} de stock`
                  : "Aucune alerte de stock"}
                title="Voir les alertes de stock"
                onClick={() => document.getElementById("stock-alerts")?.scrollIntoView({ behavior: "smooth" })}
              >
                <Bell size={19} />
                {lowStockProducts.length > 0 && <i />}
              </button>
              {authRequired && <Link className="login-action" href="/login">Se connecter</Link>}
              <button className="primary-action" onClick={() => setModal("sale")}><Plus size={18} /> Nouvelle vente</button>
            </div>
          </header>

          <div className="content">
            {authRequired && <div className="data-notice">Connectez-vous pour enregistrer et synchroniser vos données entre appareils. <Link href="/register">Créer un compte</Link></div>}
            {operationError && <div className="auth-error data-error">{operationError}</div>}
            <div className="page-heading">
              <div>
                <p>Vue d&apos;ensemble</p>
                <h1>Tableau de bord</h1>
              </div>
              <button className="period-button" onClick={() => setPeriod(period === "Ce mois" ? "Cette année" : "Ce mois")}>
                {period}<ChevronDown size={16} />
              </button>
            </div>

            <section className="metrics-grid">
              <Metric title="Chiffre d'affaires du mois" value={`${revenueMonth.toLocaleString("fr-FR")} FCFA`} detail={`${(summary?.revenueToday ?? 0).toLocaleString("fr-FR")} FCFA aujourd'hui`} icon={<TrendingUp size={20} />} accent="blue" />
              <Metric title="Bénéfice estimé" value={`${estimatedProfit.toLocaleString("fr-FR")} FCFA`} detail="Ventes − coût stock − dépenses" icon={<WalletCards size={20} />} accent="green" />
              <Metric title="Nombre de ventes" value={String(summary?.salesCountMonth ?? sales.length)} detail="Ce mois-ci" icon={<ShoppingBag size={20} />} accent="violet" />
              <Metric title="Valeur du stock" value={`${currentStockValue.toLocaleString("fr-FR")} FCFA`} detail={`${products.length} produit${products.length > 1 ? "s" : ""}${summary?.lowStockCount ? ` · ${summary.lowStockCount} à réapprovisionner` : ""}`} icon={<Box size={20} />} accent="orange" />
            </section>

            <section className="dashboard-grid">
              <div className="panel chart-panel">
                <div className="panel-heading">
                  <div><h2>Évolution du chiffre d&apos;affaires</h2><p>{sales.length ? "Données calculées depuis les ventes" : "Aucune vente enregistrée"}</p></div>
                  <button className="icon-button"><MoreHorizontal size={19} /></button>
                </div>
                <div className="chart-wrap">
                  {chartData.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#2563eb" stopOpacity={0.22} />
                            <stop offset="100%" stopColor="#2563eb" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f5" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#8b95a5", fontSize: 12 }} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8b95a5", fontSize: 12 }} />
                        <Tooltip formatter={(value) => [`${Number(value).toLocaleString("fr-FR")} FCFA`, "Ventes"]} />
                        <Area type="monotone" dataKey="value" stroke="#2563eb" strokeWidth={3} fill="url(#salesFill)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="empty-chart">
                      <div className="empty-icon"><BarChart3 size={24} /></div>
                      <strong>Vos ventes apparaîtront ici</strong>
                      <span>Enregistrez une première vente pour démarrer vos analyses.</span>
                      <button onClick={() => setModal("sale")}><Plus size={16} /> Nouvelle vente</button>
                    </div>
                  )}
                </div>
              </div>

              <div className="panel ai-panel">
                <div className="ai-heading">
                  <div className="ai-icon"><Sparkles size={19} /></div>
                  <div><h2>AFRI AI</h2><span>Assistant intelligent</span></div>
                  <span className="beta">BÊTA</span>
                </div>
                <div className="ai-body">
                  <div className="ai-message">
                    <Sparkles size={16} />
                    <p>Bonjour ! Je peux analyser votre activité dès que vous aurez enregistré des données.</p>
                  </div>
                  <button onClick={() => setModal(null)}>Voir mon rapport</button>
                </div>
              </div>
            </section>

            {lowStockProducts.length > 0 && (
              <section className="panel stock-panel" id="stock-alerts">
                <div className="panel-heading stock-alert-header">
                  <div>
                    <h2 className="stock-alert-heading"><TriangleAlert size={16} /> Alertes de stock</h2>
                    <p>{lowStockProducts.length} produit{lowStockProducts.length > 1 ? "s" : ""} sous le seuil de réapprovisionnement</p>
                  </div>
                  <a
                    className="secondary-action"
                    href={createWhatsAppStockAlert(lowStockProducts)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle size={16} /> Préparer l&apos;alerte WhatsApp
                  </a>
                </div>
                <div className="product-list">
                  {lowStockProducts.slice(0, 5).map((product) => (
                    <div className="product-row" key={product.id}>
                      <div className="product-avatar"><TriangleAlert size={18} /></div>
                      <div>
                        <strong>{product.name}</strong>
                        <span>Seuil : {product.lowStockThreshold ?? 5}</span>
                      </div>
                      <strong>{product.stock} en stock</strong>
                    </div>
                  ))}
                </div>
                <p className="stock-alert-note">Le message s&apos;ouvrira dans WhatsApp pour que vous choisissiez le destinataire et confirmiez l&apos;envoi.</p>
              </section>
            )}

            <section className="panel stock-panel">
              <div className="panel-heading">
                <div><h2>Produits récents</h2><p>Votre catalogue de produits</p></div>
                <button className="secondary-action" onClick={() => setModal("product")}><Plus size={16} /> Ajouter un produit</button>
              </div>
              {products.length ? (
                <div className="product-list">
                  {products.slice(0, 5).map((product) => (
                    <div className="product-row" key={product.id}>
                      <div className="product-avatar"><Box size={18} /></div>
                      <div><strong>{product.name}</strong><span>Stock : {product.stock}</span></div>
                      <strong>{product.sell.toLocaleString("fr-FR")} FCFA</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-products">
                  <PackagePlus size={22} />
                  <div><strong>Aucun produit enregistré</strong><span>Ajoutez votre premier produit pour gérer votre stock.</span></div>
                  <button onClick={() => setModal("product")}><Plus size={16} /> Ajouter</button>
                </div>
              )}
            </section>
          </div>
        </main>

        {modal && (
          <div className="modal-backdrop" role="presentation" onMouseDown={() => setModal(null)}>
            <div className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
              <div className="modal-heading">
                <h2>{modal === "sale" ? "Nouvelle vente" : "Ajouter un produit"}</h2>
                <button onClick={() => setModal(null)} aria-label="Fermer"><X size={19} /></button>
              </div>
              {modal === "sale" ? (
                <form onSubmit={addSale}>
                  <label>Produit à vendre
                    <select name="productId" required disabled={products.length === 0}>
                      <option value="">Sélectionner un produit</option>
                      {products.map((product) => (
                        <option value={product.id} key={product.id}>
                          {product.name} — {product.sell.toLocaleString("fr-FR")} FCFA — Stock : {product.stock}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="form-row">
                    <label>Quantité<input name="quantity" type="number" min="1" defaultValue="1" required /></label>
                    <label>Réduction (FCFA)<input name="discount" type="number" min="0" defaultValue="0" /></label>
                  </div>
                  <label>Mode de paiement<select name="payment"><option>Espèces</option><option>MTN Mobile Money</option><option>Airtel Money</option><option>Carte bancaire</option></select></label>
                  {saleError && <div className="auth-error">{saleError}</div>}
                  {products.length === 0 && <div className="auth-error">Ajoutez d’abord un produit disponible en stock.</div>}
                  <button className="submit-button" type="submit">Enregistrer la vente</button>
                </form>
              ) : (
                <form onSubmit={addProduct}>
                  <label>Nom du produit<input name="name" required /></label>
                  <div className="form-row"><label>Prix d&apos;achat<input name="buy" type="number" min="0" required /></label><label>Prix de vente<input name="sell" type="number" min="0" required /></label></div>
                  <label>Quantité disponible<input name="stock" type="number" min="0" required /></label>
                  <button className="submit-button" type="submit">Ajouter le produit</button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function createWhatsAppStockAlert(products: Product[]) {
  const includedProducts = products.slice(0, 10);
  const lines = [
    "AFRIBUSINESS AI — Alerte de stock",
    "",
    ...includedProducts.map(
      (product) => `• ${product.name} : ${product.stock} en stock (seuil : ${product.lowStockThreshold ?? 5})`,
    ),
  ];
  if (products.length > includedProducts.length) {
    lines.push("", `${products.length - includedProducts.length} autre(s) produit(s) à réapprovisionner.`);
  }
  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}

function Metric({ title, value, detail, icon, accent }: { title: string; value: string; detail: string; icon: React.ReactNode; accent: string }) {
  return (
    <div className="metric-card">
      <div className={`metric-icon ${accent}`}>{icon}</div>
      <div className="metric-copy"><span>{title}</span><strong>{value}</strong><small>{detail}</small></div>
    </div>
  );
}
