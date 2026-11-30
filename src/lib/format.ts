/** Date de référence des données de démonstration (pas d'horloge réelle : rendu stable). */
export const TODAY = "2026-11-16";

const group = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export const nombre = (n: number) => (n < 0 ? "−" : "") + group(Math.abs(n));
export const fcfa = (n: number) => `${nombre(n)} FCFA`;
/** Nombre avec décimales (heures, quantités) : 7,5 */
export const decimal = (n: number, chiffres = 1) => (Math.round(n * 10 ** chiffres) / 10 ** chiffres).toString().replace(".", ",");

/** Montant abrégé : 12,4 M FCFA */
export function fcfaCourt(n: number) {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2).replace(".", ",")} Md FCFA`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1).replace(".", ",")} M FCFA`;
  if (abs >= 1e3) return `${Math.round(n / 1e3)} k FCFA`;
  return fcfa(n);
}

export const pct = (n: number) => `${(n * 100).toFixed(1).replace(".", ",")} %`;
/** Taux simple : 19,25 % ou 10 % */
export const taux = (n: number) => `${(Math.round(n * 10000) / 100).toString().replace(".", ",")} %`;

export function date(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
export const JOURS_COURTS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];

export const moisCourt = (ym: string) => MOIS[Number(ym.slice(5, 7)) - 1];
export const dateCourte = (iso: string) => `${Number(iso.slice(8, 10))} ${MOIS[Number(iso.slice(5, 7)) - 1]}`;
/** 0 = lundi … 6 = dimanche */
export const jourSemaine = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
export const dateLongue = (iso: string) =>
  `${JOURS[jourSemaine(iso)]} ${Number(iso.slice(8, 10))} ${MOIS_LONGS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const diffDays = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export const lundiDe = (iso: string) => addDays(iso, -jourSemaine(iso));
export const maxDate = (a: string, b: string) => (a > b ? a : b);

/** Jours fériés à date fixe (Cameroun) ; les fêtes mobiles sont à ajouter au paramétrage. */
const FERIES_FIXES = ["01-01", "02-11", "05-01", "05-20", "08-15", "12-25"];
export const estFerie = (iso: string) => FERIES_FIXES.includes(iso.slice(5));
export const estOuvre = (iso: string) => jourSemaine(iso) < 5 && !estFerie(iso);

/** Nombre de jours ouvrés entre deux dates incluses. */
export function joursOuvres(debut: string, fin: string) {
  let n = 0;
  for (let d = debut; d <= fin; d = addDays(d, 1)) if (estOuvre(d)) n++;
  return n;
}

export const initiales = (nom: string) =>
  nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join("").toUpperCase();

/* ---------- Montant en toutes lettres (factures) ---------- */

const UNITES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const DIZAINES = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

function moinsDeCent(n: number): string {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10);
  let u = n % 10;
  if (d === 7 || d === 9) u += 10;
  const base = DIZAINES[d];
  if (u === 0) return d === 8 ? "quatre-vingts" : base;
  if ((u === 1 || u === 11) && d < 8) return `${base} et ${UNITES[u]}`;
  return `${base}-${UNITES[u]}`;
}
function moinsDeMille(n: number): string {
  const c = Math.floor(n / 100);
  const r = n % 100;
  const centaines = c === 0 ? "" : c === 1 ? "cent" : `${UNITES[c]} cent${r === 0 ? "s" : ""}`;
  if (r === 0) return centaines || "zéro";
  return centaines ? `${centaines} ${moinsDeCent(r)}` : moinsDeCent(r);
}

/** 1 250 300 → « un million deux cent cinquante mille trois cents » */
export function enLettres(montant: number): string {
  let n = Math.round(Math.abs(montant));
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const echelles: [number, string, string][] = [[1e9, "milliard", "milliards"], [1e6, "million", "millions"]];
  for (const [valeur, sg, pl] of echelles) {
    const q = Math.floor(n / valeur);
    if (q) parts.push(`${moinsDeMille(q)} ${q > 1 ? pl : sg}`);
    n %= valeur;
  }
  const milliers = Math.floor(n / 1000);
  if (milliers) parts.push(milliers === 1 ? "mille" : `${moinsDeMille(milliers).replace(/cents$/, "cent").replace(/vingts$/, "vingt")} mille`);
  n %= 1000;
  if (n) parts.push(moinsDeMille(n));
  return parts.join(" ");
}

/* ---------- Montants multi-devises ---------- */

const SYMBOLES: Record<string, string> = { XAF: "FCFA", XOF: "FCFA", EUR: "€", USD: "$" };

/**
 * Montant dans une devise. Le franc CFA s'écrit « FCFA » sur les documents d'un pays ;
 * dans une vue qui mélange plusieurs devises, on affiche le code (XAF, XOF) pour lever l'ambiguïté.
 */
export function montant(n: number, devise = "XAF", afficherCode = false) {
  const unite = afficherCode ? devise : (SYMBOLES[devise] ?? devise);
  const decimales = devise === "EUR" || devise === "USD";
  const valeur = decimales ? (Math.round(n * 100) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/ /g, " ") : nombre(n);
  return `${valeur} ${unite}`;
}

/** Montant abrégé : 12,4 M XAF */
export function montantCourt(n: number, devise = "XAF", afficherCode = true) {
  const unite = afficherCode ? devise : (SYMBOLES[devise] ?? devise);
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2).replace(".", ",")} Md ${unite}`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1).replace(".", ",")} M ${unite}`;
  if (abs >= 1e3) return `${Math.round(n / 1e3)} k ${unite}`;
  return `${Math.round(n)} ${unite}`;
}

/** Date et heure courantes au format ISO local (pour l'atelier). */
export const maintenant = () => {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  return `${TODAY}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const heure = (iso: string) => iso.slice(11, 16);
