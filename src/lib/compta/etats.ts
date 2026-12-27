/**
 * États financiers SYSCOHADA : bilan, compte de résultat, tableau des flux, notes annexes,
 * et états de pilotage (balance âgée, prévision de trésorerie, analytique).
 * Les modèles et les références de lignes doivent être relus par un expert-comptable avant la mise en production.
 */
import { TODAY, addDays, diffDays } from "../format";
import { arrondi, exerciceDe, intitule, parametresDe, piecesDe, postesOuverts, somme, soldes, tiersDe, type Solde } from "./moteur";
import type { Compta, Exercice, SystemeComptable } from "./types";

type Soldes = Map<string, Solde>;
/** Signe attendu d'un compte placé sur une ligne : « D » ne prend que les soldes débiteurs, « C » que les créditeurs. */
type Regle = string;
const correspond = (compte: string, regles: Regle[]) => regles.some((r) => compte.startsWith(r.replace(/[DC]$/, "")));
const prefixe = (r: Regle) => r.replace(/[DC]$/, "");

export type LigneEtat = { ref: string; libelle: string; note?: string; niveau: "ligne" | "total" | "titre"; brut?: number; amort?: number; net: number; n1: number; /** préfixes de comptes, pour ouvrir le grand livre */ comptes?: string[] };
export type Bilan = { actif: LigneEtat[]; passif: LigneEtat[]; totalActif: number; totalPassif: number; nonAffectes: { compte: string; solde: number }[]; resultat: number };

/* ---------- Bilan ---------- */

type DefActif = [ref: string, libelle: string, bruts: Regle[], amorts: Regle[], note?: string];
const ACTIF_IMMO_INC: DefActif[] = [
  ["AE", "Frais de développement et de prospection", ["211"], ["2811", "2911"], "3"],
  ["AF", "Brevets, licences, logiciels et droits similaires", ["212", "213", "214"], ["2812", "2813", "2814", "2912", "2913", "2914"], "3"],
  ["AG", "Fonds commercial et droit au bail", ["215", "216"], ["2815", "2816", "2915", "2916"], "3"],
  ["AH", "Autres immobilisations incorporelles", ["217", "218", "219"], ["2817", "2818", "2917", "2918", "2919"], "3"],
];
const ACTIF_IMMO_CORP: DefActif[] = [
  ["AJ", "Terrains", ["22"], ["282", "292"], "3"],
  ["AK", "Bâtiments", ["231", "232", "233", "2391"], ["2831", "2832", "2833", "2931", "2932", "2933"], "3"],
  ["AL", "Aménagements, agencements et installations", ["234", "235", "238", "2394"], ["2834", "2835", "2838", "2934", "2935", "2938", "2939"], "3"],
  ["AM", "Matériel, mobilier et actifs biologiques", ["241", "242", "243", "244", "246", "247", "248", "2491", "2494", "2496"], ["2841", "2842", "2843", "2844", "2846", "2847", "2848", "2941", "2942", "2943", "2944", "2946", "2947", "2948", "2949"], "3"],
  ["AN", "Matériel de transport", ["245", "2495"], ["2845", "2945"], "3"],
];
const ACTIF_AVANCES: DefActif[] = [["AP", "Avances et acomptes versés sur immobilisations", ["251", "252"], ["295"], "3"]];
const ACTIF_FIN: DefActif[] = [["AR", "Titres de participation", ["26"], ["296"], "4"], ["AS", "Autres immobilisations financières", ["27"], ["297"], "4"]];
const ACTIF_CIRC: DefActif[] = [
  ["BA", "Actif circulant HAO", ["485D", "488D"], ["498"], "5"],
  ["BB", "Stocks et en-cours", ["31", "32", "33", "34", "35", "36", "37", "38"], ["39"], "6"],
  ["BH", "Fournisseurs, avances versées", ["409D"], ["490"], "17"],
  ["BI", "Clients", ["411D", "412D", "413D", "414D", "415D", "416D", "418D"], ["491"], "7"],
  ["BJ", "Autres créances", ["185D", "401D", "402D", "42D", "43D", "44D", "45D", "46D", "471D", "472D", "474D", "476D"], ["492", "493", "494", "495", "496", "497"], "8"],
];
const ACTIF_TRESO: DefActif[] = [
  ["BQ", "Titres de placement", ["50"], ["590"], "9"], ["BR", "Valeurs à encaisser", ["51D"], ["591"], "10"],
  ["BS", "Banques, caisses et assimilés", ["52D", "53D", "54D", "55D", "57D", "58D"], ["592", "593", "594"], "11"],
];
const ECART_ACTIF: DefActif[] = [["BU", "Écarts de conversion, actif", ["478"], [], "12"]];

