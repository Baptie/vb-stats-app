import React from "react";
import { X } from "lucide-react";
import EfficaciteFondamentaux from "./EfficaciteFondamentaux";
import ClassementJoueurs from "./ClassementJoueurs";

export default function StatistiquesGlobalesModal({ fondamentalStats, joueurStats, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-ink-surface border border-ink-border rounded-lg w-full max-w-3xl max-h-[85vh] overflow-y-auto p-5 space-y-5 animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink-text">Statistiques globales</h3>
          <button onClick={onClose}><X size={18} className="text-ink-muted hover:text-ink-text transition-colors" /></button>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-sm font-semibold text-ink-text mb-3">Efficacité par fondamental</h4>
            <EfficaciteFondamentaux stats={fondamentalStats} />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-ink-text mb-3">Classement des joueurs</h4>
            <ClassementJoueurs joueurStats={joueurStats} />
          </div>
        </div>
      </div>
    </div>
  );
}
