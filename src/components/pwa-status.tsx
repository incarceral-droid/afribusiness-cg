"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import { getQueuedOperations, queueChangedEvent, replayQueuedOperations } from "@/lib/offline-sync";

export default function PwaStatus() {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncError, setSyncError] = useState("");

  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
      try {
        setPending(getQueuedOperations().length);
      } catch (error) {
        setSyncError(error instanceof Error ? error.message : "La file locale est illisible.");
        return;
      }
      if (navigator.onLine) {
        void replayQueuedOperations()
          .then((result) => {
            setPending(result.remaining);
            setSyncError(result.error || "");
          })
          .catch((error: unknown) => {
            setSyncError(error instanceof Error ? error.message : "La synchronisation a échoué.");
          });
      }
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error: unknown) => {
        setSyncError(error instanceof Error ? error.message : "Le mode hors connexion n’a pas pu être activé.");
      });
    }

    const syncPending = () => {
      try {
        setPending(getQueuedOperations().length);
      } catch (error) {
        setSyncError(error instanceof Error ? error.message : "La file locale est illisible.");
      }
    };
    syncPending();
    window.addEventListener("storage", syncPending);
    window.addEventListener(queueChangedEvent(), syncPending);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("storage", syncPending);
      window.removeEventListener(queueChangedEvent(), syncPending);
    };
  }, []);

  async function synchronize() {
    if (!navigator.onLine) return;
    try {
      const result = await replayQueuedOperations();
      setPending(result.remaining);
      setSyncError(result.error || "");
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : "La synchronisation a échoué.");
    }
  }

  return (
    <div className={`pwa-status ${online ? "online" : "offline"}`} role="status">
      {online ? <Cloud size={16} /> : <CloudOff size={16} />}
      <span title={syncError || undefined}>{syncError ? "Erreur de synchronisation" : online ? "En ligne" : "Mode hors ligne"}</span>
      {pending > 0 && <button onClick={synchronize} title="Synchroniser"><RefreshCw size={14} /> {pending}</button>}
    </div>
  );
}