type DefPassif = [ref: string, libelle: string, regles: Regle[], note?: string];
const CAPITAUX: DefPassif[] = [
  ["CA", "Capital", ["101", "102", "103", "104"], "13"], ["CB", "Apporteurs, capital non appelé (−)", ["109"], "13"], ["CD", "Primes liées au capital social", ["105"], "14"],
  ["CE", "Écarts de réévaluation", ["106"], "3"], ["CF", "Réserves indisponibles", ["111", "112", "113"], "14"], ["CG", "Réserves libres", ["118"], "14"], ["CH", "Report à nouveau", ["12", "130"], "14"],
];
const CAPITAUX_2: DefPassif[] = [["CL", "Subventions d'investissement", ["14"], "15"], ["CM", "Provisions réglementées", ["15"], "15"]];
const DETTES_FIN: DefPassif[] = [["DA", "Emprunts et dettes financières diverses", ["16", "181", "184"], "16"], ["DB", "Dettes de location-acquisition", ["17"], "16"], ["DC", "Provisions pour risques et charges", ["19"], "16"]];
const PASSIF_CIRC: DefPassif[] = [
  ["DH", "Dettes circulantes HAO", ["481C", "482C", "484C"], "5"], ["DI", "Clients, avances reçues", ["419C"], "7"], ["DJ", "Fournisseurs d'exploitation", ["401C", "402C", "408C"], "17"],
  ["DK", "Dettes fiscales et sociales", ["42C", "43C", "44C"], "18"], ["DM", "Autres dettes", ["185C", "411C", "412C", "416C", "418C", "45C", "46C", "471C", "472C", "474C", "477C"], "19"], ["DN", "Provisions pour risques à court terme", ["499", "599"], "19"],
];
const PASSIF_TRESO: DefPassif[] = [["DQ", "Banques, crédits d'escompte", ["565C", "564C"], "20"], ["DR", "Banques, établissements financiers et crédits de trésorerie", ["52C", "53C", "54C", "55C", "561C", "57C", "58C", "51C"], "20"]];
const ECART_PASSIF: DefPassif[] = [["DV", "Écarts de conversion, passif", ["479"], "12"]];

/** Soldes débiteurs et créditeurs d'un compte, séparés tiers par tiers pour les comptes collectifs. */
function decoupe(s: Solde): { d: number; c: number } {
  if (!s.tiers.size) return s.solde >= 0 ? { d: s.solde, c: 0 } : { d: 0, c: -s.solde };
  let d = 0, c = 0, vu = 0;
  for (const v of s.tiers.values()) { if (v > 0) d += v; else c -= v; vu += v; }
  const reste = s.solde - vu;
  return reste >= 0 ? { d: d + reste, c } : { d, c: c - reste };
}
function prendre(s: Soldes, regles: Regle[], sens: 1 | -1, vus?: Set<string>) {
  let t = 0;
  for (const x of s.values()) {
    const r = regles.filter((y) => x.compte.startsWith(prefixe(y))).sort((a, b) => prefixe(b).length - prefixe(a).length)[0];
    if (!r) continue;
    const fin = r.at(-1);
    const { d, c } = decoupe(x);
    if (fin === "D") { t += d; vus?.add(`${x.compte}D`); } else if (fin === "C") { t += c; vus?.add(`${x.compte}C`); } else { t += x.solde * sens; vus?.add(`${x.compte}D`).add(`${x.compte}C`); }
  }
  return t;
}
export const resultatNet = (s: Soldes) => -somme([...s.values()].filter((x) => /^[678]/.test(x.compte)), (x) => x.solde);

/** Bilan d'un exercice, avec la comparaison de l'exercice précédent. */
export function bilan(s: Soldes, s1: Soldes | null): Bilan {
  const vus = new Set<string>();
  const ligneA = ([ref, libelle, bruts, amorts, note]: DefActif): LigneEtat => {
    const brut = prendre(s, bruts, 1, vus), amort = prendre(s, amorts, -1, vus);
    return { ref, libelle, note, niveau: "ligne", brut, amort, net: brut - amort, n1: s1 ? prendre(s1, bruts, 1) - prendre(s1, amorts, -1) : 0, comptes: [...bruts, ...amorts].map(prefixe) };
  };
  const ligneP = ([ref, libelle, regles, note]: DefPassif): LigneEtat => ({ ref, libelle, note, niveau: "ligne", net: prendre(s, regles, -1, vus), n1: s1 ? prendre(s1, regles, -1) : 0, comptes: regles.map(prefixe) });
  const total = (ref: string, libelle: string, l: LigneEtat[], niveau: LigneEtat["niveau"] = "total"): LigneEtat => ({ ref, libelle, niveau, brut: somme(l, (x) => x.brut ?? 0), amort: somme(l, (x) => x.amort ?? 0), net: somme(l, (x) => x.net), n1: somme(l, (x) => x.n1) });

  const inc = ACTIF_IMMO_INC.map(ligneA), corp = ACTIF_IMMO_CORP.map(ligneA), av = ACTIF_AVANCES.map(ligneA), fin = ACTIF_FIN.map(ligneA), circ = ACTIF_CIRC.map(ligneA), tr = ACTIF_TRESO.map(ligneA), ec = ECART_ACTIF.map(ligneA);
  const ad = total("AD", "Immobilisations incorporelles", inc, "titre"), ai = total("AI", "Immobilisations corporelles", corp, "titre"), aq = total("AQ", "Immobilisations financières", fin, "titre");
  const az = total("AZ", "Total actif immobilisé", [ad, ai, ...av, aq]), bk = total("BK", "Total actif circulant", circ), bt = total("BT", "Total trésorerie, actif", tr);
  const bz = total("BZ", "Total général", [az, bk, bt, ...ec]);
  const actif = [ad, ...inc, ai, ...corp, ...av, aq, ...fin, az, ...circ, bk, ...tr, bt, ...ec, bz];

  const cap = CAPITAUX.map(ligneP), cap2 = CAPITAUX_2.map(ligneP), df = DETTES_FIN.map(ligneP), pc = PASSIF_CIRC.map(ligneP), pt = PASSIF_TRESO.map(ligneP), ep = ECART_PASSIF.map(ligneP);
  // Avant la clôture, le résultat vient des comptes de gestion ; après, du compte 13.
  const resultat = resultatNet(s) + prendre(s, ["131", "139", "133", "134", "135", "136", "137", "138"], -1, vus);
  const cj: LigneEtat = { ref: "CJ", libelle: "Résultat net de l'exercice", niveau: "ligne", net: resultat, n1: s1 ? resultatNet(s1) + prendre(s1, ["131", "139"], -1) : 0, comptes: ["13", "6", "7", "8"] };
  const cp = total("CP", "Total capitaux propres et ressources assimilées", [...cap, cj, ...cap2]), dd = total("DD", "Total dettes financières et ressources assimilées", df), dfT = total("DF", "Total ressources stables", [cp, dd]);
  const dp = total("DP", "Total passif circulant", pc), dt = total("DT", "Total trésorerie, passif", pt), dz = total("DZ", "Total général", [dfT, dp, dt, ...ep]);
  const passif = [...cap, cj, ...cap2, cp, ...df, dd, dfT, ...pc, dp, ...pt, dt, ...ep, dz];

  const nonAffectes: Bilan["nonAffectes"] = [];
  for (const x of s.values()) {
    if (!/^[1-5]/.test(x.compte) || !x.solde) continue;
    const { d, c } = decoupe(x);
    if ((d && !vus.has(`${x.compte}D`)) || (c && !vus.has(`${x.compte}C`))) nonAffectes.push({ compte: x.compte, solde: x.solde });
  }
  return { actif, passif, totalActif: bz.net, totalPassif: dz.net, nonAffectes, resultat };
}

