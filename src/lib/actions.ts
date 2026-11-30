/**
 * Opérations métier sur les données. Chaque fonction renvoie un nouvel état sans modifier l'ancien.
 * Côté serveur, ces règles seront appliquées par l'API ; l'interface se contente de les appeler.
 */
import { besoinsComposants, circuitAchat, lotsOrdonnes, seuilsDe, totalAchat } from "./calculs";
import { TODAY, addDays, joursOuvres } from "./format";
import { nouvelId, numeroSuivant, type Donnees } from "./mock";
import type { CommandeFournisseur, Conge, FeuilleTemps, LigneTemps, MoyenPaiement, OrdreFabrication, Profil } from "./types";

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
  const validations = circuitAchat(montant, seuilsDe(d, c.agenceId));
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
  const droit = (["achat.agence", "achat.filiale", "achat.region", "achat.groupe"] as const)[v.niveau - 1];
  return user.droits.includes(droit) && dansScope(c.agenceId) ? v : null;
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

/* ---------- Production ---------- */

const majOF = (d: Donnees, id: string, f: (o: OrdreFabrication) => OrdreFabrication): Donnees => ({
  ...d, ordresFabrication: d.ordresFabrication.map((o) => (o.id === id ? f(o) : o)),
});

/** Crée un ordre de fabrication à partir de la fiche produit : opérations et composants prévus. */
export function creerOF(d: Donnees, p: {
  articleId: string; quantite: number; agenceId: string; entrepotId: string; debut: string; fin?: string;
  origine: OrdreFabrication["origine"]; devisId: string | null; priorite: OrdreFabrication["priorite"]; par: string; date: string;
}): { donnees: Donnees; of: OrdreFabrication } {
  const fiche = d.fichesProduit.find((f) => f.articleId === p.articleId)!;
  // Si l'agence a son propre atelier, ses postes remplacent ceux de la fiche (même type de poste).
  const postesAgence = d.postes.filter((x) => x.agenceId === p.agenceId && x.actif);
  const posteLocal = (posteId: string) => {
    const ref = d.postes.find((x) => x.id === posteId);
    if (!ref || ref.agenceId === p.agenceId || !postesAgence.length) return posteId;
    return (postesAgence.find((x) => x.type === ref.type) ?? postesAgence[0]).id;
  };
  const of: OrdreFabrication = {
    id: nouvelId("of"), numero: numeroSuivant("OF", p.agenceId, d.ordresFabrication), agenceId: p.agenceId, entrepotId: p.entrepotId,
    articleId: p.articleId, quantite: p.quantite, debut: p.debut, fin: p.fin ?? addDays(p.debut, fiche.delaiJours), statut: "Planifié", origine: p.origine,
    devisId: p.devisId, priorite: p.priorite,
    operations: fiche.operations.map((o) => ({ operationId: o.id, nom: o.nom, posteId: posteLocal(o.posteId), prevu: o.reglage + o.unitaire * p.quantite, statut: "À faire", qteBonne: 0, qteRebut: 0, debut: null, tempsReel: 0, operateur: null })),
    consommations: besoinsComposants(fiche, p.quantite, d.articles).map((c) => ({ articleId: c.articleId, prevue: c.quantite, consommee: 0, lots: [] })),
    journal: [{ date: p.date, type: "Création", texte: `Ordre créé (${p.origine.toLowerCase()})`, par: p.par }],
    lot: null, qteProduite: 0, creePar: p.par, lanceLe: null, termineLe: null, clotureLe: null,
  };
  return { donnees: { ...d, ordresFabrication: [...d.ordresFabrication, of] }, of };
}

