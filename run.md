# Fiche MCO — Application vb-stats (statistiques volley-ball)

*Dernière mise à jour : 25/08/2026 — v1.1*

> Cette fiche recense les informations essentielles pour maintenir en condition opérationnelle (MCO) l'application. Les identifiants et mots de passe ne figurent volontairement pas dans ce document — ils doivent être stockés dans un gestionnaire de secrets (coffre-fort type Bitwarden/1Password, ou secrets GitHub Actions).

---

## 1. Vue d'ensemble de l'architecture

```
Utilisateur (navigateur / mobile)
        │
        ▼
  Caddy (reverse proxy + HTTPS)
        │
   ┌────┴─────┐
   ▼          ▼
Frontend    Supabase API (self-hosted)
(React/     (api.vb-stats.fr)
 Vite/       │
 Tailwind)   ├─ Auth
             ├─ PostgREST
             ├─ Realtime
             └─ PostgreSQL

Stockage local navigateur : Dexie.js / IndexedDB (mode offline)
```

**Stack technique :**
- Frontend : React + Vite + Tailwind CSS
- Stockage offline : Dexie.js (IndexedDB), UUID générés côté client pour idempotence de sync
- Backend : Supabase self-hosted (Docker Compose officiel — architecture récente avec Envoy à la place de Kong)
- Hébergement : VPS OVH (tier 1, Ubuntu)
- Reverse proxy / HTTPS : Caddy
- CI/CD : GitHub Actions → appleboy/scp-action → VPS

---

## 2. Accès à l'application

### Environnement de PRODUCTION

| Élément | URL / Détail |
|---|---|
| Frontend (app utilisateurs) | `https://vb-stats.fr` |
| API Supabase (backend) | `https://api.vb-stats.fr` |
| Supabase Studio (admin BDD) | Port **8000** *(⚠️ et non 3000, spécifique aux versions récentes de Supabase)* — accès à sécuriser/restreindre (ex. VPN, IP whitelisting, ou tunnel SSH), à ne pas exposer publiquement sans protection |
| Répertoire servi par Caddy | `/var/www/vb-stats-app` sur le VPS |

⚠️ Le HTTPS doit être actif **à la fois** sur le frontend et sur l'API — sinon blocage "mixed content" par le navigateur (le frontend en HTTPS ne peut pas appeler une API en HTTP).

### Environnement de DEV (local)

| Élément | Détail |
|---|---|
| Frontend | Serveur de dev Vite, généralement `http://localhost:5173` |
| Backend Supabase | Soit une instance Supabase locale (Docker Compose en local), soit pointage vers un projet Supabase de dev/staging distant — **à clarifier/documenter selon la pratique retenue par l'équipe** |
| Fichier de config | `.env` (ou `.env.local`) — ⚠️ toujours préfixer les URLs par `http://` ou `https://` (une IP nue provoque une erreur `ERR_INVALID_URL` côté client Supabase) |

*À compléter : IP publique du VPS, éventuelle URL de staging si elle existe.*

---

## 3. Hébergement des composants

| Composant | Hébergé où | Comment |
|---|---|---|
| Frontend (build statique) | VPS OVH — `/var/www/vb-stats-app` | Servi par Caddy |
| API / Backend | VPS OVH | Supabase self-hosted via Docker Compose officiel |
| Base de données PostgreSQL | VPS OVH (conteneur Docker Supabase) | Incluse dans le stack Docker Compose Supabase |
| Reverse proxy + certificats HTTPS | VPS OVH | Caddy (gestion auto des certificats) |
| Code source | GitHub | Repo(s) du projet |
| Pipeline de build/déploiement | GitHub Actions | Déclenché sur push (branche à préciser, ex. `main`) |
| Stockage offline côté client | Navigateur de l'utilisateur | IndexedDB via Dexie.js |

**Infrastructure serveur (VPS OVH) :**
- Tier 1, OS Ubuntu
- Règles de firewall réseau OVH en place — ⚠️ point d'attention historique : bien vérifier que les ports sont configurés en **destination** (et non en source), et que l'état TCP autorise pas seulement `established` mais aussi `new` si nécessaire pour les connexions entrantes
- Node.js version 22 requis (exigence de la dernière version de `@supabase/supabase-js`)

---

## 4. Comment lancer l'application

### En local (développement)

