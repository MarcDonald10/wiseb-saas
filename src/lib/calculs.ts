import { TODAY, addDays, diffDays, estOuvre, joursOuvres, lundiDe } from "./format";
import type { Donnees } from "./mock";
import type {
  Article, Conge, Employe, FeuilleTemps, FicheProduit, Filiale, Ligne, LigneAchat, Lot, OrdreFabrication, Projet, ReglesTemps, SeuilsAchat, Validation,
} from "./types";

/** TVA par défaut (Cameroun). Chaque filiale a son propre taux, paramétrable. */
export const TVA = 0.1925;

/* ---------- Groupe et devises ---------- */

export const filialeDe = (d: Pick<Donnees, "agences" | "filiales">, agenceId: string): Filiale | undefined => {
  const a = d.agences.find((x) => x.id === agenceId);
  return a ? d.filiales.find((f) => f.id === a.filialeId) : undefined;
};
export const deviseDe = (d: Pick<Donnees, "agences" | "filiales">, agenceId: string) => filialeDe(d, agenceId)?.devise ?? "XAF";
export const tvaDe = (d: Pick<Donnees, "agences" | "filiales">, agenceId: string) => filialeDe(d, agenceId)?.tva ?? TVA;

/** Convertit un montant d'une devise à une autre, en passant par l'euro. */
export function convertir(d: Pick<Donnees, "devises">, montant: number, de: string, vers: string) {
  if (de === vers) return montant;
  const a = d.devises.find((x) => x.code === de)?.tauxEur;
  const b = d.devises.find((x) => x.code === vers)?.tauxEur;
  if (!a || !b) return montant;
  return (montant * a) / b;
}

/** Agences d'une sous-région ou d'une filiale. */
export const agencesDeFiliale = (d: Pick<Donnees, "agences">, filialeId: string) => d.agences.filter((a) => a.filialeId === filialeId).map((a) => a.id);
export const agencesDeRegion = (d: Pick<Donnees, "agences" | "filiales">, regionId: string) =>
  d.agences.filter((a) => d.filiales.find((f) => f.id === a.filialeId)?.regionId === regionId).map((a) => a.id);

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

export const NIVEAUX_VALIDATION = ["Direction d'agence", "DG de filiale", "DG de sous-région", "PDG"] as const;

/** Niveaux de validation exigés pour un montant HT, selon les seuils de la filiale. */
export function circuitAchat(montant: number, seuils: SeuilsAchat): Validation[] {
  const bornes = [seuils.libre, seuils.agence, seuils.filiale, seuils.region];
  const niveaux: Validation[] = [];
  bornes.forEach((b, i) => {
    if (montant > b) niveaux.push({ niveau: (i + 1) as Validation["niveau"], libelle: NIVEAUX_VALIDATION[i], statut: "En attente", par: null, date: null, commentaire: "" });
  });
  return niveaux;
}
export const seuilsDe = (d: Pick<Donnees, "agences" | "filiales" | "seuilsAchat">, agenceId: string): SeuilsAchat =>
  d.seuilsAchat[filialeDe(d, agenceId)?.id ?? ""] ?? { libre: 0, agence: Infinity, filiale: Infinity, region: Infinity };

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

/* ---------- Production ---------- */

const arrondi = (n: number) => Math.round(n * 100) / 100;

/** Unités qui se comptent à la pièce : on n'en sort pas une fraction. */
export const UNITES_ENTIERES = ["pièce", "paire", "kit", "unité", "carton", "sac"];
const quantiteSortie = (q: number, unite?: string) => (unite && UNITES_ENTIERES.includes(unite) ? Math.ceil(q - 1e-9) : arrondi(q));

/** Quantité de chaque composant pour fabriquer une quantité de produit (un niveau, pertes comprises, arrondie à l'unité pour les pièces). */
export const besoinsComposants = (fiche: FicheProduit, quantite: number, articles?: Article[]) =>
  fiche.composants.map((c) => ({ articleId: c.articleId, quantite: quantiteSortie(c.quantite * quantite * (1 + c.perte), articles?.find((a) => a.id === c.articleId)?.unite) }));