/** Disponibilité des composants d'un ordre dans son entrepôt (hors ce qui est réservé pour d'autres ordres). */
export function disponibilitesOF(d: Donnees, of: OrdreFabrication) {
  return of.consommations.map((c) => {
    const st = d.stocks.find((s) => s.articleId === c.articleId && s.entrepotId === of.entrepotId);
    const reserveIci = of.statut === "Lancé" ? Math.ceil(c.prevue) : 0;
    const disponible = st ? st.physique - st.reserve + reserveIci : 0;
    const reste = c.prevue - c.consommee;
    return { ...c, disponible, manque: Math.max(0, Math.ceil(reste - disponible)) };
  });
}

/** Lancement : les composants sont réservés dans l'entrepôt. */
export function lancerOF(d: Donnees, id: string, par: string, date: string): Donnees {
  const of = d.ordresFabrication.find((o) => o.id === id)!;
  return {
    ...majOF(d, id, (o) => ({ ...o, statut: "Lancé", lanceLe: date.slice(0, 10), journal: [...o.journal, { date, type: "Lancement", texte: "Composants réservés", par }] })),
    stocks: d.stocks.map((s) => {
      const c = of.consommations.find((x) => x.articleId === s.articleId);
      return c && s.entrepotId === of.entrepotId ? { ...s, reserve: s.reserve + Math.ceil(c.prevue) } : s;
    }),
  };
}

/** Sortie des composants du stock, lots choisis dans l'ordre FEFO ou FIFO. */
function consommer(d: Donnees, of: OrdreFabrication, par: string, date: string): Donnees {
  let stocks = d.stocks;
  let lots = d.lots;
  const mouvements = [...d.mouvements];
  const consommations = of.consommations.map((c) => {
    const article = d.articles.find((a) => a.id === c.articleId)!;
    const aSortir = Math.max(0, Math.round((c.prevue - c.consommee) * 100) / 100);
    if (!aSortir) return c;
    const lotsPris: { numero: string; quantite: number }[] = [];
    if (article.suivi === "Lot") {
      let reste = aSortir;
      for (const l of lotsOrdonnes(lots.filter((x) => x.articleId === c.articleId && x.entrepotId === of.entrepotId), article)) {
        if (reste <= 0) break;
        const q = Math.min(reste, l.quantite);
        lotsPris.push({ numero: l.numero, quantite: Math.round(q * 100) / 100 });
        lots = lots.map((x) => (x.id === l.id ? { ...x, quantite: Math.round((x.quantite - q) * 100) / 100 } : x));
        reste -= q;
      }
    }
    stocks = stocks.map((s) => s.articleId === c.articleId && s.entrepotId === of.entrepotId
      ? { ...s, physique: Math.max(0, Math.round((s.physique - aSortir) * 100) / 100), reserve: Math.max(0, s.reserve - Math.ceil(c.prevue)) }
      : s);
    mouvements.unshift({ id: nouvelId("mv"), date: date.slice(0, 10), agenceId: of.agenceId, entrepotId: of.entrepotId, articleId: c.articleId, type: "Sortie", quantite: aSortir, reference: of.numero, lot: lotsPris[0]?.numero ?? null, par });
    return { ...c, consommee: c.prevue, lots: [...c.lots, ...lotsPris] };
  });
  return majOF({ ...d, stocks, lots, mouvements }, of.id, (o) => ({ ...o, consommations }));
}

export function demarrerOperation(d: Donnees, id: string, operationId: string, par: string, date: string): Donnees {
  const of = d.ordresFabrication.find((o) => o.id === id)!;
  const op = of.operations.find((o) => o.operationId === operationId)!;
  let suite = majOF(d, id, (o) => ({
    ...o,
    statut: "En cours",
    operations: o.operations.map((x) => (x.operationId === operationId ? { ...x, statut: "En cours", debut: x.debut ?? date, operateur: par } : x)),
    journal: [...o.journal, { date, type: "Démarrage", texte: `Démarrage : ${op.nom}`, par, posteId: op.posteId }],
  }));
  if (of.statut === "Lancé" && d.parametresProduction.consommation === "Au démarrage") suite = consommer(suite, suite.ordresFabrication.find((o) => o.id === id)!, par, date);
  return suite;
}

