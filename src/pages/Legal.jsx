import React, { useState } from "react";
import { X } from "lucide-react";

// VB Stats est une plateforme SaaS éditée par un particulier (à titre non
// professionnel) et mise à disposition de clubs de volley-ball indépendants.
// Chaque club reste responsable des données de ses propres membres qu'il
// saisit dans l'outil ; l'éditeur agit comme hébergeur technique et
// sous-traitant au sens de l'article 28 du RGPD, pas comme responsable du
// traitement des données de chaque club.
function MentionsLegales() {
  return (
    <div className="space-y-4 text-sm text-ink-text">
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Éditeur</h3>
        <p className="text-ink-muted">
          Baptiste CARON, éditeur à titre individuel et non professionnel de l'application VB Stats.<br />
          Conformément à l'article 6-III de la LCEN, l'adresse postale n'est pas publiée : elle a été
          communiquée à l'hébergeur. Contact : contact.baptistecaron@gmail.com<br />
          Directeur de la publication : Baptiste CARON.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Nature du service</h3>
        <p className="text-ink-muted">
          VB Stats est un outil de gestion sportive (composition d'équipe, saisie de statistiques de match,
          analyse de performance) mis gratuitement à disposition de clubs de volley-ball indépendants. Chaque
          club dispose de son propre espace cloisonné et gère lui-même ses équipes, joueurs et membres.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Hébergement</h3>
        <p className="text-ink-muted">
          Application hébergée sur un serveur privé (VPS) OVH SAS — 2 rue Kellermann, 59100 Roubaix, France.<br />
          Base de données et backend auto-hébergés (Supabase self-hosted) sur ce même serveur.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Propriété intellectuelle</h3>
        <p className="text-ink-muted">
          La structure, le code et le fonctionnement de l'application sont la propriété de l'éditeur. Les
          données saisies par chaque club (équipes, joueurs, statistiques) restent la propriété de ce club.
        </p>
      </section>
    </div>
  );
}

function Confidentialite() {
  return (
    <div className="space-y-4 text-sm text-ink-text">
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Qui fait quoi</h3>
        <p className="text-ink-muted">
          VB Stats est une plateforme mise à disposition de plusieurs clubs de volley-ball indépendants, par
          Baptiste CARON (éditeur, contact : contact.baptistecaron@gmail.com). Pour les données concernant
          ses équipes et ses membres, <strong>chaque club est responsable du traitement</strong> au sens du
          RGPD : c'est lui qui décide quelles données saisir et qui y a accès (via les rôles gérant/coach/
          joueur). L'éditeur agit comme sous-traitant technique : il héberge la plateforme et n'utilise ni
          ne transmet les données d'un club à des fins qui lui seraient propres.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Données collectées et finalité</h3>
        <p className="text-ink-muted">
          L'application collecte : identifiant de connexion, nom affiché, appartenance à un club/une équipe,
          et — pour les joueurs — numéro de maillot, poste, et statistiques de jeu saisies pendant les matchs
          (actions, résultats, zones du terrain). Ces données sont utilisées exclusivement pour la gestion
          sportive du club auquel la personne appartient.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Mineurs</h3>
        <p className="text-ink-muted">
          Certaines équipes rassemblent des joueurs mineurs. Pour tout compte créé pour un mineur de moins
          de 15 ans, il revient au club (responsable du traitement pour ses membres) de recueillir au
          préalable l'autorisation d'un titulaire de l'autorité parentale, selon sa propre procédure
          d'inscription.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Base légale</h3>
        <p className="text-ink-muted">
          Intérêt légitime du club à assurer la gestion sportive de ses équipes, et/ou consentement de la
          personne concernée (ou de son représentant légal pour un mineur) lors de la création du compte.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Durée de conservation</h3>
        <p className="text-ink-muted">
          Les données sont conservées 5 ans à compter de la dernière activité du compte ou du club. Passé ce
          délai, elles sont supprimées ou anonymisées.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Destinataires</h3>
        <p className="text-ink-muted">
          Les données d'un club ne sont accessibles qu'aux membres de ce club habilités (encadrants, gérant,
          et à l'administrateur de la plateforme pour la maintenance technique), selon leur rôle. Aucune
          donnée n'est transmise à un tiers, ni utilisée à des fins commerciales ou publicitaires, ni
          partagée entre clubs.
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Vos droits</h3>
        <p className="text-ink-muted">
          Conformément au RGPD, vous disposez d'un droit d'accès, de rectification, d'effacement, de
          limitation et d'opposition sur vos données. Pour l'exercer, contactez d'abord le gérant de votre
          club, ou à défaut contact.baptistecaron@gmail.com. Vous pouvez aussi introduire une réclamation
          auprès de la CNIL (cnil.fr).
        </p>
      </section>
      <section>
        <h3 className="text-xs uppercase tracking-wide text-ink-muted mb-1">Cookies</h3>
        <p className="text-ink-muted">
          L'application utilise uniquement un stockage technique nécessaire à la connexion (jeton de
          session) et, sur le formulaire d'inscription, un test anti-robot (Cloudflare Turnstile) qui peut
          déposer un identifiant technique le temps de la vérification. Aucun cookie de mesure d'audience ni
          de publicité.
        </p>
      </section>
    </div>
  );
}

// Overlay plein écran, appelable aussi bien depuis l'écran de connexion
// (avant authentification) que depuis la sidebar une fois connecté.
export default function Legal({ onClose, initialTab = "confidentialite" }) {
  const [tab, setTab] = useState(initialTab);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-ink-surface border border-ink-border rounded-lg w-full max-w-lg max-h-[85vh] overflow-y-auto p-5 space-y-4 animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex gap-1 p-0.5 rounded-md bg-ink-surface2">
            <button
              type="button"
              onClick={() => setTab("confidentialite")}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                tab === "confidentialite" ? "bg-ink-surface text-accent" : "text-ink-muted hover:text-ink-text"
              }`}
            >
              Confidentialité
            </button>
            <button
              type="button"
              onClick={() => setTab("mentions")}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                tab === "mentions" ? "bg-ink-surface text-accent" : "text-ink-muted hover:text-ink-text"
              }`}
            >
              Mentions légales
            </button>
          </div>
          <button onClick={onClose}><X size={16} className="text-ink-muted hover:text-ink-text transition-colors" /></button>
        </div>

        {tab === "confidentialite" ? <Confidentialite /> : <MentionsLegales />}
      </div>
    </div>
  );
}
