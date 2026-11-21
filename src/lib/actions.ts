/**
 * Opérations métier sur les données. Chaque fonction renvoie un nouvel état sans modifier l'ancien.
 * Côté serveur, ces règles seront appliquées par l'API ; l'interface se contente de les appeler.
 */
import { circuitAchat, totalAchat } from "./calculs";
import { TODAY, joursOuvres } from "./format";
import { nouvelId, numeroSuivant, type Donnees } from "./mock";
import type { CommandeFournisseur, Conge, FeuilleTemps, LigneTemps, MoyenPaiement, Profil } from "./types";

/* ---------- Congés ---------- */

export function etapesConge(c: Conge) {
  const resp = c.historique.find((h) => h.etape === "Responsable");
  const rh = c.historique.find((h) => h.etape === "RH");
  const etat = (h: typeof resp, enCours: boolean) =>
    h ? (h.decision.startsWith("Refusé") ? ("refuse" as const) : ("fait" as const)) : enCours ? ("encours" as const) : ("attente" as const);
  return [
    { libelle: "Demande", detail: c.historique[0]?.date.split("-").reverse().join("/"), etat: "fait" as const },
    { libelle: "Responsable", detail: resp ? resp.par : "En attente", etat: etat(resp, c.etape === "Responsable") },
    { libelle: "Ressources humaines", detail: rh ? rh.par : resp?.decision.startsWith("Refusé") ? "—" : "En attente", etat: etat(rh, c.etape === "RH") },
  ];
}

/** Vrai si l'utilisateur peut statuer sur ce congé à son étape actuelle. */
export function peutDeciderConge(c: Conge, user: Profil, dansScope: (a: string) => boolean) {
  if (c.statut !== "En attente" || user.employeId === c.employeId) return false;
  if (c.etape === "Responsable") return user.droits.includes("conge.responsable") && dansScope(c.agenceId);
  if (c.etape === "RH") return user.droits.includes("conge.rh");
  return false;
}

export function demanderConge(d: Donnees, employeId: string, type: string, debut: string, fin: string, motif: string): Donnees {
  const e = d.employes.find((x) => x.id === employeId)!;
  const agence = d.agences.find((a) => a.id === e.agenceId);
  // Un directeur d'agence n'a pas de responsable dans l'agence : sa demande va directement aux RH.
  const etape = agence?.responsable === e.nom ? "RH" : "Responsable";
  const conge: Conge = {
    id: nouvelId("cg"), agenceId: e.agenceId, employeId, type, debut, fin, jours: joursOuvres(debut, fin), motif,
    statut: "En attente", etape, historique: [{ etape: "Demande", decision: "Demande envoyée", par: e.nom, date: TODAY }],
  };
  return { ...d, conges: [conge, ...d.conges] };
}

export function deciderConge(d: Donnees, id: string, approuve: boolean, par: string, motif = ""): Donnees {
  return {
    ...d,
    conges: d.conges.map((c) => {
      if (c.id !== id || !c.etape) return c;
      const decision = approuve ? "Approuvé" : `Refusé${motif ? ` : ${motif}` : ""}`;
      const historique = [...c.historique, { etape: c.etape, decision, par, date: TODAY }];
      if (!approuve) return { ...c, statut: "Refusé" as const, etape: null, historique };
      if (c.etape === "Responsable") return { ...c, etape: "RH" as const, historique };
      return { ...c, statut: "Approuvé" as const, etape: null, historique };
    }),
  };
}

/* ---------- Badgeage ---------- */

export function badger(d: Donnees, employeId: string, heure: string): Donnees {
  const e = d.employes.find((x) => x.id === employeId)!;
  const existant = d.pointages.find((p) => p.employeId === employeId && p.date === TODAY);
  if (!existant) {
    return {
      ...d,
      pointages: [{ id: nouvelId("pt"), agenceId: e.agenceId, employeId, date: TODAY, entree: heure, sortie: null, heures: 0, heuresSup: 0 }, ...d.pointages],
      employes: d.employes.map((x) => (x.id === employeId ? { ...x, statut: "Présent" as const } : x)),
    };
  }
  const [h1, m1] = existant.entree.split(":").map(Number);
  const [h2, m2] = heure.split(":").map(Number);
  // Une heure de pause déjeuner est déduite au-delà de 6 heures de présence.
  const brut = Math.max(0, (h2 * 60 + m2 - (h1 * 60 + m1)) / 60);
  const heures = Math.round((brut > 6 ? brut - 1 : brut) * 10) / 10;
  return {
    ...d,
    pointages: d.pointages.map((p) => (p.id === existant.id ? { ...p, sortie: heure, heures, heuresSup: Math.max(0, Math.round((heures - 8) * 10) / 10) } : p)),
  };
}

