import { TODAY, diffDays, joursOuvres } from "./format";
import type { Donnees } from "./mock";
import type { Article, Conge, Employe, FeuilleTemps, Ligne, LigneAchat, Lot, Projet, ReglesTemps, SeuilsAchat, Validation } from "./types";

export const TVA = 0.1925;

/* ---------- Ventes ---------- */

export function totalLigne(l: Ligne) {
  const brut = l.quantite * l.prixUnitaire;
  const ht = brut * (1 - l.remise);
  return { brut, ht, tva: ht * l.tva, ttc: ht * (1 + l.tva) };
}

export function totaux(lignes: Ligne[]) {
  let brut = 0, ht = 0, tva = 0;
  for (const l of lignes) {
    const t = totalLigne(l);
    brut += t.brut;
    ht += t.ht;
    tva += t.tva;
  }
  return { brut: Math.round(brut), remise: Math.round(brut - ht), ht: Math.round(ht), tva: Math.round(tva), ttc: Math.round(ht + tva) };
}

/* ---------- Achats ---------- */

export const totalAchat = (lignes: LigneAchat[]) => lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0);
export const valeurRecue = (lignes: LigneAchat[]) => lignes.reduce((s, l) => s + l.recu * l.prixUnitaire, 0);

/** Niveaux de validation exigés pour un montant HT, selon les seuils de l'agence. */
export function circuitAchat(montant: number, seuils: SeuilsAchat): Validation[] {
  const niveaux: Validation[] = [];
  if (montant > seuils.libre) niveaux.push({ niveau: 1, libelle: "Direction d'agence", statut: "En attente", par: null, date: null, commentaire: "" });
  if (montant > seuils.agence) niveaux.push({ niveau: 2, libelle: "Direction générale", statut: "En attente", par: null, date: null, commentaire: "" });
  return niveaux;
}

/* ---------- Stocks ---------- */

export function etatStock(physique: number, reserve: number, seuil: number) {
  if (physique - reserve <= 0) return "Rupture";
  if (physique < seuil) return "Sous le seuil";
  return "Disponible";
}

/** Lots dans l'ordre de sortie : FEFO (péremption la plus proche d'abord) ou FIFO (entrée la plus ancienne d'abord). */
export function lotsOrdonnes(lots: Lot[], article: Article) {
  return [...lots].filter((l) => l.quantite > 0).sort((a, b) => {
    if (article.rotation === "FEFO" && a.peremption && b.peremption) return a.peremption.localeCompare(b.peremption);
    return a.entree.localeCompare(b.entree);
  });
}

export const SEUIL_PEREMPTION = 60;
export function etatLot(l: Lot): "Expiré" | "Bientôt périmé" | "Conforme" {
  if (!l.peremption) return "Conforme";
  const reste = diffDays(TODAY, l.peremption);
  if (reste < 0) return "Expiré";
  if (reste <= SEUIL_PEREMPTION) return "Bientôt périmé";
  return "Conforme";
}

/** Alertes de stock du périmètre : ruptures, sous le seuil, lots expirés ou proches de la péremption. */
export function alertesStock(d: Donnees, dans: (agenceId: string) => boolean) {
  const entrepots = new Set(d.entrepots.filter((e) => dans(e.agenceId)).map((e) => e.id));
  const lignes = d.stocks.filter((s) => entrepots.has(s.entrepotId));
  const lots = d.lots.filter((l) => entrepots.has(l.entrepotId) && l.quantite > 0);
  return {
    ruptures: lignes.filter((s) => s.physique - s.reserve <= 0),
    sousSeuil: lignes.filter((s) => s.physique - s.reserve > 0 && s.physique < s.seuil),
    expires: lots.filter((l) => etatLot(l) === "Expiré"),
    bientot: lots.filter((l) => etatLot(l) === "Bientôt périmé"),
  };
}

/* ---------- Temps de travail ---------- */

