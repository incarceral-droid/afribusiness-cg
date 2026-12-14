export type QueuedOperation = {
  id: string;
  companyId: string;
  method: "POST" | "PATCH";
  path: string;
  body: Record<string, unknown>;
};

const QUEUE_KEY = "afribusiness-sync-queue";
const QUEUE_EVENT = "afribusiness:queue-changed";

export function getQueuedOperations(): QueuedOperation[] {
  const parsed: unknown = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  if (!Array.isArray(parsed)) throw new Error("La file de synchronisation locale est invalide.");
  return parsed as QueuedOperation[];
}

function saveQueue(queue: QueuedOperation[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

export function enqueueOperation(operation: QueuedOperation) {
  const queue = getQueuedOperations();
  if (!queue.some((item) => item.id === operation.id)) {
    saveQueue([...queue, operation]);
  }
}

export async function replayQueuedOperations() {
  if (!navigator.onLine) return { remaining: getQueuedOperations().length, synced: 0 };
  const queue = getQueuedOperations();
  if (queue.some((operation) => !operation.companyId)) {
    throw new Error("Une opération en attente ne possède pas d’identifiant d’entreprise.");
  }
  const sessionResponse = await fetch("/api/auth/me", { cache: "no-store" });
  if (!sessionResponse.ok) return { remaining: queue.length, synced: 0 };
  const sessionData = await sessionResponse.json();
  const companyId = sessionData.user.companyId as string;
  if (queue.length && queue[0].companyId !== companyId) {
    return { remaining: queue.length, synced: 0 };
  }
  let synced = 0;
  for (let index = 0; index < queue.length; index += 1) {
    const operation = queue[index];
    if (operation.companyId !== companyId) break;
    let response: Response;
    try {
      response = await fetch(operation.path, {
        method: operation.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(operation.body),
      });
    } catch {
      break;
    }
    if (!response.ok) break;
    synced += 1;
  }
  const remaining = queue.slice(synced);
  saveQueue(remaining);
  if (synced > 0) window.dispatchEvent(new Event("afribusiness:sync-complete"));
  return { remaining: remaining.length, synced };
}

export function queueChangedEvent() {
  return QUEUE_EVENT;
}