/* ---------- Feuilles de temps ---------- */

export function enregistrerFeuille(d: Donnees, employeId: string, semaine: string, lignes: LigneTemps[], nuit: number[]): Donnees {
  const existante = d.feuillesTemps.find((f) => f.employeId === employeId && f.semaine === semaine);
  if (existante) return { ...d, feuillesTemps: d.feuillesTemps.map((f) => (f.id === existante.id ? { ...f, lignes, nuit } : f)) };
  const e = d.employes.find((x) => x.id === employeId)!;
  const f: FeuilleTemps = { id: nouvelId("ft"), employeId, agenceId: e.agenceId, semaine, lignes, nuit, statut: "Brouillon", commentaire: "" };
  return { ...d, feuillesTemps: [...d.feuillesTemps, f] };
}

export function statutFeuille(d: Donnees, id: string, statut: FeuilleTemps["statut"], commentaire = ""): Donnees {
  return { ...d, feuillesTemps: d.feuillesTemps.map((f) => (f.id === id ? { ...f, statut, commentaire } : f)) };
}

/* ---------- Ventes ---------- */

/** Référence de transaction de démonstration (en production : fournie par l'opérateur). */
export const referencePaiement = (prefixe: string) => `${prefixe}-${Math.floor(100000 + Math.random() * 899999)}`;

export function encaisser(d: Donnees, factureId: string, montant: number, moyen: MoyenPaiement, reference: string): Donnees {
  return {
    ...d,
    factures: d.factures.map((f) => {
      if (f.id !== factureId) return f;
      const paye = Math.min(f.montant, f.paye + montant);
      const statut = paye >= f.montant ? "Payée" : f.echeance < TODAY ? "En retard" : "Partielle";
      return { ...f, paye, statut, moyen, paiements: [...f.paiements, { id: nouvelId("pa"), date: TODAY, montant: paye - f.paye, moyen, reference }] };
    }),
  };
}

/* ---------- Achats ---------- */

/** Soumet une commande : elle part en validation, ou directement au fournisseur sous le seuil libre. */
export function soumettreCommande(d: Donnees, c: CommandeFournisseur): Donnees {
  const montant = totalAchat(c.lignes);
  const validations = circuitAchat(montant, d.seuilsAchat[c.agenceId] ?? { libre: 0, agence: Infinity });
  const statut = validations.length ? "En validation" : "Envoyée";
  const maj = { ...c, montant, validations, statut } as CommandeFournisseur;
  const existe = d.commandesFournisseurs.some((x) => x.id === c.id);
  return {
    ...d,
    commandesFournisseurs: existe ? d.commandesFournisseurs.map((x) => (x.id === c.id ? maj : x)) : [...d.commandesFournisseurs, maj],
  };
}

export function peutValiderCommande(c: CommandeFournisseur, user: Profil, dansScope: (a: string) => boolean) {
  if (c.statut !== "En validation") return null;
  const v = c.validations.find((x) => x.statut === "En attente");
  if (!v) return null;
  if (v.niveau === 1 && user.droits.includes("achat.agence") && dansScope(c.agenceId)) return v;
  if (v.niveau === 2 && user.droits.includes("achat.groupe")) return v;
  return null;
}

export function deciderCommande(d: Donnees, id: string, approuve: boolean, par: string, commentaire = ""): Donnees {
  return {
    ...d,
    commandesFournisseurs: d.commandesFournisseurs.map((c) => {
      if (c.id !== id) return c;
      let fait = false;
      const validations = c.validations.map((v) => {
        if (fait || v.statut !== "En attente") return v;
        fait = true;
        return { ...v, statut: approuve ? ("Approuvé" as const) : ("Refusé" as const), par, date: TODAY, commentaire };
      });
      const statut = !approuve ? "Refusée" : validations.every((v) => v.statut === "Approuvé") ? "Envoyée" : "En validation";
      return { ...c, validations, statut } as CommandeFournisseur;
    }),
  };
}