export function calculHeures(f: Pick<FeuilleTemps, "lignes" | "nuit">, regles: ReglesTemps) {
  const parJour = Array.from({ length: 7 }, (_, j) => f.lignes.reduce((s, l) => s + (l.heures[j] || 0), 0));
  const total = parJour.reduce((s, h) => s + h, 0);
  const nuit = f.nuit.reduce((s, h) => s + (h || 0), 0);
  const normales = Math.min(total, regles.dureeLegale);
  const tranches: { libelle: string; heures: number; taux: number }[] = [];
  let bas = regles.dureeLegale;
  for (const t of regles.tranches) {
    const haut = t.jusqua ?? Infinity;
    const h = Math.max(0, Math.min(total, haut) - bas);
    tranches.push({ libelle: t.jusqua ? `De la ${bas + 1}ᵉ à la ${t.jusqua}ᵉ heure` : `Au-delà de la ${bas}ᵉ heure`, heures: h, taux: t.taux });
    bas = haut;
  }
  const sup = Math.max(0, total - regles.dureeLegale);
  return { parJour, total, normales, sup, tranches, nuit };
}

/** Montant des majorations (heures sup. et nuit) au taux horaire du salarié. */
export function majorations(calcul: ReturnType<typeof calculHeures>, regles: ReglesTemps, tauxHoraire: number) {
  const sup = calcul.tranches.reduce((s, t) => s + t.heures * t.taux * tauxHoraire, 0);
  const nuit = calcul.nuit * regles.majorationNuit * tauxHoraire;
  return Math.round(sup + nuit);
}

/* ---------- Congés ---------- */

export function soldeConges(e: Employe, conges: Conge[]) {
  const siens = conges.filter((c) => c.employeId === e.id && c.type === "Congé annuel" && c.debut.startsWith(TODAY.slice(0, 4)));
  const pris = siens.filter((c) => c.statut === "Approuvé").reduce((s, c) => s + c.jours, 0);
  const enAttente = siens.filter((c) => c.statut === "En attente").reduce((s, c) => s + c.jours, 0);
  return { acquis: e.congesAcquis, pris, enAttente, restant: e.congesAcquis - pris - enAttente };
}

export const joursConge = joursOuvres;

/* ---------- Projets ---------- */

/** Rentabilité d'un projet : coût réel, projection à terminaison, marge. */
export function rentabilite(p: Projet) {
  const coutReel = p.coutTemps + p.coutAchats;
  const aTerminaison = p.avancement > 0.05 ? Math.round(coutReel / p.avancement) : p.budget;
  const marge = p.prixVente - aTerminaison;
  return { coutReel, aTerminaison, marge, taux: marge / p.prixVente, depassement: aTerminaison > p.budget };
}

/* ---------- Indicateurs ---------- */

/** Indicateurs d'un ensemble d'agences (une seule ou plusieurs pour le consolidé). */
export function indicateurs(d: Donnees, dans: (agenceId: string) => boolean) {
  const factures = d.factures.filter((f) => dans(f.agenceId));
  const ca = factures.reduce((s, f) => s + f.montant, 0);
  const encaisse = factures.reduce((s, f) => s + f.paye, 0);
  const retard = factures.filter((f) => f.statut === "En retard");

  const entrepots = d.entrepots.filter((e) => dans(e.agenceId)).map((e) => e.id);
  const lignes = d.stocks.filter((s) => entrepots.includes(s.entrepotId));
  const prix = new Map(d.articles.map((a) => [a.id, a.prixAchat]));
  const valeurStock = lignes.reduce((s, l) => s + l.physique * (prix.get(l.articleId) ?? 0), 0);
  const sousSeuil = lignes.filter((l) => l.physique < l.seuil).length;

  const projets = d.projets.filter((p) => dans(p.agenceId));
  const actifs = projets.filter((p) => p.statut === "En cours" || p.statut === "En retard");
  const vente = actifs.reduce((s, p) => s + p.prixVente, 0);
  const marge = actifs.reduce((s, p) => s + rentabilite(p).marge, 0);

  const employes = d.employes.filter((e) => dans(e.agenceId));

  return {
    ca, encaisse, reste: ca - encaisse,
    retardNb: retard.length, retardMontant: retard.reduce((s, f) => s + f.montant - f.paye, 0),
    valeurStock, sousSeuil,
    projetsActifs: actifs.length, tauxMarge: vente ? marge / vente : 0,
    effectif: employes.length, presents: employes.filter((e) => e.statut === "Présent").length,
    achats: d.commandesFournisseurs.filter((c) => dans(c.agenceId)).reduce((s, c) => s + c.montant, 0),
  };
}
