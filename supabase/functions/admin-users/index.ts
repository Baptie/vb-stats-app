// Création / suppression de comptes utilisateurs par un admin.
//
// Nécessite la clé service_role (jamais exposée au navigateur) pour piloter
// l'API Admin de Supabase Auth : cette fonction s'exécute donc côté serveur
// (Edge Function), reçoit le token de l'appelant, vérifie que son profil a
// bien role='admin', puis effectue l'opération avec un client service_role.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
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
      let page = 1;
      while (true) {
        const { data: listPage, error: errList } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        if (errList) return jsonResponse({ error: errList.message }, 400);
        for (const u of listPage.users) {
          if (!idsAvecProfil.has(u.id)) enAttente.push({ id: u.id, email: u.email, created_at: u.created_at });
        }
        if (listPage.users.length < 200) break;
        page++;
      }

      return jsonResponse({ comptes: enAttente });
    }

    if (req.method === "POST") {
      const { email, password, nom, club_id, role, joueur_id } = await req.json();
      if (!email || !password || !nom || !club_id || !role) {
        return jsonResponse({ error: "Champs manquants (email, password, nom, club_id, role)." }, 400);
      }

      const { data: created, error: errCreate } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (errCreate) return jsonResponse({ error: errCreate.message }, 400);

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
