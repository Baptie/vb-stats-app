import Dexie from "dexie";

// Base locale (IndexedDB via Dexie) — stockage des actions en attendant la synchro.
// Le détail du mécanisme de synchronisation sera ajouté à l'étape POC ;
// ce fichier ne fait pour l'instant que déclarer le schéma local.
export const db = new Dexie("volleyApp");

db.version(1).stores({
  // "id" = UUID généré côté client (le même qui sera envoyé à Supabase),
  // "synced" = 0 tant que l'action n'est pas confirmée par le serveur.
  actions: "id, setId, synced, horodatageClient",
});