```bash
# Cloner le repo si ce n'est pas déjà fait
git clone <url-du-repo>
cd <nom-du-repo>

# Installer les dépendances (package-lock.json doit être présent/à jour)
npm install

# Démarrer Supabase en local (CLI, stack Docker complète : Postgres, Auth,
# PostgREST, Edge Functions runtime...). Rejoue automatiquement toutes les
# migrations de supabase/migrations/ puis supabase/seed.sql (jeu de données
# de test, idempotent — ON CONFLICT DO NOTHING).
npx supabase start

# Configurer les variables d'environnement (URL/clé anon affichées par
# `supabase start`, ou `npx supabase status`)
cp .env.example .env
# → renseigner les URLs Supabase (avec http:// ou https:// obligatoirement)
# → renseigner VITE_TURNSTILE_SITE_KEY et TURNSTILE_SECRET (voir section 6.2)

# Lancer le serveur de dev Vite
npm run dev

# Pour tester la création/suppression de comptes depuis le panel admin, il
# faut aussi servir l'Edge Function en local (terminal séparé) :
npx supabase functions serve admin-users --no-verify-jwt
```

⚠️ **Ne jamais lancer `supabase db reset` sans vérifier d'abord que le schéma
de base (tables + fonctions `my_role()`/`my_club_id()`) est bien capturé dans
une migration trackée** (`supabase/migrations/20260817000000_base_schema.sql`).
Un incident du 23/08/2026 a effacé la base locale de développement de cette
façon — reconstruite depuis ce fichier + le seed, mais uniquement récupérable
parce que ce schéma de base avait depuis été rétro-documenté.

### En production

Le déploiement se fait via la pipeline CI/CD (voir section 5) — il n'y a normalement pas de lancement manuel en prod. En cas de besoin d'intervention manuelle sur le VPS :

```bash
# Connexion SSH au VPS
ssh bcaron@<ip-du-vps>

# Vérifier l'état des conteneurs Supabase
docker compose ps

# Redémarrer Supabase si besoin
docker compose restart

# Vérifier Caddy
systemctl status caddy
```

---

## 5. CI/CD — Déploiement automatique

**Chaîne de déploiement :**
1. Push sur le repo GitHub
2. Déclenchement du workflow **GitHub Actions**
3. Build du frontend
4. Transfert des fichiers vers le VPS via **appleboy/scp-action**
5. Les fichiers atterrissent dans `/var/www/vb-stats-app`
6. Caddy sert la nouvelle version

**Pré-requis techniques importants :**
- `package-lock.json` doit être commité (sinon `npm ci` échoue en CI)
- Version Node.js en CI alignée avec les besoins du projet (Node 22)
- Clé SSH configurée dans les secrets GitHub Actions, avec la clé publique correspondante présente dans `authorized_keys` sur le VPS
- Utilisateur SSH correct : **`bcaron`** (et non `volley`, erreur déjà rencontrée)

**⚠️ Statut connu au 18/08/2026 :** un blocage est en cours sur l'authentification SSH dans la pipeline (clé proposée mais rejetée côté serveur). Étape de diagnostic en cours : comparer l'empreinte de clé `SHA256:dpcr+VZ5GEGo0xR9Y2Hn7KT9iScSHAZ3+ADM6nWg138` avec le contenu de `authorized_keys` sur le VPS.

**Historique des incidents déjà résolus sur cette pipeline :**
- Mauvais nom d'utilisateur SSH (`bcaron` au lieu de `volley`)
- Mauvaise configuration du firewall réseau OVH (port renseigné en source au lieu de destination, état TCP restreint à `established` uniquement)

---

## 6. Base de données — migrations Supabase