/* ---------- Compte de résultat ---------- */

type DefResultat = { ref: string; libelle: string; regles?: Regle[]; total?: string[]; note?: string };
/** Produits positifs, charges négatives ; les totaux additionnent les lignes citées. */
const RESULTAT: DefResultat[] = [
  { ref: "TA", libelle: "Ventes de marchandises", regles: ["701"], note: "21" },
  { ref: "RA", libelle: "Achats de marchandises", regles: ["601"], note: "22" },
  { ref: "RB", libelle: "Variation de stocks de marchandises", regles: ["6031"], note: "6" },
  { ref: "XA", libelle: "Marge commerciale", total: ["TA", "RA", "RB"] },
  { ref: "TB", libelle: "Ventes de produits fabriqués", regles: ["702", "703", "704"], note: "21" },
  { ref: "TC", libelle: "Travaux, services vendus", regles: ["705", "706"], note: "21" },
  { ref: "TD", libelle: "Produits accessoires", regles: ["707"], note: "21" },
  { ref: "XB", libelle: "Chiffre d'affaires", total: ["TA", "TB", "TC", "TD"] },
  { ref: "TE", libelle: "Production stockée (ou déstockage)", regles: ["73"], note: "6" },
  { ref: "TF", libelle: "Production immobilisée", regles: ["72"], note: "21" },
  { ref: "TG", libelle: "Subventions d'exploitation", regles: ["71"], note: "21" },
  { ref: "TH", libelle: "Autres produits", regles: ["75"], note: "21" },
  { ref: "TI", libelle: "Transferts de charges d'exploitation", regles: ["781"], note: "12" },
  { ref: "RC", libelle: "Achats de matières premières et fournitures liées", regles: ["602"], note: "22" },
  { ref: "RD", libelle: "Variation de stocks de matières premières", regles: ["6032"], note: "6" },
  { ref: "RE", libelle: "Autres achats", regles: ["604", "605", "608"], note: "22" },
  { ref: "RF", libelle: "Variation de stocks d'autres approvisionnements", regles: ["6033"], note: "6" },
  { ref: "RG", libelle: "Transports", regles: ["61"], note: "23" },
  { ref: "RH", libelle: "Services extérieurs", regles: ["62", "63"], note: "24" },
  { ref: "RI", libelle: "Impôts et taxes", regles: ["64"], note: "25" },
  { ref: "RJ", libelle: "Autres charges", regles: ["65"], note: "26" },
  { ref: "XC", libelle: "Valeur ajoutée", total: ["XB", "RA", "RB", "TE", "TF", "TG", "TH", "TI", "RC", "RD", "RE", "RF", "RG", "RH", "RI", "RJ"] },
  { ref: "RK", libelle: "Charges de personnel", regles: ["66"], note: "27" },
  { ref: "XD", libelle: "Excédent brut d'exploitation", total: ["XC", "RK"] },
  { ref: "TJ", libelle: "Reprises d'amortissements, provisions et dépréciations", regles: ["791", "798", "799"], note: "28" },
  { ref: "RL", libelle: "Dotations aux amortissements, provisions et dépréciations", regles: ["681", "691"], note: "3C et 28" },
  { ref: "XE", libelle: "Résultat d'exploitation", total: ["XD", "TJ", "RL"] },
  { ref: "TK", libelle: "Revenus financiers et assimilés", regles: ["77"], note: "29" },
  { ref: "TL", libelle: "Reprises de provisions et dépréciations financières", regles: ["797"], note: "28" },
  { ref: "TM", libelle: "Transferts de charges financières", regles: ["787"], note: "12" },
  { ref: "RM", libelle: "Frais financiers et charges assimilées", regles: ["67"], note: "29" },
  { ref: "RN", libelle: "Dotations aux provisions et dépréciations financières", regles: ["687", "697"], note: "28" },
  { ref: "XF", libelle: "Résultat financier", total: ["TK", "TL", "TM", "RM", "RN"] },
  { ref: "XG", libelle: "Résultat des activités ordinaires", total: ["XE", "XF"] },
  { ref: "TN", libelle: "Produits des cessions d'immobilisations", regles: ["82"], note: "3D" },
  { ref: "TO", libelle: "Autres produits HAO", regles: ["84", "86", "88"], note: "30" },
  { ref: "RO", libelle: "Valeurs comptables des cessions d'immobilisations", regles: ["81"], note: "3D" },
  { ref: "RP", libelle: "Autres charges HAO", regles: ["83", "85"], note: "30" },
  { ref: "XH", libelle: "Résultat hors activités ordinaires", total: ["TN", "TO", "RO", "RP"] },
  { ref: "RQ", libelle: "Participation des travailleurs", regles: ["87"], note: "30" },
  { ref: "RS", libelle: "Impôts sur le résultat", regles: ["89"] },
  { ref: "XI", libelle: "Résultat net", total: ["XG", "XH", "RQ", "RS"] },
];
export function compteResultat(s: Soldes, s1: Soldes | null): LigneEtat[] {
  const v = new Map<string, { net: number; n1: number }>();
  return RESULTAT.map((d) => {
    const val = d.total ? { net: somme(d.total, (r) => v.get(r)!.net), n1: somme(d.total, (r) => v.get(r)!.n1) } : { net: prendre(s, d.regles!, -1), n1: s1 ? prendre(s1, d.regles!, -1) : 0 };
    v.set(d.ref, val);
    return { ref: d.ref, libelle: d.libelle, note: d.note, niveau: d.total ? "total" : "ligne", ...val, comptes: d.regles?.map(prefixe) };
  });
}