/** Coût standard unitaire d'un article : prix d'achat, ou coût de fabrication s'il a une fiche produit. */
export function coutStandard(d: Pick<Donnees, "articles" | "fichesProduit" | "postes" | "parametresProduction">, articleId: string, profondeur = 0): {
  matiere: number; mainOeuvre: number; machine: number; frais: number; total: number;
} {
  const article = d.articles.find((a) => a.id === articleId);
  const fiche = d.fichesProduit.find((f) => f.articleId === articleId);
  if (!fiche || profondeur > 6) {
    const p = article?.prixAchat ?? 0;
    return { matiere: p, mainOeuvre: 0, machine: 0, frais: 0, total: p };
  }
  const params = d.parametresProduction.cout;
  const lot = Math.max(1, fiche.lotEconomique);
  let matiere = 0, mainOeuvre = 0, machine = 0;
  for (const c of fiche.composants) matiere += c.quantite * (1 + c.perte) * coutStandard(d, c.articleId, profondeur + 1).total;
  for (const o of fiche.operations) {
    const poste = d.postes.find((p) => p.id === o.posteId);
    if (!poste) continue;
    const cout = ((o.reglage / lot + o.unitaire) / 60) * poste.coutHoraire;
    if (poste.type === "Machine") { if (params.machine) machine += cout; }
    else if (params.mainOeuvre) mainOeuvre += cout;
  }
  const frais = ((matiere + mainOeuvre + machine) * params.fraisGeneraux) / 100;
  return { matiere: Math.round(matiere), mainOeuvre: Math.round(mainOeuvre), machine: Math.round(machine), frais: Math.round(frais), total: Math.round(matiere + mainOeuvre + machine + frais) };
}

/** Coût réel d'un ordre de fabrication, à partir des consommations et des temps déclarés. */
export function coutReelOF(d: Pick<Donnees, "articles" | "fichesProduit" | "postes" | "parametresProduction">, of: OrdreFabrication) {
  const params = d.parametresProduction.cout;
  const matiere = of.consommations.reduce((s, c) => s + c.consommee * coutStandard(d, c.articleId).total, 0);
  let mainOeuvre = 0, machine = 0;
  for (const o of of.operations) {
    const poste = d.postes.find((p) => p.id === o.posteId);
    if (!poste) continue;
    const cout = (o.tempsReel / 60) * poste.coutHoraire;
    if (poste.type === "Machine") { if (params.machine) machine += cout; }
    else if (params.mainOeuvre) mainOeuvre += cout;
  }
  const frais = ((matiere + mainOeuvre + machine) * params.fraisGeneraux) / 100;
  const total = matiere + mainOeuvre + machine + frais;
  const rebut = of.operations.reduce((s, o) => s + o.qteRebut, 0);
  return {
    matiere: Math.round(matiere), mainOeuvre: Math.round(mainOeuvre), machine: Math.round(machine), frais: Math.round(frais), total: Math.round(total),
    unitaire: of.qteProduite ? Math.round(total / of.qteProduite) : null, rebut,
  };
}

/** Avancement d'un ordre de fabrication : part des minutes prévues déjà réalisées. */
export function avancementOF(of: OrdreFabrication) {
  const prevu = of.operations.reduce((s, o) => s + o.prevu, 0);
  const fait = of.operations.reduce((s, o) => s + (o.statut === "Terminée" ? o.prevu : o.statut === "En cours" ? Math.min(o.prevu, o.prevu * (o.qteBonne / Math.max(1, of.quantite))) : 0), 0);
  return prevu ? fait / prevu : 0;
}
export const enRetardOF = (of: OrdreFabrication) => !["Terminé", "Clôturé", "Annulé"].includes(of.statut) && of.fin < TODAY;