export function declarerProduction(d: Donnees, id: string, operationId: string, bonnes: number, rebuts: number, motif: string | null, par: string, date: string): Donnees {
  return majOF(d, id, (o) => {
    const op = o.operations.find((x) => x.operationId === operationId)!;
    const texte = [bonnes ? `${bonnes} bonne(s)` : "", rebuts ? `${rebuts} rebut(s)` : ""].filter(Boolean).join(", ");
    return {
      ...o,
      operations: o.operations.map((x) => (x.operationId === operationId ? { ...x, qteBonne: x.qteBonne + bonnes, qteRebut: x.qteRebut + rebuts } : x)),
      journal: [...o.journal, { date, type: "Déclaration", texte: `${op.nom} : ${texte}`, par, posteId: op.posteId, qteBonne: bonnes, qteRebut: rebuts, motif: motif ?? undefined }],
    };
  });
}

export function signalerArret(d: Donnees, id: string, posteId: string, motif: string, duree: number, par: string, date: string): Donnees {
  return majOF(d, id, (o) => ({ ...o, journal: [...o.journal, { date, type: "Arrêt", texte: `Arrêt de ${duree} min`, par, posteId, motif, duree }] }));
}

/** Fin d'une opération ; à la dernière, le produit fini entre en stock avec son lot. */
export function terminerOperation(d: Donnees, id: string, operationId: string, minutes: number, par: string, date: string): Donnees {
  let suite = majOF(d, id, (o) => ({
    ...o,
    operations: o.operations.map((x) => (x.operationId === operationId ? { ...x, statut: "Terminée", tempsReel: x.tempsReel + minutes } : x)),
    journal: [...o.journal, { date, type: "Fin d'opération", texte: `${o.operations.find((x) => x.operationId === operationId)!.nom} terminée (${minutes} min)`, par }],
  }));
  const of = suite.ordresFabrication.find((o) => o.id === id)!;
  if (!of.operations.every((x) => x.statut === "Terminée")) return suite;
  if (of.consommations.some((c) => c.consommee < c.prevue)) suite = consommer(suite, of, par, date);
  const derniere = of.operations[of.operations.length - 1];
  const qte = Math.max(0, derniere.qteBonne);
  const lot = `PF${date.slice(2, 4)}${date.slice(5, 7)}-${of.numero.slice(-3)}`;
  const article = suite.articles.find((a) => a.id === of.articleId)!;
  const avecLot = { ...suite, lots: article.suivi !== "Aucun" ? [...suite.lots, { id: nouvelId("lot"), articleId: of.articleId, entrepotId: of.entrepotId, numero: lot, quantite: qte, entree: date.slice(0, 10), peremption: null }] : suite.lots };
  return {
    ...majOF(avecLot, id, (o) => ({
      ...o, statut: "Terminé", qteProduite: qte, lot, termineLe: date.slice(0, 10),
      journal: [...o.journal, { date, type: "Fin", texte: `${qte} produit(s) entré(s) en stock, lot ${lot}`, par }],
    })),
    stocks: avecLot.stocks.map((s) => (s.articleId === of.articleId && s.entrepotId === of.entrepotId ? { ...s, physique: s.physique + qte } : s)),
    mouvements: [{ id: nouvelId("mv"), date: date.slice(0, 10), agenceId: of.agenceId, entrepotId: of.entrepotId, articleId: of.articleId, type: "Entrée", quantite: qte, reference: of.numero, lot, par }, ...avecLot.mouvements],
  };
}

export function cloturerOF(d: Donnees, id: string, par: string, date: string): Donnees {
  return majOF(d, id, (o) => ({ ...o, statut: "Clôturé", clotureLe: date.slice(0, 10), journal: [...o.journal, { date, type: "Clôture", texte: "Coûts arrêtés", par }] }));
}

