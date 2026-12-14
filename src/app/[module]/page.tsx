"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useState } from "react";
import {
  Box, ChevronDown, CircleHelp, ContactRound, LayoutDashboard, MoreHorizontal, PackagePlus,
  Plus, ReceiptText, Search, Settings, ShoppingBag, Store, Truck, Users, WalletCards, X,
} from "lucide-react";
import { enqueueOperation, getQueuedOperations } from "@/lib/offline-sync";

const modules: Record<string, { title: string; description: string; icon: typeof Box }> = {
  ventes: { title: "Ventes", description: "Historique des transactions et encaissements", icon: ShoppingBag },
  produits: { title: "Produits", description: "Catalogue, prix et quantités disponibles", icon: Box },
  stocks: { title: "Stocks", description: "Quantités disponibles et ajustements d’inventaire", icon: PackagePlus },
  depenses: { title: "Dépenses", description: "Suivi des charges et justificatifs", icon: WalletCards },
  clients: { title: "Clients", description: "Contacts, achats et soldes restants", icon: Users },
  factures: { title: "Factures", description: "Factures, devis et documents commerciaux", icon: ReceiptText },
  approvisionnements: { title: "Approvisionnements", description: "Commandes fournisseurs et réceptions de marchandises", icon: Truck },
  fournisseurs: { title: "Fournisseurs", description: "Contacts et coordonnées de vos fournisseurs", icon: ContactRound },
};

const nav = [
  { label: "Tableau de bord", icon: LayoutDashboard, href: "/" },
  { label: "Ventes", icon: ShoppingBag, href: "/ventes", key: "ventes" },
  { label: "Produits", icon: Box, href: "/produits", key: "produits" },
  { label: "Stocks", icon: PackagePlus, href: "/stocks", key: "stocks" },
  { label: "Dépenses", icon: WalletCards, href: "/depenses", key: "depenses" },
  { label: "Clients", icon: Users, href: "/clients", key: "clients" },
  { label: "Factures", icon: ReceiptText, href: "/factures", key: "factures" },
  { label: "Approvisionnements", icon: Truck, href: "/approvisionnements", key: "approvisionnements" },
  { label: "Fournisseurs", icon: ContactRound, href: "/fournisseurs", key: "fournisseurs" },
];

type Row = { id: string; title: string; detail: string; value: string };
type Product = { id: string; name: string; buy: number; sell: number; stock: number };
type Sale = { id: string; total: number; date: string; productId: string; productName: string; quantity: number; unitPrice: number; unitCost: number };
type Supplier = { id: string; name: string; phone: string | null; email: string | null; address: string | null };
type PurchaseOrderItem = {
  id: string;
  productId: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
};
type PurchaseOrder = {
  id: string;
  supplierId: string;
  supplierName: string;
  status: "EN_ATTENTE" | "PARTIELLEMENT_RECU" | "RECU" | "ANNULEE";
  expectedDate: string | null;
  notes: string;
  createdAt: string;
  receivedAt: string | null;
  total: number;
  items: PurchaseOrderItem[];
};
type OrderLineInput = { productId: string; quantity: string; unitCost: string };

function productRows(products: Product[]): Row[] {
  return products.map((product) => ({
    id: product.id,
    title: product.name,
    detail: `${product.stock} unité${product.stock > 1 ? "s" : ""} disponible${product.stock > 1 ? "s" : ""}`,
    value: `${product.sell.toLocaleString("fr-FR")} FCFA`,
  }));
}

function saleRows(sales: Sale[]): Row[] {
  return sales.map((sale) => ({
    id: sale.id,
    title: sale.productName,
    detail: `${sale.quantity} unité${sale.quantity > 1 ? "s" : ""} · ${new Date(sale.date).toLocaleString("fr-FR")}`,
    value: `${sale.total.toLocaleString("fr-FR")} FCFA`,
  }));
}

function supplierRows(suppliers: Supplier[]): Row[] {
  return suppliers.map((supplier) => ({
    id: supplier.id,
    title: supplier.name,
    detail: [supplier.phone, supplier.email, supplier.address].filter(Boolean).join(" · ") || "Aucune coordonnée",
    value: "Fournisseur",
  }));
}

function purchaseOrderRows(orders: PurchaseOrder[]): Row[] {
  const statuses: Record<PurchaseOrder["status"], string> = {
    EN_ATTENTE: "En attente",
    PARTIELLEMENT_RECU: "Partiellement reçue",
    RECU: "Reçue",
    ANNULEE: "Annulée",
  };
  return orders.map((order) => ({
    id: order.id,
    title: `Commande ${order.id.slice(0, 8).toUpperCase()}`,
    detail: `${order.supplierName} · ${order.items.map((item) => `${item.productName} ${item.quantityReceived}/${item.quantityOrdered}`).join(", ")}`,
    value: `${order.total.toLocaleString("fr-FR")} FCFA · ${statuses[order.status]}`,
  }));
}

export default function ModulePage({ params }: PageProps<"/[module]">) {
  return (
    <Suspense fallback={<main className="missing-module"><p>Chargement du module…</p></main>}>
      <ModuleContent params={params} />
    </Suspense>
  );
}