/* ---------- Tableau des flux de trésorerie ---------- */

export type Flux = { lignes: LigneEtat[]; ecart: number };
/**
 * Méthode indirecte. Les soldes d'ouverture sont les à-nouveaux. Les flux d'investissement et de financement
 * sont lus sur les mouvements ; les variations de l'actif et du passif circulants ferment le calcul.
 */
export function fluxTresorerie(s: Soldes): Flux {
  const ouv = (regles: Regle[], sens: 1 | -1 = 1) => sens * somme([...s.values()].filter((x) => correspond(x.compte, regles)), (x) => x.ouverture);
  const fin = (regles: Regle[], sens: 1 | -1 = 1) => sens * somme([...s.values()].filter((x) => correspond(x.compte, regles)), (x) => x.solde);
  const variation = (regles: Regle[]) => fin(regles) - ouv(regles);
  const deb = (regles: Regle[]) => somme([...s.values()].filter((x) => correspond(x.compte, regles)), (x) => x.debit);
  const cre = (regles: Regle[]) => somme([...s.values()].filter((x) => correspond(x.compte, regles)), (x) => x.credit);
  const TRESO = ["50", "51", "52", "53", "54", "55", "56", "57", "58", "59"];
  const za = ouv(TRESO), zh = fin(TRESO);
  const produits = (r: Regle[]) => -fin(r);
  const net = resultatNet(s);
  // Capacité d'autofinancement : résultat sans les charges et produits calculés ni les cessions.
  const fa = net + fin(["68", "69", "85", "81"]) - produits(["791", "797", "798", "799", "86", "82"]);
  const fb = -(variation(["485", "488"]) - (produits(["82"]) ? encaissable(s) : 0)) - variation(["484"]);
  const fc = -variation(["31", "32", "33", "34", "35", "36", "37", "38", "39"]);
  const ACTIF_T = ["409", "411", "412", "414", "415", "416", "418", "49", "185", "476", "478", "471", "472", "474", "4449", "445", "4492", "4487", "421"];
  const fd = -variation(ACTIF_T);
  const PASSIF_T = ["401", "402", "408", "419", "422", "423", "424", "425", "427", "428", "43", "441", "442", "443", "4441", "447", "4486", "448", "45", "462", "466", "477", "479", "499"];
  const dejaVu = (c: string) => correspond(c, ACTIF_T);
  const fe = -somme([...s.values()].filter((x) => correspond(x.compte, PASSIF_T) && !dejaVu(x.compte)), (x) => x.solde - x.ouverture);
  const dettesImmo = -variation(["481", "482"]);
  const inc = deb(["21"]) + deb(["251"]) - virements(s, "21"), corp = deb(["22", "23", "24"]) + deb(["252"]) - virements(s, "corp");
  const location = cre(["17"]), reeval = cre(["1061", "1062"]), apports = cre(["461"]);
  const ff = -inc, fg = -(corp - location - reeval - dettesImmo);
  const fh = -(deb(["26", "27"])), cessionsCorp = produits(["821", "822"]) - encaissable(s), fi = cessionsCorp + produits(["754"]), fj = produits(["826"]);
  const fk = cre(["101", "102", "103", "104", "105"]) - apports, fl = cre(["14"]) - variation(["4494"]), fm = -deb(["101", "103", "104"]), fn = -(deb(["465"]));
  const fo = cre(["16", "181"]), fq = -(deb(["16", "17", "181"]));
  const zb = fa + fb + fc + fd + fe, zc = ff + fg + fh + fi + fj, zd = fk + fl + fm + fn, ze = fo + fq;
  const zg = zb + zc + zd + ze;
  const l = (ref: string, libelle: string, v: number, comptes?: string[]): LigneEtat => ({ ref, libelle, niveau: "ligne", net: v, n1: 0, comptes });
  const t = (ref: string, libelle: string, v: number): LigneEtat => ({ ref, libelle, niveau: "total", net: v, n1: 0 });
  return {
    ecart: za + zg - zh,
    lignes: [
      t("ZA", "Trésorerie nette au début de l'exercice", za),
      l("FA", "Capacité d'autofinancement globale (CAFG)", fa), l("FB", "− Variation de l'actif circulant HAO", fb, ["485", "488"]), l("FC", "− Variation des stocks", fc, ["3"]), l("FD", "− Variation des créances", fd, ["411", "416", "418"]), l("FE", "+ Variation du passif circulant", fe, ["401", "408", "43", "44"]),
      t("ZB", "Flux des activités opérationnelles", zb),
      l("FF", "− Acquisitions d'immobilisations incorporelles", ff, ["21", "251"]), l("FG", "− Acquisitions d'immobilisations corporelles", fg, ["22", "23", "24", "252", "481"]), l("FH", "− Acquisitions d'immobilisations financières", fh, ["26", "27"]), l("FI", "+ Cessions d'immobilisations incorporelles et corporelles", fi, ["82"]), l("FJ", "+ Cessions d'immobilisations financières", fj, ["826"]),
      t("ZC", "Flux des activités d'investissement", zc),
      l("FK", "+ Augmentations de capital", fk, ["10"]), l("FL", "+ Subventions d'investissement reçues", fl, ["14"]), l("FM", "− Prélèvements sur le capital", fm, ["10"]), l("FN", "− Dividendes versés", fn, ["465"]),
      t("ZD", "Flux de financement par les capitaux propres", zd),
      l("FO", "+ Emprunts", fo, ["16"]), l("FQ", "− Remboursements des emprunts", fq, ["16", "17"]),
      t("ZE", "Flux de financement par les capitaux étrangers", ze),
      t("ZF", "Flux des activités de financement", zd + ze), t("ZG", "Variation de la trésorerie nette", zg), t("ZH", "Trésorerie nette à la fin de l'exercice", za + zg),
    ],
  };
}
/** Part des cessions non encore encaissée. */
const encaissable = (s: Soldes) => { const x = [...s.values()].filter((y) => y.compte.startsWith("485")); return somme(x, (y) => y.solde - y.ouverture); };
/** Virements internes du poste immobilisations : mises en service, avances imputées et corrections de valeur. */
function virements(s: Soldes, quoi: "21" | "corp") {
  // Crédits des comptes d'immobilisations en cours et des avances : ils reviennent au débit d'un autre compte du poste.
  const pre = quoi === "21" ? ["219", "251"] : ["229", "239", "249", "252"];
  return somme([...s.values()].filter((x) => correspond(x.compte, pre)), (x) => x.credit);
}

