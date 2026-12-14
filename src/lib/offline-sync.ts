export type QueuedOperation = {
  id: string;
  companyId: string;
  method: "POST" | "PATCH";
  path: string;
  body: Record<string, unknown>;
};

export type SyncResult = {
  remaining: number;
  synced: number;
  error?: string;
};

const QUEUE_KEY = "afribusiness-sync-queue";
const QUEUE_EVENT = "afribusiness:queue-changed";
let replayPromise: Promise<SyncResult> | null = null;

function validateOperation(value: unknown): QueuedOperation {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Une opération en attente est invalide.");
  }
  const operation = value as Record<string, unknown>;
  if (typeof operation.id !== "string" || !operation.id ||
      typeof operation.companyId !== "string" || !operation.companyId ||
      (operation.method !== "POST" && operation.method !== "PATCH") ||
      typeof operation.path !== "string" || !operation.path.startsWith("/api/") ||
      operation.path.startsWith("//") ||
      !operation.body || typeof operation.body !== "object" || Array.isArray(operation.body)) {
    throw new Error("Une opération en attente est incomplète ou invalide.");
  }
  const url = new URL(operation.path, window.location.origin);
  if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) {
    throw new Error("Une opération en attente cible une adresse non autorisée.");
  }
  return operation as QueuedOperation;
}

export function getQueuedOperations(): QueuedOperation[] {
  const parsed: unknown = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  if (!Array.isArray(parsed)) throw new Error("La file de synchronisation locale est invalide.");
  return parsed.map(validateOperation);
}

function saveQueue(queue: QueuedOperation[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

export function enqueueOperation(operation: QueuedOperation) {
  const validated = validateOperation(operation);
  const queue = getQueuedOperations();
  if (!queue.some((item) => item.id === validated.id)) {
    saveQueue([...queue, validated]);
  }
}

async function replayQueue(): Promise<SyncResult> {
  if (!navigator.onLine) return { remaining: getQueuedOperations().length, synced: 0 };
  const queue = getQueuedOperations();
  if (queue.length === 0) return { remaining: 0, synced: 0 };
  const sessionResponse = await fetch("/api/auth/me", { cache: "no-store" });
  if (sessionResponse.status === 401) {
    return { remaining: queue.length, synced: 0, error: "Reconnectez-vous pour synchroniser les opérations en attente." };
  }
  if (!sessionResponse.ok) throw new Error("Impossible de vérifier le compte avant la synchronisation.");
  const sessionData: unknown = await sessionResponse.json();
  const companyId = (sessionData as { user?: { companyId?: unknown } })?.user?.companyId;
  if (typeof companyId !== "string" || !companyId) {
    throw new Error("L’entreprise du compte connecté est introuvable.");
  }

  const companyQueue = queue.filter((operation) => operation.companyId === companyId);
  if (companyQueue.length === 0 && queue.length > 0) {
    return { remaining: queue.length, synced: 0, error: "Reconnectez le compte qui a créé les opérations en attente." };
  }

  let synced = 0;
  const syncedIds = new Set<string>();
  let error = "";
  for (const operation of companyQueue) {
    let response: Response;
    try {
      response = await fetch(operation.path, {
        method: operation.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(operation.body),
      });
    } catch {
      error = "Connexion interrompue. Les opérations restantes seront réessayées automatiquement.";
      break;
    }
    if (!response.ok) {
      const responseBody: unknown = await response.json().catch(() => null);
      const message = (responseBody as { error?: unknown } | null)?.error;
      error = typeof message === "string"
        ? message
        : `La synchronisation a été refusée (HTTP ${response.status}).`;
      break;
    }
    synced += 1;
    syncedIds.add(operation.id);
  }

  const remainingQueue = getQueuedOperations().filter((operation) => !syncedIds.has(operation.id));
  const remaining = remainingQueue.length;
  saveQueue(remainingQueue);
  if (synced > 0) window.dispatchEvent(new Event("afribusiness:sync-complete"));
  if (!error && remaining > 0) error = "Reconnectez le compte qui a créé les autres opérations en attente.";
  return { remaining, synced, ...(error ? { error } : {}) };
}

export async function replayQueuedOperations(): Promise<SyncResult> {
  if (replayPromise) return replayPromise;
  replayPromise = replayQueue().finally(() => {
    replayPromise = null;
  });
  return replayPromise;
}

export function queueChangedEvent() {
  return QUEUE_EVENT;
}