/** Réception d'une commande : met à jour les quantités reçues, le stock, les lots et les mouvements. */
export function receptionner(
  d: Donnees, commandeId: string, entrepotId: string, par: string,
  lignes: { ligneId: string; quantite: number; lot: string | null; peremption: string | null }[],
): Donnees {
  const c = d.commandesFournisseurs.find((x) => x.id === commandeId)!;
  const utiles = lignes.filter((l) => l.quantite > 0);
  if (!utiles.length) return d;
  const numero = numeroSuivant("REC", c.agenceId, d.receptions);
  const detail = utiles.map((l) => ({ ...l, articleId: c.lignes.find((x) => x.id === l.ligneId)!.articleId }));
  const nouvellesLignes = c.lignes.map((l) => {
    const r = utiles.find((x) => x.ligneId === l.id);
    return r ? { ...l, recu: Math.min(l.quantite, l.recu + r.quantite) } : l;
  });
  const complete = nouvellesLignes.every((l) => l.recu >= l.quantite);
  let stocks = d.stocks;
  let lots = d.lots;
  const mouvements = [...d.mouvements];
  for (const l of detail) {
    stocks = stocks.map((s) => (s.articleId === l.articleId && s.entrepotId === entrepotId ? { ...s, physique: s.physique + l.quantite } : s));
    if (l.lot) lots = [...lots, { id: nouvelId("lot"), articleId: l.articleId, entrepotId, numero: l.lot, quantite: l.quantite, entree: TODAY, peremption: l.peremption }];
    mouvements.unshift({ id: nouvelId("mv"), date: TODAY, agenceId: c.agenceId, entrepotId, articleId: l.articleId, type: "Entrée", quantite: l.quantite, reference: numero, lot: l.lot, par });
  }
  return {
    ...d, stocks, lots, mouvements,
    commandesFournisseurs: d.commandesFournisseurs.map((x) => (x.id === commandeId ? { ...x, lignes: nouvellesLignes, statut: complete ? "Reçue" : "Reçue partiellement" } : x)),
    receptions: [{ id: nouvelId("rc"), numero, commandeId, agenceId: c.agenceId, entrepotId, date: TODAY, par, lignes: detail }, ...d.receptions],
  };
}

/* ---------- Stocks ---------- */

/** Ajuste le stock après un inventaire tournant et enregistre le comptage. */
export function validerComptage(d: Donnees, entrepotId: string, par: string, lignes: { articleId: string; theorique: number; compte: number }[]): Donnees {
  const ent = d.entrepots.find((e) => e.id === entrepotId)!;
  const numero = numeroSuivant("INV", ent.agenceId, d.comptages);
  const mouvements = [...d.mouvements];
  for (const l of lignes) {
    if (l.compte === l.theorique) continue;
    mouvements.unshift({ id: nouvelId("mv"), date: TODAY, agenceId: ent.agenceId, entrepotId, articleId: l.articleId, type: "Ajustement", quantite: l.compte - l.theorique, reference: numero, lot: null, par });
  }
  return {
    ...d, mouvements,
    stocks: d.stocks.map((s) => {
      const l = lignes.find((x) => x.articleId === s.articleId && s.entrepotId === entrepotId);
      return l ? { ...s, physique: l.compte, reserve: Math.min(s.reserve, l.compte), dernierComptage: TODAY } : s;
    }),
    comptages: [{ id: nouvelId("cp"), numero, date: TODAY, agenceId: ent.agenceId, entrepotId, par, lignes }, ...d.comptages],
  };
}

/** Transfert créé depuis l'application magasinier : sortie immédiate du stock d'origine, statut « Expédié ». */
export function expedierTransfert(d: Donnees, deEntrepotId: string, versAgenceId: string, articleId: string, quantite: number, par: string): Donnees {
  const ent = d.entrepots.find((e) => e.id === deEntrepotId)!;
  const numero = numeroSuivant("TRF", ent.agenceId, d.transferts);
  return {
    ...d,
    stocks: d.stocks.map((s) => (s.articleId === articleId && s.entrepotId === deEntrepotId ? { ...s, physique: Math.max(0, s.physique - quantite) } : s)),
    transferts: [{ id: nouvelId("tr"), numero, deAgenceId: ent.agenceId, versAgenceId, articleId, quantite, statut: "Expédié", date: TODAY }, ...d.transferts],
    mouvements: [{ id: nouvelId("mv"), date: TODAY, agenceId: ent.agenceId, entrepotId: deEntrepotId, articleId, type: "Transfert", quantite: -quantite, reference: numero, lot: null, par }, ...d.mouvements],
  };
}

export function recevoirTransfert(d: Donnees, transfertId: string, entrepotId: string, par: string): Donnees {
  const t = d.transferts.find((x) => x.id === transfertId)!;
  return {
    ...d,
    transferts: d.transferts.map((x) => (x.id === transfertId ? { ...x, statut: "Reçu" as const } : x)),
    stocks: d.stocks.map((s) => (s.articleId === t.articleId && s.entrepotId === entrepotId ? { ...s, physique: s.physique + t.quantite } : s)),
    mouvements: [{ id: nouvelId("mv"), date: TODAY, agenceId: t.versAgenceId, entrepotId, articleId: t.articleId, type: "Transfert", quantite: t.quantite, reference: t.numero, lot: null, par }, ...d.mouvements],
  };
}