/* ---------- Systèmes allégé et minimal de trésorerie ---------- */

export type Simplifie = { titre: string; lignes: LigneEtat[] }[];
/** Système allégé : mêmes montants, regroupés par grande masse. */
export function etatsAlleges(b: Bilan, r: LigneEtat[]): Simplifie {
  const garde = (l: LigneEtat[], refs: string[]) => refs.map((x) => l.find((y) => y.ref === x)!).filter(Boolean);
  return [
    { titre: "Actif", lignes: garde(b.actif, ["AD", "AI", "AP", "AQ", "AZ", "BA", "BB", "BH", "BI", "BJ", "BK", "BT", "BU", "BZ"]) },
    { titre: "Passif", lignes: garde(b.passif, ["CA", "CF", "CG", "CH", "CJ", "CL", "CM", "CP", "DD", "DF", "DH", "DI", "DJ", "DK", "DM", "DP", "DT", "DV", "DZ"]) },
    { titre: "Compte de résultat", lignes: garde(r, ["XA", "XB", "XC", "RK", "XD", "XE", "XF", "XG", "XH", "RS", "XI"]) },
  ];
}
/** Système minimal de trésorerie : recettes et dépenses lues sur les comptes de trésorerie. */
export function etatsMinimaux(c: Compta, societeId: string, exo: Exercice): { recettes: { libelle: string; montant: number }[]; depenses: { libelle: string; montant: number }[]; ouverture: number; cloture: number } {
  const recettes = new Map<string, number>(), depenses = new Map<string, number>();
  let ouverture = 0, cloture = 0;
  for (const p of piecesDe(c, societeId)) {
    if (p.exerciceId !== exo.id || p.etat !== "Validée") continue;
    const tr = somme(p.lignes.filter((l) => l.compte[0] === "5" && !l.compte.startsWith("58")), (l) => l.debit - l.credit);
    cloture += tr;
    if (p.journal === "AN") { ouverture += tr; continue; }
    if (!tr || p.lignes.some((l) => l.compte.startsWith("585"))) continue;
    const autre = p.lignes.filter((l) => l.compte[0] !== "5").sort((a, b) => b.debit + b.credit - a.debit - a.credit)[0];
    const lib = !autre ? "Divers" : /^41/.test(autre.compte) ? "Encaissements des clients" : /^40/.test(autre.compte) ? "Paiements des fournisseurs" : /^42/.test(autre.compte) ? "Salaires" : /^4[34]/.test(autre.compte) ? "Impôts et cotisations" : /^16|^17/.test(autre.compte) ? "Emprunts" : /^2|^48/.test(autre.compte) ? "Immobilisations" : intitule(c, autre.compte);
    const m = tr > 0 ? recettes : depenses;
    m.set(lib, (m.get(lib) ?? 0) + Math.abs(tr));
  }
  const liste = (m: Map<string, number>) => [...m].map(([libelle, montant]) => ({ libelle, montant })).sort((a, b) => b.montant - a.montant);
  return { recettes: liste(recettes), depenses: liste(depenses), ouverture, cloture };
}

