import type { StatutOF } from "@/lib/types";

/** Couleur du badge de chaque statut d'ordre de fabrication. */
export const TON_OF: Record<StatutOF, "neutre" | "bleu" | "ambre" | "vert" | "rouge"> = {
  Planifié: "neutre", Lancé: "bleu", "En cours": "ambre", Terminé: "vert", Clôturé: "vert", Annulé: "rouge",
};
