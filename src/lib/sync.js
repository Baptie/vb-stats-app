import { useEffect } from "react";
import { supabase } from "./supabaseClient";
import { db } from "./db";

// Pousse les actions saisies hors-ligne vers Supabase. Idempotent : l'id est
// généré côté client et réutilisé comme clé d'upsert, donc rejouer cette
// fonction (retry, plusieurs onglets, reconnexion) ne duplique jamais rien.
export async function pushUnsyncedActions() {
  const pending = await db.actions.where("synced").equals(0).sortBy("horodatage_client");

  for (const action of pending) {
    const { synced, sync_error, ...row } = action;
    try {
      const { error } = await supabase.from("actions").upsert(row, { onConflict: "id" });
      if (error) {
        // Rejet serveur (ex. RLS, contrainte) : pas la peine de bloquer la
        // suite de la file pour ça, mais on garde une trace locale.
        await db.actions.update(action.id, { sync_error: error.message });
        continue;
      }
      await db.actions.update(action.id, { synced: 1, sync_error: null });
    } catch {
      // Échec réseau : on arrête ici, la suite sera retentée au prochain cycle.
      return;
    }
  }
}

// Boucle de synchro en tâche de fond : au montage, à la reconnexion réseau,
// et à intervalle régulier tant que l'app est ouverte.
export function useSyncLoop() {
  useEffect(() => {
    pushUnsyncedActions();
    window.addEventListener("online", pushUnsyncedActions);
    const interval = setInterval(pushUnsyncedActions, 5000);
    return () => {
      window.removeEventListener("online", pushUnsyncedActions);
      clearInterval(interval);
    };
  }, []);
}
