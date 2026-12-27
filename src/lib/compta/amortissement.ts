/**
 * Calcul des amortissements. Le plan d'un bien est une suite de tranches : une révision, une dépréciation
 * ou une réévaluation ouvre une nouvelle tranche et ne modifie jamais le passé (recalcul prospectif).
 * Les durées se comptent en mois de 30 jours (année de 360 jours).
 */
import { TODAY, addDays } from "../format";
import { listeMois, moisSuivant, somme } from "./moteur";
import type { Bien, Exercice, FamilleImmo, ParametresSociete, Segment } from "./types";

/** Jours entre deux dates (fin exclue), en mois de 30 jours. */
export function jours360(a: string, b: string) {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, jb] = b.split("-").map(Number);
  return (yb - ya) * 360 + (mb - ma) * 30 + (Math.min(jb, 30) - Math.min(da, 30));
}
const min = (a: string, b: string) => (a < b ? a : b);
export const debutMois = (d: string) => `${d.slice(0, 7)}-01`;
/** Date de départ du calcul : le mois entier (convention « Mois ») ou le jour exact. */
export const departAmortissement = (date: string, convention: Bien["convention"]) => (convention === "Mois" ? debutMois(date) : date);

type Contexte = Pick<Bien, "unites">;

/** Amortissement cumulé (non arrondi) d'une tranche, du début jusqu'à une date exclue. */
function cumulSegment(s: Segment, fin: string, b: Contexte, prevision: boolean): number {
  if (s.methode === "Non amortissable" || s.duree <= 0 || s.base <= 0 || fin <= s.debut) return 0;
  const total = s.duree * 30;
  const ecoules = Math.min(total, Math.max(0, jours360(s.debut, fin)));
  if (s.methode === "Linéaire") return (s.base * ecoules) / total;
  if (s.methode === "Unités d'œuvre") {
    const u = b.unites;
    if (!u) return 0;
    const avant = somme(Object.entries(u.releves).filter(([m]) => `${m}-01` < debutMois(s.debut)), ([, q]) => q);
    const capacite = Math.max(1, u.total - avant);
    const faits = somme(Object.entries(u.releves).filter(([m]) => `${m}-01` >= debutMois(s.debut) && `${m}-01` < fin), ([, q]) => q);
    if (!prevision) return (s.base * Math.min(capacite, faits)) / capacite;
    // Prévision : le potentiel restant est réparti sur la durée restante.
    const dernier = Object.keys(u.releves).sort().at(-1);
    const finReleves = dernier ? `${moisSuivant(dernier)}-01` : s.debut;
    if (fin <= finReleves) return (s.base * Math.min(capacite, faits)) / capacite;
    const resteJours = Math.max(30, total - jours360(s.debut, finReleves));
    const prevu = Math.max(0, capacite - faits) * Math.min(1, jours360(finReleves, fin) / resteJours);
    return (s.base * Math.min(capacite, faits + prevu)) / capacite;
  }
  // Dégressif : annuité = VNC × taux ; passage au linéaire dès que l'annuité linéaire sur la durée restante est supérieure.
  let vnc = s.base;
  let cumul = 0;
  let pos = 0;
  let debut = s.debut;
  while (pos < ecoules) {
    const finAnnee = `${Number(debut.slice(0, 4)) + 1}-01-01`;
    const joursAnnee = Math.min(total - pos, jours360(debut, finAnnee));
    const resteAns = (total - pos) / 360;
    const taux = Math.max(s.taux, 1 / resteAns);
    const annuite = Math.min(vnc, vnc * taux * (joursAnnee / 360));
    const jours = Math.min(joursAnnee, ecoules - pos);
    cumul += (annuite * jours) / joursAnnee;
    vnc -= annuite;
    pos += joursAnnee;
    debut = finAnnee;
  }
  return cumul;
}

/** Amortissements cumulés théoriques d'un bien à une date exclue, arrondis au franc. */
export function cumulTheorique(b: Bien, fin: string, prevision = false): number {
  let t = b.ouverture;
  b.segments.forEach((s, i) => {
    const borne = b.segments[i + 1]?.debut;
    t += cumulSegment(s, borne ? min(fin, borne) : fin, b, prevision);
  });
  return Math.round(t);
}
export const cumulComptabilise = (b: Bien) => b.ouverture + somme(Object.values(b.dotations), (x) => x);
/** Composants d'une fiche principale, ou le bien lui-même. */
export const feuilles = (b: Bien, biens: Bien[]) => (b.principal ? biens.filter((x) => x.parentId === b.id) : [b]);
/** Valeurs comptables actuelles d'une fiche (agrégées pour un bien à composants). */
export function valeursBien(b: Bien, biens: Bien[]) {
  const f = feuilles(b, biens).filter((x) => x.statut !== "Sorti" && x.statut !== "Annulé");
  const valeur = somme(f, (x) => x.valeur);
  const amortissements = somme(f, cumulComptabilise);
  const depreciation = somme(f, (x) => x.depreciation);
  return { valeur, amortissements, depreciation, vnc: valeur - amortissements - depreciation };
}
export const totalementAmorti = (b: Bien, famille?: FamilleImmo) =>
  b.statut === "En service" && !b.principal && famille?.methode !== "Non amortissable" && b.segments.length > 0 && b.segments.at(-1)!.methode !== "Non amortissable" && cumulComptabilise(b) + b.depreciation >= b.valeur - b.residuelle;

