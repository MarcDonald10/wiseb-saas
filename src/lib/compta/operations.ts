/** Opérations comptables : règlements, banque, TVA, travaux d'inventaire, clôture et reprise. */
import { TODAY, addDays, diffDays, nombre } from "../format";
import type { Donnees } from "../mock";
import { valeurStockPhysique } from "./automatismes";
import {
  arrondi, auditer, compte, compteSchema, creerExercice, empreinteTexte, enregistrerBrouillard, exerciceDe, facturesOuvertes, finDeMois, idc, lettrer, modifierLignes, moisSuivant, parametresDe, piecesDe, poster,
  posterLot, postesOuverts, somme, soldes, statutPeriode, tauxDe, tiersDe, totalPrefixes, tresoreriesDe, type Poste,
} from "./moteur";
import { estCollectif } from "./plan";
import type { Compta, Engagement, Exercice, LigneReleve, ModeReglement, NouvelleLigne, NouvellePiece, Piece, Releve, Tiers, TypeRegul } from "./types";

type Etat = Pick<Donnees, "compta" | "factures" | "agences" | "filiales">;
export type Suite<T> = { d: T; erreurs: string[]; piece?: Piece };
const echec = <T,>(d: T, ...erreurs: string[]): Suite<T> => ({ d, erreurs });
export const D = (n: string, libelle: string, montant: number, autre: Partial<NouvelleLigne> = {}): NouvelleLigne => ({ compte: n, libelle, debit: arrondi(montant), credit: 0, ...autre });
export const C = (n: string, libelle: string, montant: number, autre: Partial<NouvelleLigne> = {}): NouvelleLigne => ({ compte: n, libelle, debit: 0, credit: arrondi(montant), ...autre });
/** Ligne au débit si le montant est positif, au crédit sinon. */
const signe = (n: string, libelle: string, montant: number, autre: Partial<NouvelleLigne> = {}) => (montant >= 0 ? D(n, libelle, montant, autre) : C(n, libelle, -montant, autre));

export const siegeDe = (d: Pick<Donnees, "agences">, societeId: string) => (d.agences.find((a) => a.filialeId === societeId && a.siege) ?? d.agences.find((a) => a.filialeId === societeId))!.id;

/* ---------- Règlements ---------- */

export type SaisieReglement = {
  societeId: string; agenceId: string; tiersId: string; sens: "client" | "fournisseur"; mode: ModeReglement; tresorerieId: string; date: string; reference: string; montant: number;
  /** montants imputés par ligne ; le solde non imputé devient une avance */ imputations: { ligneId: string; montant: number }[];
  /** règlement en devise */ devise?: string; taux?: number; escompte?: number;
};
/** Répartit un montant sur les factures ouvertes, de la plus ancienne à la plus récente. */
export function imputer(postes: Poste[], montant: number) {
  let reste = montant;
  return postes.map((p) => {
    const m = Math.min(reste, Math.abs(p.reste));
    reste -= m;
    return { ligneId: p.ligne.id, montant: m };
  }).filter((x) => x.montant > 0);
}
/** Retenue à la source due sur une facture d'achat : taux du tiers appliqué au hors taxe, au prorata du montant réglé. */
export function retenueSur(t: Tiers, p: Poste, regle: number) {
  if (t.regime !== "Retenue à la source" || !t.retenue) return 0;
  const ht = somme(p.piece.lignes.filter((l) => /^[26]/.test(l.compte)), (l) => l.debit - l.credit);
  const ttc = somme(p.piece.lignes.filter((l) => l.tiersId === t.id), (l) => l.credit - l.debit);
  return ttc > 0 ? arrondi((ht * t.retenue * regle) / ttc) : 0;
}

export function regler<T extends Etat>(d: T, s: SaisieReglement, par: string): Suite<T> {
  const c = d.compta;
  const t = tiersDe(c, s.tiersId)!;
  const tr = c.tresoreries.find((x) => x.id === s.tresorerieId)!;
  const client = s.sens === "client";
  if (s.montant <= 0) return echec(d, "Le montant du règlement doit être supérieur à 0.");
  if (!s.reference.trim() && s.mode !== "Espèces") return echec(d, "Indiquez la référence du règlement (chèque, virement, transaction).");
  const ouverts = facturesOuvertes(postesOuverts(c, s.societeId, s.tiersId), s.sens);
  const imp = s.imputations.filter((i) => i.montant > 0).map((i) => ({ ...i, poste: ouverts.find((p) => p.ligne.id === i.ligneId)! })).filter((i) => i.poste);
  if (imp.some((i) => i.montant > Math.abs(i.poste.reste))) return echec(d, "Une imputation dépasse le reste dû de la facture.");
  const totalImp = somme(imp, (i) => i.montant);
  const escompte = s.escompte ?? 0;
  if (totalImp > s.montant + escompte) return echec(d, "Les imputations dépassent le montant réglé.");
  const avance = s.montant + escompte - totalImp;
  const retenues = client ? 0 : somme(imp, (i) => retenueSur(t, i.poste, i.montant));
  // Chèques et effets reçus attendent la remise en banque ; les effets remis à un fournisseur restent dus jusqu'à l'échéance.
  const valeurs = client && s.mode === "Chèque" ? "513" : client && s.mode === "Effet de commerce" ? "511" : null;
  const compteTreso = valeurs ?? tr.compte;
  const lib = `${s.mode} ${s.reference}`.trim();
  const net = s.montant - retenues;
  const nets = imp.map((i) => (client ? C : D)(i.poste.ligne.compte, `Règlement ${i.poste.piece.reference}`, i.montant, { tiersId: t.id }));
  const reste = avance > 0 ? [(client ? C : D)(client ? "4191" : "4091", `Avance ${t.nom}`, avance, { tiersId: t.id })] : [];
  // Règlement en devise : écart entre le taux de la facture et celui du jour.
  let change = 0;
  if (s.devise && s.taux) {
    for (const i of imp) {
      const l = i.poste.ligne;
      if (l.devise !== s.devise || !l.montantDevise) continue;
      const auCours = arrondi((l.montantDevise * i.montant * s.taux) / (l.debit + l.credit));
      change += client ? auCours - i.montant : i.montant - auCours;
    }
  }
  const tresoLigne = net + (client ? change : -change);
  const r = poster(c, {
    societeId: s.societeId, agenceId: s.agenceId, journal: valeurs ? "OD" : tr.journal, date: s.date, reference: s.reference, libelle: `${client ? "Encaissement" : "Paiement"} ${t.nom}`,
    lignes: client
      ? [D(compteTreso, lib, tresoLigne), ...(escompte ? [D("673", "Escompte accordé", escompte)] : []), ...nets, ...reste, ...(change ? [signe(change > 0 ? "756" : "656", change > 0 ? "Gain de change" : "Perte de change", -change)] : [])]
      : [...nets, ...reste, C(compteTreso, lib, tresoLigne), ...(escompte ? [C("773", "Escompte obtenu", escompte)] : []), ...(retenues ? [C("4478", "Retenue à la source", retenues)] : []), ...(change ? [signe(change > 0 ? "756" : "656", change > 0 ? "Gain de change" : "Perte de change", -change)] : [])],
  }, { par });
  if (!r.piece) return echec(d, ...r.erreurs);
  // Chaque ligne de règlement se lettre avec sa facture.
  let compta = r.c;
  const cibles = r.piece.lignes.filter((l) => l.tiersId === t.id && l.libelle.startsWith("Règlement "));
  imp.forEach((i, k) => { compta = lettrer(compta, [i.ligneId, cibles[k].id]).c; });
  // Les factures du module Ventes suivent le règlement.
  const parFacture = new Map<string, number>();
  if (client) for (const i of imp) if (i.poste.piece.doc) parFacture.set(i.poste.piece.doc, (parFacture.get(i.poste.piece.doc) ?? 0) + i.montant);
  const factures = parFacture.size ? d.factures.map((f) => {
    const m = parFacture.get(f.id);
    if (!m) return f;
    const paye = Math.min(f.montant, f.paye + m);
    return { ...f, paye, moyen: s.mode, statut: paye >= f.montant ? ("Payée" as const) : f.echeance < TODAY ? ("En retard" as const) : ("Partielle" as const), paiements: [...f.paiements, { id: idc("pa"), date: s.date, montant: m, moyen: s.mode, reference: s.reference, pieceId: r.piece!.id }] };
  }) : d.factures;
  return { d: { ...d, compta, factures }, erreurs: [], piece: r.piece };
}

/** Impute une avance reçue ou versée sur une facture ouverte. */
export function imputerAvance<T extends Etat>(d: T, societeId: string, avance: Poste, facture: Poste, date: string, par: string): Suite<T> {
  const m = Math.min(Math.abs(avance.reste), Math.abs(facture.reste));
  const t = tiersDe(d.compta, avance.ligne.tiersId)!;
  const client = avance.ligne.compte.startsWith("419");
  const a = { tiersId: t.id };
  const r = poster(d.compta, {
    societeId, agenceId: facture.piece.agenceId, journal: "OD", date, reference: facture.piece.reference, libelle: `Imputation d'avance ${t.nom}`,
    lignes: client ? [D(avance.ligne.compte, "Avance imputée", m, a), C(facture.ligne.compte, `Règlement ${facture.piece.reference}`, m, a)] : [D(facture.ligne.compte, `Règlement ${facture.piece.reference}`, m, a), C(avance.ligne.compte, "Avance imputée", m, a)],
  }, { par });
  if (!r.piece) return echec(d, ...r.erreurs);
  let compta = lettrer(r.c, [avance.ligne.id, r.piece.lignes.find((l) => l.compte === avance.ligne.compte)!.id]).c;
  compta = lettrer(compta, [facture.ligne.id, r.piece.lignes.find((l) => l.compte === facture.ligne.compte)!.id]).c;
  const doc = client ? facture.piece.doc : undefined;
  const factures = doc ? d.factures.map((f) => (f.id === doc ? { ...f, paye: Math.min(f.montant, f.paye + m), statut: f.paye + m >= f.montant ? ("Payée" as const) : f.statut === "En retard" ? f.statut : ("Partielle" as const), paiements: [...f.paiements, { id: idc("pa"), date, montant: m, moyen: "Virement" as const, reference: "AVANCE", pieceId: r.piece!.id }] } : f)) : d.factures;
  return { d: { ...d, compta, factures }, erreurs: [], piece: r.piece };
}

