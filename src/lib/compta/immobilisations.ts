/** Opérations sur les immobilisations : chaque mouvement met à jour la fiche et passe son écriture. */
import { TODAY, addDays, date as dateFr, nombre } from "../format";
import type { Donnees } from "../mock";
import { cumulComptabilise, cumulTheorique, debutMois, dotationFiscale, dotationsAPasser, dureeRestante, feuilles, nouveauSegment, totalementAmorti, valeursBien } from "./amortissement";
import { arrondi, auditer, contrePasser, finDeMois, idc, moisSuivant, parametresDe, poster, somme, soldes, statutPeriode, tiersDe, tresoreriesDe } from "./moteur";
import type { Avance, Bien, Campagne, Compta, ContratLocation, DemandeImmo, EtatInventaire, FamilleImmo, Immo, ModeAcquisition, MotifSortie, MouvementImmo, NouvelleLigne, NouvellePiece } from "./types";

export type EtatFinance = Pick<Donnees, "agences" | "filiales"> & { compta: Compta; immo: Immo };
export type Retour<T> = { d: T; erreurs: string[]; id?: string };
const echec = <T,>(d: T, ...erreurs: string[]): Retour<T> => ({ d, erreurs });

const D = (compte: string, libelle: string, montant: number, autre: Partial<NouvelleLigne> = {}): NouvelleLigne => ({ compte, libelle, debit: arrondi(montant), credit: 0, ...autre });
const C = (compte: string, libelle: string, montant: number, autre: Partial<NouvelleLigne> = {}): NouvelleLigne => ({ compte, libelle, debit: 0, credit: arrondi(montant), ...autre });

export const familleDe = (i: Immo, b: Pick<Bien, "familleId">) => i.familles.find((f) => f.id === b.familleId)!;
export const bienDe = (i: Immo, id: string) => i.biens.find((b) => b.id === id)!;
const majBien = (i: Immo, id: string, f: (b: Bien) => Bien): Immo => ({ ...i, biens: i.biens.map((b) => (b.id === id ? f(b) : b)) });
const mouvement = (m: Omit<MouvementImmo, "id">): MouvementImmo => ({ id: idc("mi"), ...m });
const photo = (b: Bien): Partial<Bien> => ({ valeur: b.valeur, residuelle: b.residuelle, segments: b.segments, depreciation: b.depreciation, reevaluation: b.reevaluation, statut: b.statut, dotations: b.dotations, familleId: b.familleId, service: b.service, subvention: b.subvention, affectation: b.affectation, agenceId: b.agenceId });

export function numeroImmo(i: Immo, prefixe: string, liste: { numero: string }[] = i.biens) {
  const n = liste.filter((b) => b.numero.startsWith(prefixe)).reduce((m, b) => Math.max(m, Number(b.numero.slice(prefixe.length)) || 0), 0) + 1;
  return `${prefixe}${String(n).padStart(4, "0")}`;
}
const codePays = (d: EtatFinance, societeId: string) => d.filiales.find((f) => f.id === societeId)?.codePays ?? "CM";
const prefixeBien = (d: EtatFinance, societeId: string) => `IMMO-${codePays(d, societeId)}-`;

function passer(c: Compta, p: Omit<NouvellePiece, "journal"> & { journal?: string }, par: string) {
  return poster(c, { journal: "IM", ...p }, { par });
}

/* ---------- Acquisition et mise en service ---------- */

export type SaisieBien = {
  designation: string; familleId: string; societeId: string; agenceId: string; serie: string; tiersId?: string; facture: string; mode: ModeAcquisition;
  acquisition: string; service: string | null; detail: Bien["detail"]; tva: number; residuelle: number; duree: number; methode: Bien["segments"][number]["methode"];
  affectation: Bien["affectation"]; quantite: number; unites?: { libelle: string; total: number }; avanceId?: string; jointes: Bien["jointes"];
  /** écriture déjà passée ailleurs (achat reclassé) : lignes de contrepartie à utiliser */ contrepartie?: NouvelleLigne[];
  parentId?: string; reference?: string;
};
/** Doublons probables : même numéro de série, ou même facture, désignation et montant. */
export function doublonsBien(i: Immo, s: { serie: string; facture: string; designation: string; valeur: number }) {
  const n = (x: string) => x.trim().toLowerCase();
  return i.biens.filter((b) => b.statut !== "Annulé" && ((s.serie && n(b.serie) === n(s.serie)) || (s.facture && n(b.facture) === n(s.facture) && n(b.designation) === n(s.designation) && b.valeur === s.valeur)));
}
export const valeurOrigine = (x: Bien["detail"]) => x.prix + x.droits + x.transport + x.installation;