/** Premier mois dont la dotation n'est pas encore comptabilisée. */
export function premierMois(b: Bien) {
  const depart = [b.dateOuverture, b.segments[0]?.debut].filter(Boolean).sort()[0] as string | undefined;
  return (b.segments[0]?.debut ?? depart ?? b.service ?? TODAY).slice(0, 7);
}
/** Dotations restant à passer jusqu'à un mois inclus ; jamais avant la mise en service, jamais deux fois. */
export function dotationsAPasser(b: Bien, jusqua: string): { mois: string; montant: number }[] {
  if (b.statut !== "En service" || b.principal || !b.service || !b.segments.length) return [];
  const r: { mois: string; montant: number }[] = [];
  const debut = premierMois(b);
  if (debut > jusqua) return [];
  let precedent = cumulComptabilise(b);
  for (const mois of listeMois(`${debut}-01`, `${jusqua}-01`)) {
    if (b.dotations[mois] !== undefined) continue;
    const cumul = Math.min(cumulTheorique(b, `${moisSuivant(mois)}-01`), b.valeur - b.residuelle - b.depreciation);
    const montant = Math.max(0, cumul - precedent);
    if (montant > 0 || b.segments.at(-1)!.methode === "Unités d'œuvre") r.push({ mois, montant });
    precedent += montant;
  }
  return r.filter((x) => x.montant > 0);
}

export type LignePlan = { libelle: string; debut: string; fin: string; base: number; taux: number; dotation: number; cumul: number; vnc: number; comptabilise: boolean };
/** Plan d'amortissement complet par exercice (passé comptabilisé et prévision). */
export function planAmortissement(b: Bien, exercices: Exercice[] = []): LignePlan[] {
  if (!b.segments.length || b.principal) return [];
  const der = b.segments.at(-1)!;
  if (b.segments.every((s) => s.methode === "Non amortissable")) return [];
  const jours = der.duree * 30;
  const finMois = moisSuivant(der.debut.slice(0, 7), Math.ceil(jours / 30) + 1);
  const r: LignePlan[] = [];
  let cumul = b.ouverture;
  if (b.ouverture) r.push({ libelle: "Antérieur repris", debut: b.service ?? b.acquisition, fin: b.dateOuverture ?? b.segments[0].debut, base: b.valeur - b.residuelle, taux: 0, dotation: b.ouverture, cumul, vnc: b.valeur - cumul, comptabilise: true });
  let debut = b.segments[0].debut;
  for (let i = 0; i < 80 && debut < `${finMois}-01`; i++) {
    const exo = exercices.find((e) => e.debut <= debut && e.fin >= debut);
    const fin = exo ? exo.fin : `${debut.slice(0, 4)}-12-31`;
    const apres = addDays(fin, 1);
    const c = Math.min(cumulTheorique(b, apres, true), b.valeur - b.residuelle);
    const dotation = c - cumul;
    if (dotation > 0) {
      const seg = [...b.segments].reverse().find((s) => s.debut <= fin) ?? b.segments[0];
      r.push({
        libelle: exo && (exo.debut.slice(5) !== "01-01" || exo.fin.slice(5) !== "12-31") ? `${exo.debut.slice(0, 7)} → ${exo.fin.slice(0, 7)}` : debut.slice(0, 4), debut, fin, base: seg.base, taux: seg.methode === "Dégressif" ? seg.taux : 12 / seg.duree,
        dotation, cumul: c, vnc: b.valeur - c - b.depreciation, comptabilise: listeMois(debut, fin).every((m) => b.dotations[m] !== undefined || `${m}-01` < debutMois(b.segments[0].debut)),
      });
    }
    cumul = c;
    debut = apres;
  }
  return r;
}

/** Coefficient du dégressif selon la durée, puis taux annuel. */
export function tauxDegressif(p: ParametresSociete, dureeMois: number) {
  const ans = dureeMois / 12;
  const coef = (p.coefficients.find((c) => ans <= c.jusqua) ?? p.coefficients.at(-1))?.coefficient ?? 1.5;
  return { coefficient: coef, taux: Math.min(1, coef / ans) };
}
export function nouveauSegment(b: Pick<Bien, "convention">, p: ParametresSociete, date: string, base: number, duree: number, methode: Segment["methode"]): Segment {
  return { debut: departAmortissement(date, b.convention), base: Math.max(0, base), duree, methode, taux: methode === "Dégressif" ? tauxDegressif(p, duree).taux : 0 };
}
/** Mois d'utilisation restants d'un bien à une date. */
export function dureeRestante(b: Bien, date: string) {
  const s = b.segments.at(-1);
  return s ? Math.max(0, Math.ceil((s.duree * 30 - Math.max(0, jours360(s.debut, date))) / 30)) : 0;
}

/** Dotation fiscale linéaire d'une année civile, sur la durée fiscale du pays. */
export function dotationFiscale(b: Bien, famille: FamilleImmo, pays: string, annee: number) {
  const duree = famille.fiscale[pays] ?? famille.duree;
  if (!b.service || !duree || famille.methode === "Non amortissable") return 0;
  const depart = departAmortissement(b.service, b.convention);
  const cumul = (fin: string) => ((b.valeur - b.residuelle) * Math.min(duree * 30, Math.max(0, jours360(depart, fin)))) / (duree * 30);
  return Math.round(cumul(`${annee + 1}-01-01`)) - Math.round(cumul(`${annee}-01-01`));
}
