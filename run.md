# Fiche MCO — Application vb-stats (statistiques volley-ball)

*Dernière mise à jour : 18/08/2026*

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

# Configurer les variables d'environnement
cp .env.example .env
# → renseigner les URLs Supabase (avec http:// ou https:// obligatoirement)

# Lancer le serveur de dev Vite
npm run dev
```

*À vérifier/compléter selon le repo réel : nom exact des scripts npm, éventuel besoin de lancer Supabase en local via `docker compose up`, ports utilisés.*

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

## 6. Points de vigilance / bonnes pratiques retenues

- **RAM du VPS** : une valeur `free` faible dans les outputs Linux n'est pas alarmante en soi — c'est la colonne `available` qui reflète la mémoire réellement utilisable.
- **Supabase (version récente)** : l'architecture remplace Kong par Envoy ; Supabase Studio est accessible sur le port **8000** (et non 3000 comme dans les anciennes versions).
- **Variables d'environnement Supabase** : toujours préfixer par `http://` ou `https://`, sinon `ERR_INVALID_URL`.
- **Idempotence offline** : les UUID sont générés côté client pour chaque action, ce qui permet une synchronisation Dexie.js ↔ Supabase idempotente (principe architectural clé pour le mode offline en gymnase sans wifi).
- **Multi-tenancy (à venir)** : prévu via Row Level Security avec un `club_id` dénormalisé sur toutes les tables — non encore implémenté.

---

## 7. État fonctionnel actuel (pour mémoire)

| Écran | État |
|---|---|
| Authentification | ✅ Fonctionnelle |
| Préparation de match | ✅ Câblée sur données réelles Supabase |
| Saisie live (SaisieLive) | 🚧 Stub — en attente du POC de synchronisation offline |
| Analyse post-match | 🚧 Stub |

**Chantiers en cours / à venir :**
- Résoudre le blocage SSH/CI-CD → premier déploiement automatisé réussi
- POC de synchronisation offline (Dexie.js ↔ Supabase)
- Implémentation des écrans Saisie Live et Analyse
- Configuration HTTPS complète (frontend + API)
- Row Level Security multi-tenant (`club_id`)

---

*Document à tenir à jour au fil du projet. Les zones marquées "à compléter" doivent être renseignées avec les valeurs exactes de l'environnement (IP VPS, éventuelle URL de staging, scripts npm exacts, branche de déploiement CI/CD).*