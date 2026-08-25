// Création / suppression de comptes utilisateurs par un admin.
//
// Nécessite la clé service_role (jamais exposée au navigateur) pour piloter
// l'API Admin de Supabase Auth : cette fonction s'exécute donc côté serveur
// (Edge Function), reçoit le token de l'appelant, vérifie que son profil a
// bien role='admin', puis effectue l'opération avec un client service_role.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Supabase Auth exige un email en interne, mais l'app expose un login
// classique (identifiant, sans @) : on synthétise un email non-délivrable
// (TLD .invalid réservé par la RFC 2606, jamais un vrai domaine) et on ne
// montre jamais que la partie identifiant côté UI.
const LOGIN_DOMAIN = "vbstats.invalid";
const USERNAME_RE = /^[a-z0-9](?:[a-z0-9._-]{1,30}[a-z0-9])?$/i;

function usernameFromEmail(email) {
  return email?.toLowerCase().endsWith(`@${LOGIN_DOMAIN}`) ? email.slice(0, -(LOGIN_DOMAIN.length + 1)) : email;
}

// Liste blanche plutôt que "*" : cette fonction agit avec la clé
// service_role, mieux vaut ne pas laisser n'importe quel site web tiers
// l'appeler depuis le navigateur d'un admin (défense en profondeur, même si
// le token doit déjà être compromis pour que ce soit exploitable).
const ALLOWED_ORIGINS = new Set([
  "https://vb-stats.fr",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(req) {
  const origin = req.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : "https://vb-stats.fr",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const CORS_HEADERS = corsHeaders(req);

  function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });

  const authHeader = req.headers.get("Authorization") ?? "";
  const callerToken = authHeader.replace("Bearer ", "");
  if (!callerToken) return jsonResponse({ error: "Non authentifié." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const admin = createClient(supabaseUrl, serviceRoleKey);

  const { data: callerUser, error: errCaller } = await admin.auth.getUser(callerToken);
  if (errCaller || !callerUser?.user) return jsonResponse({ error: "Token invalide." }, 401);

  const { data: callerProfile, error: errProfile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", callerUser.user.id)
    .single();
  if (errProfile || callerProfile?.role !== "admin") {
    return jsonResponse({ error: "Réservé aux administrateurs." }, 403);
  }

  try {
    if (req.method === "GET") {
      // Comptes auth créés (par inscription libre) mais sans profil : en
      // attente qu'un admin leur attribue un club et un rôle. auth.users
      // n'est pas exposé via l'API publique, d'où le passage par ici.
      const { data: profils } = await admin.from("profiles").select("id");
      const idsAvecProfil = new Set((profils ?? []).map((p) => p.id));

      const enAttente = [];
      const identifiants = {};
      let page = 1;
      while (true) {
        const { data: listPage, error: errList } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        if (errList) return jsonResponse({ error: errList.message }, 400);
        for (const u of listPage.users) {
          const username = usernameFromEmail(u.email);
          identifiants[u.id] = username;
          if (!idsAvecProfil.has(u.id)) enAttente.push({ id: u.id, username, created_at: u.created_at });
        }
        if (listPage.users.length < 200) break;
        page++;
      }

      return jsonResponse({ comptes: enAttente, identifiants });
    }

    if (req.method === "POST") {
      const { username, password, nom, club_id, role, joueur_id } = await req.json();
      if (!username || !password || !nom || !club_id || !role) {
        return jsonResponse({ error: "Champs manquants (identifiant, password, nom, club_id, role)." }, 400);
      }
      if (!USERNAME_RE.test(username)) {
        return jsonResponse({ error: "Identifiant invalide (lettres, chiffres, points/tirets/underscores, 3 à 32 caractères)." }, 400);
      }

      const { data: created, error: errCreate } = await admin.auth.admin.createUser({
        email: `${username.toLowerCase()}@${LOGIN_DOMAIN}`,
        password,
        email_confirm: true,
      });
      if (errCreate) {
        const msg = /email/i.test(errCreate.message) ? "Cet identifiant est déjà pris." : errCreate.message;
        return jsonResponse({ error: msg }, 400);
      }

      const { data: profile, error: errInsert } = await admin
        .from("profiles")
        .insert({ id: created.user.id, club_id, nom, role, joueur_id: joueur_id ?? null })
        .select()
        .single();
      if (errInsert) {
        await admin.auth.admin.deleteUser(created.user.id);
        return jsonResponse({ error: errInsert.message }, 400);
      }

      return jsonResponse({ profile });
    }

    if (req.method === "PATCH") {
      // Réinitialisation de mot de passe par un admin : les emails étant
      // synthétiques (@vbstats.invalid), le "mot de passe oublié" classique
      // par email est impossible — c'est le seul moyen de récupération.
      const { id, password } = await req.json();
      if (!id || !password) return jsonResponse({ error: "Champs manquants (id, password)." }, 400);
      if (password.length < 10) return jsonResponse({ error: "Le mot de passe doit faire au moins 10 caractères." }, 400);

      const { error: errUpdate } = await admin.auth.admin.updateUserById(id, { password });
      if (errUpdate) return jsonResponse({ error: errUpdate.message }, 400);

      return jsonResponse({ ok: true });
    }

    if (req.method === "DELETE") {
      const { id } = await req.json();
      if (!id) return jsonResponse({ error: "id manquant." }, 400);

      const { error: errDelete } = await admin.auth.admin.deleteUser(id);
      if (errDelete) return jsonResponse({ error: errDelete.message }, 400);

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "Méthode non supportée." }, 405);
  } catch (e) {
    return jsonResponse({ error: String(e?.message ?? e) }, 500);
  }
});