export function creerBiens<T extends EtatFinance>(d: T, s: SaisieBien, par: string): Retour<T> {
  const famille = d.immo.familles.find((f) => f.id === s.familleId)!;
  const total = valeurOrigine(s.detail);
  if (total <= 0) return echec(d, "La valeur d'origine doit être supérieure à 0.");
  if (s.service && s.service < s.acquisition) return echec(d, "La mise en service ne peut pas précéder l'acquisition.");
  const q = Math.max(1, s.quantite);
  const enCours = !s.service;
  const compteActif = enCours ? famille.compteEnCours : famille.compteImmo;
  const tiers = tiersDe(d.compta, s.tiersId);
  const avance = s.avanceId ? d.immo.avances.find((a) => a.id === s.avanceId) : undefined;
  const incorporelle = famille.categorie === "Incorporelle";
  const tva = s.mode === "Achat" ? s.tva : 0;
  let contrepartie: NouvelleLigne[];
  if (s.contrepartie) contrepartie = s.contrepartie;
  else if (s.mode === "Achat") {
    if (!tiers) return echec(d, "Choisissez le fournisseur du bien.");
    const acompte = Math.min(avance?.montant ?? 0, total + tva);
    contrepartie = [
      ...(acompte ? [C(incorporelle ? "251" : "252", `Acompte imputé, ${tiers.nom}`, acompte)] : []),
      C(incorporelle ? "4811" : "4812", tiers.nom, total + tva - acompte, { tiersId: tiers.id, echeance: addDays(s.acquisition, tiers.tranches[0]?.jours ?? 30) }),
    ];
  } else if (s.mode === "Production par l'entreprise") contrepartie = [C(incorporelle ? "721" : "722", "Production immobilisée", total)];
  else if (s.mode === "Apport") contrepartie = [C("461", "Apport en nature", total)];
  else if (s.mode === "Don") contrepartie = [C("845", "Don reçu", total)];
  else if (s.mode === "Location-acquisition") contrepartie = [C("173", "Dette de location-acquisition", total)];
  else {
    if (!tiers) return echec(d, "Choisissez la contrepartie de l'échange.");
    contrepartie = [C("4852", `Échange, ${tiers.nom}`, total, { tiersId: tiers.id })];
  }
  const r = passer(d.compta, {
    societeId: s.societeId, agenceId: s.agenceId, date: s.acquisition, reference: s.reference ?? s.facture, libelle: `Acquisition ${s.designation}${q > 1 ? ` (${q})` : ""}`,
    lignes: [D(compteActif, s.designation, total), ...(tva ? [D("4451", "TVA récupérable sur immobilisations", tva)] : []), ...contrepartie],
  }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  let immo = d.immo;
  const param = parametresDe(d.compta, s.societeId);
  // Une facture de plusieurs biens identiques donne une fiche par bien ; les frais sont répartis et l'arrondi va sur la dernière.
  const part = (n: number, k: number) => (k === q - 1 ? n - Math.floor(n / q) * (q - 1) : Math.floor(n / q));
  let premier = "";
  for (let k = 0; k < q; k++) {
    const detail = { prix: part(s.detail.prix, k), droits: part(s.detail.droits, k), transport: part(s.detail.transport, k), installation: part(s.detail.installation, k) };
    const valeur = valeurOrigine(detail);
    const residuelle = part(s.residuelle, k);
    const numero = numeroImmo(immo, prefixeBien(d, s.societeId));
    const base = { convention: famille.convention };
    const b: Bien = {
      id: idc("im"), numero, societeId: s.societeId, agenceId: s.agenceId, designation: q > 1 ? `${s.designation} n° ${k + 1}` : s.designation, familleId: s.familleId, parentId: s.parentId,
      serie: q > 1 && s.serie ? `${s.serie}-${k + 1}` : s.serie, code: numero, fournisseurId: s.tiersId, facture: s.facture, mode: s.mode, acquisition: s.acquisition, service: s.service, valeur, detail, residuelle,
      convention: famille.convention, segments: s.service ? [nouveauSegment(base, param, s.service, valeur - residuelle, s.duree, s.methode)] : [{ debut: s.acquisition, base: valeur - residuelle, duree: s.duree, methode: s.methode, taux: 0 }],
      unites: s.unites && s.methode === "Unités d'œuvre" ? { ...s.unites, releves: {} } : undefined, affectation: s.affectation, statut: enCours ? "En cours" : "En service",
      ouverture: 0, dotations: {}, derogatoires: {}, depreciation: 0, reevaluation: 0, jointes: s.jointes,
      mouvements: [mouvement({ date: s.acquisition, type: "Acquisition", montant: valeur, detail: `${s.mode}${s.facture ? ` · ${s.facture}` : ""}${enCours ? " · en cours" : ""}`, par, pieceId: r.piece.id })],
    };
    premier ||= b.id;
    immo = { ...immo, biens: [...immo.biens, b] };
  }
  if (avance) immo = { ...immo, avances: immo.avances.map((a) => (a.id === avance.id ? { ...a, imputee: premier } : a)) };
  return { d: { ...d, immo, compta: auditer(r.c, par, "Immobilisation créée", bienDe(immo, premier).numero, `${s.designation}, ${nombre(total)}`) }, erreurs: [], id: premier };
}

/** Bien sous le seuil de capitalisation : enregistré directement en charge, sans fiche. */
export function enregistrerEnCharge<T extends EtatFinance>(d: T, s: SaisieBien, par: string): Retour<T> {
  const tiers = tiersDe(d.compta, s.tiersId);
  if (!tiers) return echec(d, "Choisissez le fournisseur.");
  const total = valeurOrigine(s.detail);
  const r = poster(d.compta, {
    societeId: s.societeId, agenceId: s.agenceId, journal: "AC", date: s.acquisition, reference: s.facture, libelle: `Petit matériel : ${s.designation}`,
    lignes: [D("6056", s.designation, total, { an: { centre: s.affectation.centre } }), ...(s.tva ? [D("4452", "TVA récupérable", s.tva)] : []), C(tiers.compteFournisseur, tiers.nom, total + s.tva, { tiersId: tiers.id, echeance: addDays(s.acquisition, 30) })],
  }, { par });
  return r.piece ? { d: { ...d, compta: r.c }, erreurs: [], id: r.piece.id } : echec(d, ...r.erreurs);
}

export function mettreEnService<T extends EtatFinance>(d: T, id: string, date: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  if (b.statut !== "En cours") return echec(d, "Ce bien est déjà en service.");
  if (date < b.acquisition) return echec(d, "La mise en service ne peut pas précéder l'acquisition.");
  const f = familleDe(d.immo, b);
  const r = passer(d.compta, { societeId: b.societeId, agenceId: b.agenceId, date, reference: b.numero, libelle: `Mise en service ${b.designation}`, lignes: [D(f.compteImmo, b.designation, b.valeur), C(f.compteEnCours, "Transfert d'immobilisation en cours", b.valeur)] }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  const s = b.segments[0];
  const immo = majBien(d.immo, id, (x) => ({
    ...x, service: date, statut: "En service", segments: [nouveauSegment(x, parametresDe(d.compta, b.societeId), date, x.valeur - x.residuelle, s?.duree ?? f.duree, s?.methode ?? f.methode)],
    mouvements: [...x.mouvements, mouvement({ date, type: "Mise en service", montant: x.valeur, detail: "Plan d'amortissement généré", par, pieceId: r.piece!.id, avant: photo(b) })],
  }));
  return { d: { ...d, immo, compta: auditer(r.c, par, "Mise en service", b.numero, b.designation) }, erreurs: [] };
}

/* ---------- Composants ---------- */

/** Décompose un bien : chaque composant reçoit sa part de valeur et d'amortissement, et son propre plan. */
export function decomposer<T extends EtatFinance>(d: T, id: string, composants: { designation: string; valeur: number; duree: number }[], par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  if (b.principal || b.parentId) return echec(d, "Ce bien est déjà décomposé.");
  if (b.depreciation) return echec(d, "Reprenez la dépréciation avant de décomposer le bien.");
  const total = somme(composants, (c) => c.valeur);
  if (composants.length < 2 || total !== b.valeur) return echec(d, `La somme des composants (${nombre(total)}) doit être égale à la valeur du bien (${nombre(b.valeur)}).`);
  const param = parametresDe(d.compta, b.societeId);
  const mois = moisSuivant(Object.keys(b.dotations).sort().at(-1) ?? moisSuivant((b.dateOuverture ?? b.segments[0].debut).slice(0, 7), -1));
  const depart = b.dateOuverture && `${mois}-01` < b.dateOuverture ? b.dateOuverture : b.segments[0].debut > `${mois}-01` ? b.segments[0].debut : `${mois}-01`;
  const cumulB = cumulComptabilise(b);
  const uses = b.service ? Math.max(0, Math.round((Date.parse(depart) - Date.parse(b.service)) / 2629800000)) : 0;
  let immo = d.immo;
  let resteAmort = cumulB, resteSub = b.subvention?.montant ?? 0, resteRepris = b.subvention?.repris ?? 0, resteResid = b.residuelle;
  composants.forEach((c, k) => {
    const der = k === composants.length - 1;
    const part = c.valeur / b.valeur;
    const prend = (reste: number, tot: number) => (der ? reste : arrondi(tot * part));
    const amort = prend(resteAmort, cumulB), sub = prend(resteSub, b.subvention?.montant ?? 0), repris = prend(resteRepris, b.subvention?.repris ?? 0), resid = prend(resteResid, b.residuelle);
    resteAmort -= amort; resteSub -= sub; resteRepris -= repris; resteResid -= resid;
    const numero = `${b.numero}-C${k + 1}`;
    immo = { ...immo, biens: [...immo.biens, {
      ...b, id: idc("im"), numero, code: numero, parentId: b.id, designation: c.designation, valeur: c.valeur, detail: { prix: c.valeur, droits: 0, transport: 0, installation: 0 }, residuelle: resid,
      ouverture: amort, dateOuverture: amort ? depart : undefined, dotations: {}, derogatoires: {}, serie: "", unites: undefined, jointes: [],
      subvention: sub ? { montant: sub, repris } : undefined,
      segments: b.statut === "En cours" ? [{ debut: depart, base: c.valeur - resid, duree: c.duree, methode: "Linéaire" as const, taux: 0 }] : [nouveauSegment(b, param, depart, c.valeur - resid - amort, Math.max(1, c.duree - uses), "Linéaire")],
      mouvements: [mouvement({ date: depart > TODAY ? TODAY : depart, type: "Décomposition", montant: c.valeur, detail: `Composant de ${b.numero}`, par })],
    }] };
  });
  immo = majBien(immo, id, (x) => ({ ...x, principal: true, dotations: {}, ouverture: 0, subvention: undefined, segments: [], mouvements: [...x.mouvements, mouvement({ date: TODAY, type: "Décomposition", montant: x.valeur, detail: `${composants.length} composants`, par })] }));
  return { d: { ...d, immo, compta: auditer(d.compta, par, "Bien décomposé", b.numero, composants.map((c) => c.designation).join(", ")) }, erreurs: [] };
}

/* ---------- Dotations ---------- */

export type LigneDotation = { bien: Bien; mois: { mois: string; montant: number }[]; total: number; rattrapage: number };
export type FiltreDotation = { societeId: string; jusqua: string; familleId?: string; bienId?: string };
/** Simulation : dotations à passer jusqu'à un mois inclus. */
export function simulerDotations(i: Immo, f: FiltreDotation): LigneDotation[] {
  return i.biens
    .filter((b) => b.societeId === f.societeId && (!f.familleId || b.familleId === f.familleId) && (!f.bienId || b.id === f.bienId || b.parentId === f.bienId))
    .map((bien) => {
      const mois = dotationsAPasser(bien, f.jusqua);
      return { bien, mois, total: somme(mois, (m) => m.montant), rattrapage: somme(mois.filter((m) => m.mois < f.jusqua), (m) => m.montant) };
    })
    .filter((l) => l.total > 0);
}

/** Écriture des dotations d'un lot, regroupée par famille, agence et centre de coûts. */
function pieceDotation(d: EtatFinance, lignes: { bien: Bien; montant: number }[], societeId: string, agenceId: string, date: string, reference: string, libelle: string): Omit<NouvellePiece, "journal"> {
  const dot = new Map<string, number>(), am = new Map<string, number>();
  let sub = 0;
  const prendre = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  for (const { bien, montant } of lignes) {
    const f = familleDe(d.immo, bien);
    prendre(dot, `${f.compteDotation}|${bien.affectation.centre}`, montant);
    prendre(am, f.compteAmort, montant);
    sub += repriseSubvention(bien, montant);
  }
  return {
    societeId, agenceId, date, reference, libelle,
    lignes: [
      ...[...dot].map(([k, v]) => D(k.split("|")[0], "Dotation aux amortissements", v, k.split("|")[1] ? { an: { centre: k.split("|")[1] } } : {})),
      ...[...am].map(([k, v]) => C(k, "Amortissements", v)),
      ...(sub ? [D("1411", "Subvention virée au résultat", sub), C("865", "Reprise de subvention d'investissement", sub)] : []),
    ],
  };
}
/** Part de subvention reprise au rythme de l'amortissement. */
function repriseSubvention(b: Bien, dotation: number) {
  if (!b.subvention) return 0;
  const base = b.valeur - b.residuelle;
  const cumul = cumulComptabilise(b) + dotation;
  const cible = cumul >= base ? b.subvention.montant : arrondi((b.subvention.montant * cumul) / base);
  return Math.max(0, cible - b.subvention.repris);
}

export function comptabiliserDotations<T extends EtatFinance>(d: T, f: FiltreDotation, par: string): Retour<T> & { pieces: number; total: number } {
  const lignes = simulerDotations(d.immo, f);
  const date = finDeMois(f.jusqua);
  const statut = statutPeriode(d.compta, f.societeId, date);
  if (statut !== "Ouvert") return { ...echec(d, statut ? `La période ${f.jusqua.split("-").reverse().join("/")} est clôturée : aucune dotation n'a été passée.` : "Aucun exercice ouvert pour cette période."), pieces: 0, total: 0 };
  if (!lignes.length) return { ...echec(d, "Les dotations de cette période sont déjà comptabilisées : rien à passer."), pieces: 0, total: 0 };
  let compta = d.compta;
  const pieceDe = new Map<string, string>();
  const agences = [...new Set(lignes.map((l) => l.bien.agenceId))];
  for (const a of agences) {
    const r = passer(compta, pieceDotation(d, lignes.filter((l) => l.bien.agenceId === a).map((l) => ({ bien: l.bien, montant: l.total })), f.societeId, a, date, `DOT-${f.jusqua}`, `Dotations aux amortissements ${f.jusqua.split("-").reverse().join("/")}`), par);
    if (!r.piece) return { ...echec(d, ...r.erreurs), pieces: 0, total: 0 };
    compta = r.c;
    pieceDe.set(a, r.piece.id);
  }
  const parBien = new Map(lignes.map((l) => [l.bien.id, l]));
  const immo: Immo = { ...d.immo, biens: d.immo.biens.map((b) => {
    const l = parBien.get(b.id);
    if (!l) return b;
    const sub = repriseSubvention(b, l.total);
    return {
      ...b, dotations: { ...b.dotations, ...Object.fromEntries(l.mois.map((m) => [m.mois, m.montant])) }, subvention: b.subvention ? { ...b.subvention, repris: b.subvention.repris + sub } : undefined,
      mouvements: [...b.mouvements, mouvement({ date, type: "Dotation", montant: l.total, detail: l.mois.length > 1 ? `De ${l.mois[0].mois} à ${f.jusqua}` : f.jusqua, par, pieceId: pieceDe.get(b.agenceId) })],
    };
  }) };
  const total = somme(lignes, (l) => l.total);
  return { d: { ...d, immo, compta: auditer(compta, par, "Dotations comptabilisées", f.jusqua, `${lignes.length} biens, ${nombre(total)}`) }, erreurs: [], pieces: agences.length, total };
}

/** Annule le dernier traitement de dotations d'une société : contre-passation et remise à zéro des mois concernés. */
export function annulerDotations<T extends EtatFinance>(d: T, societeId: string, mois: string, motif: string, par: string): Retour<T> {
  const biens = d.immo.biens.filter((b) => b.societeId === societeId);
  if (biens.some((b) => Object.keys(b.dotations).some((m) => m > mois))) return echec(d, "Annulez d'abord les dotations des mois suivants.");
  const date = finDeMois(mois);
  const concernes = biens.filter((b) => b.statut !== "Sorti" && b.mouvements.at(-1)?.type === "Dotation" && b.mouvements.at(-1)!.date === date);
  if (!concernes.length) return echec(d, "Aucune dotation à annuler pour ce mois.");
  const tous = biens.filter((b) => b.mouvements.some((m) => m.type === "Dotation" && m.date === date));
  if (tous.length !== concernes.length) return echec(d, "Un bien a connu un mouvement après cette dotation : annulez d'abord ce mouvement.");
  let compta = d.compta;
  for (const id of new Set(concernes.map((b) => b.mouvements.at(-1)!.pieceId!))) {
    const r = contrePasser(compta, id, date, motif, par);
    if (!r.piece) return echec(d, ...r.erreurs);
    compta = r.c;
  }
  const ids = new Set(concernes.map((b) => b.id));
  const immo = { ...d.immo, biens: d.immo.biens.map((b) => {
    if (!ids.has(b.id)) return b;
    const m = b.mouvements.at(-1)!;
    const debut = m.detail.startsWith("De ") ? m.detail.slice(3, 10) : mois;
    const dotations = Object.fromEntries(Object.entries(b.dotations).filter(([k]) => k < debut));
    const avant = { ...b, dotations };
    const repris = b.subvention ? arrondi((b.subvention.montant * cumulComptabilise(avant)) / (b.valeur - b.residuelle)) : 0;
    return { ...avant, subvention: b.subvention ? { ...b.subvention, repris } : undefined, mouvements: [...b.mouvements, mouvement({ date: TODAY, type: "Annulation", montant: -m.montant, detail: `Dotation ${mois} annulée`, motif, par })] };
  }) };
  return { d: { ...d, immo, compta: auditer(compta, par, "Dotations annulées", mois, `${concernes.length} biens`, motif) }, erreurs: [] };
}

/** Amortissements dérogatoires : écart entre l'amortissement fiscal et l'amortissement comptable d'une année. */
export function simulerDerogatoires(d: EtatFinance, societeId: string, annee: number) {
  const pays = codePays(d, societeId);
  return d.immo.biens.filter((b) => b.societeId === societeId && b.statut === "En service" && !b.principal && b.derogatoires[annee] === undefined).map((bien) => {
    const f = familleDe(d.immo, bien);
    const fiscal = dotationFiscale(bien, f, pays, annee);
    const comptable = cumulTheorique(bien, `${annee + 1}-01-01`, true) - Math.max(bien.dateOuverture && bien.dateOuverture > `${annee}-01-01` ? bien.ouverture : 0, cumulTheorique(bien, `${annee}-01-01`));
    const solde = somme(Object.values(bien.derogatoires), (x) => x);
    // La reprise ne peut pas dépasser les dérogatoires déjà constitués.
    return { bien, fiscal, comptable, montant: Math.max(fiscal - comptable, -solde) };
  }).filter((l) => l.montant !== 0);
}
export function comptabiliserDerogatoires<T extends EtatFinance>(d: T, societeId: string, annee: number, date: string, par: string): Retour<T> {
  const lignes = simulerDerogatoires(d, societeId, annee);
  const dot = somme(lignes.filter((l) => l.montant > 0), (l) => l.montant), rep = -somme(lignes.filter((l) => l.montant < 0), (l) => l.montant);
  if (!dot && !rep) return echec(d, "Aucun écart entre l'amortissement fiscal et l'amortissement comptable à constater.");
  const r = passer(d.compta, { societeId, agenceId: lignes[0].bien.agenceId, date, reference: `DEROG-${annee}`, libelle: `Amortissements dérogatoires ${annee}`, lignes: [D("851", "Dotation aux provisions réglementées", dot), C("151", "Amortissements dérogatoires", dot), D("151", "Reprise d'amortissements dérogatoires", rep), C("861", "Reprise de provisions réglementées", rep)] }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  const m = new Map(lignes.map((l) => [l.bien.id, l.montant]));
  return { d: { ...d, compta: r.c, immo: { ...d.immo, biens: d.immo.biens.map((b) => (m.has(b.id) ? { ...b, derogatoires: { ...b.derogatoires, [annee]: m.get(b.id)! } } : b)) } }, erreurs: [] };
}

/* ---------- Estimations, dépréciations, réévaluation ---------- */

/** Nouvelle tranche de plan à une date, à partir de la valeur nette du moment. */
function reouvrir(d: EtatFinance, b: Bien, date: string, p: { residuelle?: number; duree?: number; methode?: Bien["segments"][number]["methode"]; depreciation?: number; valeur?: number; unites?: number }): Bien {
  const x: Bien = { ...b, residuelle: p.residuelle ?? b.residuelle, depreciation: p.depreciation ?? b.depreciation, valeur: p.valeur ?? b.valeur, unites: b.unites && p.unites ? { ...b.unites, total: p.unites } : b.unites };
  const depart = b.convention === "Mois" ? debutMois(date) : date;
  const base = x.valeur - x.residuelle - x.depreciation - cumulTheorique(b, depart);
  const s = nouveauSegment(b, parametresDe(d.compta, b.societeId), depart, base, p.duree ?? dureeRestante(b, depart), p.methode ?? b.segments.at(-1)!.methode);
  return { ...x, segments: [...b.segments.filter((y) => y.debut < depart), s] };
}

export function reviser<T extends EtatFinance>(d: T, id: string, p: { date: string; duree: number; residuelle: number; methode: Bien["segments"][number]["methode"]; unites?: number }, motif: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  if (b.statut !== "En service" || b.principal) return echec(d, "La révision concerne un bien en service (ou chacun de ses composants).");
  if (!motif.trim()) return echec(d, "Le motif du changement est obligatoire.");
  if (p.methode === "Unités d'œuvre" && !b.unites) return echec(d, "Renseignez d'abord les unités d'œuvre du bien.");
  if (statutPeriode(d.compta, b.societeId, p.date) !== "Ouvert") return echec(d, "Le changement d'estimation est prospectif : choisissez une date dans une période ouverte.");
  const avant = b.segments.at(-1)!;
  const neuf = reouvrir(d, b, p.date, p);
  const immo = majBien(d.immo, id, () => ({ ...neuf, mouvements: [...b.mouvements, mouvement({ date: p.date, type: "Changement d'estimation", montant: 0, detail: `${avant.methode}, ${dureeRestante(b, p.date)} mois restants → ${p.methode}, ${p.duree} mois ; valeur résiduelle ${nombre(b.residuelle)} → ${nombre(p.residuelle)}`, motif, par, avant: photo(b) })] }));
  return { d: { ...d, immo, compta: auditer(d.compta, par, "Changement d'estimation", b.numero, `${p.methode}, ${p.duree} mois restants`, motif) }, erreurs: [] };
}

export function deprecier<T extends EtatFinance>(d: T, id: string, recouvrable: number, date: string, motif: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  const f = familleDe(d.immo, b);
  const vnc = b.valeur - cumulTheorique(b, b.convention === "Mois" ? debutMois(date) : date) - b.depreciation;
  const montant = vnc - recouvrable;
  if (montant <= 0) return echec(d, `La valeur recouvrable (${nombre(recouvrable)}) n'est pas inférieure à la valeur nette (${nombre(vnc)}) : aucune dépréciation.`);
  const r = passer(d.compta, { societeId: b.societeId, agenceId: b.agenceId, date, reference: b.numero, libelle: `Dépréciation ${b.designation}`, lignes: [D(f.compteDotDep, "Dotation aux dépréciations", montant, { an: { centre: b.affectation.centre } }), C(f.compteDepreciation, b.designation, montant)] }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  const neuf = b.segments.length ? reouvrir(d, b, date, { depreciation: b.depreciation + montant }) : { ...b, depreciation: b.depreciation + montant };
  return { d: { ...d, compta: auditer(r.c, par, "Dépréciation", b.numero, nombre(montant), motif), immo: majBien(d.immo, id, () => ({ ...neuf, mouvements: [...b.mouvements, mouvement({ date, type: "Dépréciation", montant, detail: `Valeur recouvrable ${nombre(recouvrable)}`, motif, par, pieceId: r.piece!.id, avant: photo(b) })] })) }, erreurs: [] };
}

export function reprendreDepreciation<T extends EtatFinance>(d: T, id: string, montant: number, date: string, motif: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  const f = familleDe(d.immo, b);
  if (montant <= 0 || montant > b.depreciation) return echec(d, `La reprise est comprise entre 1 et ${nombre(b.depreciation)}.`);
  const r = passer(d.compta, { societeId: b.societeId, agenceId: b.agenceId, date, reference: b.numero, libelle: `Reprise de dépréciation ${b.designation}`, lignes: [D(f.compteDepreciation, b.designation, montant), C(f.compteRepDep, "Reprise de dépréciation", montant)] }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  const neuf = b.segments.length ? reouvrir(d, b, date, { depreciation: b.depreciation - montant }) : { ...b, depreciation: b.depreciation - montant };
  return { d: { ...d, compta: auditer(r.c, par, "Reprise de dépréciation", b.numero, nombre(montant), motif), immo: majBien(d.immo, id, () => ({ ...neuf, mouvements: [...b.mouvements, mouvement({ date, type: "Reprise de dépréciation", montant: -montant, detail: "Plan recalculé", motif, par, pieceId: r.piece!.id, avant: photo(b) })] })) }, erreurs: [] };
}

/** Réévaluation libre : la valeur nette est portée à la nouvelle valeur, l'écart va en capitaux propres. */
export function reevaluer<T extends EtatFinance>(d: T, id: string, nouvelle: number, date: string, motif: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  const f = familleDe(d.immo, b);
  const ecart = nouvelle - (b.valeur - cumulTheorique(b, b.convention === "Mois" ? debutMois(date) : date) - b.depreciation);
  if (ecart <= 0) return echec(d, "La nouvelle valeur doit dépasser la valeur nette ; une baisse se constate par une dépréciation.");
  const r = passer(d.compta, { societeId: b.societeId, agenceId: b.agenceId, date, reference: b.numero, libelle: `Réévaluation ${b.designation}`, lignes: [D(f.compteImmo, b.designation, ecart), C("1062", "Écart de réévaluation libre", ecart)] }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  const neuf = b.segments.length ? reouvrir(d, b, date, { valeur: b.valeur + ecart }) : { ...b, valeur: b.valeur + ecart };
  return { d: { ...d, compta: auditer(r.c, par, "Réévaluation", b.numero, nombre(ecart), motif), immo: majBien(d.immo, id, () => ({ ...neuf, reevaluation: b.reevaluation + ecart, mouvements: [...b.mouvements, mouvement({ date, type: "Réévaluation", montant: ecart, detail: `Valeur nette portée à ${nombre(nouvelle)}`, motif, par, pieceId: r.piece!.id, avant: photo(b) })] })) }, erreurs: [] };
}

/** Régularisation de la valeur d'origine (complément de facture, remise, escompte obtenu). */
export function ajusterValeur<T extends EtatFinance>(d: T, id: string, variation: number, tiersId: string, date: string, motif: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  const f = familleDe(d.immo, b);
  const tiers = tiersDe(d.compta, tiersId);
  if (!variation || b.valeur + variation <= 0) return echec(d, "La valeur corrigée doit rester positive.");
  if (!tiers) return echec(d, "Choisissez le fournisseur concerné.");
  const actif = b.statut === "En cours" ? f.compteEnCours : f.compteImmo;
  const dette = f.categorie === "Incorporelle" ? "4811" : "4812";
  const m = Math.abs(variation);
  const r = passer(d.compta, { societeId: b.societeId, agenceId: b.agenceId, date, reference: b.numero, libelle: `Ajustement de valeur ${b.designation}`, lignes: variation > 0 ? [D(actif, b.designation, m), C(dette, tiers.nom, m, { tiersId })] : [D(dette, tiers.nom, m, { tiersId }), C(actif, b.designation, m)] }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  const neuf = b.statut === "En service" ? reouvrir(d, b, date, { valeur: b.valeur + variation }) : { ...b, valeur: b.valeur + variation };
  return { d: { ...d, compta: r.c, immo: majBien(d.immo, id, () => ({ ...neuf, mouvements: [...b.mouvements, mouvement({ date, type: "Ajustement de valeur", montant: variation, detail: "Plan recalculé", motif, par, pieceId: r.piece!.id, avant: photo(b) })] })) }, erreurs: [] };
}

export function reclasser<T extends EtatFinance>(d: T, id: string, familleId: string, date: string, motif: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  const de = familleDe(d.immo, b), vers = d.immo.familles.find((f) => f.id === familleId)!;
  if (de.id === vers.id) return echec(d, "Choisissez une autre famille.");
  if (b.principal) return echec(d, "Reclassez chaque composant séparément.");
  const am = cumulComptabilise(b);
  const actif = (f: FamilleImmo) => (b.statut === "En cours" ? f.compteEnCours : f.compteImmo);
  const lignes = [
    D(actif(vers), b.designation, b.valeur), C(actif(de), b.designation, b.valeur),
    ...(am && vers.compteAmort && de.compteAmort ? [D(de.compteAmort, "Amortissements", am), C(vers.compteAmort, "Amortissements", am)] : []),
    ...(b.depreciation ? [D(de.compteDepreciation, "Dépréciation", b.depreciation), C(vers.compteDepreciation, "Dépréciation", b.depreciation)] : []),
  ];
  if (am && !vers.compteAmort) return echec(d, "Un bien déjà amorti ne peut pas passer dans une famille non amortissable.");
  const r = passer(d.compta, { societeId: b.societeId, agenceId: b.agenceId, date, reference: b.numero, libelle: `Reclassement ${b.designation}`, lignes }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  const neuf = b.statut === "En service" ? reouvrir(d, b, date, { duree: Math.max(1, vers.duree - ((b.segments[0]?.duree ?? 0) - dureeRestante(b, date))), methode: vers.methode }) : b;
  return { d: { ...d, compta: auditer(r.c, par, "Reclassement", b.numero, `${de.nom} → ${vers.nom}`, motif), immo: majBien(d.immo, id, () => ({ ...neuf, familleId, mouvements: [...b.mouvements, mouvement({ date, type: "Reclassement", montant: b.valeur, detail: `${de.nom} → ${vers.nom}`, motif, par, pieceId: r.piece!.id, de: de.id, avant: photo(b) })] })) }, erreurs: [] };
}

export function transferer<T extends EtatFinance>(d: T, id: string, vers: { agenceId: string } & Bien["affectation"], date: string, motif: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  const ag = (x: string) => d.agences.find((a) => a.id === x)!;
  if (ag(vers.agenceId).filialeId !== b.societeId) return echec(d, "Ce site appartient à une autre société : passez par une cession interne.");
  const ids = new Set([id, ...d.immo.biens.filter((x) => x.parentId === id).map((x) => x.id)]);
  const detail = `${ag(b.agenceId).ville}, ${b.affectation.service} → ${ag(vers.agenceId).ville}, ${vers.service} (${vers.responsable || "sans responsable"})`;
  const immo = { ...d.immo, biens: d.immo.biens.map((x) => (ids.has(x.id) ? { ...x, agenceId: vers.agenceId, affectation: { service: vers.service, responsable: vers.responsable, centre: vers.centre }, mouvements: [...x.mouvements, mouvement({ date, type: "Transfert", montant: 0, detail, motif, par, avant: photo(x) })] } : x)) };
  return { d: { ...d, immo, compta: auditer(d.compta, par, "Transfert de bien", b.numero, detail, motif) }, erreurs: [] };
}

/* ---------- Sorties ---------- */

export type SaisieSortie = { date: string; motif: MotifSortie; prix: number; tva: number; tiersId?: string; facture?: string; quotite: number; constat: string };

/** Valeur nette à la date de sortie et plus ou moins-value, avant toute écriture. */
export function simulerSortie(i: Immo, b: Bien, date: string, prix: number, quotite = 1) {
  const f = feuilles(b, i.biens).filter((x) => x.statut === "En service" || x.statut === "En cours");
  const fin = (x: Bien) => (x.convention === "Mois" ? debutMois(date) : date);
  const valeur = somme(f, (x) => arrondi(x.valeur * quotite));
  const amort = somme(f, (x) => arrondi(Math.min(x.statut === "En service" ? cumulTheorique(x, fin(x)) : 0, x.valeur) * quotite));
  const dep = somme(f, (x) => arrondi(x.depreciation * quotite));
  const poste = somme(f, (x) => arrondi(cumulComptabilise(x) * quotite));
  const vnc = valeur - amort - dep;
  return { valeur, amortissements: amort, depreciation: dep, complement: amort - poste, vnc, resultat: prix - vnc };
}

/** Réduit un bien à une fraction de lui-même (cession partielle). */
function fractionner(b: Bien, q: number): Bien {
  const x = (n: number) => arrondi(n * q);
  return {
    ...b, valeur: x(b.valeur), residuelle: x(b.residuelle), ouverture: x(b.ouverture), depreciation: x(b.depreciation), reevaluation: x(b.reevaluation), detail: { prix: x(b.valeur), droits: 0, transport: 0, installation: 0 },
    segments: b.segments.map((s) => ({ ...s, base: s.base * q })), dotations: Object.fromEntries(Object.entries(b.dotations).map(([k, v]) => [k, x(v)])), derogatoires: Object.fromEntries(Object.entries(b.derogatoires).map(([k, v]) => [k, x(v)])),
    subvention: b.subvention ? { montant: x(b.subvention.montant), repris: x(b.subvention.repris) } : undefined,
  };
}
const moins = (a: Bien, b: Bien): Bien => ({
  ...a, valeur: a.valeur - b.valeur, residuelle: a.residuelle - b.residuelle, ouverture: a.ouverture - b.ouverture, depreciation: a.depreciation - b.depreciation, reevaluation: a.reevaluation - b.reevaluation,
  detail: { prix: a.valeur - b.valeur, droits: 0, transport: 0, installation: 0 }, segments: a.segments.map((s, i) => ({ ...s, base: s.base - b.segments[i].base })),
  dotations: Object.fromEntries(Object.entries(a.dotations).map(([k, v]) => [k, v - (b.dotations[k] ?? 0)])), derogatoires: Object.fromEntries(Object.entries(a.derogatoires).map(([k, v]) => [k, v - (b.derogatoires[k] ?? 0)])),
  subvention: a.subvention && b.subvention ? { montant: a.subvention.montant - b.subvention.montant, repris: a.subvention.repris - b.subvention.repris } : a.subvention,
});

export function sortir<T extends EtatFinance>(d: T, id: string, s: SaisieSortie, par: string): Retour<T> {
  const origine = bienDe(d.immo, id);
  if (origine.statut === "Sorti" || origine.statut === "Annulé") return echec(d, "Ce bien est déjà sorti.");
  if (s.date < origine.acquisition) return echec(d, "La date de sortie précède l'acquisition.");
  const tiers = tiersDe(d.compta, s.tiersId);
  if (s.motif === "Cession" && !tiers) return echec(d, "Choisissez l'acquéreur.");
  if (s.quotite < 1 && origine.principal) return echec(d, "Pour un bien à composants, cédez les composants un par un.");
  let immo = d.immo;
  // Cession partielle : la part cédée devient une fiche à part, qui sort ; le reste continue son plan.
  let cibleId = id;
  if (s.quotite < 1) {
    const part = fractionner(origine, s.quotite);
    const numero = `${origine.numero}-P${d.immo.biens.filter((x) => x.numero.startsWith(`${origine.numero}-P`)).length + 1}`;
    cibleId = idc("im");
    immo = { ...immo, biens: [...immo.biens.map((x) => (x.id === id ? { ...moins(origine, part), mouvements: [...origine.mouvements, mouvement({ date: s.date, type: "Cession", montant: -part.valeur, detail: `Cession partielle (${Math.round(s.quotite * 100)} %), fiche ${numero}`, par })] } : x)), { ...part, id: cibleId, numero, code: numero, designation: `${origine.designation} (part cédée)` }] };
  }
  const b = bienDe(immo, cibleId);
  const lignes: NouvelleLigne[] = [];
  const sorties = new Map<string, NonNullable<Bien["sortie"]>>();
  let vncTotale = 0;
  for (const x of feuilles(b, immo.biens).filter((y) => y.statut === "En service" || y.statut === "En cours")) {
    const f = familleDe(immo, x);
    const sim = simulerSortie(immo, x, s.date, 0);
    const actif = x.statut === "En cours" ? f.compteEnCours : f.compteImmo;
    if (sim.complement > 0) lignes.push(D(f.compteDotation, "Dotation jusqu'à la date de sortie", sim.complement, { an: { centre: x.affectation.centre } }), C(f.compteAmort, "Amortissements", sim.complement));
    if (sim.complement < 0) lignes.push(D(f.compteAmort, "Dotations postérieures à la sortie", -sim.complement), C("798", "Reprise d'amortissements", -sim.complement));
    if (sim.amortissements) lignes.push(D(f.compteAmort, "Annulation des amortissements", sim.amortissements));
    if (sim.depreciation) lignes.push(D(f.compteDepreciation, "Annulation de la dépréciation", sim.depreciation));
    if (sim.vnc) lignes.push(D(f.compteVnc, `Valeur comptable, ${x.designation}`, sim.vnc));
    lignes.push(C(actif, `Sortie ${x.designation}`, sim.valeur));
    const derog = somme(Object.values(x.derogatoires), (v) => v);
    if (derog > 0) lignes.push(D("151", "Reprise d'amortissements dérogatoires", derog), C("861", "Reprise de provisions réglementées", derog));
    const sub = x.subvention ? x.subvention.montant - x.subvention.repris : 0;
    if (sub > 0) lignes.push(D("1411", "Solde de la subvention", sub), C("865", "Reprise de subvention d'investissement", sub));
    vncTotale += sim.vnc;
    sorties.set(x.id, { date: s.date, motif: s.motif, prix: 0, acquereur: tiers?.nom ?? "", vnc: sim.vnc, amortissements: sim.amortissements, depreciation: sim.depreciation });
  }
  const f0 = familleDe(immo, b);
  if (s.motif === "Cession" && s.prix > 0) {
    lignes.push(D(f0.categorie === "Incorporelle" ? "4851" : "4852", tiers!.nom, s.prix + s.tva, { tiersId: tiers!.id, echeance: addDays(s.date, 30) }), C(f0.compteProduit, `Cession ${b.designation}`, s.prix));
    if (s.tva) lignes.push(C("4431", "TVA facturée", s.tva));
  }
  const r = passer(d.compta, { societeId: b.societeId, agenceId: b.agenceId, date: s.date, reference: s.facture || b.numero, libelle: `${s.motif === "Cession" ? "Cession" : `Sortie (${s.motif.toLowerCase()})`} ${b.designation}`, lignes }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  const resultat = (s.motif === "Cession" ? s.prix : 0) - vncTotale;
  immo = { ...immo, biens: immo.biens.map((x) => {
    if (x.id !== b.id && !sorties.has(x.id)) return x;
    const so = sorties.get(x.id) ?? { date: s.date, motif: s.motif, prix: 0, acquereur: tiers?.nom ?? "", vnc: 0, amortissements: 0, depreciation: 0 };
    const sortie = x.id === b.id ? { ...so, prix: s.motif === "Cession" ? s.prix : 0 } : so;
    return { ...x, statut: "Sorti" as const, sortie, mouvements: [...x.mouvements, mouvement({ date: s.date, type: s.motif === "Cession" ? "Cession" : "Mise au rebut", montant: -x.valeur, detail: x.id === b.id ? `${resultat >= 0 ? "Plus-value" : "Moins-value"} de ${nombre(Math.abs(resultat))}${tiers ? `, ${tiers.nom}` : ""}` : "Sortie avec la fiche principale", motif: s.constat, par, pieceId: r.piece!.id, avant: { ...photo(x), sortie: undefined } })] };
  }) };
  return { d: { ...d, immo, compta: auditer(r.c, par, s.motif === "Cession" ? "Cession d'immobilisation" : "Sortie d'immobilisation", b.numero, `${resultat >= 0 ? "Plus-value" : "Moins-value"} ${nombre(Math.abs(resultat))}`, s.constat) }, erreurs: [], id: cibleId };
}

/** Annule le dernier mouvement d'une fiche : retour à l'état antérieur et contre-passation de l'écriture. */
export function annulerDernierMouvement<T extends EtatFinance>(d: T, id: string, motif: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  const m = b.mouvements.at(-1)!;
  const acquisition = m.type === "Acquisition";
  if (!m.avant && !acquisition) return echec(d, m.type === "Dotation" ? "Une dotation s'annule depuis l'écran Dotations, pour toute la société." : "Ce mouvement ne peut pas être annulé.");
  if (acquisition && b.mode === "Location-acquisition") return echec(d, "Ce bien est lié à un contrat de location-acquisition.");
  const groupe = m.pieceId ? d.immo.biens.filter((x) => x.mouvements.at(-1)?.pieceId === m.pieceId).map((x) => x.id) : [id];
  if (m.pieceId && d.immo.biens.some((x) => x.mouvements.some((y) => y.pieceId === m.pieceId) && !groupe.includes(x.id))) return echec(d, "Un bien lié a connu un autre mouvement depuis : annulez-le d'abord.");
  let compta = d.compta;
  if (m.pieceId) {
    const piece = compta.pieces.find((p) => p.id === m.pieceId)!;
    const r = contrePasser(compta, m.pieceId, statutPeriode(compta, b.societeId, piece.date) === "Ouvert" ? piece.date : TODAY, motif, par);
    if (!r.piece) return echec(d, ...r.erreurs);
    compta = r.c;
  }
  const ids = new Set(groupe);
  const immo = { ...d.immo, biens: d.immo.biens.map((x) => {
    if (!ids.has(x.id)) return x;
    const y = x.mouvements.at(-1)!;
    return { ...x, ...(acquisition ? { statut: "Annulé" as const } : y.avant), mouvements: [...x.mouvements, mouvement({ date: TODAY, type: "Annulation", montant: -y.montant, detail: `${y.type} du ${dateFr(y.date)} annulée`, motif, par })] };
  }) };
  return { d: { ...d, immo, compta: auditer(compta, par, "Mouvement annulé", b.numero, m.type, motif) }, erreurs: [] };
}

/** Remplacement d'un composant : sortie de l'ancien, entrée du nouveau. */
export function remplacerComposant<T extends EtatFinance>(d: T, id: string, s: SaisieBien, par: string): Retour<T> {
  const ancien = bienDe(d.immo, id);
  const a = sortir(d, id, { date: s.acquisition, motif: "Rebut", prix: 0, tva: 0, quotite: 1, constat: `Remplacé par ${s.designation}` }, par);
  if (a.erreurs.length) return a;
  const r = creerBiens(a.d, { ...s, parentId: ancien.parentId, quantite: 1 }, par);
  return r.erreurs.length ? echec(d, ...r.erreurs) : r;
}

/* ---------- Circuit de validation des sorties ---------- */

export function demander<T extends EtatFinance>(d: T, p: Pick<DemandeImmo, "bienId" | "type" | "motif" | "donnees">, par: string): Retour<T> {
  const b = bienDe(d.immo, p.bienId);
  if (d.immo.demandes.some((x) => x.bienId === p.bienId && (x.statut === "Demandée" || x.statut === "Avis donné"))) return echec(d, "Une demande est déjà en cours pour ce bien.");
  const x: DemandeImmo = { ...p, id: idc("dm"), numero: numeroImmo(d.immo, "DEM-", d.immo.demandes), date: TODAY, par, statut: "Demandée" };
  return { d: { ...d, immo: { ...d.immo, demandes: [x, ...d.immo.demandes] }, compta: auditer(d.compta, par, "Demande déposée", x.numero, `${p.type} ${b.numero}`, p.motif) }, erreurs: [], id: x.id };
}
export function donnerAvis<T extends EtatFinance>(d: T, id: string, favorable: boolean, texte: string, par: string): T {
  return { ...d, immo: { ...d.immo, demandes: d.immo.demandes.map((x) => (x.id === id ? { ...x, statut: "Avis donné", avis: { par, date: TODAY, texte, favorable } } : x)) } };
}
/** Décision du chef comptable : l'approbation exécute l'opération. */
export function deciderDemande<T extends EtatFinance>(d: T, id: string, approuve: boolean, par: string): Retour<T> {
  const x = d.immo.demandes.find((y) => y.id === id)!;
  if (x.par === par) return echec(d, "Séparation des tâches : une demande est approuvée par une autre personne que son auteur.");
  let r: Retour<T> = { d, erreurs: [] };
  const n = (k: string) => Number(x.donnees[k] ?? 0);
  if (approuve) {
    if (x.type === "Changement d'estimation") r = reviser(d, x.bienId, { date: x.donnees.date, duree: n("duree"), residuelle: n("residuelle"), methode: x.donnees.methode as Bien["segments"][number]["methode"] }, x.motif, par);
    else if (x.type === "Transfert") r = transferer(d, x.bienId, { agenceId: x.donnees.agenceId, service: x.donnees.service, responsable: x.donnees.responsable, centre: x.donnees.centre }, TODAY, x.motif, par);
    else r = sortir(d, x.bienId, { date: x.donnees.date, motif: x.type, prix: n("prix"), tva: n("tva"), tiersId: x.donnees.tiersId || undefined, facture: x.donnees.facture, quotite: x.donnees.quotite ? n("quotite") : 1, constat: x.motif }, par);
    if (r.erreurs.length) return r;
  }
  const immo: Immo = { ...r.d.immo, demandes: r.d.immo.demandes.map((y) => (y.id === id ? { ...y, statut: approuve ? "Approuvée" : "Refusée", decidePar: par, decideLe: TODAY } : y)) };
  return { d: { ...r.d, immo, compta: auditer(r.d.compta, par, approuve ? "Demande approuvée" : "Demande refusée", x.numero, x.type) }, erreurs: [] };
}

/* ---------- Avances, location-acquisition, subventions ---------- */

export function verserAvance<T extends EtatFinance>(d: T, p: Omit<Avance, "id" | "imputee">, par: string): Retour<T> {
  const tr = tresoreriesDe(d.compta, p.societeId).find((t) => t.type === "Banque")!;
  const tiers = tiersDe(d.compta, p.fournisseurId)!;
  const r = poster(d.compta, { societeId: p.societeId, agenceId: p.agenceId, journal: tr.journal, date: p.date, reference: "ACOMPTE", libelle: `Acompte sur immobilisation, ${tiers.nom}`, lignes: [D("252", `${p.objet}, ${tiers.nom}`, p.montant), C(tr.compte, `Acompte ${tiers.nom}`, p.montant)] }, { par });
  return r.piece ? { d: { ...d, compta: r.c, immo: { ...d.immo, avances: [...d.immo.avances, { ...p, id: idc("av") }] } }, erreurs: [] } : echec(d, ...r.erreurs);
}

/** Échéance constante d'un contrat, option d'achat comprise. */
export function loyerContrat(valeur: number, tauxAnnuel: number, mois: number, option: number) {
  const i = tauxAnnuel / 12;
  if (!i) return arrondi((valeur - option) / mois);
  return arrondi(((valeur - option / (1 + i) ** mois) * i) / (1 - (1 + i) ** -mois));
}
export type Echeance = { n: number; date: string; loyer: number; interet: number; capital: number; reste: number };
export function echeancierContrat(c: Pick<ContratLocation, "valeur" | "taux" | "mois" | "option" | "loyer" | "debut">): Echeance[] {
  const r: Echeance[] = [];
  let reste = c.valeur;
  for (let n = 1; n <= c.mois; n++) {
    const interet = arrondi((reste * c.taux) / 12);
    // La dernière échéance absorbe les arrondis : il reste exactement l'option d'achat.
    const capital = n === c.mois ? reste - c.option : c.loyer - interet;
    reste -= capital;
    r.push({ n, date: `${moisSuivant(c.debut.slice(0, 7), n)}-05`, loyer: capital + interet, interet, capital, reste });
  }
  return r;
}
export function creerContrat<T extends EtatFinance>(d: T, p: Omit<ContratLocation, "id" | "numero" | "payees" | "loyer" | "bienId">, bien: { familleId: string; duree: number; centre: string }, par: string): Retour<T> {
  const contrat: ContratLocation = { ...p, id: idc("cl"), numero: numeroImmo(d.immo, "LOC-", d.immo.contrats), loyer: p.type === "Location simple" ? arrondi(p.valeur / p.mois) : loyerContrat(p.valeur, p.taux, p.mois, p.option), payees: [] };
  if (p.type === "Location simple") return { d: { ...d, immo: { ...d.immo, contrats: [...d.immo.contrats, contrat] } }, erreurs: [], id: contrat.id };
  const r = creerBiens(d, {
    designation: p.objet, familleId: bien.familleId, societeId: p.societeId, agenceId: p.agenceId, serie: "", facture: contrat.numero, mode: "Location-acquisition", acquisition: p.debut, service: p.debut,
    detail: { prix: p.valeur, droits: 0, transport: 0, installation: 0 }, tva: 0, residuelle: 0, duree: bien.duree, methode: "Linéaire", affectation: { service: "Exploitation", responsable: "", centre: bien.centre }, quantite: 1, jointes: [],
  }, par);
  if (r.erreurs.length) return r;
  return { d: { ...r.d, immo: { ...r.d.immo, contrats: [...r.d.immo.contrats, { ...contrat, bienId: r.id }] } }, erreurs: [], id: contrat.id };
}
export function payerEcheance<T extends EtatFinance>(d: T, contratId: string, date: string, par: string): Retour<T> {
  const c = d.immo.contrats.find((x) => x.id === contratId)!;
  const tr = tresoreriesDe(d.compta, c.societeId).find((t) => t.type === "Banque")!;
  const e = echeancierContrat(c)[c.payees.length];
  if (!e) return echec(d, "Toutes les échéances sont payées.");
  const simple = c.type === "Location simple";
  const r = poster(d.compta, {
    societeId: c.societeId, agenceId: c.agenceId, journal: tr.journal, date, reference: `${c.numero}/${e.n}`, libelle: `${simple ? "Loyer" : "Redevance"} ${c.numero} n° ${e.n}, ${c.bailleur}`,
    lignes: simple ? [D("6223", c.objet, c.loyer), C(tr.compte, c.bailleur, c.loyer)] : [D("173", "Capital remboursé", e.capital), D("672", "Intérêts de location-acquisition", e.interet), C(tr.compte, c.bailleur, e.loyer)],
  }, { par });
  return r.piece ? { d: { ...d, compta: r.c, immo: { ...d.immo, contrats: d.immo.contrats.map((x) => (x.id === c.id ? { ...x, payees: [...x.payees, r.piece!.id] } : x)) } }, erreurs: [] } : echec(d, ...r.erreurs);
}
export function leverOption<T extends EtatFinance>(d: T, contratId: string, date: string, par: string): Retour<T> {
  const c = d.immo.contrats.find((x) => x.id === contratId)!;
  if (c.payees.length < c.mois) return echec(d, "L'option se lève après la dernière échéance.");
  const tr = tresoreriesDe(d.compta, c.societeId).find((t) => t.type === "Banque")!;
  const r = poster(d.compta, { societeId: c.societeId, agenceId: c.agenceId, journal: tr.journal, date, reference: c.numero, libelle: `Levée d'option ${c.numero}`, lignes: [D("173", "Option d'achat", c.option), C(tr.compte, c.bailleur, c.option)] }, { par });
  if (!r.piece) return echec(d, ...r.erreurs);
  const immo = { ...d.immo, contrats: d.immo.contrats.map((x) => (x.id === c.id ? { ...x, levee: date } : x)), biens: d.immo.biens.map((b) => (b.id === c.bienId ? { ...b, mode: "Achat" as const, mouvements: [...b.mouvements, mouvement({ date, type: "Transfert", montant: 0, detail: `Option levée : bien en pleine propriété (${c.numero})`, par, pieceId: r.piece!.id })] } : b)) };
  return { d: { ...d, compta: r.c, immo }, erreurs: [] };
}
export function rattacherSubvention<T extends EtatFinance>(d: T, id: string, montant: number, date: string, organisme: string, par: string): Retour<T> {
  const b = bienDe(d.immo, id);
  if (b.principal) return echec(d, "Rattachez la subvention à un composant.");
  if (b.subvention) return echec(d, "Une subvention est déjà rattachée à ce bien.");
  if (montant <= 0 || montant > b.valeur) return echec(d, "La subvention ne peut pas dépasser la valeur du bien.");
  const r = passer(d.compta, { societeId: b.societeId, agenceId: b.agenceId, date, reference: b.numero, libelle: `Subvention d'investissement, ${organisme}`, lignes: [D("4494", organisme, montant), C("1411", `Subvention ${b.designation}`, montant)] }, par);
  if (!r.piece) return echec(d, ...r.erreurs);
  return { d: { ...d, compta: r.c, immo: majBien(d.immo, id, (x) => ({ ...x, subvention: { montant, repris: 0 }, mouvements: [...x.mouvements, mouvement({ date, type: "Subvention", montant, detail: organisme, par, pieceId: r.piece!.id, avant: photo(b) })] })) }, erreurs: [] };
}

/* ---------- Inventaire physique ---------- */

export function creerCampagne<T extends EtatFinance>(d: T, p: { nom: string; societeId: string; agenceId: string; familleId: string; date: string }, par: string): Retour<T> {
  const biens = d.immo.biens.filter((b) => b.societeId === p.societeId && (b.statut === "En service" || b.statut === "En cours") && !b.parentId && (!p.agenceId || b.agenceId === p.agenceId) && (!p.familleId || b.familleId === p.familleId) && familleDe(d.immo, b).categorie === "Corporelle");
  if (!biens.length) return echec(d, "Aucun bien corporel ne correspond à cette sélection.");
  const c: Campagne = { ...p, id: idc("ci"), numero: numeroImmo(d.immo, "CAMP-", d.immo.campagnes), par, statut: "En cours", lignes: biens.map((b) => ({ bienId: b.id, etat: "À contrôler" })), enTrop: [] };
  return { d: { ...d, immo: { ...d.immo, campagnes: [c, ...d.immo.campagnes] } }, erreurs: [], id: c.id };
}
const majCampagne = <T extends EtatFinance>(d: T, id: string, f: (c: Campagne) => Campagne): T => ({ ...d, immo: { ...d.immo, campagnes: d.immo.campagnes.map((c) => (c.id === id ? f(c) : c)) } });
export const pointerBien = <T extends EtatFinance>(d: T, campagneId: string, bienId: string, etat: EtatInventaire, note: string, par: string): T =>
  majCampagne(d, campagneId, (c) => ({ ...c, lignes: c.lignes.map((l) => (l.bienId === bienId ? { ...l, etat, note: note || undefined, par } : l)) }));
/** Un bien scanné hors de la campagne : mal localisé s'il est au registre, en trop sinon. */
export function scannerBien<T extends EtatFinance>(d: T, campagneId: string, code: string, par: string): { d: T; message: string; bienId?: string } {
  const c = d.immo.campagnes.find((x) => x.id === campagneId)!;
  const n = code.trim().toUpperCase();
  const b = d.immo.biens.find((x) => x.societeId === c.societeId && x.statut !== "Annulé" && (x.code.toUpperCase() === n || (x.serie && x.serie.toUpperCase() === n)));
  if (!b || b.statut === "Sorti") return { d: majCampagne(d, campagneId, (x) => (x.enTrop.includes(n) ? x : { ...x, enTrop: [...x.enTrop, n] })), message: `${n} n'est pas au registre : noté en trop.` };
  if (c.lignes.some((l) => l.bienId === b.id)) return { d: pointerBien(d, campagneId, b.id, "Présent", "", par), message: `${b.designation} : présent.`, bienId: b.id };
  return { d: majCampagne(d, campagneId, (x) => ({ ...x, lignes: [...x.lignes, { bienId: b.id, etat: "Mal localisé", note: "Trouvé hors de son site", par }] })), message: `${b.designation} est affecté ailleurs : mal localisé.`, bienId: b.id };
}
export function terminerCampagne<T extends EtatFinance>(d: T, id: string, signataires: string, par: string): T {
  const x = majCampagne(d, id, (c) => ({ ...c, statut: "Terminée", lignes: c.lignes.map((l) => (l.etat === "À contrôler" ? { ...l, etat: "Absent", note: "Non retrouvé" } : l)), pv: { date: TODAY, signataires } }));
  const c = x.immo.campagnes.find((y) => y.id === id)!;
  return { ...x, compta: auditer(x.compta, par, "Inventaire terminé", c.numero, `${c.lignes.length} biens contrôlés, signé par ${signataires}`) };
}
/** Régularisation proposée pour un écart : dépose une demande ou transfère, jamais de modification automatique. */
export function traiterEcart<T extends EtatFinance>(d: T, campagneId: string, bienId: string, par: string): Retour<T> {
  const c = d.immo.campagnes.find((x) => x.id === campagneId)!;
  const l = c.lignes.find((x) => x.bienId === bienId)!;
  const b = bienDe(d.immo, bienId);
  const r = l.etat === "Mal localisé"
    ? demander(d, { bienId, type: "Transfert", motif: `Inventaire ${c.numero} : bien trouvé sur un autre site`, donnees: { agenceId: c.agenceId || b.agenceId, service: b.affectation.service, responsable: b.affectation.responsable, centre: b.affectation.centre } }, par)
    : demander(d, { bienId, type: l.etat === "Absent" ? "Perte" : "Rebut", motif: `Inventaire ${c.numero} : ${l.note ?? l.etat.toLowerCase()}`, donnees: { date: TODAY } }, par);
  if (r.erreurs.length) return r;
  return { d: majCampagne(r.d, campagneId, (x) => ({ ...x, lignes: x.lignes.map((y) => (y.bienId === bienId ? { ...y, traite: r.d.immo.demandes[0].numero } : y)) })), erreurs: [] };
}

/* ---------- Contrôles et tableaux annexes ---------- */

/** Rapprochement permanent entre le registre et les comptes de la classe 2. */
export function controleRegistre(d: EtatFinance, societeId: string, exerciceId: string) {
  const s = soldes(d.compta, societeId, { exerciceId });
  const registre = new Map<string, number>();
  const plus = (k: string, v: number) => k && registre.set(k, (registre.get(k) ?? 0) + v);
  for (const b of d.immo.biens) {
    if (b.societeId !== societeId || b.principal || b.statut === "Sorti" || b.statut === "Annulé") continue;
    const f = familleDe(d.immo, b);
    plus(b.statut === "En cours" ? f.compteEnCours : f.compteImmo, b.valeur);
    plus(f.compteAmort, -cumulComptabilise(b));
    plus(f.compteDepreciation, -b.depreciation);
  }
  for (const a of d.immo.avances) if (a.societeId === societeId && !a.imputee) plus("252", a.montant);
  const comptes = new Set([...registre.keys(), ...[...s.keys()].filter((k) => k.startsWith("2"))]);
  return [...comptes].sort().map((compte) => {
    const r = registre.get(compte) ?? 0, g = s.get(compte)?.solde ?? 0;
    return { compte, registre: r, comptabilite: g, ecart: r - g };
  }).filter((l) => l.registre || l.comptabilite);
}

export type LigneVariation = { cle: string; libelle: string; ouverture: number; plus: number; virement: number; moins: number; cloture: number };
const dansExo = (x: string, e: { debut: string; fin: string }) => x >= e.debut && x <= e.fin;
/** Tableaux de variation (notes annexes) : valeurs brutes, amortissements et dépréciations par famille. */
export function variations(i: Immo, societeId: string, exo: { debut: string; fin: string }) {
  const bruts = new Map<string, LigneVariation>(), amorts = new Map<string, LigneVariation>(), deps = new Map<string, LigneVariation>();
  const get = (m: Map<string, LigneVariation>, cle: string, libelle: string) => { let l = m.get(cle); if (!l) m.set(cle, (l = { cle, libelle, ouverture: 0, plus: 0, virement: 0, moins: 0, cloture: 0 })); return l; };
  const EN_COURS = "Immobilisations en cours";
  for (const b of i.biens) {
    if (b.societeId !== societeId || b.principal || b.statut === "Annulé" || b.acquisition > exo.fin) continue;
    const sortiAvant = b.sortie && b.sortie.date < exo.debut;
    if (sortiAvant) continue;
    const f = familleDe(i, b);
    const sorti = b.sortie && dansExo(b.sortie.date, exo);
    const mv = b.mouvements.filter((m) => dansExo(m.date, exo));
    const ajust = somme(mv.filter((m) => m.type === "Ajustement de valeur" || m.type === "Réévaluation"), (m) => m.montant);
    const enCoursFin = b.statut === "En cours";
    const service = mv.find((m) => m.type === "Mise en service" && m.pieceId);
    const reclass = mv.find((m) => m.type === "Reclassement");
    const nouveau = dansExo(b.acquisition, exo) && !b.mouvements.some((m) => m.type === "Reprise de données") && !(b.mouvements[0]?.type === "Décomposition" && b.ouverture > 0);
    const fam = get(bruts, f.id, f.nom);
    const depart = service || enCoursFin ? get(bruts, "en-cours", EN_COURS) : reclass?.de ? get(bruts, reclass.de, i.familles.find((x) => x.id === reclass.de)!.nom) : fam;
    const initiale = b.valeur - ajust;
    if (nouveau) depart.plus += initiale; else depart.ouverture += initiale;
    if (service || reclass?.de) { depart.virement -= initiale; fam.virement += initiale; }
    (enCoursFin ? depart : fam).plus += ajust;
    if (sorti) (enCoursFin ? depart : fam).moins += b.valeur;
    else (enCoursFin ? depart : fam).cloture += b.valeur;

    const a = get(amorts, f.id, f.nom);
    const annuel = somme(Object.entries(b.dotations).filter(([m]) => m >= exo.debut.slice(0, 7) && m <= exo.fin.slice(0, 7)), ([, v]) => v);
    const avant = b.ouverture + somme(Object.entries(b.dotations).filter(([m]) => m < exo.debut.slice(0, 7)), ([, v]) => v);
    const aOuv = reclass?.de ? get(amorts, reclass.de, i.familles.find((x) => x.id === reclass.de)!.nom) : a;
    aOuv.ouverture += avant;
    if (reclass?.de) { aOuv.virement -= avant; a.virement += avant; }
    const fin = sorti ? b.sortie!.amortissements : avant + annuel;
    a.plus += fin - avant;
    if (sorti) a.moins += fin; else a.cloture += fin;

    const p = get(deps, f.id, f.nom);
    const dots = somme(mv.filter((m) => m.type === "Dépréciation"), (m) => m.montant), reps = -somme(mv.filter((m) => m.type === "Reprise de dépréciation"), (m) => m.montant);
    p.ouverture += b.depreciation - dots + reps;
    p.plus += dots;
    p.moins += reps + (sorti ? b.depreciation : 0);
    p.cloture += sorti ? 0 : b.depreciation;
  }
  const ordre = [...i.familles.map((f) => f.id), "en-cours"];
  const trier = (m: Map<string, LigneVariation>) => [...m.values()].filter((l) => l.ouverture || l.plus || l.moins || l.cloture || l.virement).sort((a, b) => ordre.indexOf(a.cle) - ordre.indexOf(b.cle));
  return { bruts: trier(bruts), amortissements: trier(amorts), depreciations: trier(deps) };
}
/** Sorties de l'exercice avec plus ou moins-value. */
export const sortiesExercice = (i: Immo, societeId: string, exo: { debut: string; fin: string }) =>
  i.biens.filter((b) => b.societeId === societeId && b.sortie && dansExo(b.sortie.date, exo) && !(b.parentId && bienDe(i, b.parentId)?.sortie?.date === b.sortie.date && bienDe(i, b.parentId)?.statut === "Sorti"))
    .map((b) => {
      const enf = b.principal ? i.biens.filter((x) => x.parentId === b.id && x.sortie?.date === b.sortie!.date) : [b];
      const vnc = somme(enf, (x) => x.sortie!.vnc), am = somme(enf, (x) => x.sortie!.amortissements), valeur = somme(enf, (x) => x.valeur), dep = somme(enf, (x) => x.sortie!.depreciation);
      return { bien: b, valeur, amortissements: am, depreciation: dep, vnc, prix: b.sortie!.prix, resultat: b.sortie!.prix - vnc };
    });

/** Dotations prévisionnelles des prochains exercices, par famille. */
export function previsionsDotations(i: Immo, societeId: string, annees: number[]) {
  return i.familles.map((f) => {
    const biens = i.biens.filter((b) => b.societeId === societeId && b.familleId === f.id && b.statut === "En service" && !b.principal);
    const plafond = (b: Bien, n: number) => Math.min(n, b.valeur - b.residuelle - b.depreciation);
    return { famille: f, montants: annees.map((a) => somme(biens, (b) => Math.max(0, plafond(b, cumulTheorique(b, `${a + 1}-01-01`, true)) - Math.max(b.ouverture, plafond(b, cumulTheorique(b, `${a}-01-01`, true)))))) };
  }).filter((l) => l.montants.some((m) => m > 0));
}
export function indicateursImmo(i: Immo, societeId: string, exo: { debut: string; fin: string }) {
  const biens = i.biens.filter((b) => b.societeId === societeId);
  const actifs = biens.filter((b) => !b.parentId && (b.statut === "En service" || b.statut === "En cours"));
  const v = actifs.map((b) => valeursBien(b, biens));
  const valeur = somme(v, (x) => x.valeur), amort = somme(v, (x) => x.amortissements);
  const amortissable = somme(biens.filter((b) => !b.principal && b.statut === "En service" && b.segments.length > 0 && b.segments.at(-1)!.methode !== "Non amortissable"), (b) => b.valeur);
  return {
    nombre: actifs.length, valeur, amortissements: amort, vnc: somme(v, (x) => x.vnc), vetuste: amortissable ? amort / amortissable : 0,
    dotations: somme(biens, (b) => somme(Object.entries(b.dotations).filter(([m]) => m >= exo.debut.slice(0, 7) && m <= exo.fin.slice(0, 7)), ([, x]) => x)),
    investissements: somme(biens.filter((b) => !b.principal && dansExo(b.acquisition, exo) && b.mouvements[0]?.type === "Acquisition" && b.statut !== "Annulé"), (b) => b.valeur),
    cessions: somme(sortiesExercice(i, societeId, exo), (s) => s.prix),
    amortis: biens.filter((b) => totalementAmorti(b, familleDe(i, b))), enCoursAnciens: biens.filter((b) => b.statut === "En cours" && b.acquisition < addDays(TODAY, -180)), sansLieu: actifs.filter((b) => !b.affectation.service || !b.affectation.responsable),
  };
}
