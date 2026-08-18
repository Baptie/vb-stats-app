export const POSTES_BASE = [
  { value: "Réceptionneur-attaquant", label: "R4" },
  { value: "Passeur", label: "Passeur" },
  { value: "Pointu", label: "Pointu" },
  { value: "Central", label: "Central" },
  { value: "Libéro", label: "Libéro" },
];

export const posteLabel = (v) => POSTES_BASE.find((p) => p.value === v)?.label ?? v ?? "—";

// Zones 2/3/4 = avant, 1/5/6 = arrière (cf. Court.jsx). Le rôle de rotation se
// déduit du poste de base du joueur + de la zone où l'action a eu lieu : pas
// besoin de connaître l'état exact de la rotation pour l'obtenir, il suffit
// de savoir dans quelle zone se trouvait le joueur au moment de l'action.
const ZONES_AVANT = [2, 3, 4];

export function roleRotation(poste, zone) {
  const avant = ZONES_AVANT.includes(zone);
  switch (poste) {
    case "Passeur": return "Passeur";
    case "Pointu": return "Pointu";
    case "Libéro": return "Libéro";
    case "Central": return avant ? "Central Avant" : "Central Arrière";
    case "Réceptionneur-attaquant": return avant ? "R4 Avant" : "R4 Arrière";
    default: return posteLabel(poste);
  }
}

// Zone réelle d'une attaque : peu importe la position précise dans la
// rotation, un R4 en zone arrière attaque toujours en Z6 ; un R4 en zone
// avant attaque en Z4, sauf en rotation P1 (passeur en zone 1) où il attaque
// en Z2 — le pointu prenant alors sa place en Z4. Central/Passeur/Libéro
// gardent leur zone réelle (pas de règle particulière donnée).
// Reconstruit la zone d'un joueur après N rotations (chaque rotation recule
// d'une zone : 2->1, 1->6, etc.), à partir de sa zone initiale.
export function zoneApresRotations(zoneInitiale, nbRotations) {
  return (((zoneInitiale - 1 - nbRotations) % 6) + 6) % 6 + 1;
}

export function zoneAttaque(poste, zone, enRotationP1) {
  const avant = ZONES_AVANT.includes(zone);
  if (poste === "Réceptionneur-attaquant") {
    if (!avant) return 6;
    return enRotationP1 ? 2 : 4;
  }
  if (poste === "Pointu") {
    return enRotationP1 ? 4 : 2;
  }
  return zone;
}