function ModuleContent({ params }: { params: Promise<{ module: string }> }) {
  const { module: moduleKey } = use(params);
  const [rows, setRows] = useState<Row[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [orderLines, setOrderLines] = useState<OrderLineInput[]>([{ productId: "", quantity: "1", unitCost: "0" }]);
  const [orderOperationId, setOrderOperationId] = useState("");
  const [receivingOrder, setReceivingOrder] = useState<PurchaseOrder | null>(null);
  const [receiptOperationId, setReceiptOperationId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [plan, setPlan] = useState("FREE");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!moduleKey) return;
    let loading = false;
    const load = async () => {
      if (["ventes", "produits", "stocks", "clients", "depenses", "fournisseurs", "approvisionnements"].includes(moduleKey)) {
        let currentCompanyId = "";
        if (navigator.onLine) {
          const sessionResponse = await fetch("/api/auth/me", { cache: "no-store" });
          if (sessionResponse.status === 401) {
            setCompanyId("");
            setProducts([]);
            setRows([]);
            setError("Connectez-vous pour charger les données partagées de votre entreprise.");
            return;
          }
          if (!sessionResponse.ok) throw new Error("Impossible de vérifier la session.");
          const sessionData = await sessionResponse.json() as {
            user: { companyId: string; name: string; companyName: string; plan: string };
          };
          currentCompanyId = sessionData.user.companyId;
          setPlan(sessionData.user.plan);
          localStorage.setItem("afribusiness-last-company-id", currentCompanyId);
          localStorage.setItem(`afribusiness-user:${currentCompanyId}`, JSON.stringify({
            name: sessionData.user.name,
            companyName: sessionData.user.companyName,
            plan: sessionData.user.plan,
          }));
        } else {
          currentCompanyId = localStorage.getItem("afribusiness-last-company-id") || "";
          const cachedProfile = currentCompanyId
            ? localStorage.getItem(`afribusiness-user:${currentCompanyId}`)
            : null;
          if (cachedProfile) {
            const profile = JSON.parse(cachedProfile) as { plan?: unknown };
            if (typeof profile.plan === "string") setPlan(profile.plan);
          }
        }
        if (!currentCompanyId) {
          setError("Connectez-vous en ligne une première fois pour activer le mode hors ligne.");
          return;
        }
        setCompanyId(currentCompanyId);
        setError("");
        const hasPendingOperations = getQueuedOperations().some((operation) => operation.companyId === currentCompanyId);

      if (moduleKey === "fournisseurs") {
        const cacheKey = `afribusiness-suppliers:${currentCompanyId}`;
        const cached = JSON.parse(localStorage.getItem(cacheKey) || "[]") as Supplier[];
        setSuppliers(cached);
        setRows(supplierRows(cached));
        if (!navigator.onLine || hasPendingOperations) return;
        const response = await fetch("/api/suppliers", { cache: "no-store" });
        if (response.status === 401) {
          setError("Connectez-vous pour charger les fournisseurs de votre entreprise.");
          return;
        }
        if (!response.ok) throw new Error("Impossible de charger les fournisseurs.");
        const data = await response.json() as { suppliers: Supplier[] };
        setSuppliers(data.suppliers);
        setRows(supplierRows(data.suppliers));
        localStorage.setItem(cacheKey, JSON.stringify(data.suppliers));
        return;
      }

      if (moduleKey === "approvisionnements") {
        const orderCacheKey = `afribusiness-purchase-orders:${currentCompanyId}`;
        const productCacheKey = `afribusiness-products:${currentCompanyId}`;
        const supplierCacheKey = `afribusiness-suppliers:${currentCompanyId}`;
        const cachedOrders = JSON.parse(localStorage.getItem(orderCacheKey) || "[]") as PurchaseOrder[];
        const cachedProducts = JSON.parse(localStorage.getItem(productCacheKey) || "[]") as Product[];
        const cachedSuppliers = JSON.parse(localStorage.getItem(supplierCacheKey) || "[]") as Supplier[];
        setOrders(cachedOrders);
        setProducts(cachedProducts);
        setSuppliers(cachedSuppliers);
        setRows(purchaseOrderRows(cachedOrders));
        if (!navigator.onLine || hasPendingOperations) return;
        const [orderResponse, productResponse, supplierResponse] = await Promise.all([
          fetch("/api/purchase-orders", { cache: "no-store" }),
          fetch("/api/products", { cache: "no-store" }),
          fetch("/api/suppliers", { cache: "no-store" }),
        ]);
        if ([orderResponse, productResponse, supplierResponse].some((response) => response.status === 401)) {
          setError("Connectez-vous pour charger les approvisionnements de votre entreprise.");
          return;
        }
        if (!orderResponse.ok || !productResponse.ok || !supplierResponse.ok) {
          throw new Error("Impossible de charger les commandes, les fournisseurs et les produits.");
        }
        const [orderData, productData, supplierData] = await Promise.all([
          orderResponse.json() as Promise<{ orders: PurchaseOrder[] }>,
          productResponse.json() as Promise<{ products: Product[] }>,
          supplierResponse.json() as Promise<{ suppliers: Supplier[] }>,
        ]);
        setOrders(orderData.orders);
        setProducts(productData.products);
        setSuppliers(supplierData.suppliers);
        setRows(purchaseOrderRows(orderData.orders));
        localStorage.setItem(orderCacheKey, JSON.stringify(orderData.orders));
        localStorage.setItem(productCacheKey, JSON.stringify(productData.products));
        localStorage.setItem(supplierCacheKey, JSON.stringify(supplierData.suppliers));
        return;
      }

      if (moduleKey === "produits" || moduleKey === "stocks") {
        const cached = JSON.parse(localStorage.getItem(`afribusiness-products:${currentCompanyId}`) || "[]") as Product[];
        setProducts(cached);
        setRows(productRows(cached));
        if (!navigator.onLine || hasPendingOperations) return;
        const response = await fetch("/api/products", { cache: "no-store" });
        if (response.status === 401) {
          setError("Connectez-vous pour charger les données partagées de votre entreprise.");
          return;
        }
        if (!response.ok) throw new Error("Impossible de charger les produits.");
        const data = await response.json();
        setProducts(data.products);
        setRows(productRows(data.products));
        localStorage.setItem(`afribusiness-products:${currentCompanyId}`, JSON.stringify(data.products));
        return;
      }

      if (moduleKey === "ventes") {
        const cached = JSON.parse(localStorage.getItem(`afribusiness-sales:${currentCompanyId}`) || "[]") as Sale[];
        setRows(saleRows(cached));
        if (!navigator.onLine || hasPendingOperations) return;
        const [response, productResponse] = await Promise.all([
          fetch("/api/sales", { cache: "no-store" }),
          fetch("/api/products", { cache: "no-store" }),
        ]);
        if (response.status === 401 || productResponse.status === 401) {
          setError("Connectez-vous pour charger les données partagées de votre entreprise.");
          return;
        }
        if (!response.ok || !productResponse.ok) throw new Error("Impossible de charger les ventes et les produits.");
        const [data, productData] = await Promise.all([response.json(), productResponse.json()]);
        setRows(saleRows(data.sales));
        setProducts(productData.products);
        localStorage.setItem(`afribusiness-sales:${currentCompanyId}`, JSON.stringify(data.sales));
        localStorage.setItem(`afribusiness-products:${currentCompanyId}`, JSON.stringify(productData.products));
        return;
      }

      if (moduleKey === "clients" || moduleKey === "depenses") {
        const cacheKey = `afribusiness-${moduleKey}:${currentCompanyId}`;
        if (!navigator.onLine || hasPendingOperations) {
          setRows(JSON.parse(localStorage.getItem(cacheKey) || "[]") as Row[]);
          return;
        }
        const endpoint = moduleKey === "clients" ? "/api/customers" : "/api/expenses";
        const response = await fetch(endpoint, { cache: "no-store" });
        if (response.status === 401) {
          setError("Connectez-vous pour charger les données partagées de votre entreprise.");
          return;
        }
        if (!response.ok) throw new Error("Impossible de charger les données.");
        const data = await response.json();
        if (moduleKey === "clients") {
          const customerRows = data.customers.map((item: { id: string; name: string; phone: string | null; email: string | null }) => ({
            id: item.id, title: item.name, detail: item.phone || item.email || "Client", value: "Client",
          }));
          setRows(customerRows);
          localStorage.setItem(cacheKey, JSON.stringify(customerRows));
        } else {
          const expenseRows = data.expenses.map((item: { id: string; category: string; amount: number; description: string }) => ({
            id: item.id, title: item.category, detail: item.description, value: `${item.amount.toLocaleString("fr-FR")} FCFA`,
          }));
          setRows(expenseRows);
          localStorage.setItem(cacheKey, JSON.stringify(expenseRows));
        }
        return;
      }
      }
      const saved = localStorage.getItem(`afribusiness-${moduleKey}`);
      if (saved) setRows(JSON.parse(saved));
    };
    const refresh = () => {
      if (loading) return;
      loading = true;
      void load().catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Erreur de chargement.");
      }).finally(() => {
        loading = false;
      });
    };
    refresh();
    window.addEventListener("afribusiness:sync-complete", refresh);
    const refreshWhenOnline = () => {
      if (navigator.onLine && document.visibilityState === "visible") refresh();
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
  }, [moduleKey]);

  useEffect(() => {
    if (["ventes", "produits", "stocks", "clients", "depenses", "fournisseurs", "approvisionnements"].includes(moduleKey)) return;
    localStorage.setItem(`afribusiness-${moduleKey}`, JSON.stringify(rows));
  }, [moduleKey, rows]);

  if (!modules[moduleKey]) {
    return <main className="missing-module"><h1>Module introuvable</h1><Link href="/">Retour au tableau de bord</Link></main>;
  }
  const moduleConfig = modules[moduleKey];
  const Icon = moduleConfig.icon;

  function openCreateDialog() {
    setError("");
    if (moduleKey === "approvisionnements") {
      setOrderOperationId(crypto.randomUUID());
      setOrderLines([{ productId: "", quantity: "1", unitCost: "0" }]);
    }
    setOpen(true);
  }

  function openReceiptDialog(order: PurchaseOrder) {
    setError("");
    setReceiptOperationId(crypto.randomUUID());
    setReceivingOrder(order);
  }

  async function saveReceipt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receivingOrder) return;
    if (!companyId) {
      setError("Connectez-vous une première fois pour associer cette réception à votre entreprise.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const lines = receivingOrder.items.map((item) => ({
      itemId: item.id,
      quantity: Number(form.get(`quantity-${item.id}`)),
    }));
    const remainingByItem = new Map(receivingOrder.items.map((item) => [
      item.id, item.quantityOrdered - item.quantityReceived,
    ]));
    if (lines.some((line) => !Number.isSafeInteger(line.quantity) || line.quantity < 0 ||
        line.quantity > (remainingByItem.get(line.itemId) ?? -1)) ||
        !lines.some((line) => line.quantity > 0)) {
      setError("Vérifiez les quantités reçues : elles doivent rester dans les quantités à livrer.");
      return;
    }
    setError("");
    const operation = {
      id: receiptOperationId,
      companyId,
      method: "POST" as const,
      path: `/api/purchase-orders/${receivingOrder.id}/receive`,
      body: { id: receiptOperationId, lines },
    };
    let response: Response | undefined;
    if (navigator.onLine) {
      try {
        response = await fetch(operation.path, {
          method: operation.method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(operation.body),
        });
      } catch {
        response = undefined;
      }
    }

    let updatedOrder: PurchaseOrder;
    if (response) {
      const data = await response.json().catch(() => null) as { order?: PurchaseOrder; error?: string } | null;
      if (!response.ok || !data?.order) {
        setError(data?.error || "Impossible d’enregistrer la réception.");
        return;
      }
      updatedOrder = data.order;
    } else {
      const orderIsWaitingToSync = getQueuedOperations().some((queued) =>
        queued.path === "/api/purchase-orders" && queued.id === receivingOrder.id,
      );
      if (orderIsWaitingToSync) {
        setError("Synchronisez d’abord cette commande pour obtenir les identifiants de ses articles, puis enregistrez la réception.");
        return;
      }
      try {
        enqueueOperation(operation);
      } catch (queueError) {
        setError(queueError instanceof Error ? queueError.message : "La réception n’a pas pu être mise en attente.");
        return;
      }
      const receivedByItem = new Map(lines.map((line) => [line.itemId, line.quantity]));
      const updatedItems = receivingOrder.items.map((item) => ({
        ...item,
        quantityReceived: item.quantityReceived + (receivedByItem.get(item.id) || 0),
      }));
      const orderedQuantity = updatedItems.reduce((sum, item) => sum + item.quantityOrdered, 0);
      const receivedQuantity = updatedItems.reduce((sum, item) => sum + item.quantityReceived, 0);
      const status: PurchaseOrder["status"] = receivedQuantity === orderedQuantity
        ? "RECU"
        : receivedQuantity > 0
          ? "PARTIELLEMENT_RECU"
          : "EN_ATTENTE";
      updatedOrder = {
        ...receivingOrder,
        items: updatedItems,
        status,
        receivedAt: status === "RECU" ? new Date().toISOString() : null,
      };
      const receivedByProduct = new Map(receivingOrder.items.map((item) => [
        item.productId,
        receivedByItem.get(item.id) || 0,
      ]));
      const updatedProducts = products.map((product) => {
        const quantity = receivedByProduct.get(product.id) || 0;
        const item = receivingOrder.items.find((line) => line.productId === product.id);
        if (!quantity || !item) return product;
        const nextStock = product.stock + quantity;
        const nextBuy = Math.round((product.stock * product.buy + quantity * item.unitCost) / nextStock);
        return { ...product, stock: nextStock, buy: nextBuy };
      });
      setProducts(updatedProducts);
      localStorage.setItem(`afribusiness-products:${companyId}`, JSON.stringify(updatedProducts));
    }

    const updatedOrders = orders.map((order) => order.id === updatedOrder.id ? updatedOrder : order);
    setOrders(updatedOrders);
    setRows(purchaseOrderRows(updatedOrders));
    localStorage.setItem(`afribusiness-purchase-orders:${companyId}`, JSON.stringify(updatedOrders));
    setReceivingOrder(null);
    setReceiptOperationId("");
  }

  async function addRow(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");

    if (moduleKey === "fournisseurs") {
      if (!companyId) { setError("Connectez-vous pour associer ce fournisseur à votre entreprise."); return; }
      const body = {
        id: crypto.randomUUID(),
        name: String(form.get("name") || "").trim(),
        phone: String(form.get("phone") || "").trim(),
        email: String(form.get("email") || "").trim(),
        address: String(form.get("address") || "").trim(),
      };
      let response: Response | undefined;
      if (navigator.onLine) {
        try {
          response = await fetch("/api/suppliers", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
          });
        } catch {
          response = undefined;
        }
      }
      let newSupplier: Supplier = body;
      if (response) {
        const data = await response.json().catch(() => null) as { supplier?: Supplier; error?: string } | null;
        if (!response.ok || !data?.supplier) {
          setError(data?.error || "Impossible d’ajouter le fournisseur.");
          return;
        }
        newSupplier = data.supplier;
      } else {
        try {
          enqueueOperation({ id: body.id, companyId, method: "POST", path: "/api/suppliers", body });
        } catch (queueError) {
          setError(queueError instanceof Error ? queueError.message : "Le fournisseur n’a pas pu être mis en attente.");
          return;
        }
      }
      const updated = [newSupplier, ...suppliers.filter((supplier) => supplier.id !== newSupplier.id)];
      setSuppliers(updated);
      setRows(supplierRows(updated));
      localStorage.setItem(`afribusiness-suppliers:${companyId}`, JSON.stringify(updated));
      setOpen(false);
      return;
    }

    if (moduleKey === "approvisionnements") {
      if (!companyId) { setError("Connectez-vous pour associer cette commande à votre entreprise."); return; }
      const supplierId = String(form.get("supplierId") || "");
      const supplier = suppliers.find((item) => item.id === supplierId);
      const lines = orderLines.map((_, index) => ({
        productId: String(form.get(`productId-${index}`) || ""),
        quantity: Number(form.get(`quantity-${index}`)),
        unitCost: Number(form.get(`unitCost-${index}`)),
      }));
      if (!supplier ||
          lines.some((line) => !products.some((product) => product.id === line.productId) ||
            !Number.isSafeInteger(line.quantity) || line.quantity < 1 ||
            !Number.isSafeInteger(line.unitCost) || line.unitCost < 0) ||
          new Set(lines.map((line) => line.productId)).size !== lines.length) {
        setError("Choisissez un fournisseur et des produits distincts avec des quantités et coûts valides.");
        return;
      }
      const body = {
        id: orderOperationId,
        supplierId,
        expectedDate: String(form.get("expectedDate") || ""),
        notes: String(form.get("notes") || ""),
        lines,
      };
      let response: Response | undefined;
      if (navigator.onLine) {
        try {
          response = await fetch("/api/purchase-orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
        } catch {
          response = undefined;
        }
      }
      let newOrder: PurchaseOrder;
      if (response) {
        const data = await response.json().catch(() => null) as { order?: PurchaseOrder; error?: string } | null;
        if (!response.ok || !data?.order) {
          setError(data?.error || "Impossible de créer la commande.");
          return;
        }
        newOrder = data.order;
      } else {
        try {
          enqueueOperation({ id: orderOperationId, companyId, method: "POST", path: "/api/purchase-orders", body });
        } catch (queueError) {
          setError(queueError instanceof Error ? queueError.message : "La commande n’a pas pu être mise en attente.");
          return;
        }
        const productById = new Map(products.map((product) => [product.id, product]));
        newOrder = {
          id: orderOperationId,
          supplierId,
          supplierName: supplier.name,
          status: "EN_ATTENTE",
          expectedDate: body.expectedDate || null,
          notes: body.notes,
          createdAt: new Date().toISOString(),
          receivedAt: null,
          total: lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0),
          items: lines.map((line) => ({
            id: crypto.randomUUID(),
            productId: line.productId,
            productName: productById.get(line.productId)!.name,
            quantityOrdered: line.quantity,
            quantityReceived: 0,
            unitCost: line.unitCost,
          })),
        };
      }
      const updated = [newOrder, ...orders.filter((order) => order.id !== newOrder.id)];
      setOrders(updated);
      setRows(purchaseOrderRows(updated));
      localStorage.setItem(`afribusiness-purchase-orders:${companyId}`, JSON.stringify(updated));
      setOpen(false);
      return;
    }

    if (moduleKey === "produits") {
      if (plan === "FREE" && products.length >= 30) {
        setError("La formule Gratuit est limitée à 30 produits. Consultez les offres pour évoluer.");
        return;
      }
      const product: Product = {
        id: crypto.randomUUID(),
        name: String(form.get("name")).trim(),
        buy: Number(form.get("buy")),
        sell: Number(form.get("sell")),
        stock: Number(form.get("stock")),
      };
      if (!companyId) { setError("Connectez-vous pour associer ce produit à votre entreprise."); return; }
      if (navigator.onLine) {
        try {
          const response = await fetch("/api/products", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(product),
          });
          const data = await response.json();
          if (!response.ok) { setError(data.error || "Impossible d’ajouter le produit."); return; }
          product.id = data.product.id;
          product.stock = data.product.stock;
        } catch {
          enqueueOperation({ id: product.id, companyId, method: "POST", path: "/api/products", body: product });
        }
      } else {
        enqueueOperation({ id: product.id, companyId, method: "POST", path: "/api/products", body: product });
      }
      const updated = [product, ...products];
      setProducts(updated);
      setRows(productRows(updated));
      localStorage.setItem(`afribusiness-products:${companyId}`, JSON.stringify(updated));
      setOpen(false);
      return;
    }

    if (moduleKey === "stocks") {
      const productId = String(form.get("productId"));
      const product = products.find((item) => item.id === productId);
      const quantityChange = Number(form.get("quantityChange"));
      if (!companyId) { setError("Connectez-vous pour associer cet ajustement à votre entreprise."); return; }
      if (!product || !Number.isSafeInteger(quantityChange) || quantityChange === 0 || product.stock + quantityChange < 0) {
        setError("Sélectionnez un produit et indiquez un ajustement valide.");
        return;
      }
      const updatedProduct = { ...product, stock: product.stock + quantityChange };
      const body = { stock: updatedProduct.stock };
      if (navigator.onLine) {
        try {
          const response = await fetch(`/api/products/${product.id}`, {
            method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
          });
          const data = await response.json();
          if (!response.ok) { setError(data.error || "Impossible d’ajuster le stock."); return; }
          updatedProduct.stock = data.product.stock;
        } catch {
          enqueueOperation({ id: crypto.randomUUID(), companyId, method: "PATCH", path: `/api/products/${product.id}`, body });
        }
      } else {
        enqueueOperation({ id: crypto.randomUUID(), companyId, method: "PATCH", path: `/api/products/${product.id}`, body });
      }
      const updated = products.map((item) => item.id === product.id ? updatedProduct : item);
      setProducts(updated);
      setRows(productRows(updated));
      localStorage.setItem(`afribusiness-products:${companyId}`, JSON.stringify(updated));
      setOpen(false);
      return;
    }

    if (moduleKey === "ventes") {
      const productId = String(form.get("productId"));
      const quantity = Number(form.get("quantity"));
      const product = products.find((item) => item.id === productId);
      if (!companyId) { setError("Connectez-vous pour associer cette vente à votre entreprise."); return; }
      if (!product || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > product.stock) {
        setError(product ? `Stock insuffisant. Disponible : ${product.stock}.` : "Sélectionnez un produit.");
        return;
      }
      const discount = Math.max(Number(form.get("discount") || 0), 0);
      if (!Number.isSafeInteger(discount) || discount > product.sell * quantity) {
        setError("La réduction ne peut pas dépasser le montant de la vente.");
        return;
      }
      const sale: Sale = {
        id: crypto.randomUUID(), total: product.sell * quantity - discount,
        date: new Date().toISOString(), productId: product.id, productName: product.name,
        quantity, unitPrice: product.sell, unitCost: product.buy,
      };
      const body = { id: sale.id, productId, quantity, discount, paymentMethod: String(form.get("payment")) };
      if (navigator.onLine) {
        try {
          const response = await fetch("/api/sales", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
          });
          const data = await response.json();
          if (!response.ok) { setError(data.error || "Impossible d’enregistrer la vente."); return; }
          sale.total = data.sale.total;
          sale.date = data.sale.date;
        } catch {
          enqueueOperation({ id: sale.id, companyId, method: "POST", path: "/api/sales", body });
        }
      } else {
        enqueueOperation({ id: sale.id, companyId, method: "POST", path: "/api/sales", body });
      }
      const savedSales = JSON.parse(localStorage.getItem(`afribusiness-sales:${companyId}`) || "[]") as Sale[];
      localStorage.setItem(`afribusiness-sales:${companyId}`, JSON.stringify([sale, ...savedSales]));
      const updatedProducts = products.map((item) => item.id === product.id ? { ...item, stock: item.stock - quantity } : item);
      setProducts(updatedProducts);
      localStorage.setItem(`afribusiness-products:${companyId}`, JSON.stringify(updatedProducts));
      setRows(saleRows([sale, ...savedSales]));
      setOpen(false);
      return;
    }

    if (moduleKey === "clients" || moduleKey === "depenses") {
      const id = crypto.randomUUID();
      const endpoint = moduleKey === "clients" ? "/api/customers" : "/api/expenses";
      const body = moduleKey === "clients"
        ? { id, name: String(form.get("name")), phone: String(form.get("phone") || ""), email: String(form.get("email") || ""), address: String(form.get("address") || "") }
        : { id, category: String(form.get("category")), amount: Number(form.get("amount")), description: String(form.get("description")), date: String(form.get("date") || new Date().toISOString()) };
      if (!companyId) { setError("Connectez-vous pour associer cet enregistrement à votre entreprise."); return; }
      if (navigator.onLine) {
        try {
          const response = await fetch(endpoint, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
          });
          const data = await response.json();
          if (!response.ok) { setError(data.error || "Impossible d’enregistrer."); return; }
          if (moduleKey === "clients") {
            const item = data.customer;
            const next = [{ id, title: item.name, detail: item.phone || item.email || "Client", value: "Client" }, ...rows];
            setRows(next);
            localStorage.setItem(`afribusiness-clients:${companyId}`, JSON.stringify(next));
          } else {
            const item = data.expense;
            const next = [{ id, title: item.category, detail: item.description, value: `${item.amount.toLocaleString("fr-FR")} FCFA` }, ...rows];
            setRows(next);
            localStorage.setItem(`afribusiness-depenses:${companyId}`, JSON.stringify(next));
          }
          setOpen(false);
          return;
        } catch {
          enqueueOperation({ id, companyId, method: "POST", path: endpoint, body });
        }
      } else {
        enqueueOperation({ id, companyId, method: "POST", path: endpoint, body });
      }
      if (moduleKey === "clients") {
        const next = [{ id, title: String(body.name), detail: String(body.phone || body.email || "Client"), value: "En attente de synchronisation" }, ...rows];
        setRows(next);
        localStorage.setItem(`afribusiness-clients:${companyId}`, JSON.stringify(next));
      } else {
        const next = [{ id, title: String(body.category), detail: String(body.description), value: `${Number(body.amount).toLocaleString("fr-FR")} FCFA · En attente` }, ...rows];
        setRows(next);
        localStorage.setItem(`afribusiness-depenses:${companyId}`, JSON.stringify(next));
      }
      setOpen(false);
      return;
    }

    setRows((items) => [{
      id: crypto.randomUUID(), title: String(form.get("title")),
      detail: String(form.get("detail") || "Enregistré aujourd'hui"),
      value: String(form.get("value") || "Nouveau"),
    }, ...items]);
    setOpen(false);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Store size={22} /></div><div><strong>AFRIBUSINESS</strong><span>AI</span></div></div>
        <button className="company-switcher"><div className="company-avatar">AB</div><div className="company-copy"><strong>Mon entreprise</strong><span>Établissement principal</span></div><ChevronDown size={16} /></button>
        <nav className="nav-list"><span className="nav-title">MENU PRINCIPAL</span>{nav.map((item) => <Link href={item.href} className={`nav-item ${item.key === moduleKey ? "active" : ""}`} key={item.label}><item.icon size={19} /><span>{item.label}</span></Link>)}</nav>
        <div className="sidebar-bottom">
          <button className="nav-item"><Link href="/rapports" className="nav-link"><LayoutDashboard size={19} /><span>Rapports</span></Link></button>
          <button className="nav-item"><Settings size={19} /><span>Paramètres</span></button>
          <button className="nav-item"><CircleHelp size={19} /><span>Centre d&apos;aide</span></button>
          <div className="user-card"><div className="user-avatar">JD</div><div><strong>Jean Dupont</strong><span>Propriétaire</span></div><MoreHorizontal size={18} /></div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar"><div className="search"><Search size={18} /><input placeholder="Rechercher..." /><kbd>⌘ K</kbd></div></header>
        <div className="content">
          <div className="page-heading"><div><p>Gestion</p><h1>{moduleConfig.title}</h1></div><button className="primary-action" onClick={openCreateDialog}><Plus size={18} /> {moduleKey === "approvisionnements" ? "Créer une commande" : moduleKey === "fournisseurs" ? "Ajouter un fournisseur" : "Ajouter"}</button></div>
          {error && <div className="auth-error data-error">{error}</div>}
          <section className="panel stock-panel">
            <div className="panel-heading"><div><h2>{moduleConfig.description}</h2><p>{rows.length} élément{rows.length > 1 ? "s" : ""} enregistré{rows.length > 1 ? "s" : ""}</p></div></div>
            {rows.length ? <div className="product-list">{rows.map((row) => {
              const order = moduleKey === "approvisionnements" ? orders.find((item) => item.id === row.id) : undefined;
              const canReceive = order && order.status !== "RECU" && order.status !== "ANNULEE";
              return <div className="product-row" key={row.id}>
                <div className="product-avatar"><Icon size={18} /></div>
                <div><strong>{row.title}</strong><span>{row.detail}</span></div>
                <strong>{row.value}</strong>
                {canReceive && <button className="secondary-action" onClick={() => openReceiptDialog(order)}>Réceptionner</button>}
              </div>;
            })}</div> : <div className="empty-products"><Icon size={22} /><div><strong>{moduleKey === "approvisionnements" ? "Aucune commande fournisseur" : moduleKey === "fournisseurs" ? "Aucun fournisseur enregistré" : "Aucun élément enregistré"}</strong><span>{moduleKey === "approvisionnements" ? "Créez une commande pour suivre les livraisons et mettre le stock à jour." : "Commencez par ajouter votre premier élément."}</span></div><button onClick={openCreateDialog}><Plus size={16} /> Ajouter</button></div>}
          </section>
        </div>
      </main>
      {open && (
        <div className="modal-backdrop" onMouseDown={() => setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-heading"><h2>{moduleKey === "stocks" ? "Ajuster le stock" : moduleKey === "approvisionnements" ? "Créer une commande fournisseur" : moduleKey === "fournisseurs" ? "Ajouter un fournisseur" : `Ajouter dans ${moduleConfig.title}`}</h2><button onClick={() => setOpen(false)}><X size={19} /></button></div>
            <form onSubmit={addRow}>
              {moduleKey === "fournisseurs" ? <>
                <label>Nom du fournisseur<input name="name" maxLength={120} required /></label>
                <label>Téléphone<input name="phone" type="tel" maxLength={40} /></label>
                <label>E-mail<input name="email" type="email" maxLength={254} /></label>
                <label>Adresse<input name="address" maxLength={250} /></label>
              </> : moduleKey === "approvisionnements" ? <>
                <label>Fournisseur<select name="supplierId" required disabled={suppliers.length === 0}><option value="">Sélectionner un fournisseur</option>{suppliers.map((supplier) => <option value={supplier.id} key={supplier.id}>{supplier.name}</option>)}</select></label>
                {suppliers.length === 0 && <div className="auth-error">Ajoutez d&apos;abord un fournisseur dans <Link href="/fournisseurs">le répertoire fournisseurs</Link>.</div>}
                {products.length === 0 && <div className="auth-error">Ajoutez d&apos;abord un produit dans <Link href="/produits">le catalogue</Link>.</div>}
                <div className="order-lines">
                  {orderLines.map((line, index) => (
                    <div className="order-line" key={index}>
                      <label>Produit<select name={`productId-${index}`} value={line.productId} required disabled={products.length === 0} onChange={(event) => {
                        const selected = products.find((product) => product.id === event.target.value);
                        setOrderLines((items) => items.map((item, lineIndex) => lineIndex === index
                          ? { ...item, productId: event.target.value, unitCost: String(selected?.buy ?? 0) }
                          : item));
                      }}><option value="">Sélectionner un produit</option>{products.map((product) => <option value={product.id} key={product.id}>{product.name} · Stock : {product.stock}</option>)}</select></label>
                      <div className="form-row">
                        <label>Quantité<input name={`quantity-${index}`} type="number" min="1" step="1" value={line.quantity} onChange={(event) => setOrderLines((items) => items.map((item, lineIndex) => lineIndex === index ? { ...item, quantity: event.target.value } : item))} required /></label>
                        <label>Coût unitaire (FCFA)<input name={`unitCost-${index}`} type="number" min="0" step="1" value={line.unitCost} onChange={(event) => setOrderLines((items) => items.map((item, lineIndex) => lineIndex === index ? { ...item, unitCost: event.target.value } : item))} required /></label>
                      </div>
                      {orderLines.length > 1 && <button className="remove-order-line" type="button" onClick={() => setOrderLines((items) => items.filter((_, lineIndex) => lineIndex !== index))}>Supprimer cet article</button>}
                    </div>
                  ))}
                </div>
                <button className="secondary-action order-add-line" type="button" disabled={products.length === 0} onClick={() => setOrderLines((items) => [...items, { productId: "", quantity: "1", unitCost: "0" }])}><Plus size={15} /> Ajouter un article</button>
                <label>Date de livraison prévue<input name="expectedDate" type="date" /></label>
                <label>Notes<input name="notes" maxLength={1000} /></label>
              </> : moduleKey === "ventes" ? <>
                <label>Produit à vendre<select name="productId" required><option value="">Sélectionner un produit</option>{products.filter((product) => product.stock > 0).map((product) => <option value={product.id} key={product.id}>{product.name} — Stock : {product.stock} — {product.sell.toLocaleString("fr-FR")} FCFA</option>)}</select></label>
                <div className="form-row"><label>Quantité<input name="quantity" type="number" min="1" defaultValue="1" required /></label><label>Réduction (FCFA)<input name="discount" type="number" min="0" defaultValue="0" /></label></div>
                <label>Mode de paiement<select name="payment"><option>Espèces</option><option>MTN Mobile Money</option><option>Airtel Money</option><option>Carte bancaire</option></select></label>
              </> : moduleKey === "produits" ? <>
                <label>Nom du produit<input name="name" required /></label>
                <div className="form-row"><label>Prix d&apos;achat (FCFA)<input name="buy" type="number" min="0" step="1" required /></label><label>Prix de vente (FCFA)<input name="sell" type="number" min="0" step="1" required /></label></div>
                <label>Quantité en stock<input name="stock" type="number" min="0" step="1" required /></label>
              </> : moduleKey === "stocks" ? <>
                <label>Produit<select name="productId" required><option value="">Sélectionner un produit</option>{products.map((product) => <option value={product.id} key={product.id}>{product.name} — Stock actuel : {product.stock}</option>)}</select></label>
                <label>Ajustement (+ entrée, − sortie)<input name="quantityChange" type="number" step="1" placeholder="Ex. 10 ou -2" required /></label>
              </> : moduleKey === "clients" ? <>
                <label>Nom complet<input name="name" required /></label><label>Téléphone<input name="phone" type="tel" /></label><label>E-mail<input name="email" type="email" /></label><label>Adresse<input name="address" /></label>
              </> : moduleKey === "depenses" ? <>
                <label>Catégorie<input name="category" placeholder="Loyer, transport..." required /></label><label>Montant (FCFA)<input name="amount" type="number" min="1" step="1" required /></label><label>Description<input name="description" required /></label>
              </> : <>
                <label>Nom ou référence<input name="title" required /></label><label>Détails<input name="detail" /></label><label>Montant ou valeur<input name="value" /></label>
              </>}
              {error && <div className="auth-error">{error}</div>}
              <button className="submit-button" type="submit">{moduleKey === "approvisionnements" ? "Créer la commande" : moduleKey === "fournisseurs" ? "Enregistrer le fournisseur" : "Enregistrer"}</button>
            </form>
          </div>
        </div>
      )}
      {receivingOrder && (
        <div className="modal-backdrop" onMouseDown={() => setReceivingOrder(null)}>
          <div className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-heading"><h2>Réceptionner la commande</h2><button onClick={() => setReceivingOrder(null)} aria-label="Fermer"><X size={19} /></button></div>
            <p className="receipt-intro">{receivingOrder.supplierName} · {receivingOrder.id.slice(0, 8).toUpperCase()}. Indiquez les quantités livrées maintenant.</p>
            <form onSubmit={saveReceipt}>
              {receivingOrder.items.map((item) => {
                const remaining = item.quantityOrdered - item.quantityReceived;
                return <label key={item.id}>{item.productName} · Reste à recevoir : {remaining}
                  <input name={`quantity-${item.id}`} type="number" min="0" max={remaining} step="1" defaultValue={remaining} required />
                </label>;
              })}
              <p className="receipt-intro">Le stock et son coût moyen seront mis à jour à l&apos;enregistrement de chaque réception.</p>
              {error && <div className="auth-error">{error}</div>}
              <button className="submit-button" type="submit">Confirmer la réception</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
