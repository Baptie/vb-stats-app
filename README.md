# App Volleyball — Club (V1)

Squelette du projet React/Vite connecté à l'instance Supabase self-hostée sur le VPS OVH.

## Démarrage

```bash
npm install
cp .env.example .env
```

Édite `.env` :
- `VITE_SUPABASE_URL` : `http://vb-stats.fr:8000` une fois le DNS actif (ou l'IP du VPS en attendant, ou l'URL du tunnel SSH si tu développes sans exposer le port publiquement)
- `VITE_SUPABASE_ANON_KEY` : la valeur `ANON_KEY` de ton `.env` côté serveur

```bash
npm run dev
```

L'app s'ouvre sur `http://localhost:5173`.

## État actuel du squelette

| Écran | État |
|---|---|
| Connexion | Fonctionnel (Supabase Auth) |
| Préparation de match | Fonctionnel — charge les vraies équipes/joueurs du club, crée le match + set + rotation en base |
| Saisie live | Squelette — en attente du POC de synchronisation hors-ligne (prochaine étape) |
| Analyse post-match | Squelette — à brancher une fois des actions réelles saisies |

## Comptes utilisateurs

Pas d'auto-inscription en V1. Les comptes se créent dans Supabase Studio (Authentication > Add user), puis un profil doit être créé manuellement dans la table `profiles` pour les relier à un club et un rôle (voir `schema_v1.sql`, étape 4).

## Prochaine étape

POC de synchronisation hors-ligne : `src/lib/db.js` contient déjà le schéma Dexie (IndexedDB) de base ; la logique de file d'attente et de synchro sera ajoutée dans un `src/lib/sync.js` à créer, puis branchée dans `SaisieLive.jsx`.