/** Charge (heures) par poste et par semaine, sur les ordres de fabrication non terminés. */
export function chargePostes(d: Pick<Donnees, "ordresFabrication" | "postes">, semaines: number, dans: (agenceId: string) => boolean) {
  const debut = lundiDe(TODAY);
  const lundis = Array.from({ length: semaines }, (_, i) => addDays(debut, i * 7));
  const charge = new Map<string, number[]>(d.postes.map((p) => [p.id, lundis.map(() => 0)]));
  for (const of of d.ordresFabrication) {
    if (!dans(of.agenceId) || ["Terminé", "Clôturé", "Annulé"].includes(of.statut)) continue;
    const jours: string[] = [];
    for (let j = of.debut > TODAY ? of.debut : TODAY; j <= (of.fin < TODAY ? TODAY : of.fin); j = addDays(j, 1)) if (estOuvre(j)) jours.push(j);
    if (!jours.length) jours.push(TODAY);
    for (const o of of.operations) {
      if (o.statut === "Terminée") continue;
      const reste = Math.max(0, o.prevu - o.tempsReel) / 60;
      const ligne = charge.get(o.posteId);
      if (!ligne) continue;
      for (const j of jours) {
        const s = Math.floor(diffDays(debut, j) / 7);
        if (s >= 0 && s < semaines) ligne[s] += reste / jours.length;
      }
    }
  }
  return {
    lundis,
    postes: d.postes.filter((p) => p.actif && dans(p.agenceId)).map((p) => {
      const capacite = lundis.map((l) => {
        let n = 0;
        for (let i = 0; i < 5; i++) { const j = addDays(l, i); if (estOuvre(j) && j >= TODAY) n++; }
        return n * p.capacite;
      });
      return { poste: p, charge: charge.get(p.id)!.map((h) => Math.round(h * 10) / 10), capacite };
    }),
  };
}

/* ---------- Indicateurs ---------- */

/**
 * Indicateurs d'un ensemble d'agences, convertis dans la devise d'affichage.
 * Les ventes entre filiales sont neutralisées quand l'acheteur fait aussi partie du périmètre.
 */
export function indicateurs(d: Donnees, dans: (agenceId: string) => boolean, devise = "XAF") {
  const conv = (n: number, agenceId: string) => convertir(d, n, deviseDe(d, agenceId), devise);
  const filialesDansPerimetre = new Set(d.agences.filter((a) => dans(a.id)).map((a) => a.filialeId));
  const clientsInternes = new Map(d.clients.filter((c) => c.interneFilialeId).map((c) => [c.id, c.interneFilialeId!]));

  const factures = d.factures.filter((f) => dans(f.agenceId));
  let ca = 0, encaisse = 0, internes = 0, retardMontant = 0, retardNb = 0;
  for (const f of factures) {
    const acheteur = clientsInternes.get(f.clientId);
    if (acheteur && filialesDansPerimetre.has(acheteur)) {
      internes += conv(f.montant, f.agenceId);
      continue;
    }
    ca += conv(f.montant, f.agenceId);
    encaisse += conv(f.paye, f.agenceId);
    if (f.statut === "En retard") { retardNb++; retardMontant += conv(f.montant - f.paye, f.agenceId); }
  }

  const entrepots = d.entrepots.filter((e) => dans(e.agenceId));
  const prix = new Map(d.articles.map((a) => [a.id, a.prixAchat]));
  let valeurStock = 0, sousSeuil = 0;
  for (const e of entrepots) {
    for (const l of d.stocks.filter((s) => s.entrepotId === e.id)) {
      valeurStock += conv(l.physique * (prix.get(l.articleId) ?? 0), e.agenceId);
      if (l.physique < l.seuil) sousSeuil++;
    }
  }

  const projets = d.projets.filter((p) => dans(p.agenceId));
  const actifs = projets.filter((p) => p.statut === "En cours" || p.statut === "En retard");
  const vente = actifs.reduce((s, p) => s + conv(p.prixVente, p.agenceId), 0);
  const marge = actifs.reduce((s, p) => s + conv(rentabilite(p).marge, p.agenceId), 0);

  const employes = d.employes.filter((e) => dans(e.agenceId));

  return {
    ca, encaisse, reste: ca - encaisse, internes, retardNb, retardMontant,
    valeurStock, sousSeuil,
    projetsActifs: actifs.length, tauxMarge: vente ? marge / vente : 0,
    effectif: employes.length, presents: employes.filter((e) => e.statut === "Présent").length,
    achats: d.commandesFournisseurs.filter((c) => dans(c.agenceId)).reduce((s, c) => s + conv(c.montant, c.agenceId), 0),
  };
}