/** Réunit les états d'une société pour un exercice ; brouillards exclus. */
export function etatsFinanciers(c: Compta, societeId: string, exerciceId: string) {
  const exo = c.exercices.find((e) => e.id === exerciceId)!;
  const prec = c.exercices.filter((e) => e.societeId === societeId && e.fin < exo.debut).sort((a, b) => b.fin.localeCompare(a.fin))[0];
  const s = soldes(c, societeId, { exerciceId }), s1 = prec ? soldes(c, societeId, { exerciceId: prec.id }) : null;
  const b = bilan(s, s1), r = compteResultat(s, s1);
  return { exo, prec, s, s1, systeme: parametresDe(c, societeId).systeme as SystemeComptable, bilan: b, resultat: r, flux: exo.soldes ? null : fluxTresorerie(s) };
}

/* ---------- Notes annexes ---------- */

export type NoteAnnexe = { n: string; titre: string; regles: Regle[]; sens: 1 | -1; aide: string };
/** Notes chiffrées à partir des comptes ; les notes 3A à 3D viennent du registre des immobilisations. */
export const NOTES: NoteAnnexe[] = [
  { n: "4", titre: "Immobilisations financières", regles: ["26", "27"], sens: 1, aide: "Titres, prêts, dépôts et cautionnements." },
  { n: "5", titre: "Actif circulant et dettes HAO", regles: ["481", "482", "484", "485", "488"], sens: 1, aide: "Créances sur cessions et fournisseurs d'investissements." },
  { n: "6", titre: "Stocks et en-cours", regles: ["3"], sens: 1, aide: "Valorisés au coût standard, en inventaire permanent." },
  { n: "7", titre: "Clients", regles: ["411", "412", "416", "418", "419", "491"], sens: 1, aide: "Créances, effets, douteux et avances reçues." },
  { n: "8", titre: "Autres créances", regles: ["421", "4449", "445", "4487", "4492", "4494", "4711", "476"], sens: 1, aide: "État, personnel, débiteurs divers, charges constatées d'avance." },
  { n: "11", titre: "Disponibilités", regles: ["51", "52", "55", "57"], sens: 1, aide: "Banques, caisses et monnaie électronique." },
  { n: "12", titre: "Écarts de conversion et transferts de charges", regles: ["478", "479", "78"], sens: 1, aide: "Créances et dettes en devises au taux de clôture." },
  { n: "13", titre: "Capital", regles: ["101", "109"], sens: -1, aide: "Composition et variations du capital." },
  { n: "14", titre: "Primes et réserves", regles: ["105", "11", "12"], sens: -1, aide: "Réserves et report à nouveau." },
  { n: "15", titre: "Subventions et provisions réglementées", regles: ["14", "15"], sens: -1, aide: "Reprises au rythme des amortissements." },
  { n: "16", titre: "Dettes financières et provisions", regles: ["16", "17", "19"], sens: -1, aide: "Emprunts, location-acquisition, provisions pour risques." },
  { n: "17", titre: "Fournisseurs d'exploitation", regles: ["401", "402", "408", "409"], sens: -1, aide: "Factures, effets, factures non parvenues, avances versées." },
  { n: "18", titre: "Dettes fiscales et sociales", regles: ["422", "428", "43", "441", "443", "4441", "447", "4486"], sens: -1, aide: "Personnel, organismes sociaux et État." },
  { n: "19", titre: "Autres dettes", regles: ["46", "4712", "4718", "477", "499"], sens: -1, aide: "Associés, créditeurs divers, produits constatés d'avance." },
  { n: "21", titre: "Chiffre d'affaires et autres produits", regles: ["70", "71", "72", "75"], sens: -1, aide: "Détail par nature de vente." },
  { n: "22", titre: "Achats", regles: ["60"], sens: 1, aide: "Achats et variations de stocks." },
  { n: "23", titre: "Transports", regles: ["61"], sens: 1, aide: "Transports sur ventes, personnel, voyages." },
  { n: "24", titre: "Services extérieurs", regles: ["62", "63"], sens: 1, aide: "Loyers, entretien, assurances, honoraires." },
  { n: "25", titre: "Impôts et taxes", regles: ["64"], sens: 1, aide: "Impôts directs, patentes, taxes sur salaires." },
  { n: "26", titre: "Autres charges", regles: ["65"], sens: 1, aide: "Pertes sur créances, dépréciations d'exploitation." },
  { n: "27", titre: "Charges de personnel", regles: ["66"], sens: 1, aide: "Rémunérations et charges sociales." },
  { n: "28", titre: "Dotations, dépréciations et reprises", regles: ["68", "69", "79"], sens: 1, aide: "Amortissements, provisions et reprises." },
  { n: "29", titre: "Charges et revenus financiers", regles: ["67", "77"], sens: 1, aide: "Intérêts, escomptes, change." },
  { n: "30", titre: "Autres charges et produits HAO", regles: ["83", "84", "85", "86", "87", "88"], sens: 1, aide: "Opérations hors activités ordinaires." },
];
export function detailNote(c: Compta, note: NoteAnnexe, s: Soldes, s1: Soldes | null) {
  const comptes = new Set([...s.values(), ...(s1?.values() ?? [])].filter((x) => correspond(x.compte, note.regles) && x.solde).map((x) => x.compte));
  const lignes = [...comptes].sort().map((n) => ({ compte: n, libelle: intitule(c, n), n: (s.get(n)?.solde ?? 0) * note.sens, n1: (s1?.get(n)?.solde ?? 0) * note.sens }));
  return { lignes, total: somme(lignes, (l) => l.n), total1: somme(lignes, (l) => l.n1) };
}

