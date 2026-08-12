import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  // Erreur volontairement bruyante : mieux vaut planter tout de suite
  // que de silencieusement interroger une URL vide.
  console.error(
    "VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY manquant. Vérifie ton fichier .env (copié depuis .env.example)."
  );
}

export const supabase = createClient(url, anonKey);