/** Avoir client ou fournisseur : reprend les comptes de la facture au prorata et se lettre avec elle. */
export function creerAvoir<T extends Etat>(d: T, p: Poste, montant: number, date: string, motif: string, par: string): Suite<T> {
  if (montant <= 0 || montant > Math.abs(p.reste)) return echec(d, `L'avoir est compris entre 1 et ${nombre(Math.abs(p.reste))}.`);
  const t = tiersDe(d.compta, p.ligne.tiersId)!;
  const ttc = somme(p.piece.lignes.filter((l) => l.tiersId === t.id), (l) => Math.abs(l.debit - l.credit));
  const autres = p.piece.lignes.filter((l) => l.tiersId !== t.id);
  const inverse = autres.map((l) => signe(l.compte, `Avoir ${p.piece.reference}`, arrondi(((l.credit - l.debit) * montant) / ttc), { an: l.an }));
  const client = p.reste > 0;
  const ecart = montant - Math.abs(somme(inverse, (l) => l.debit - l.credit));
  if (inverse[0]) { if (inverse[0].debit) inverse[0].debit += ecart; else inverse[0].credit += ecart; }
  const n = piecesDe(d.compta, p.piece.societeId).filter((x) => x.reference.startsWith("AV-")).length + 1;
  const ref = `AV-${String(n).padStart(4, "0")}`;
  const r = poster(d.compta, { societeId: p.piece.societeId, agenceId: p.piece.agenceId, journal: client ? "VT" : "AC", date, reference: ref, libelle: `Avoir sur ${p.piece.reference} : ${motif}`, lignes: [...inverse, (client ? C : D)(p.ligne.compte, `Avoir ${p.piece.reference}`, montant, { tiersId: t.id })] }, { par });
  if (!r.piece) return echec(d, ...r.erreurs);
  const compta = lettrer(r.c, [p.ligne.id, r.piece.lignes.at(-1)!.id]).c;
  const factures = client && p.piece.doc ? d.factures.map((f) => (f.id === p.piece.doc ? { ...f, paye: f.paye + montant, statut: f.paye + montant >= f.montant ? ("Payée" as const) : f.statut, paiements: [...f.paiements, { id: idc("pa"), date, montant, moyen: "Avoir" as const, reference: ref, pieceId: r.piece!.id }] } : f)) : d.factures;
  return { d: { ...d, compta, factures }, erreurs: [], piece: r.piece };
}

/** Passe une créance en douteux, ou en litige. */
export function classerDouteux(c: Compta, societeId: string, p: Poste, litige: boolean, date: string, par: string) {
  const t = tiersDe(c, p.ligne.tiersId)!;
  const vers = litige ? "4161" : "4162";
  const r = poster(c, { societeId, agenceId: p.piece.agenceId, journal: "OD", date, reference: p.piece.reference, libelle: `Créance ${litige ? "litigieuse" : "douteuse"}, ${t.nom}`, lignes: [D(vers, p.piece.reference, p.reste, { tiersId: t.id, echeance: p.ligne.echeance ?? p.piece.date }), C(p.ligne.compte, `Reclassement ${p.piece.reference}`, p.reste, { tiersId: t.id })] }, { par });
  if (!r.piece) return { c, erreurs: r.erreurs };
  const suite = lettrer(r.c, [p.ligne.id, r.piece.lignes[1].id]).c;
  return { c: { ...suite, pieces: suite.pieces.map((x) => (x.id === r.piece!.id ? { ...x, doc: p.piece.doc } : x)), tiers: suite.tiers.map((x) => (x.id === t.id ? { ...x, douteux: true } : x)) }, erreurs: [] as string[] };
}

/* ---------- Trésorerie ---------- */

export function virementInterne(c: Compta, p: { societeId: string; agenceId: string; de: string; vers: string; montant: number; date: string; reference: string }, par: string) {
  const a = c.tresoreries.find((t) => t.id === p.de)!, b = c.tresoreries.find((t) => t.id === p.vers)!;
  if (a.id === b.id) return { c, erreurs: ["Choisissez deux comptes différents."] };
  const base = { societeId: p.societeId, agenceId: p.agenceId, date: p.date, reference: p.reference || "VIRT", libelle: `Virement ${a.nom} → ${b.nom}` };
  const r1 = poster(c, { ...base, journal: a.journal, lignes: [D("585", `Vers ${b.nom}`, p.montant), C(a.compte, `Vers ${b.nom}`, p.montant)] }, { par });
  if (!r1.piece) return { c, erreurs: r1.erreurs };
  const r2 = poster(r1.c, { ...base, journal: b.journal, lignes: [D(b.compte, `De ${a.nom}`, p.montant), C("585", `De ${a.nom}`, p.montant)] }, { par });
  return r2.piece ? { c: r2.c, erreurs: [] as string[] } : { c, erreurs: r2.erreurs };
}
/** Chèques et effets en portefeuille, pas encore remis en banque. */
export function valeursEnPortefeuille(c: Compta, societeId: string) {
  return piecesDe(c, societeId).filter((p) => p.etat === "Validée" && !p.contrePasse && !p.contrePasseePar).flatMap((piece) => piece.lignes.filter((l) => (l.compte === "513" || l.compte === "511") && l.debit > 0 && !l.lettre).map((ligne) => ({ piece, ligne })));
}
export function remettreEnBanque(c: Compta, societeId: string, agenceId: string, ligneIds: string[], tresorerieId: string, date: string, par: string) {
  const choisies = valeursEnPortefeuille(c, societeId).filter((v) => ligneIds.includes(v.ligne.id));
  const tr = c.tresoreries.find((t) => t.id === tresorerieId)!;
  if (!choisies.length) return { c, erreurs: ["Choisissez au moins une valeur à remettre."] };
  const n = piecesDe(c, societeId).filter((p) => p.reference.startsWith("REM-")).length + 1;
  const r = poster(c, { societeId, agenceId, journal: tr.journal, date, reference: `REM-${String(n).padStart(4, "0")}`, libelle: `Remise en banque de ${choisies.length} valeur(s)`, lignes: [D(tr.compte, "Remise en banque", somme(choisies, (v) => v.ligne.debit)), ...choisies.map((v) => C(v.ligne.compte, v.ligne.libelle, v.ligne.debit))] }, { par });
  if (!r.piece) return { c, erreurs: r.erreurs };
  let suite = r.c;
  choisies.forEach((v, i) => { suite = lettrer(suite, [v.ligne.id, r.piece!.lignes[i + 1].id]).c; });
  return { c: suite, erreurs: [] as string[] };
}
export function creerLot(c: Compta, societeId: string, tresorerieId: string, postes: Poste[], date: string, par: string): Compta {
  const n = c.lots.length + 1;
  return auditer({ ...c, lots: [{ id: idc("lp"), numero: `LOT-${String(n).padStart(4, "0")}`, societeId, tresorerieId, date, par, statut: "À valider", lignes: postes.map((p) => ({ ligneId: p.ligne.id, tiersId: p.ligne.tiersId!, reference: p.piece.reference, montant: Math.abs(p.reste) })) }, ...c.lots] }, par, "Lot de paiement préparé", `LOT-${String(n).padStart(4, "0")}`, `${postes.length} factures`);
}
/** Validation d'un lot par une autre personne que son auteur : un paiement par fournisseur. */
export function deciderLot<T extends Etat>(d: T, lotId: string, accepte: boolean, par: string): Suite<T> {
  const lot = d.compta.lots.find((l) => l.id === lotId)!;
  if (lot.par === par) return echec(d, "Séparation des tâches : un lot est validé par une autre personne que son auteur.");
  let suite: T = d;
  if (accepte) {
    for (const tiersId of new Set(lot.lignes.map((l) => l.tiersId))) {
      const ls = lot.lignes.filter((l) => l.tiersId === tiersId);
      const r = regler(suite, { societeId: lot.societeId, agenceId: siegeDe(d, lot.societeId), tiersId, sens: "fournisseur", mode: "Virement", tresorerieId: lot.tresorerieId, date: TODAY, reference: lot.numero, montant: somme(ls, (l) => l.montant), imputations: ls.map((l) => ({ ligneId: l.ligneId, montant: l.montant })) }, par);
      if (r.erreurs.length) return echec(d, ...r.erreurs.map((e) => `${tiersDe(d.compta, tiersId)?.nom} : ${e}`));
      suite = r.d;
    }
  }
  return { d: { ...suite, compta: auditer({ ...suite.compta, lots: suite.compta.lots.map((l) => (l.id === lotId ? { ...l, statut: accepte ? "Payé" : "Refusé", decidePar: par } : l)) }, par, accepte ? "Lot de paiement validé" : "Lot de paiement refusé", lot.numero, nombre(somme(lot.lignes, (l) => l.montant))) }, erreurs: [] };
}