/* ---------- Ratios et tableau de bord ---------- */

export function ratios(b: Bilan, r: LigneEtat[], s: Soldes, jours: number) {
  const a = (ref: string) => b.actif.find((x) => x.ref === ref)?.net ?? 0, p = (ref: string) => b.passif.find((x) => x.ref === ref)?.net ?? 0, x = (ref: string) => r.find((y) => y.ref === ref)?.net ?? 0;
  const fr = p("DF") - a("AZ"), bfr = a("BK") - p("DP");
  const tvaMoyenne = 1.18;
  const creances = [...s.values()].filter((y) => /^411|^412/.test(y.compte)).reduce((t, y) => t + y.solde, 0);
  const dettes = -[...s.values()].filter((y) => /^401|^402/.test(y.compte)).reduce((t, y) => t + y.solde, 0);
  const achats = -(x("RA") + x("RC") + x("RE") + x("RH"));
  return { fondsRoulement: fr, besoin: bfr, tresorerie: a("BT") - p("DT"), autonomie: b.totalPassif ? p("CP") / b.totalPassif : 0, delaiClients: x("XB") ? (creances / (x("XB") * tvaMoyenne)) * jours : 0, delaiFournisseurs: achats ? (dettes / (achats * tvaMoyenne)) * jours : 0, marge: x("XB") ? x("XI") / x("XB") : 0 };
}
/** Chiffre d'affaires, charges et trésorerie de fin de mois, mois par mois. */
export function evolution(c: Compta, societeId: string, exo: Exercice) {
  const m = new Map(exo.periodes.map((p) => [p.mois, { mois: p.mois, ca: 0, charges: 0, resultat: 0, flux: 0, tresorerie: 0 }]));
  let ouverture = 0;
  for (const p of piecesDe(c, societeId)) {
    if (p.exerciceId !== exo.id || p.etat !== "Validée" || p.cloture) continue;
    const x = m.get(p.date.slice(0, 7))!;
    for (const l of p.lignes) {
      const v = l.debit - l.credit;
      if (l.compte.startsWith("70")) x.ca -= v;
      if (/^[678]/.test(l.compte)) { x.resultat -= v; if (/^6|^8[13579]/.test(l.compte)) x.charges += v; }
      if (l.compte[0] === "5") { if (p.journal === "AN") ouverture += v; else x.flux += v; }
    }
  }
  let t = ouverture;
  const limite = TODAY.slice(0, 7);
  return [...m.values()].filter((x) => x.mois <= limite).map((x) => ({ ...x, tresorerie: (t += x.flux) }));
}

/* ---------- Tiers ---------- */

export type LigneAgee = { tiersId: string; nom: string; code: string; total: number; nonEchu: number; tranches: number[]; litige: number; avances: number; retardMax: number };
/** Balance âgée : reste dû de chaque tiers, réparti selon l'ancienneté du retard. */
export function balanceAgee(c: Compta, societeId: string, sens: "client" | "fournisseur", au = TODAY): { lignes: LigneAgee[]; bornes: number[]; total: LigneAgee } {
  const bornes = parametresDe(c, societeId).tranchesAgees;
  const m = new Map<string, LigneAgee>();
  const signe = sens === "client" ? 1 : -1;
  for (const p of postesOuverts(c, societeId)) {
    if (!(sens === "client" ? /^(41|485)/ : /^(40|481)/).test(p.ligne.compte) || p.piece.date > au) continue;
    const t = tiersDe(c, p.ligne.tiersId)!;
    let l = m.get(t.id);
    if (!l) m.set(t.id, (l = { tiersId: t.id, nom: t.nom, code: t.code, total: 0, nonEchu: 0, tranches: bornes.map(() => 0).concat(0), litige: 0, avances: 0, retardMax: 0 }));
    const v = p.reste * signe;
    l.total += v;
    if (v < 0) { l.avances += v; continue; }
    const retard = diffDays(p.ligne.echeance ?? p.piece.date, au);
    if (p.ligne.litige) l.litige += v;
    if (retard <= 0) l.nonEchu += v;
    else {
      const i = bornes.findIndex((b) => retard <= b);
      l.tranches[i < 0 ? bornes.length : i] += v;
      l.retardMax = Math.max(l.retardMax, retard);
    }
  }
  const lignes = [...m.values()].filter((l) => l.total || l.avances).sort((a, b) => b.total - a.total);
  const total = lignes.reduce((t, l) => ({ ...t, total: t.total + l.total, nonEchu: t.nonEchu + l.nonEchu, tranches: t.tranches.map((x, i) => x + l.tranches[i]), litige: t.litige + l.litige, avances: t.avances + l.avances, retardMax: Math.max(t.retardMax, l.retardMax) }), { tiersId: "", nom: "Total", code: "", total: 0, nonEchu: 0, tranches: bornes.map(() => 0).concat(0), litige: 0, avances: 0, retardMax: 0 } as LigneAgee);
  return { lignes, bornes, total };
}