/** Annulation d'un ordre non commencé : les réservations sont libérées. */
export function annulerOF(d: Donnees, id: string, par: string, date: string): Donnees {
  const of = d.ordresFabrication.find((o) => o.id === id)!;
  return {
    ...majOF(d, id, (o) => ({ ...o, statut: "Annulé", journal: [...o.journal, { date, type: "Annulation", texte: "Ordre annulé", par }] })),
    stocks: of.statut === "Lancé"
      ? d.stocks.map((s) => {
        const c = of.consommations.find((x) => x.articleId === s.articleId);
        return c && s.entrepotId === of.entrepotId ? { ...s, reserve: Math.max(0, s.reserve - Math.ceil(c.prevue)) } : s;
      })
      : d.stocks,
  };
}

/** Besoins : produits finis sous le seuil, et composants manquants pour les ordres à venir. */
export function calculerBesoins(d: Donnees, dans: (agenceId: string) => boolean) {
  const fabriquer: { articleId: string; agenceId: string; entrepotId: string; quantite: number; raison: string }[] = [];
  for (const f of d.fichesProduit) {
    for (const s of d.stocks.filter((x) => x.articleId === f.articleId)) {
      const e = d.entrepots.find((x) => x.id === s.entrepotId);
      if (!e || !dans(e.agenceId) || !d.postes.some((p) => p.agenceId === e.agenceId && p.actif)) continue;
      const enCours = d.ordresFabrication
        .filter((o) => o.articleId === f.articleId && o.entrepotId === s.entrepotId && !["Terminé", "Clôturé", "Annulé"].includes(o.statut))
        .reduce((t, o) => t + o.quantite, 0);
      if (s.physique - s.reserve + enCours < s.seuil) {
        fabriquer.push({ articleId: f.articleId, agenceId: e.agenceId, entrepotId: s.entrepotId, quantite: Math.max(f.lotEconomique, s.seuil * 2 - s.physique - enCours), raison: `${s.physique - s.reserve} disponibles pour un seuil de ${s.seuil}` });
      }
    }
  }
  // Composants des ordres pas encore lancés, comparés au disponible et aux commandes fournisseurs en cours.
  const besoins = new Map<string, { articleId: string; agenceId: string; entrepotId: string; besoin: number; ordres: string[] }>();
  for (const o of d.ordresFabrication.filter((x) => dans(x.agenceId) && x.statut === "Planifié")) {
    for (const c of o.consommations) {
      const k = `${c.articleId}|${o.entrepotId}`;
      const b = besoins.get(k) ?? { articleId: c.articleId, agenceId: o.agenceId, entrepotId: o.entrepotId, besoin: 0, ordres: [] };
      b.besoin += c.prevue;
      b.ordres.push(o.numero);
      besoins.set(k, b);
    }
  }
  const acheter: { articleId: string; agenceId: string; entrepotId: string; besoin: number; disponible: number; enCommande: number; manque: number; ordres: string[]; fabrique: boolean }[] = [];
  for (const b of besoins.values()) {
    const st = d.stocks.find((s) => s.articleId === b.articleId && s.entrepotId === b.entrepotId);
    const disponible = st ? st.physique - st.reserve : 0;
    const enCommande = d.commandesFournisseurs
      .filter((c) => c.agenceId === b.agenceId && ["Envoyée", "Confirmée", "Reçue partiellement"].includes(c.statut))
      .flatMap((c) => c.lignes).filter((l) => l.articleId === b.articleId).reduce((t, l) => t + l.quantite - l.recu, 0);
    const manque = Math.ceil(b.besoin - disponible - enCommande);
    if (manque > 0) acheter.push({ ...b, besoin: Math.round(b.besoin * 100) / 100, disponible, enCommande, manque, fabrique: d.fichesProduit.some((f) => f.articleId === b.articleId) });
  }
  return { fabriquer, acheter };
}