/* ---------- Rapprochement bancaire ---------- */

/** Lit un relevé CSV : date ; libellé ; référence ; montant (ou débit ; crédit). */
export function lireReleve(texte: string): { lignes: LigneReleve[]; erreurs: string[] } {
  const lignes: LigneReleve[] = [];
  const erreurs: string[] = [];
  texte.replace(/^\ufeff/, "").split(/\r?\n/).forEach((l, i) => {
    if (!l.trim()) return;
    const x = l.split(l.includes(";") ? ";" : ",").map((v) => v.trim().replace(/^"|"$/g, ""));
    const n = (v: string) => Number((v ?? "").replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
    const m = x[0].match(/^(\d{2})[/.-](\d{2})[/.-](\d{4})$/);
    const date = m ? `${m[3]}-${m[2]}-${m[1]}` : x[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { if (i > 0) erreurs.push(`Ligne ${i + 1} : date illisible.`); return; }
    const montant = x.length >= 5 ? n(x[4] || "0") - n(x[3] || "0") : n(x[3]);
    if (!montant || Number.isNaN(montant)) { erreurs.push(`Ligne ${i + 1} : montant illisible.`); return; }
    lignes.push({ id: idc("lr"), date, libelle: x[1] ?? "", reference: x[2] ?? "", montant: arrondi(montant) });
  });
  return { lignes, erreurs };
}
/** Écritures du compte de banque non pointées jusqu'à une date. */
export function ecrituresNonPointees(c: Compta, societeId: string, numero: string, au: string) {
  return piecesDe(c, societeId).filter((p) => p.etat === "Validée" && p.date <= au && p.journal !== "AN").flatMap((piece) => piece.lignes.filter((l) => l.compte === numero && !l.pointe).map((ligne) => ({ piece, ligne, montant: ligne.debit - ligne.credit })));
}
const pointeesPar = (c: Compta, r: Releve) => new Set(piecesDe(c, r.societeId).flatMap((p) => p.lignes.map((l) => l.pointe).filter(Boolean)));
export function etatRapprochement(c: Compta, r: Releve) {
  const tr = c.tresoreries.find((t) => t.id === r.tresorerieId)!;
  const au = finDeMois(r.mois);
  const pointees = pointeesPar(c, r);
  const releve = r.lignes.filter((l) => !pointees.has(l.id));
  const livres = ecrituresNonPointees(c, r.societeId, tr.compte, au);
  const exo = exerciceDe(c, r.societeId, au)!;
  const comptable = soldes(c, r.societeId, { exerciceId: exo.id, au }).get(tr.compte)?.solde ?? 0;
  // Solde comptable + opérations vues par la banque seule = solde du relevé + opérations vues par l'entreprise seule.
  const gauche = comptable + somme(releve, (l) => l.montant), droite = r.final + somme(livres, (l) => l.montant);
  return { tr, au, comptable, releve, livres, gauche, droite, ecart: gauche - droite };
}
/** Pointage automatique : même montant, puis même référence ou date proche. */
export function pointerAutomatiquement(c: Compta, r: Releve): { c: Compta; nombre: number } {
  const e = etatRapprochement(c, r);
  const libres = [...e.livres];
  const paires = new Map<string, string>();
  for (const passe of [1, 2]) {
    for (const l of e.releve) {
      if ([...paires.values()].includes(l.id)) continue;
      const k = libres.findIndex((x) => x.montant === l.montant && (passe === 1 ? !!l.reference && x.piece.reference === l.reference : Math.abs(diffDays(x.piece.date, l.date)) <= 10));
      if (k >= 0) paires.set(libres.splice(k, 1)[0].ligne.id, l.id);
    }
  }
  return { c: paires.size ? modifierLignes(c, new Set(paires.keys()), (l) => ({ ...l, pointe: paires.get(l.id) })) : c, nombre: paires.size };
}
export const pointer = (c: Compta, ligneId: string, releveLigneId: string) => modifierLignes(c, new Set([ligneId]), (l) => ({ ...l, pointe: releveLigneId }));
export const depointer = (c: Compta, releveLigneId: string) => modifierLignes(c, new Set(c.pieces.flatMap((p) => p.lignes.filter((l) => l.pointe === releveLigneId).map((l) => l.id))), (l) => { const x = { ...l }; delete x.pointe; return x; });
/** Comptabilise une ligne vue par la banque seule (agios, intérêts, virement reçu) et la pointe. */
export function comptabiliserLigneReleve(c: Compta, r: Releve, ligneId: string, contrepartie: string, tiersId: string | undefined, agenceId: string, par: string) {
  const l = r.lignes.find((x) => x.id === ligneId)!;
  const tr = c.tresoreries.find((t) => t.id === r.tresorerieId)!;
  const p = poster(c, { societeId: r.societeId, agenceId, journal: tr.journal, date: l.date, reference: l.reference || "RELEVE", libelle: l.libelle, lignes: [signe(tr.compte, l.libelle, l.montant), signe(contrepartie, l.libelle, -l.montant, { tiersId })] }, { par });
  return p.piece ? { c: pointer(p.c, p.piece.lignes.find((x) => x.compte === tr.compte)!.id, l.id), erreurs: [] as string[] } : { c, erreurs: p.erreurs };
}

/* ---------- TVA ---------- */

export type CalculTva = { mois: string; collectee: { compte: string; montant: number }[]; deductible: { compte: string; montant: number }[]; differee: number; report: number; totalCollectee: number; totalDeductible: number; aPayer: number; credit: number };
/** TVA de la période. À l'encaissement, seule la part réglée des factures de vente est exigible. */
export function calculerTva(d: Pick<Donnees, "factures" | "compta">, societeId: string, mois: string): CalculTva {
  const c = d.compta;
  const exo = exerciceDe(c, societeId, `${mois}-01`)!;
  const au = finDeMois(mois);
  const s = soldes(c, societeId, { exerciceId: exo.id, au });
  const prendre = (pref: string, sens: 1 | -1) => [...s.values()].filter((x) => x.compte.startsWith(pref) && x.compte !== "4435" && x.compte !== "4455" && x.solde !== 0).map((x) => ({ compte: x.compte, montant: x.solde * sens })).sort((a, b) => a.compte.localeCompare(b.compte));
  const collectee = prendre("443", -1), deductible = prendre("445", 1);
  let differee = 0;
  if (parametresDe(c, societeId).exigibilite === "Encaissement") {
    const factures = new Map(d.factures.map((f) => [f.id, f]));
    for (const p of piecesDe(c, societeId)) {
      if (p.etat !== "Validée" || !p.origine?.startsWith("facture:") || p.date > au || p.exerciceId !== exo.id) continue;
      const f = factures.get(p.doc!);
      if (!f || !f.montant) continue;
      const paye = somme(f.paiements.filter((x) => x.date <= au), (x) => x.montant);
      differee += somme(p.lignes.filter((l) => l.compte.startsWith("443")), (l) => l.credit) * Math.max(0, 1 - paye / f.montant);
    }
    differee = arrondi(differee);
  }
  const brut = somme(collectee, (x) => x.montant);
  const totalCollectee = Math.max(0, brut - differee);
  const totalDeductible = somme(deductible, (x) => x.montant);
  const report = s.get("4449")?.solde ?? 0;
  const net = totalCollectee - totalDeductible - report;
  return { mois, collectee, deductible, differee: brut - totalCollectee, report, totalCollectee, totalDeductible, aPayer: Math.max(0, net), credit: Math.max(0, -net) };
}
export function declarerTva(d: Pick<Donnees, "factures" | "compta">, societeId: string, agenceId: string, mois: string, par: string): { c: Compta; erreurs: string[] } {
  const c = d.compta;
  if (c.declarations.some((x) => x.societeId === societeId && x.mois === mois)) return { c, erreurs: ["La TVA de ce mois est déjà déclarée."] };
  if (c.declarations.some((x) => x.societeId === societeId && x.mois > mois)) return { c, erreurs: ["Un mois postérieur est déjà déclaré."] };
  const t = calculerTva(d, societeId, mois);
  if (!t.totalCollectee && !t.totalDeductible) return { c, erreurs: ["Aucune TVA sur la période : déclaration néant."] };
  let reste = t.totalCollectee;
  const col = t.collectee.map((x, i) => { const m = i === t.collectee.length - 1 ? reste : Math.min(reste, x.montant); reste -= m; return signe(x.compte, `TVA ${mois}`, m); });
  const r = poster(c, {
    societeId, agenceId, journal: "OD", date: finDeMois(mois), reference: `TVA-${mois}`, libelle: `Liquidation de la TVA ${mois.split("-").reverse().join("/")}`,
    lignes: [...col, ...t.deductible.map((x) => signe(x.compte, `TVA ${mois}`, -x.montant)), ...(t.report ? [signe("4449", "Crédit antérieur imputé", -t.report)] : []), ...(t.aPayer ? [C("4441", "TVA à payer", t.aPayer)] : []), ...(t.credit ? [D("4449", "Crédit de TVA à reporter", t.credit)] : [])],
  }, { par });
  if (!r.piece) return { c, erreurs: r.erreurs };
  return { c: auditer({ ...r.c, declarations: [...r.c.declarations, { id: idc("tv"), societeId, mois, collectee: t.totalCollectee, deductible: t.totalDeductible, report: t.report, aPayer: t.aPayer, credit: t.credit, pieceId: r.piece.id, date: TODAY, par }] }, par, "TVA déclarée", mois, t.aPayer ? `À payer : ${nombre(t.aPayer)}` : `Crédit : ${nombre(t.credit)}`), erreurs: [] };
}
export function payerTva(c: Compta, declarationId: string, tresorerieId: string, date: string, agenceId: string, par: string): { c: Compta; erreurs: string[] } {
  const t = c.declarations.find((x) => x.id === declarationId)!;
  const tr = c.tresoreries.find((x) => x.id === tresorerieId)!;
  const r = poster(c, { societeId: t.societeId, agenceId, journal: tr.journal, date, reference: `TVA-${t.mois}`, libelle: `Paiement de la TVA ${t.mois.split("-").reverse().join("/")}`, lignes: [D("4441", `TVA ${t.mois}`, t.aPayer), C(tr.compte, `TVA ${t.mois}`, t.aPayer)] }, { par });
  return r.piece ? { c: { ...r.c, declarations: r.c.declarations.map((x) => (x.id === t.id ? { ...x, payee: date } : x)) }, erreurs: [] } : { c, erreurs: r.erreurs };
}

/* ---------- Paie ---------- */

/** Taux moyens de démonstration : le module Paie fournira les montants réels, salarié par salarié. */
export const TAUX_PAIE = { mensuel: 173.33, patronal: 0.162, salarial: 0.042, impot: 0.085 };
export function ecriturePaie(d: Pick<Donnees, "employes" | "agences">, societeId: string, mois: string): NouvellePiece {
  const agences = d.agences.filter((a) => a.filialeId === societeId);
  const lignes: NouvelleLigne[] = [];
  let brut = 0;
  for (const a of agences) {
    const b = arrondi(somme(d.employes.filter((e) => e.agenceId === a.id), (e) => e.tauxHoraire) * TAUX_PAIE.mensuel);
    if (!b) continue;
    brut += b;
    lignes.push(D("6611", `Salaires ${a.ville}`, b, { an: { centre: `cc-${a.id}` } }));
  }
  const pat = arrondi(brut * TAUX_PAIE.patronal), sal = arrondi(brut * TAUX_PAIE.salarial), imp = arrondi(brut * TAUX_PAIE.impot);
  return {
    societeId, agenceId: siegeDe(d, societeId), journal: "PA", date: finDeMois(mois), reference: `PAIE-${mois}`, libelle: `Paie ${mois.split("-").reverse().join("/")}`, origine: `paie:${societeId}:${mois}`,
    lignes: [...lignes, D("6641", "Charges sociales patronales", pat), C("4311", "Cotisations sociales", pat + sal), C("4472", "Impôt retenu sur salaires", imp), C("422", "Salaires nets à payer", brut - sal - imp)],
  };
}

/* ---------- Travaux d'inventaire ---------- */

const CONTREPARTIE: Record<TypeRegul, string> = { "Charge constatée d'avance": "476", "Produit constaté d'avance": "477", "Charge à payer": "4486", "Produit à recevoir": "4487" };
export function regulariser(c: Compta, p: { societeId: string; agenceId: string; type: TypeRegul; compte: string; montant: number; libelle: string; date: string; tiersId?: string; tva?: number }, par: string): { c: Compta; erreurs: string[] } {
  const charge = p.type.startsWith("Charge");
  if (charge ? !/^[68]/.test(p.compte) : !/^[78]/.test(p.compte)) return { c, erreurs: [charge ? "Choisissez un compte de charge (classe 6 ou 8)." : "Choisissez un compte de produit (classe 7 ou 8)."] };
  const cp = p.tiersId ? (p.type === "Charge à payer" ? "4081" : p.type === "Produit à recevoir" ? "4181" : CONTREPARTIE[p.type]) : CONTREPARTIE[p.type];
  const t = estCollectif(cp) ? { tiersId: p.tiersId } : {};
  const tva = p.tiersId && estCollectif(cp) ? (p.tva ?? 0) : 0;
  const m = p.montant;
  const lignes =
    p.type === "Charge constatée d'avance" ? [D(cp, p.libelle, m), C(p.compte, p.libelle, m)]
      : p.type === "Produit constaté d'avance" ? [D(p.compte, p.libelle, m), C(cp, p.libelle, m)]
        : p.type === "Charge à payer" ? [D(p.compte, p.libelle, m), D("4455", "TVA sur factures non parvenues", tva), C(cp, p.libelle, m + tva, t)]
          : [D(cp, p.libelle, m + tva, t), C(p.compte, p.libelle, m), C("4435", "TVA sur factures à établir", tva)];
  const r = poster(c, { societeId: p.societeId, agenceId: p.agenceId, journal: "OD", date: p.date, reference: "REGUL", libelle: `${p.type} : ${p.libelle}`, lignes }, { par });
  return r.piece ? { c: { ...r.c, regularisations: [...r.c.regularisations, { id: idc("rg"), societeId: p.societeId, type: p.type, compte: p.compte, montant: m, libelle: p.libelle, date: p.date, pieceId: r.piece.id }] }, erreurs: [] } : { c, erreurs: r.erreurs };
}
/** Extourne à l'ouverture : écriture inverse au premier jour de l'exercice suivant. */
export function extourner(c: Compta, societeId: string, date: string, par: string): { c: Compta; erreurs: string[]; nombre: number } {
  let suite = c;
  let n = 0;
  for (const g of c.regularisations.filter((x) => x.societeId === societeId && !x.extourne && x.date < date)) {
    const p = suite.pieces.find((x) => x.id === g.pieceId)!;
    if (p.contrePasseePar) continue;
    const r = poster(suite, { societeId, agenceId: p.agenceId, journal: "OD", date, reference: "EXTOURNE", libelle: `Extourne : ${p.libelle}`, lignes: p.lignes.map((l) => ({ compte: l.compte, libelle: l.libelle, debit: l.credit, credit: l.debit, tiersId: l.tiersId })) }, { par });
    if (!r.piece) return { c, erreurs: r.erreurs, nombre: 0 };
    suite = { ...r.c, regularisations: r.c.regularisations.map((x) => (x.id === g.id ? { ...x, extourne: r.piece!.id } : x)) };
    n++;
  }
  return { c: suite, erreurs: [], nombre: n };
}

type DonneesInventaire = Pick<Donnees, "compta" | "commandesFournisseurs" | "facturesFournisseurs" | "livraisons" | "commandesClients" | "articles" | "agences" | "filiales" | "ordresFabrication" | "stocks" | "entrepots" | "lots" | "transferts" | "clients" | "fournisseurs" | "factures" | "receptions" | "comptages">;
export type Proposition = { cle: string; type: TypeRegul; libelle: string; compte: string; montant: number; tva: number; tiersId: string; agenceId: string };
/** Factures non parvenues et factures à établir, déduites des réceptions et des livraisons. */
export function proposerRegularisations(d: DonneesInventaire, societeId: string): Proposition[] {
  const c = d.compta;
  const agences = new Set(d.agences.filter((a) => a.filialeId === societeId).map((a) => a.id));
  const deja = new Set(c.regularisations.filter((r) => !r.extourne && !c.pieces.find((p) => p.id === r.pieceId)?.contrePasseePar).map((r) => r.libelle));
  const taux = c.taxes.find((t) => t.societeId === societeId && t.taux > 0)?.taux ?? 0;
  const r: Proposition[] = [];
  const passees = new Set(c.pieces.map((p) => p.origine));
  for (const x of d.commandesFournisseurs) {
    if (!agences.has(x.agenceId) || passees.has(`reprise-achat:${x.id}`)) continue;
    const recu = somme(x.lignes, (l) => l.recu * l.prixUnitaire);
    const facture = somme(d.facturesFournisseurs.filter((f) => f.commandeId === x.id && f.statut === "Conforme"), (f) => f.montant);
    const t = c.tiers.find((y) => y.fournisseurId === x.fournisseurId);
    if (t && recu - facture > 0 && !deja.has(`Réceptions non facturées ${x.numero}`)) r.push({ cle: `fnp:${x.id}`, type: "Charge à payer", libelle: `Réceptions non facturées ${x.numero}`, compte: "6011", montant: arrondi(recu - facture), tva: t.regime === "Exonéré" ? 0 : arrondi((recu - facture) * taux), tiersId: t.id, agenceId: x.agenceId });
  }
  for (const b of d.livraisons) {
    if (!agences.has(b.agenceId) || b.factureId) continue;
    const cde = d.commandesClients.find((x) => x.id === b.commandeId);
    const t = c.tiers.find((y) => y.clientId === b.clientId);
    const ht = somme(b.lignes, (l) => { const o = cde?.lignes.find((y) => y.id === l.ligneId); return o ? l.quantite * o.prixUnitaire * (1 - o.remise) : 0; });
    if (t && ht > 0 && !deja.has(`Livraison non facturée ${b.numero}`)) r.push({ cle: `fae:${b.id}`, type: "Produit à recevoir", libelle: `Livraison non facturée ${b.numero}`, compte: "7011", montant: arrondi(ht), tva: arrondi(ht * taux), tiersId: t.id, agenceId: b.agenceId });
  }
  return r;
}

export type CalculCreance = { poste: Poste; tiers: Tiers; retard: number; taux: number; depreciation: number };
/** Dépréciation des créances en retard, selon les tranches paramétrées ; hors groupe. */
export function calculerCreances(c: Compta, societeId: string, au = TODAY): { lignes: CalculCreance[]; cible: number; actuel: number; variation: number } {
  const regles = [...parametresDe(c, societeId).reglesCreances].sort((a, b) => b.jours - a.jours);
  const taux = c.taxes.find((t) => t.societeId === societeId && t.taux > 0)?.taux ?? 0;
  const lignes = facturesOuvertes(postesOuverts(c, societeId), "client").filter((p) => /^(4111|4114|416)/.test(p.ligne.compte)).map((poste) => {
    const retard = Math.max(0, diffDays(poste.ligne.echeance ?? poste.piece.date, au));
    const t = regles.find((r) => retard >= r.jours)?.taux ?? 0;
    // La dépréciation porte sur le hors taxe : la TVA se récupère si la créance est perdue.
    return { poste, tiers: tiersDe(c, poste.ligne.tiersId)!, retard, taux: t, depreciation: arrondi((poste.reste / (1 + taux)) * t) };
  }).filter((l) => l.depreciation > 0).sort((a, b) => b.depreciation - a.depreciation);
  const cible = somme(lignes, (l) => l.depreciation);
  const actuel = -totalPrefixes(soldes(c, societeId, { exerciceId: exerciceDe(c, societeId, au)?.id }), ["491"]);
  return { lignes, cible, actuel, variation: cible - actuel };
}
export function calculerStocks(d: DonneesInventaire, societeId: string) {
  const agences = new Set(d.agences.filter((a) => a.filialeId === societeId).map((a) => a.id));
  const ent = new Map(d.entrepots.filter((e) => agences.has(e.agenceId)).map((e) => [e.id, e.nom]));
  const lignes = d.lots.filter((l) => ent.has(l.entrepotId) && l.quantite > 0 && l.peremption && l.peremption <= addDays(TODAY, 30)).map((l) => {
    const a = d.articles.find((x) => x.id === l.articleId)!;
    const taux = l.peremption! < TODAY ? 1 : 0.5;
    return { lot: l.numero, article: a.nom, entrepot: ent.get(l.entrepotId)!, peremption: l.peremption!, valeur: arrondi(l.quantite * a.prixAchat), taux, depreciation: arrondi(l.quantite * a.prixAchat * taux) };
  });
  const cible = somme(lignes, (l) => l.depreciation);
  const actuel = -totalPrefixes(soldes(d.compta, societeId, { exerciceId: exerciceDe(d.compta, societeId, TODAY)?.id }), ["39"]);
  return { lignes, cible, actuel, variation: cible - actuel };
}
/** Ajuste une dépréciation : dotation si la cible augmente, reprise si elle baisse. */
export function ajusterDepreciation(c: Compta, societeId: string, agenceId: string, quoi: "créances" | "stocks", variation: number, date: string, par: string) {
  if (!variation) return { c, erreurs: ["La dépréciation est déjà à jour."] };
  const [bilan, dot, rep] = quoi === "créances" ? ["4912", "6594", "7594"] : ["391", "6593", "7593"];
  const m = Math.abs(variation);
  const r = poster(c, { societeId, agenceId, journal: "OD", date, reference: "INVENT", libelle: `${variation > 0 ? "Dépréciation" : "Reprise de dépréciation"} des ${quoi}`, lignes: variation > 0 ? [D(dot, `Dépréciation des ${quoi}`, m), C(bilan, `Dépréciation des ${quoi}`, m)] : [D(bilan, `Reprise sur ${quoi}`, m), C(rep, `Reprise sur ${quoi}`, m)] }, { par });
  return { c: r.c, erreurs: r.erreurs };
}
/** Travaux en cours de production : composants consommés dont le produit n'est pas terminé. */
export function encoursProduction(d: DonneesInventaire, societeId: string) {
  const agences = new Set(d.agences.filter((a) => a.filialeId === societeId).map((a) => a.id));
  const lignes = d.ordresFabrication.filter((o) => agences.has(o.agenceId) && !o.termineLe && o.statut !== "Annulé").map((o) => ({ numero: o.numero, valeur: arrondi(somme(o.consommations, (x) => x.consommee * (d.articles.find((a) => a.id === x.articleId)?.prixAchat ?? 0))) })).filter((l) => l.valeur > 0);
  const actuel = totalPrefixes(soldes(d.compta, societeId, { exerciceId: exerciceDe(d.compta, societeId, TODAY)?.id }), ["34"]);
  const cible = somme(lignes, (l) => l.valeur);
  return { lignes, cible, actuel, variation: cible - actuel };
}
export function ajusterEncours(c: Compta, societeId: string, agenceId: string, variation: number, date: string, par: string) {
  if (!variation) return { c, erreurs: ["Les en-cours sont déjà à jour."] };
  const r = poster(c, { societeId, agenceId, journal: "OD", date, reference: "INVENT", libelle: "En-cours de production", lignes: [signe("341", "Produits en cours", variation), signe("734", "Variation des en-cours", -variation)] }, { par });
  return { c: r.c, erreurs: r.erreurs };
}

/** Écarts de conversion sur les créances et dettes en devises, au taux du jour de clôture. */
export function calculerConversion(c: Compta, societeId: string, au: string) {
  return postesOuverts(c, societeId).filter((p) => p.ligne.devise && p.ligne.montantDevise && tauxDe(c, p.ligne.devise, au) > 0 && !/^4(08|18)/.test(p.ligne.compte)).map((poste) => {
    const taux = tauxDe(c, poste.ligne.devise!, au);
    const part = Math.abs(poste.reste) / (poste.ligne.debit + poste.ligne.credit);
    const cloture = arrondi(poste.ligne.montantDevise! * part * taux) * Math.sign(poste.reste);
    return { poste, tiers: tiersDe(c, poste.ligne.tiersId)!, taux, cloture, /** positif = gain latent */ ecart: cloture - poste.reste };
  });
}
export function comptabiliserConversion(c: Compta, societeId: string, agenceId: string, date: string, par: string): { c: Compta; erreurs: string[] } {
  const exo = exerciceDe(c, societeId, date);
  if (exo && piecesDe(c, societeId).some((p) => p.exerciceId === exo.id && p.reference === "CONVERSION" && !p.contrePasseePar && !p.contrePasse && p.date.slice(0, 7) === date.slice(0, 7))) return { c, erreurs: ["Les écarts de conversion de ce mois sont déjà comptabilisés."] };
  const l = calculerConversion(c, societeId, date).filter((x) => x.ecart !== 0);
  if (!l.length) return { c, erreurs: ["Aucun écart de conversion à constater."] };
  const lignes: NouvelleLigne[] = [];
  let pertes = 0;
  for (const x of l) {
    const creance = x.poste.reste > 0;
    lignes.push(signe(x.poste.ligne.compte, `Conversion ${x.poste.piece.reference}`, x.ecart, { tiersId: x.tiers.id }));
    if (x.ecart < 0) { pertes -= x.ecart; lignes.push(D(creance ? "4781" : "4782", `Perte latente ${x.poste.piece.reference}`, -x.ecart)); }
    else lignes.push(C(creance ? "4791" : "4792", `Gain latent ${x.poste.piece.reference}`, x.ecart));
  }
  if (pertes) lignes.push(D("6971", "Provision pour pertes de change", pertes), C("194", "Provision pour pertes de change", pertes));
  const r = poster(c, { societeId, agenceId, journal: "OD", date, reference: "CONVERSION", libelle: "Écarts de conversion de clôture", lignes }, { par });
  if (!r.piece) return { c, erreurs: r.erreurs };
  // L'écart est extourné à l'ouverture comme une régularisation.
  return { c: { ...r.c, regularisations: [...r.c.regularisations, { id: idc("rg"), societeId, type: "Charge à payer", compte: "478/479", montant: pertes, libelle: "Écarts de conversion", date, pieceId: r.piece.id }] }, erreurs: [] };
}

/* ---------- Contrôles et clôture ---------- */

export type Controle = { id: string; libelle: string; detail: string; etat: "ok" | "alerte" | "bloquant"; href?: string };
/** Contrôles de pré-clôture d'un exercice. Le rapprochement du registre des immobilisations est fourni par l'appelant. */
export function controlesCloture(d: DonneesInventaire, societeId: string, exo: Exercice, ecartImmo: number): Controle[] {
  const c = d.compta;
  const pieces = piecesDe(c, societeId).filter((p) => p.exerciceId === exo.id);
  const s = soldes(c, societeId, { exerciceId: exo.id });
  const au = exo.fin < TODAY ? exo.fin : TODAY;
  const brouillards = pieces.filter((p) => p.etat === "Brouillard" && p.journal !== "AN").length;
  const desequil = pieces.filter((p) => p.etat === "Validée" && somme(p.lignes, (l) => l.debit - l.credit) !== 0).length;
  const anomalies = c.anomalies.filter((a) => a.piece.societeId === societeId).length;
  const attente = ["4718", "471", "474", "585", "588"].reduce((t, n) => t + Math.abs(s.get(n)?.solde ?? 0), 0);
  const nonLettres = postesOuverts(c, societeId).filter((p) => !p.ligne.lettre && (/^4(11|12)/.test(p.ligne.compte) ? p.reste < 0 : /^40[12]/.test(p.ligne.compte) && p.reste > 0)).length;
  const r: Controle[] = [
    { id: "equilibre", libelle: "Écritures équilibrées", detail: desequil ? `${desequil} écriture(s) déséquilibrée(s)` : "Débit et crédit égaux sur toutes les écritures", etat: desequil ? "bloquant" : "ok" },
    { id: "brouillards", libelle: "Aucune écriture en brouillard", detail: brouillards ? `${brouillards} brouillard(s) à valider ou à supprimer` : "Toutes les écritures sont validées", etat: brouillards ? "bloquant" : "ok", href: "/comptabilite/ecritures?onglet=brouillards" },
    { id: "anomalies", libelle: "File d'anomalies vide", detail: anomalies ? `${anomalies} écriture(s) automatique(s) rejetée(s)` : "Aucun rejet en attente", etat: anomalies ? "bloquant" : "ok", href: "/comptabilite/ecritures?onglet=anomalies" },
    { id: "attente", libelle: "Comptes d'attente soldés", detail: attente ? `Solde de ${nombre(attente)} sur les comptes 471, 474 et 585` : "Comptes 471, 474 et 585 à zéro", etat: attente ? "bloquant" : "ok", href: "/comptabilite/etats?vue=grand-livre&compte=47" },
    { id: "lettrage", libelle: "Règlements lettrés", detail: nonLettres ? `${nonLettres} règlement(s) sans facture` : "Tous les règlements sont rattachés", etat: nonLettres ? "alerte" : "ok", href: "/comptabilite/tiers" },
  ];
  for (const t of tresoreriesDe(c, societeId).filter((x) => x.type === "Banque")) {
    const mois = pieces.filter((p) => p.date <= au && p.journal === t.journal).map((p) => p.date.slice(0, 7)).sort().at(-1);
    const der = c.releves.filter((x) => x.tresorerieId === t.id && x.valide).map((x) => x.mois).sort().at(-1);
    const attendu = mois && mois >= TODAY.slice(0, 7) ? moisSuivant(TODAY.slice(0, 7), -1) : mois;
    const ok = !attendu || (der ?? "") >= attendu;
    r.push({ id: `rappro-${t.id}`, libelle: `Rapprochement ${t.nom}`, detail: ok ? `Rapproché jusqu'à ${der?.split("-").reverse().join("/") ?? "—"}` : `Dernier rapprochement validé : ${der?.split("-").reverse().join("/") ?? "aucun"}`, etat: ok ? "ok" : "alerte", href: "/comptabilite/tresorerie?onglet=rapprochement" });
  }
  const phys = valeurStockPhysique(d, societeId);
  const ecartStock = arrondi(totalPrefixes(s, ["31"]) - phys.marchandises + totalPrefixes(s, ["36"]) - phys.finis);
  r.push({ id: "stock", libelle: "Stock comptable et stock physique", detail: ecartStock ? `Écart de ${nombre(ecartStock)} entre les comptes 31 et 36 et le stock valorisé` : "Comptes 31 et 36 égaux au stock valorisé", etat: ecartStock ? "alerte" : "ok" });
  r.push({ id: "immo", libelle: "Registre des immobilisations", detail: ecartImmo ? `Écart de ${nombre(ecartImmo)} avec les comptes de la classe 2` : "Registre égal aux comptes de la classe 2", etat: ecartImmo ? "bloquant" : "ok", href: "/immobilisations/etats?vue=controle" });
  const caisse = [...s.values()].filter((x) => x.compte.startsWith("57") && x.solde < 0);
  r.push({ id: "caisse", libelle: "Caisses non négatives", detail: caisse.length ? `Caisse ${caisse[0].compte} négative` : "Aucun solde de caisse négatif", etat: caisse.length ? "bloquant" : "ok" });
  const tva = c.declarations.filter((x) => x.societeId === societeId).map((x) => x.mois).sort().at(-1) ?? "";
  const tvaAttendue = moisSuivant(au.slice(0, 7), exo.fin < TODAY ? 0 : -1);
  r.push({ id: "tva", libelle: "TVA déclarée", detail: tva >= tvaAttendue ? `Déclarée jusqu'à ${tva.split("-").reverse().join("/")}` : `Dernière déclaration : ${tva.split("-").reverse().join("/") || "aucune"}`, etat: tva >= tvaAttendue ? "ok" : "alerte", href: "/comptabilite/tva" });
  return r;
}

export function changerPeriode(c: Compta, exerciceId: string, mois: string, statut: "Ouvert" | "Clôturé provisoirement", motif: string, par: string): { c: Compta; erreur?: string } {
  const e = c.exercices.find((x) => x.id === exerciceId)!;
  if (e.statut === "Clôturé définitivement") return { c, erreur: "L'exercice est clôturé définitivement." };
  if (statut === "Ouvert" && !motif.trim()) return { c, erreur: "Le motif de réouverture est obligatoire." };
  if (statut !== "Ouvert" && c.pieces.some((p) => p.exerciceId === exerciceId && p.etat === "Brouillard" && p.date.startsWith(mois))) return { c, erreur: "Des brouillards restent à valider sur ce mois." };
  return { c: auditer({ ...c, exercices: c.exercices.map((x) => (x.id === exerciceId ? { ...x, periodes: x.periodes.map((p) => (p.mois === mois ? { ...p, statut } : p)) } : x)) }, par, statut === "Ouvert" ? "Période rouverte" : "Période clôturée", `${e.societeId.toUpperCase()} ${mois}`, "", motif || undefined) };
}

/** Écriture des à-nouveaux : soldes de bilan, détaillés par facture ouverte pour les tiers. */
function piecesANouveaux(c: Compta, societeId: string, agenceId: string, exo: Exercice, suivant: Exercice): NouvellePiece {
  const s = soldes(c, societeId, { exerciceId: exo.id, cloture: true });
  const lignes: NouvelleLigne[] = [];
  let resultat = 0;
  for (const x of [...s.values()].sort((a, b) => a.compte.localeCompare(b.compte))) {
    if (/^[678]/.test(x.compte)) { resultat += x.solde; continue; }
    if (estCollectif(x.compte) || !x.solde) continue;
    lignes.push(signe(x.compte, "À-nouveau", x.solde));
  }
  for (const p of postesOuverts({ ...c, exercices: c.exercices.filter((e) => e.id === exo.id).map((e) => ({ ...e, statut: "Ouvert" as const })) }, societeId).filter((x) => x.piece.exerciceId === exo.id)) {
    lignes.push(signe(p.ligne.compte, p.piece.reference || p.ligne.libelle, p.reste, { tiersId: p.ligne.tiersId, echeance: p.ligne.echeance ?? p.piece.date, devise: p.ligne.devise, montantDevise: p.ligne.montantDevise ? (p.ligne.montantDevise * Math.abs(p.reste)) / (p.ligne.debit + p.ligne.credit) : undefined }));
  }
  if (resultat) lignes.push(signe(resultat < 0 ? "131" : "139", "Résultat de l'exercice", resultat));
  return { societeId, agenceId, journal: "AN", date: suivant.debut, reference: `AN-${suivant.debut.slice(0, 4)}`, libelle: `À-nouveaux ${suivant.debut.slice(0, 4)}`, origine: `an:${suivant.id}`, lignes };
}
/** Ouvre l'exercice suivant avant la clôture : à-nouveaux provisoires, recalculés à la clôture définitive. */
export function ouvrirExercice(c: Compta, exerciceId: string, agenceId: string, par: string): { c: Compta; erreurs: string[] } {
  const exo = c.exercices.find((e) => e.id === exerciceId)!;
  const debut = addDays(exo.fin, 1);
  if (exerciceDe(c, exo.societeId, debut)) return { c, erreurs: ["L'exercice suivant existe déjà."] };
  const suivant = creerExercice(exo.societeId, debut, `${Number(debut.slice(0, 4)) + (debut.slice(5) === "01-01" ? 0 : 1)}${debut.slice(5) === "01-01" ? "-12-31" : addDays(debut, -1).slice(4)}`);
  const avec = { ...c, exercices: [...c.exercices, suivant] };
  const r = enregistrerBrouillard(avec, piecesANouveaux(c, exo.societeId, agenceId, exo, suivant), par);
  return { c: auditer(r.c, par, "Exercice ouvert", suivant.id, "À-nouveaux provisoires"), erreurs: r.erreurs };
}
export function cloturerExercice(d: DonneesInventaire, exerciceId: string, agenceId: string, controles: Controle[], par: string): { c: Compta; erreurs: string[] } {
  const c = d.compta;
  const exo = c.exercices.find((e) => e.id === exerciceId)!;
  const bloquants = controles.filter((x) => x.etat === "bloquant");
  if (exo.statut === "Clôturé définitivement") return { c, erreurs: ["Cet exercice est déjà clôturé."] };
  if (bloquants.length) return { c, erreurs: bloquants.map((x) => `${x.libelle} : ${x.detail}`) };
  if (c.exercices.some((e) => e.societeId === exo.societeId && e.fin < exo.debut && e.statut !== "Clôturé définitivement")) return { c, erreurs: ["Clôturez d'abord l'exercice précédent."] };
  let suite = c;
  const debut = addDays(exo.fin, 1);
  if (!exerciceDe(suite, exo.societeId, debut)) {
    const r = ouvrirExercice(suite, exerciceId, agenceId, par);
    if (r.erreurs.length) return { c, erreurs: r.erreurs };
    suite = r.c;
  }
  const suivant = exerciceDe(suite, exo.societeId, debut)!;
  // Détermination du résultat : les comptes de gestion sont soldés par le compte 13.
  const s = soldes(suite, exo.societeId, { exerciceId: exo.id });
  const gestion = [...s.values()].filter((x) => /^[678]/.test(x.compte) && x.solde !== 0);
  const net = somme(gestion, (x) => x.solde);
  // La pièce de clôture se passe au dernier jour, même si les périodes mensuelles sont closes provisoirement.
  const ouvert = { ...suite, exercices: suite.exercices.map((e) => (e.id === exo.id ? { ...e, statut: "Ouvert" as const, periodes: e.periodes.map((p) => ({ ...p, statut: "Ouvert" as const })) } : e)) };
  const r1 = posterLot(ouvert, gestion.length ? [{ societeId: exo.societeId, agenceId, journal: "CL", date: exo.fin, reference: `CLO-${exo.debut.slice(0, 4)}`, libelle: "Détermination du résultat net", cloture: true, lignes: [...gestion.map((x) => signe(x.compte, "Solde de clôture", -x.solde)), signe(net < 0 ? "131" : "139", "Résultat net de l'exercice", net)] }] : [], { par });
  // Les à-nouveaux provisoires sont remplacés par les définitifs.
  const an = piecesANouveaux(r1.c, exo.societeId, agenceId, exo, suivant);
  const r2 = posterLot({ ...r1.c, pieces: r1.c.pieces.filter((p) => p.origine !== `an:${suivant.id}`) }, [an], { par });
  if (r2.c.anomalies.length > c.anomalies.length) return { c, erreurs: r2.c.anomalies.slice(c.anomalies.length).flatMap((a) => a.motifs) };
  const texte = JSON.stringify([...soldes(r2.c, exo.societeId, { exerciceId: exo.id })].map(([k, v]) => [k, v.solde]));
  const fin: Compta = { ...r2.c, exercices: r2.c.exercices.map((e) => (e.id === exo.id ? { ...e, statut: "Clôturé définitivement", periodes: e.periodes.map((p) => ({ ...p, statut: "Clôturé définitivement" as const })), archive: { date: TODAY, par, resultat: -net, empreinte: empreinteTexte(texte) } } : e)) };
  return { c: auditer(fin, par, "Exercice clôturé définitivement", exo.id, `Résultat ${nombre(-net)}`), erreurs: [] };
}

/* ---------- Tiers ---------- */

export function doublonTiers(c: Compta, t: { id?: string; nom: string; idFiscal: string; compte: string }) {
  const n = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  return c.tiers.find((x) => x.id !== t.id && (n(x.nom) === n(t.nom) || (t.idFiscal && n(x.idFiscal) === n(t.idFiscal)) || (t.compte && n(x.coordonnees.compte) === n(t.compte))));
}
export function modifierTiers(c: Compta, id: string, maj: Partial<Tiers>, par: string): Compta {
  const t = tiersDe(c, id)!;
  const LIBELLES: Partial<Record<keyof Tiers, string>> = { nom: "Raison sociale", idFiscal: "Identifiant fiscal", rccm: "RCCM", adresse: "Adresse", contact: "Contact", telephone: "Téléphone", email: "E-mail", devise: "Devise", regime: "Régime fiscal", retenue: "Taux de retenue", mode: "Mode de règlement", tranches: "Conditions de règlement", plafond: "Plafond d'encours", roles: "Rôles" };
  const change = (Object.keys(maj) as (keyof Tiers)[]).filter((k) => LIBELLES[k] && JSON.stringify(maj[k]) !== JSON.stringify(t[k]));
  if (!change.length) return c;
  const montrer = (v: unknown) => (typeof v === "object" ? JSON.stringify(v) : String(v ?? ""));
  const h = change.map((k) => ({ date: TODAY, par, texte: k === "tranches" || k === "roles" ? `${LIBELLES[k]} modifiés` : `${LIBELLES[k]} : ${montrer(t[k]) || "vide"} → ${montrer(maj[k])}` }));
  return auditer({ ...c, tiers: c.tiers.map((x) => (x.id === id ? { ...x, ...maj, historique: [...h, ...x.historique] } : x)) }, par, "Tiers modifié", t.code, h.map((x) => x.texte).join(" ; "));
}
/** Les coordonnées bancaires ne changent qu'après validation par une deuxième personne. */
export function demanderCoordonnees(c: Compta, id: string, banque: string, numero: string, par: string): Compta {
  const t = tiersDe(c, id)!;
  return auditer({ ...c, tiers: c.tiers.map((x) => (x.id === id ? { ...x, demande: { banque, compte: numero, par, date: TODAY } } : x)) }, par, "Coordonnées bancaires à valider", t.code, `${banque} ${numero}`);
}
export function deciderCoordonnees(c: Compta, id: string, accepte: boolean, par: string): { c: Compta; erreur?: string } {
  const t = tiersDe(c, id)!;
  if (!t.demande) return { c };
  if (t.demande.par === par) return { c, erreur: "Double validation : une autre personne doit confirmer ces coordonnées bancaires." };
  const texte = accepte ? `Coordonnées bancaires : ${t.coordonnees.compte || "vide"} → ${t.demande.compte} (demande de ${t.demande.par})` : `Nouvelles coordonnées bancaires refusées (demande de ${t.demande.par})`;
  return { c: auditer({ ...c, tiers: c.tiers.map((x) => (x.id === id ? { ...x, coordonnees: accepte ? { banque: t.demande!.banque, compte: t.demande!.compte } : x.coordonnees, demande: undefined, historique: [{ date: TODAY, par, texte }, ...x.historique] } : x)) }, par, accepte ? "Coordonnées bancaires validées" : "Coordonnées bancaires refusées", t.code, texte) };
}

/** Encours d'un client et dépassement éventuel de son plafond. */
export function encoursClient(c: Compta, clientId: string) {
  const t = c.tiers.find((x) => x.clientId === clientId);
  if (!t?.societeId) return null;
  const encours = somme(postesOuverts(c, t.societeId, t.id).filter((p) => /^41[126]/.test(p.ligne.compte)), (p) => p.reste);
  return { tiers: t, encours, plafond: t.plafond, depasse: t.plafond > 0 && encours > t.plafond, blocage: parametresDe(c, t.societeId).blocagePlafond };
}

/* ---------- Engagements hors bilan ---------- */

const COMPTES_ENGAGEMENT: Record<string, [string, string]> = { "Reçu:Financement": ["901", "911"], "Reçu:Garantie": ["902", "912"], "Reçu:autre": ["904", "914"], "Donné:Financement": ["905", "915"], "Donné:Garantie": ["906", "916"], "Donné:autre": ["908", "918"] };
export function enregistrerEngagement(c: Compta, e: Omit<Engagement, "id" | "leve">, agenceId: string, par: string, existant?: string): { c: Compta; erreurs: string[] } {
  const nature = e.nature === "Financement" ? "Financement" : e.nature === "Crédit-bail" ? "autre" : "Garantie";
  const [a, b] = COMPTES_ENGAGEMENT[`${e.sens}:${nature}`];
  const leve = !!existant;
  const debitA = (e.sens === "Reçu") !== leve;
  const r = poster(c, { societeId: e.societeId, agenceId, journal: "OD", date: leve ? TODAY : e.date, reference: "HORS-BILAN", libelle: `${leve ? "Levée d'engagement" : `Engagement ${e.sens.toLowerCase()}`} : ${e.objet}`, lignes: debitA ? [D(a, e.tiers, e.montant), C(b, e.tiers, e.montant)] : [D(b, e.tiers, e.montant), C(a, e.tiers, e.montant)] }, { par });
  if (!r.piece) return { c, erreurs: r.erreurs };
  return { c: { ...r.c, engagements: existant ? r.c.engagements.map((x) => (x.id === existant ? { ...x, leve: TODAY } : x)) : [...r.c.engagements, { ...e, id: idc("eg") }] }, erreurs: [] };
}

/* ---------- Reprise des données ---------- */

export type TypeReprise = "Balance d'ouverture" | "Soldes des tiers" | "Écritures" | "Plan comptable";
export const FORMATS_REPRISE: Record<TypeReprise, { colonnes: string[]; exemple: string; aide: string }> = {
  "Balance d'ouverture": { colonnes: ["compte", "intitule", "debit", "credit"], exemple: "compte;intitule;debit;credit\n521000;Banque;12500000;0\n101300;Capital;0;12500000", aide: "Une ligne par compte. Les comptes de l'ancien plan passent par la table de correspondance." },
  "Soldes des tiers": { colonnes: ["code", "compte", "reference", "echeance", "debit", "credit"], exemple: "code;compte;reference;echeance;debit;credit\nC0001;4111;FA-2025-114;2026-01-30;1800000;0", aide: "Une ligne par facture ouverte. Le total est comparé aux comptes collectifs." },
  "Écritures": { colonnes: ["journal", "date", "reference", "compte", "tiers", "libelle", "debit", "credit"], exemple: "journal;date;reference;compte;tiers;libelle;debit;credit\nOD;2026-11-10;OD-1;6384;;Mission Kribi;85000;0\nOD;2026-11-10;OD-1;5711;;Mission Kribi;0;85000", aide: "Les lignes de même journal, date et référence forment une écriture." },
  "Plan comptable": { colonnes: ["ancien", "compte", "intitule"], exemple: "ancien;compte;intitule\n411100;4111;Clients\n606100;60521;Électricité des ateliers", aide: "Ancien compte → compte SYSCOHADA. Les subdivisions absentes sont créées." },
};
export type LigneReprise = { n: number; valeurs: Record<string, string>; erreurs: string[]; compte?: string; debit: number; credit: number; tiersId?: string };
export function lireReprise(c: Compta, type: TypeReprise, texte: string): { lignes: LigneReprise[]; debit: number; credit: number; erreur?: string } {
  const brut = texte.replace(/^\ufeff/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!brut.length) return { lignes: [], debit: 0, credit: 0, erreur: "Le fichier est vide." };
  const sep = brut[0].includes(";") ? ";" : brut[0].includes("\t") ? "\t" : ",";
  const decoupe = (l: string) => l.split(sep).map((x) => x.trim().replace(/^"|"$/g, ""));
  const tete = decoupe(brut[0]).map((x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const manque = FORMATS_REPRISE[type].colonnes.filter((x) => !tete.includes(x));
  if (manque.length) return { lignes: [], debit: 0, credit: 0, erreur: `Colonnes absentes : ${manque.join(", ")}.` };
  const n = (v = "") => Number(v.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")) || 0;
  const lignes = brut.slice(1).map((l, i) => {
    const x = decoupe(l);
    const valeurs = Object.fromEntries(tete.map((t, k) => [t, x[k] ?? ""]));
    const erreurs: string[] = [];
    let numero = valeurs.compte;
    if (type !== "Plan comptable") {
      numero = c.correspondances[numero] ?? numero;
      // Un numéro de l'ancien plan complété par des zéros retombe sur le compte officiel.
      if (!compte(c, numero)) for (let k = numero; k.length >= 3; k = k.slice(0, -1)) if (compte(c, k)) { if (/^0*$/.test(numero.slice(k.length))) numero = k; break; }
      if (!compte(c, numero)) erreurs.push(`Compte ${valeurs.compte} sans correspondance`);
      if ((n(valeurs.debit) > 0) === (n(valeurs.credit) > 0)) erreurs.push("Un seul montant, au débit ou au crédit");
    } else if (!/^\d{3,8}$/.test(numero)) erreurs.push("Numéro de compte invalide");
    const code = valeurs.code ?? valeurs.tiers;
    const tiers = code ? c.tiers.find((t) => t.code === code.toUpperCase()) : undefined;
    if (code && !tiers) erreurs.push(`Tiers ${code} inconnu`);
    if (type === "Écritures" && !/^\d{4}-\d{2}-\d{2}$/.test(valeurs.date)) erreurs.push("Date attendue au format AAAA-MM-JJ");
    if (type === "Écritures" && !c.journaux.some((j) => j.code === valeurs.journal)) erreurs.push(`Journal ${valeurs.journal} inconnu`);
    if (type === "Soldes des tiers" && !tiers && !code) erreurs.push("Code tiers obligatoire");
    return { n: i + 2, valeurs, erreurs, compte: numero, debit: n(valeurs.debit), credit: n(valeurs.credit), tiersId: tiers?.id };
  });
  return { lignes, debit: somme(lignes, (l) => l.debit), credit: somme(lignes, (l) => l.credit) };
}
export function integrerReprise(c: Compta, type: TypeReprise, societeId: string, agenceId: string, lignes: LigneReprise[], date: string, par: string): { c: Compta; erreurs: string[] } {
  const ok = lignes.filter((l) => !l.erreurs.length);
  if (!ok.length || ok.length !== lignes.length) return { c, erreurs: ["Corrigez les lignes en erreur : une reprise est intégrée en entier ou pas du tout."] };
  const debit = somme(ok, (l) => l.debit), credit = somme(ok, (l) => l.credit);
  const rapport = { id: idc("rp"), societeId, type, date: TODAY, par, lignes: ok.length, debit, credit, ecart: debit - credit };
  if (type === "Plan comptable") {
    let suite = c;
    for (const l of ok) {
      if (!compte(suite, l.compte!)) suite = { ...suite, plan: [...suite.plan, { numero: l.compte!, intitule: l.valeurs.intitule, nature: "Bilan" as const, sens: "D" as const, officiel: false, actif: true }].sort((a, b) => a.numero.localeCompare(b.numero)) };
      suite = { ...suite, correspondances: { ...suite.correspondances, [l.valeurs.ancien]: l.compte! } };
    }
    return { c: auditer({ ...suite, reprises: [rapport, ...suite.reprises] }, par, "Reprise du plan comptable", societeId, `${ok.length} correspondances`), erreurs: [] };
  }
  if (type === "Écritures") {
    const groupes = new Map<string, LigneReprise[]>();
    for (const l of ok) { const k = `${l.valeurs.journal}|${l.valeurs.date}|${l.valeurs.reference}`; groupes.set(k, [...(groupes.get(k) ?? []), l]); }
    let suite = c;
    for (const [k, g] of groupes) {
      const [journal, dt, reference] = k.split("|");
      const r = enregistrerBrouillard(suite, { societeId, agenceId, journal, date: dt, reference, libelle: g[0].valeurs.libelle || "Écriture importée", lignes: g.map((l) => ({ compte: l.compte!, libelle: l.valeurs.libelle, debit: l.debit, credit: l.credit, tiersId: l.tiersId })) }, par);
      if (!r.piece) return { c, erreurs: r.erreurs.map((e) => `${reference} : ${e}`) };
      if (somme(g, (l) => l.debit - l.credit) !== 0) return { c, erreurs: [`${reference} : écriture déséquilibrée.`] };
      suite = r.c;
    }
    return { c: auditer({ ...suite, reprises: [rapport, ...suite.reprises] }, par, "Écritures importées", societeId, `${groupes.size} écritures en brouillard`), erreurs: [] };
  }
  if (type === "Balance d'ouverture" && debit !== credit) return { c, erreurs: [`Balance déséquilibrée : débit ${nombre(debit)}, crédit ${nombre(credit)}.`] };
  if (type === "Soldes des tiers") {
    // Contrôle de cohérence avec les comptes collectifs : le détail remplace le solde global, sans changer la balance.
    const exo = exerciceDe(c, societeId, date);
    const s = soldes(c, societeId, { exerciceId: exo?.id, brouillards: true });
    const comptes = [...new Set(ok.map((l) => l.compte!))];
    const ecarts = comptes.map((n) => ({ n, e: somme(ok.filter((l) => l.compte === n), (l) => l.debit - l.credit) - ((s.get(n)?.ouverture ?? 0) - somme([...(s.get(n)?.tiers ?? new Map<string, number>()).values()], (v) => v)) })).filter((x) => Math.abs(x.e) > 0);
    const lignesP = [...ok.map((l) => ({ compte: l.compte!, libelle: l.valeurs.reference, debit: l.debit, credit: l.credit, tiersId: l.tiersId, echeance: l.valeurs.echeance || undefined })), ...comptes.map((n) => signe(n, "Solde collectif détaillé", -somme(ok.filter((l) => l.compte === n), (l) => l.debit - l.credit)))];
    const r = enregistrerBrouillard(c, { societeId, agenceId, journal: "AN", date, reference: "REPRISE-TIERS", libelle: "Détail des soldes de tiers repris", lignes: lignesP }, par);
    if (!r.piece) return { c, erreurs: r.erreurs };
    return { c: { ...r.c, reprises: [{ ...rapport, ecart: somme(ecarts, (x) => x.e), pieceId: r.piece.id }, ...r.c.reprises] }, erreurs: [] };
  }
  const r = enregistrerBrouillard(c, { societeId, agenceId, journal: "AN", date, reference: "REPRISE", libelle: "Balance d'ouverture reprise", lignes: ok.map((l) => ({ compte: l.compte!, libelle: l.valeurs.intitule || "Reprise", debit: l.debit, credit: l.credit })) }, par);
  return r.piece ? { c: { ...r.c, reprises: [{ ...rapport, pieceId: r.piece.id }, ...r.c.reprises] }, erreurs: [] } : { c, erreurs: r.erreurs };
}

/** Génère les écritures récurrentes échues, en brouillard. */
export function genererRecurrentes(c: Compta, societeId: string, agenceId: string, mois: string, par: string): { c: Compta; nombre: number; erreurs: string[] } {
  let suite = c;
  let n = 0;
  for (const m of c.modeles.filter((x) => x.societeId === societeId && x.recurrence === "Mensuelle" && (x.dernier ?? "") < mois)) {
    const r = enregistrerBrouillard(suite, { societeId, agenceId, journal: m.journal, date: finDeMois(mois), reference: `${m.nom.slice(0, 6).toUpperCase()}-${mois}`, libelle: `${m.libelle} ${mois.split("-").reverse().join("/")}`, lignes: m.lignes }, par);
    if (!r.piece) return { c, nombre: 0, erreurs: r.erreurs };
    suite = { ...r.c, modeles: r.c.modeles.map((x) => (x.id === m.id ? { ...x, dernier: mois } : x)) };
    n++;
  }
  return { c: suite, nombre: n, erreurs: [] };
}
/** Reprend une écriture rejetée : même date, ou première date ouverte. */
export function traiterAnomalie(c: Compta, id: string, date: string, par: string): { c: Compta; erreurs: string[] } {
  const a = c.anomalies.find((x) => x.id === id)!;
  const r = poster({ ...c, anomalies: c.anomalies.filter((x) => x.id !== id) }, { ...a.piece, date }, { par, sansCaisse: true });
  return r.piece ? { c: r.c, erreurs: [] } : { c, erreurs: r.erreurs };
}
export { compteSchema, statutPeriode };