export type Semaine = { debut: string; entrees: number; sorties: number; solde: number; detail: { libelle: string; montant: number }[] };
/** Prévision de trésorerie sur quelques semaines : échéances clients et fournisseurs, dettes fiscales et sociales, salaires. */
export function previsionTresorerie(c: Compta, societeId: string, semaines = 8): { initial: number; lignes: Semaine[] } {
  const exo = exerciceDe(c, societeId, TODAY);
  const s = soldes(c, societeId, { exerciceId: exo?.id });
  const initial = somme([...s.values()].filter((x) => x.compte[0] === "5" && !x.compte.startsWith("58")), (x) => x.solde);
  const evts: { date: string; libelle: string; montant: number }[] = [];
  for (const p of postesOuverts(c, societeId)) {
    if (!/^(411|412|401|402|481|485)/.test(p.ligne.compte)) continue;
    const ech = p.ligne.echeance ?? p.piece.date;
    // Une créance en retard est attendue avec deux semaines de délai ; une dette en retard se paie tout de suite.
    const retard = ech < TODAY;
    evts.push({ date: retard ? addDays(TODAY, p.reste > 0 ? 14 : 2) : ech, libelle: p.reste > 0 ? "Clients" : "Fournisseurs", montant: p.reste });
  }
  const dette = (n: string[]) => -somme([...s.values()].filter((x) => n.some((y) => x.compte.startsWith(y))), (x) => x.solde);
  const fiscal = dette(["43", "4472", "4478", "4441"]);
  if (fiscal > 0) evts.push({ date: addDays(TODAY, 4), libelle: "Impôts et cotisations", montant: -fiscal });
  const paies = piecesDe(c, societeId).filter((p) => p.journal === "PA").sort((a, b) => b.date.localeCompare(a.date));
  const salaire = paies[0] ? somme(paies[0].lignes.filter((l) => l.compte === "422"), (l) => l.credit) : 0;
  for (let i = 0; i < 3 && salaire; i++) { const [a, m] = TODAY.split("-").map(Number); evts.push({ date: addDays(`${m + i + 1 > 12 ? a + 1 : a}-${String(((m + i) % 12) + 1).padStart(2, "0")}-01`, -1), libelle: "Salaires", montant: -salaire }); }
  let solde = initial;
  const lignes = Array.from({ length: semaines }, (_, i) => {
    const debut = addDays(TODAY, i * 7), fin = addDays(debut, 6);
    const l = evts.filter((e) => e.date >= debut && e.date <= fin);
    const detail = [...new Set(l.map((e) => e.libelle))].map((libelle) => ({ libelle, montant: somme(l.filter((e) => e.libelle === libelle), (e) => e.montant) }));
    const entrees = somme(l.filter((e) => e.montant > 0), (e) => e.montant), sorties = -somme(l.filter((e) => e.montant < 0), (e) => e.montant);
    solde += entrees - sorties;
    return { debut, entrees, sorties, solde, detail };
  });
  return { initial, lignes };
}

/* ---------- Analytique ---------- */

export type LigneAnalytique = { sectionId: string; nom: string; produits: number; charges: number; resultat: number; budget: number; ecart: number };
/** Résultat par section d'un axe ; les charges sans section sont réparties par les clés, le reste est signalé. */
export function analytique(c: Compta, societeId: string, exerciceId: string, axeId: string, agences: string[], projets?: string[]): { lignes: LigneAnalytique[]; nonAffecte: number } {
  const axe = c.axes.find((a) => a.id === axeId)!;
  const cles = c.cles.filter((k) => k.axeId === axeId);
  const m = new Map<string, { p: number; ch: number }>(axe.sections.map((x) => [x.id, { p: 0, ch: 0 }]));
  let nonAffecte = 0;
  const ajouter = (id: string, compte: string, v: number) => { const x = m.get(id); if (!x) return; if (/^7|^8[2468]/.test(compte)) x.p -= v; else x.ch += v; };
  for (const p of piecesDe(c, societeId)) {
    if (p.exerciceId !== exerciceId || p.etat !== "Validée" || p.cloture) continue;
    for (const l of p.lignes) {
      if (!/^[678]/.test(l.compte)) continue;
      const v = l.debit - l.credit;
      const cle = cles.find((k) => l.compte.startsWith(k.prefixe));
      if (cle) cle.parts.forEach((x) => ajouter(x.sectionId, l.compte, v * x.part));
      else if (l.an?.[axeId]) ajouter(l.an[axeId], l.compte, v);
      else if (/^6/.test(l.compte)) nonAffecte += v;
    }
  }
  const visibles = axe.sections.filter((x) => (axeId === "centre" ? agences.includes(x.id.replace("cc-", "")) : axeId === "projet" && projets ? projets.includes(x.id) : true));
  return {
    nonAffecte: arrondi(nonAffecte),
    lignes: visibles.map((x) => {
      const v = m.get(x.id)!;
      const realise = axeId === "activite" ? v.p - v.ch : v.ch;
      return { sectionId: x.id, nom: x.nom, produits: arrondi(v.p), charges: arrondi(v.ch), resultat: arrondi(v.p - v.ch), budget: x.budget, ecart: arrondi(realise - x.budget) };
    }),
  };
}

/** Comptes dont le solde est contraire au sens normal. */
export function soldesAnormaux(c: Compta, s: Soldes, libres: string[]) {
  return [...s.values()].filter((x) => {
    if (!x.solde || libres.some((p) => x.compte.startsWith(p))) return false;
    const def = c.plan.find((p) => p.numero === x.compte);
    return !!def && /^[1-5]/.test(x.compte) && (def.sens === "D" ? x.solde < 0 : x.solde > 0);
  });
}