Le schéma est intégralement piloté par des migrations SQL trackées dans
`supabase/migrations/` (rejouées dans l'ordre de leur préfixe de date), plus
un jeu de données de démo idempotent dans `supabase/seed.sql`.

**⚠️ Point d'attention critique :** contrairement à un projet Supabase créé
proprement dès le départ, le schéma de base (tables `clubs`/`equipes`/
`joueurs`/`matchs`/`sets`/`rotations`/`actions`/`profiles`/`saisons`, et les
fonctions `my_role()`/`my_club_id()`) n'a été capturé dans une migration
trackée (`20260817000000_base_schema.sql`) que rétroactivement, après un
incident de perte de données locale le 23/08/2026 (`supabase db reset` avait
échoué faute de cette migration). **En production, ce schéma de base existe
déjà** (créé à la main lors du démarrage du projet) — la migration
`20260817000000_base_schema.sql` ne doit donc **pas** être rejouée telle
quelle sur la prod (elle recréerait des tables déjà existantes et échouerait).
Voir la section "Mise à jour de la prod" ci-dessous : le script SQL de mise à
jour prod part du principe que le schéma de base existe déjà et n'applique
que les migrations postérieures.

**Edge Function `admin-users`** (`supabase/functions/admin-users/`) : gère la
création/suppression/réinitialisation de mot de passe des comptes et la liste
des comptes en attente d'attribution depuis le panel admin. Nécessite la clé
`service_role` (jamais exposée au client) — fournie automatiquement à
l'exécution par Supabase, pas besoin de la configurer manuellement.

⚠️ **Le projet est en self-hosted (Docker Compose sur le VPS), pas sur
Supabase Cloud** — la commande `supabase functions deploy` (qui cible un
projet hébergé via `--project-ref`) ne s'applique donc **pas** ici. La CI/CD
(section 5) ne déploie que le frontend statique ; l'Edge Function doit être
copiée manuellement sur le VPS puis rechargée :

```bash
# Depuis la machine locale (dans le repo)
scp -r supabase/functions/admin-users bcaron@<ip-du-vps>:~/supabase/docker/volumes/functions/

# Sur le VPS
ssh bcaron@<ip-du-vps>
cd ~/supabase/docker
docker compose restart functions   # nom du service à vérifier avec `docker compose ps` (functions ou edge-runtime selon la version)
docker compose logs functions --tail 50   # vérifier l'absence d'erreur de boot
```

**Rôles applicatifs** (table `profiles.role`, contrainte CHECK) :
- `admin` — accès total, tous les clubs
- `gerant` — un seul par club (contrainte unique en base), gère tout son club
- `coach` — équipe(s) coachée(s) via la table `coachs_equipes` (many-to-many : une équipe peut avoir plusieurs coachs, un compte peut coacher plusieurs équipes, y compris un compte par ailleurs `joueur`)
- `joueur` — lecture seule, limitée à ses propres équipes/matchs

Isolation vérifiée par tests RLS directs (simulation `SET ROLE authenticated`
+ `request.jwt.claims`) : un gérant ne voit jamais un autre club, un coach ou
un joueur ne voient que les équipes auxquelles ils sont rattachés.

### 6.1 Authentification — identifiant classique, pas d'email réel

L'app n'utilise **jamais** de vraie adresse email pour les nouveaux comptes.
Supabase Auth exige un champ email en interne, donc chaque identifiant
(`jdupont`, saisi sans `@`) est transformé en email synthétique non-délivrable
`jdupont@vbstats.invalid` (`.invalid` = TLD réservé par la RFC 2606,
garanti jamais un vrai domaine). Ce mapping vit des deux côtés :
- Frontend : `src/pages/Login.jsx` (fonction `emailDeIdentifiant`)
- Edge Function admin : `supabase/functions/admin-users/index.ts`

Conséquence directe : **le "mot de passe oublié" par email est impossible**
(l'adresse n'existe pas réellement). À la place :
- Un admin peut réinitialiser le mot de passe de n'importe quel compte depuis
  Gestion → Tous les utilisateurs → icône clé (🔑) — appelle la route `PATCH`
  de l'Edge Function `admin-users`.
- Les comptes historiques créés avec une vraie adresse (ex. le tout premier
  compte admin) continuent de fonctionner tels quels : si l'identifiant tapé
  contient `@`, il est utilisé directement comme email de connexion.

**Inscription libre** : un visiteur peut créer un compte (`Login.jsx`, mode
"Créer un compte") sans qu'aucun club/rôle ne lui soit attribué automatiquement
(`profiles.club_id` est `NOT NULL`, impossible de deviner l'affectation). Le
compte reste "en attente" jusqu'à ce qu'un admin lui attribue un club et un
rôle depuis Gestion → Tous les utilisateurs → section "Comptes en attente".

### 6.2 CAPTCHA (Cloudflare Turnstile)

Activé sur connexion/inscription pour limiter le spam de comptes et le
brute-force. Deux clés, jamais commitées :
- `VITE_TURNSTILE_SITE_KEY` (publique, `.env`) — affichée côté client.
- `TURNSTILE_SECRET` (`.env`, lue par `supabase/config.toml` via
  `env(TURNSTILE_SECRET)`) — vérifiée côté serveur par GoTrue.

**⚠️ En prod**, ces deux variables doivent être configurées séparément sur le
VPS (le `.env` local ne s'applique qu'au dev) : la site key dans le build
frontend (variable d'env au moment du `npm run build` en CI), la secret key
dans l'environnement du conteneur `auth` (GoTrue) du docker-compose.

### 6.3 Politique de mot de passe

10 caractères minimum, lettres + chiffres exigés (`config.toml` local ET
configuration GoTrue équivalente à répliquer sur le VPS en prod — variables
`GOTRUE_PASSWORD_MIN_LENGTH` / `GOTRUE_PASSWORD_REQUIRED_CHARACTERS` si le
docker-compose self-hosted les expose, sinon passer par le fichier de config
GoTrue monté sur le conteneur).

---

## 7. Points de vigilance / bonnes pratiques retenues

- **RAM du VPS** : une valeur `free` faible dans les outputs Linux n'est pas alarmante en soi — c'est la colonne `available` qui reflète la mémoire réellement utilisable.
- **Supabase (version récente)** : l'architecture remplace Kong par Envoy ; Supabase Studio est accessible sur le port **8000** (et non 3000 comme dans les anciennes versions).
- **Variables d'environnement Supabase** : toujours préfixer par `http://` ou `https://`, sinon `ERR_INVALID_URL`.
- **Idempotence offline** : les UUID sont générés côté client pour chaque action, ce qui permet une synchronisation Dexie.js ↔ Supabase idempotente (principe architectural clé pour le mode offline en gymnase sans wifi).
- **Multi-tenancy** : implémenté via Row Level Security avec un `club_id` dénormalisé sur toutes les tables, plus le modèle de rôles décrit en section 6. Voir aussi le point d'attention sur `supabase db reset` en section 6.
- **service_role et GRANTs** : le rôle `service_role` a l'attribut Postgres `BYPASSRLS` mais a quand même besoin des GRANTs standards sur les tables — sans ça, erreur "permission denied" malgré le contournement RLS (rencontré lors de la mise en place de l'Edge Function `admin-users`).

---

## 8. État fonctionnel actuel (pour mémoire)

| Écran / fonctionnalité | État |
|---|---|
| Authentification (identifiant classique, inscription libre en attente de validation admin, CAPTCHA Turnstile) | ✅ Fonctionnelle |
| Réinitialisation de mot de passe par un admin (pas de "mot de passe oublié" self-service, cf. section 6.1) | ✅ Fonctionnelle |
| Messages d'erreur traduits en français compréhensible (`src/lib/errors.js`) | ✅ Fonctionnelle |
| Pages légales (mentions légales + confidentialité, cadre SaaS multi-club) | ✅ Fonctionnelle |
| Préparation de match (rotation, postes, libéro) | ✅ Fonctionnelle |
| Saisie live (offline-first via Dexie.js, sync idempotente, remplacements, multi-sets) | ✅ Fonctionnelle |
| Analyse post-match (heatmaps par poste/zone, classements joueurs, efficacité par fondamental) | ✅ Fonctionnelle |
| Gestion — panel admin multi-club (tous les clubs, tous les utilisateurs, comptes en attente) | ✅ Fonctionnelle |
| Rôles & permissions (admin/gérant/coach/joueur, RLS) | ✅ Fonctionnelle |
| Thème sombre + mise en page desktop (sidebar, colonnes) | ✅ Fonctionnelle |

**Chantiers en cours / à venir :**
- Résoudre le blocage SSH/CI-CD → premier déploiement automatisé réussi (statut au 18/08/2026 : bloqué, à revérifier)
- ✅ Script SQL de mise à jour prod (`supabase/prod_update_2026-08-23.sql`) exécuté sur la prod (25/08/2026)
- Déployer l'Edge Function `admin-users` sur la prod (copie manuelle + restart du conteneur, voir section 6 — pas de `supabase functions deploy`, projet self-hosted) — vérifier qu'elle est bien à jour (routes GET/POST/PATCH/DELETE, CORS allowlist, import `esm.sh`)
- **Configurer sur le VPS** (pas encore fait, cf. sections 6.1 à 6.3) : `TURNSTILE_SECRET` + site key CAPTCHA côté build frontend, politique de mot de passe GoTrue (10 caractères, lettres+chiffres)
- Configuration HTTPS complète (frontend + API)
- Code-splitting du bundle frontend (avertissement build : chunk > 500 kB)

---

*Document à tenir à jour au fil du projet. Les zones marquées "à compléter" doivent être renseignées avec les valeurs exactes de l'environnement (IP VPS, éventuelle URL de staging, scripts npm exacts, branche de déploiement CI/CD).*