import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Config PWA volontairement minimale au stade squelette.
// Le vrai comportement hors-ligne (stockage des actions, file de synchro)
// sera ajouté à l'étape POC, dans src/lib/db.js et src/lib/sync.js.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "App Volleyball — Club",
        short_name: "VolleyStats",
        description: "Saisie et analyse des statistiques de volleyball",
        theme_color: "#3b5bdb",
        background_color: "#f4f4f2",
        display: "standalone",
        icons: [
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
    }),
  ],
});
