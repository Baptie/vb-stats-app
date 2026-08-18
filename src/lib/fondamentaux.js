import { Send, Hand, Repeat, Zap, Shield, Target } from "lucide-react";

// Niveaux de qualité d'exécution : Vert Foncé > Vert Clair > Jaune > Rouge.
export const NIVEAU_COULEUR = { VF: "#22c55e", VC: "#4ade80", J: "#eab308", R: "#ef4444" };

// Les 6 fondamentaux et leurs résultats possibles. "score" indique qui
// marque le point directement (us/them), null = l'échange continue.
export const FONDAMENTAUX = [
  {
    key: "Service", icon: Send, resultats: [
      { label: "Ace", niveau: "VF", score: "us" },
      { label: "Bon", niveau: "VC", score: null },
      { label: "Mauvais", niveau: "J", score: null },
      { label: "Faute", niveau: "R", score: "them" },
    ],
  },
  {
    key: "Réception", icon: Hand, resultats: [
      { label: "Parfait", niveau: "VF", score: null },
      { label: "Bon", niveau: "VC", score: null },
      { label: "Mauvais", niveau: "J", score: null },
      { label: "Faute", niveau: "R", score: "them" },
    ],
  },
  {
    key: "Passe", icon: Repeat, resultats: [
      { label: "Excellent", niveau: "VF", score: null },
      { label: "Bon", niveau: "VC", score: null },
      { label: "Mauvais", niveau: "J", score: null },
      { label: "Faute", niveau: "R", score: "them" },
    ],
  },
  {
    key: "Attaque", icon: Zap, resultats: [
      { label: "Point", niveau: "VF", score: "us" },
      { label: "Bon", niveau: "VF", score: null },
      { label: "Relance", niveau: "J", score: null },
      { label: "Faute", niveau: "R", score: "them" },
      { label: "Bloqué", niveau: "R", score: "them" },
    ],
  },
  {
    key: "Défense", icon: Target, resultats: [
      { label: "Parfait", niveau: "VF", score: null },
      { label: "Bon", niveau: "VC", score: null },
      { label: "Mauvais", niveau: "J", score: null },
      { label: "Faute", niveau: "R", score: "them" },
    ],
  },
  {
    key: "Bloc", icon: Shield, resultats: [
      { label: "Bloqué", niveau: "VF", score: "us" },
      { label: "Touché", niveau: "VC", score: null },
      { label: "Faute", niveau: "R", score: "them" },
      { label: "Block Out", niveau: "R", score: "them" },
    ],
  },
];
export const FONDAMENTAL_PAR_CLE = Object.fromEntries(FONDAMENTAUX.map((f) => [f.key, f]));

export function niveauDe(fondamental, resultat) {
  return FONDAMENTAL_PAR_CLE[fondamental]?.resultats.find((r) => r.label === resultat)?.niveau;
}
