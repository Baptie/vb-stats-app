// Traduit les messages d'erreur bruts (Postgres/PostgREST/GoTrue, souvent en
// anglais et illisibles pour un utilisateur non technique) en phrases
// compréhensibles. Retombe sur le message brut si aucun motif ne correspond
// — mieux vaut un message technique que rien du tout.
const MOTIFS = [
  [/profiles_un_gerant_par_club/, "Ce club a déjà un gérant — retire d'abord l'ancien."],
  [/joueurs_equipes_joueur_id_equipe_id_key/, "Ce joueur fait déjà partie de cette équipe."],
  [/coachs_equipes_profile_id_equipe_id_key/, "Ce compte coache déjà cette équipe."],
  [/row-level security policy/i, "Tu n'as pas les droits nécessaires pour cette action."],
  [/invalid login credentials/i, "Identifiant ou mot de passe incorrect."],
  [/already.*registered|already exists|user_already_exists/i, "Cet identifiant est déjà pris."],
  [/captcha/i, "Vérification anti-robot invalide ou expirée — réessaie."],
  [/jwt expired|invalid jwt|invalid token/i, "Ta session a expiré — reconnecte-toi."],
  [/password.*(least|au moins|weak)/i, "Mot de passe trop court ou trop simple (10 caractères minimum, lettres et chiffres)."],
  [/rate limit|too many requests/i, "Trop de tentatives — patiente un instant avant de réessayer."],
];

export function messageErreur(brut) {
  if (!brut) return "Une erreur est survenue.";
  const trouve = MOTIFS.find(([motif]) => motif.test(brut));
  return trouve ? trouve[1] : brut;
}
