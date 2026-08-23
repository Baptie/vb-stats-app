import React, { useState } from "react";
import ClubGestion from "../components/gestion/ClubGestion";
import ClubsAdmin from "../components/gestion/ClubsAdmin";
import UtilisateursAdmin from "../components/gestion/UtilisateursAdmin";

// Un gérant/coach gère directement son propre club. Un admin arrive sur un
// panel global (tous les clubs, tous les utilisateurs) et peut "entrer" dans
// un club précis pour retrouver exactement la même vue que son gérant.
export default function Gestion({ profile }) {
  const [clubActif, setClubActif] = useState(null);

  if (profile.role !== "admin") {
    return <ClubGestion clubId={profile.club_id} profile={profile} surAdmin={false} />;
  }

  if (clubActif) {
    return (
      <ClubGestion
        clubId={clubActif.id}
        clubNom={clubActif.nom}
        profile={profile}
        surAdmin
        onRetour={() => setClubActif(null)}
        onClubSupprime={() => setClubActif(null)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-ink-text">Gestion</h2>
        <p className="text-[11px] text-ink-muted">Connecté en tant que {profile.nom} ({profile.role})</p>
      </div>
      <div className="lg:grid lg:grid-cols-[1fr_1.6fr] lg:gap-6 lg:items-start">
        <ClubsAdmin onSelectClub={setClubActif} />
        <div className="mt-5 lg:mt-0">
          <UtilisateursAdmin />
        </div>
      </div>
    </div>
  );
}
