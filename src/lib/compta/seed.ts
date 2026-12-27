/**
 * Comptabilité de démonstration : un exercice 2026 complet par société, en partie double,
 * raccordé aux ventes, aux achats, aux stocks, à la paie et au registre des immobilisations.
 */
import { TODAY, addDays, date as dateFr } from "../format";
import type { Base } from "../mock";
import { jours360, nouveauSegment } from "./amortissement";
import { completerTiers, ecrituresAutomatiques, nouveauTiers, valeurStockPhysique } from "./automatismes";
import { comptabiliserDotations, creerBiens, creerCampagne, creerContrat, demander, numeroImmo, payerEcheance, pointerBien, rattacherSubvention, sortir, verserAvance, type SaisieBien } from "./immobilisations";
import { auditer, arrondi, creerExercice, finDeMois, finInitialisation, idc, lettrageAutomatique, lettrerDocuments, listeMois, modifierLignes, moisSuivant, piecesDe, posterLot, soldes, somme } from "./moteur";
import { C, D, creerLot, declarerTva, ecriturePaie, enregistrerEngagement, payerTva, siegeDe } from "./operations";
import { PLAN } from "./plan";
import { facturesOuvertes, postesOuverts } from "./moteur";
import type { Bien, Compta, FamilleImmo, Immo, NouvelleLigne, NouvellePiece, Releve, Schema, Tiers } from "./types";

const AUTEUR = "Rosine Ateba";
const LIMITE = addDays(TODAY, -4);
const r = (n: number, pas = 1000) => Math.round(n / pas) * pas;

type Reglage = { capital: number; emprunt: number; mensualite: number; resultat: number; travaux: number; coussin: number };
const REGLAGES: Record<string, Reglage> = {
  cm: { capital: 250000000, emprunt: 96000000, mensualite: 2000000, resultat: 41800000, travaux: 1.12, coussin: 18500000 },
  ga: { capital: 35000000, emprunt: 30000000, mensualite: 750000, resultat: 9600000, travaux: 1.38, coussin: 7200000 },
  ci: { capital: 45000000, emprunt: 36000000, mensualite: 900000, resultat: 14200000, travaux: 1.24, coussin: 9400000 },
  sn: { capital: 30000000, emprunt: 18000000, mensualite: 500000, resultat: 5100000, travaux: 1.22, coussin: 5600000 },
};

const JOURNAUX: Compta["journaux"] = [
  { code: "VT", nom: "Ventes", type: "Ventes" }, { code: "AC", nom: "Achats", type: "Achats" }, { code: "BQ", nom: "Banque", type: "Banque" },
  { code: "CA", nom: "Caisse", type: "Caisse" }, { code: "MM", nom: "Mobile Money", type: "Banque" }, { code: "OD", nom: "Opérations diverses", type: "Opérations diverses" },
  { code: "PA", nom: "Paie", type: "Paie" }, { code: "IM", nom: "Immobilisations", type: "Immobilisations" }, { code: "ST", nom: "Stocks", type: "Stocks" },
  { code: "AN", nom: "À-nouveaux", type: "À-nouveaux" }, { code: "CL", nom: "Clôture", type: "Clôture" },
];
const S = (operation: string, critere: string, compte: string): Schema => ({ id: idc("sc"), operation, critere, compte });
const schemas = (): Schema[] => [
  S("Vente d'article", "*", "7011"), S("Vente d'article", "Produit fabriqué", "7021"), S("Vente d'article", "Groupe", "7013"),
  S("Vente de service", "*", "7061"), S("Stock de marchandises", "*", "311"), S("Stock de produits finis", "*", "361"),
  S("Variation de stock de marchandises", "*", "6031"), S("Variation de stock de produits finis", "*", "736"),
  S("Achat d'article", "*", "6011"), S("Achat d'article", "Hors région", "6012"),
];

const famille = (id: string, nom: string, categorie: FamilleImmo["categorie"], c: [string, string, string, string, string, string, string, string, string], duree: number, methode: FamilleImmo["methode"], fiscale: Record<string, number>, residuelle = 0): FamilleImmo => ({
  id, nom, categorie, compteImmo: c[0], compteEnCours: c[1], compteAmort: c[2], compteDotation: c[3], compteDepreciation: c[4], compteDotDep: c[5], compteRepDep: c[6], compteVnc: c[7], compteProduit: c[8], duree, methode, residuelle, convention: "Mois", fiscale,
});
const corpo = (a: string, b: string, am: string, dep: string): [string, string, string, string, string, string, string, string, string] => [a, b, am, "6813", dep, "6914", "7914", "812", "822"];
export const FAMILLES: FamilleImmo[] = [
  famille("fa-log", "Logiciels", "Incorporelle", ["2131", "2193", "2813", "6812", "2913", "6913", "7913", "811", "821"], 36, "Linéaire", { CM: 24, GA: 36, CI: 36, SN: 36 }),
  famille("fa-ter", "Terrains", "Corporelle", ["222", "229", "", "", "2922", "6914", "7914", "812", "822"], 0, "Non amortissable", {}),
  famille("fa-bat", "Bâtiments", "Corporelle", corpo("2313", "2391", "2831", "2931"), 240, "Linéaire", { CM: 240, GA: 240, CI: 240, SN: 300 }),
  famille("fa-age", "Agencements et installations", "Corporelle", corpo("2345", "2394", "2834", "2934"), 120, "Linéaire", { CM: 120, GA: 120, CI: 120, SN: 120 }),
  famille("fa-ind", "Matériel industriel", "Corporelle", corpo("2411", "2491", "2841", "2941"), 60, "Linéaire", { CM: 60, GA: 60, CI: 60, SN: 60 }),
  famille("fa-mob", "Mobilier de bureau", "Corporelle", corpo("2444", "2494", "2844", "2944"), 120, "Linéaire", { CM: 120, GA: 120, CI: 120, SN: 120 }),
  famille("fa-inf", "Matériel informatique", "Corporelle", corpo("2442", "2494", "2844", "2944"), 36, "Linéaire", { CM: 48, GA: 36, CI: 36, SN: 36 }),
  famille("fa-veh", "Matériel de transport", "Corporelle", corpo("2451", "2495", "2845", "2945"), 60, "Linéaire", { CM: 48, GA: 60, CI: 60, SN: 60 }, 0.1),
  famille("fa-dep", "Dépôts et cautionnements", "Financière", ["275", "275", "", "", "297", "6972", "7972", "816", "826"], 0, "Non amortissable", {}),
];

/** [société, agence, désignation, famille, valeur, mise en service, service, responsable, numéro de série, durée] */
const PARC: [string, string, string, string, number, string, string, string, string, number?][] = [
  ["cm", "dla", "Terrain de Bonabéri", "fa-ter", 45000000, "2017-03-10", "Direction", "Marc Essomba", ""],
  ["cm", "dla", "Atelier et entrepôt de Bonabéri", "fa-bat", 96000000, "2018-01-15", "Production", "Gisèle Manga", ""],
  ["cm", "dla", "Climatisation du siège", "fa-age", 8400000, "2022-05-02", "Administration", "Marc Essomba", "CLIM-22-118"],
  ["cm", "dla", "Presse à cintrer les structures", "fa-ind", 14500000, "2023-02-06", "Production", "Gisèle Manga", "PRS-4471"],
  ["cm", "dla", "Banc de test onduleurs", "fa-ind", 9200000, "2024-07-01", "Production", "Francis Mballa", "BT-2207"],
  ["cm", "dla", "Groupe électrogène 60 kVA", "fa-ind", 12000000, "2024-01-01", "Production", "Rodrigue Ngando", "GE-60-9931"],
  ["cm", "dla", "Camion porteur 8 tonnes", "fa-veh", 32000000, "2023-09-04", "Logistique", "Chef logistique", "LT-482-KB"],
  ["cm", "dla", "Berline de direction", "fa-veh", 16000000, "2022-07-01", "Direction", "Marc Essomba", "LT-117-HC"],
  ["cm", "dla", "Serveur et baie réseau", "fa-inf", 6300000, "2024-03-11", "Administration", "Marc Essomba", "SRV-0091"],
  ["cm", "dla", "Mobilier du siège", "fa-mob", 5800000, "2019-06-01", "Administration", "Marc Essomba", ""],
  ["cm", "yde", "Véhicule utilitaire Yaoundé", "fa-veh", 14800000, "2024-05-02", "Projets", "Aïcha Njoya", "CE-905-LM"],
  ["cm", "yde", "Ordinateurs portables Yaoundé", "fa-inf", 2700000, "2022-11-01", "Ventes", "Aïcha Njoya", "LAP-YDE-06"],
  ["cm", "baf", "Rayonnages du dépôt", "fa-age", 3600000, "2021-04-01", "Logistique", "Brice Fotso", ""],
  ["cm", "gra", "Moto de livraison", "fa-veh", 1450000, "2024-10-01", "Logistique", "Fadimatou Bello", "NO-221-T"],
  ["cm", "dla", "Dépôt de garantie du magasin Akwa", "fa-dep", 3000000, "2020-01-06", "Direction", "Marc Essomba", ""],
  ["ga", "lbv", "Entrepôt d'Owendo, aménagements", "fa-age", 11200000, "2021-02-01", "Logistique", "Pascal Nzé", ""],
  ["ga", "lbv", "Pick-up de chantier", "fa-veh", 17500000, "2024-04-02", "Projets", "Pascal Nzé", "GA-7781"],
  ["ga", "lbv", "Parc informatique Libreville", "fa-inf", 3900000, "2024-09-02", "Administration", "Pascal Nzé", ""],
  ["ga", "lbv", "Caution du local", "fa-dep", 2400000, "2019-05-01", "Direction", "Pascal Nzé", ""],
  ["ci", "abj", "Atelier de Vridi, installations", "fa-age", 18600000, "2021-06-01", "Production", "Koffi N'Guessan", ""],
  ["ci", "abj", "Poste de câblage semi-automatique", "fa-ind", 13400000, "2023-10-02", "Production", "Koffi N'Guessan", "PCA-1180"],
  ["ci", "abj", "Fourgon de livraison", "fa-veh", 15900000, "2024-02-01", "Logistique", "Aya Kouassi", "8841-JK-01"],
  ["ci", "abj", "Parc informatique Abidjan", "fa-inf", 4800000, "2024-06-03", "Administration", "Aya Kouassi", ""],
  ["sn", "dkr", "Aménagement du dépôt de Hann", "fa-age", 6200000, "2022-03-01", "Logistique", "Fatou Ndiaye", ""],
  ["sn", "dkr", "Véhicule commercial", "fa-veh", 11800000, "2024-08-01", "Ventes", "Fatou Ndiaye", "DK-4410-BF"],
  ["sn", "dkr", "Ordinateurs et imprimantes", "fa-inf", 2100000, "2024-01-08", "Administration", "Fatou Ndiaye", ""],
];

export function creerFinance(base: Base): { compta: Compta; immo: Immo } {
  const societes = base.filiales.map((f) => f.id);
  const axeCentre = base.agences.map((a) => ({ id: `cc-${a.id}`, nom: a.ville, budget: 0 }));
  let c: Compta = {
    parametres: base.filiales.map((f) => ({
      societeId: f.id, systeme: f.id === "sn" ? "Allégé" : "Normal", exigibilite: f.id === "ci" ? "Encaissement" : "Facturation",
      formulaireTva: ({ cm: "Déclaration mensuelle des impôts et taxes", ga: "Déclaration de TVA", ci: "Déclaration de TVA", sn: "Déclaration de TVA" } as Record<string, string>)[f.id] ?? "Déclaration de TVA",
      conservation: 10, blocagePlafond: false, tranchesAgees: [30, 60, 90], reglesCreances: [{ jours: 90, taux: 0.25 }, { jours: 180, taux: 0.5 }, { jours: 365, taux: 1 }],
      seuilCapitalisation: f.id === "cm" ? 500000 : 300000, fiscalParallele: true, coefficients: [{ jusqua: 4, coefficient: 1.5 }, { jusqua: 6, coefficient: 2 }, { jusqua: 99, coefficient: 2.5 }],
    })),
    exercices: societes.flatMap((s) => [{ ...creerExercice(s, "2025-01-01", "2025-12-31"), statut: "Clôturé définitivement" as const }, creerExercice(s, "2026-01-01", "2026-12-31")]),
    plan: PLAN, versionPlan: "SYSCOHADA révisé 2017", journaux: JOURNAUX, schemas: schemas(),
    taxes: base.filiales.flatMap((f) => [
      { id: idc("tx"), societeId: f.id, libelle: `TVA ${(f.tva * 100).toString().replace(".", ",")} %`, taux: f.tva, collectee: "4431", deductible: "4452", actif: true },
      { id: idc("tx"), societeId: f.id, libelle: "Exonéré", taux: 0, collectee: "4431", deductible: "4452", actif: true },
    ]),
    tauxChange: [["USD", "2025-12-31", 598], ["USD", "2026-03-31", 607], ["USD", "2026-06-30", 601], ["USD", "2026-09-30", 596], ["USD", "2026-10-31", 611], ["EUR", "2025-12-31", 655.957]].map(([devise, date, taux]) => ({ id: idc("ch"), devise: devise as string, date: date as string, taux: taux as number })),
    pieces: [], anomalies: [], modeles: [], compteurs: {}, compteurLettre: 0, tiers: [], relances: [],
    tresoreries: base.filiales.flatMap((f) => [
      { id: `bq-${f.id}`, societeId: f.id, nom: f.banque, type: "Banque" as const, compte: "5211", journal: "BQ", identifiant: f.rib },
      { id: `ca-${f.id}`, societeId: f.id, nom: `Caisse ${base.agences.find((a) => a.filialeId === f.id && a.siege)!.ville}`, type: "Caisse" as const, compte: "5711", journal: "CA", identifiant: "" },
      { id: `mm-${f.id}`, societeId: f.id, nom: "Compte marchand Mobile Money", type: "Mobile Money" as const, compte: "552", journal: "MM", identifiant: f.telephone },
    ]),
    releves: [], lots: [], declarations: [], regularisations: [],
    axes: [
      { id: "activite", nom: "Activité", sections: [{ id: "act-neg", nom: "Négoce", budget: 0 }, { id: "act-prod", nom: "Fabrication", budget: 0 }, { id: "act-srv", nom: "Installations et services", budget: 0 }] },
      { id: "centre", nom: "Centre de coûts", sections: axeCentre },
      { id: "projet", nom: "Projet", sections: base.projets.map((p) => ({ id: p.id, nom: p.nom, budget: p.budget })) },
    ],
    cles: [{ id: "cle-siege", nom: "Frais de siège Cameroun", axeId: "centre", prefixe: "632", parts: [{ sectionId: "cc-dla", part: 0.5 }, { sectionId: "cc-yde", part: 0.25 }, { sectionId: "cc-baf", part: 0.15 }, { sectionId: "cc-gra", part: 0.1 }] }],
    engagements: [], notes: {}, correspondances: { "411000": "4111", "401000": "4011", "521000": "5211", "571000": "5711", "607000": "6011", "707000": "7011" }, reprises: [], audit: [],
  };

  /* ----- Tiers : clients et fournisseurs existants, puis fournisseurs de charges ----- */
  c = completerTiers({ ...base, compta: c });
  const frais: Record<string, Record<"bailleur" | "energie" | "telecom" | "cabinet" | "equipement" | "assurance", Tiers>> = {};
  const VILLES: Record<string, string> = { cm: "Douala", ga: "Libreville", ci: "Abidjan", sn: "Dakar" };
  for (const s of societes) {
    const devise = base.filiales.find((f) => f.id === s)!.devise;
    const creer = (nom: string, plus: Partial<Tiers> = {}) => {
      const t = nouveauTiers(c.tiers, "F", { nom, roles: ["Fournisseur"], societeId: s, adresse: VILLES[s], devise, coordonnees: { banque: "Banque de démonstration", compte: `${s.toUpperCase()}-${10400 + c.tiers.length * 37}` }, ...plus });
      c = { ...c, tiers: [...c.tiers, t] };
      return t;
    };
    frais[s] = {
      bailleur: creer(`SCI des Manguiers ${VILLES[s]}`, { tranches: [{ part: 1, jours: 10 }] }), energie: creer(`Énergie ${VILLES[s]}`), telecom: creer(`Télécom ${VILLES[s]}`),
      cabinet: creer(`Cabinet Expertis ${VILLES[s]}`, s === "cm" ? { regime: "Retenue à la source", retenue: 0.05 } : {}), equipement: creer(`Équipements Pro ${VILLES[s]}`, { tranches: [{ part: 0.5, jours: 30 }, { part: 0.5, jours: 60 }] }), assurance: creer(`Assurances du Golfe ${VILLES[s]}`),
    };
  }
  const parFournisseur = (id: string) => c.tiers.find((t) => t.fournisseurId === id)!;
  c = { ...c, tiers: c.tiers.map((t) => (t.fournisseurId ? { ...t, coordonnees: { banque: "Banque de démonstration", compte: `10005-${20000 + Number(t.code.slice(1)) * 311}` }, idFiscal: `M0${Number(t.code.slice(1)) * 7919}K` } : t)) };
  // Un changement de RIB attend la deuxième validation.
  c = { ...c, tiers: c.tiers.map((t) => (t.fournisseurId === "f2" ? { ...t, demande: { banque: "Banque de démonstration", compte: "10005-88214", par: "Blaise Nkolo", date: addDays(TODAY, -1) } } : t)) };

  /* ----- Écritures issues des autres modules ----- */
  const auto = ecrituresAutomatiques({ ...base, compta: c }, new Set());
  const lot: NouvellePiece[] = [...auto.pieces];
  const ouvertures = new Map<string, { tiers: NouvelleLigne[]; autres: NouvelleLigne[] }>();

  for (const s of societes) {
    const g = REGLAGES[s];
    const siege = siegeDe(base, s);
    const tva = base.filiales.find((f) => f.id === s)!.tva;
    const an = { centre: `cc-${siege}` };
    const brut = somme(ecriturePaie(base, s, "2026-01").lignes.filter((l) => l.compte === "6611"), (l) => l.debit);
    const clients = c.tiers.filter((t) => t.clientId && t.societeId === s && t.compteClient === "4111");
    const projets = base.projets.filter((p) => base.agences.find((a) => a.id === p.agenceId)!.filialeId === s);
    const piece = (journal: string, date: string, reference: string, libelle: string, lignes: NouvelleLigne[], plus: Partial<NouvellePiece> = {}) => { if (date <= TODAY) lot.push({ societeId: s, agenceId: siege, journal, date, reference, libelle, lignes, ...plus }); };
    const acheter = (t: Tiers, date: string, reference: string, compte: string, ht: number, libelle: string, delai: number, plus: { an?: Record<string, string>; usd?: number; origine?: string; jointe?: boolean } = {}) => {
      const tx = t.regime === "Exonéré" ? 0 : arrondi(ht * tva);
      const ded = compte.startsWith("60") ? "4452" : "4454";
      const dev = plus.usd ? { devise: "USD", montantDevise: Math.round(ht / plus.usd) } : {};
      piece("AC", date, reference, `${libelle}, ${t.nom}`, [D(compte, libelle, ht, { an: plus.an ?? an }), D(ded, "TVA récupérable", tx), C("4011", t.nom, ht + tx, { tiersId: t.id, echeance: addDays(date, delai), ...dev })], { origine: plus.origine, jointes: plus.jointe ? [{ nom: `${reference.toLowerCase()}.pdf`, taille: 184000 }] : undefined });
      const paye = addDays(date, delai);
      const ret = arrondi(ht * t.retenue);
      if (paye <= LIMITE) piece("BQ", paye, reference, `Paiement ${t.nom}`, [D("4011", `Règlement ${reference}`, ht + tx, { tiersId: t.id }), C("5211", `Virement ${reference}`, ht + tx - ret), C("4478", "Retenue à la source", ret)]);
      if (ret && paye <= LIMITE) piece("BQ", `${moisSuivant(paye.slice(0, 7))}-15`, `RAS-${paye.slice(0, 7)}`, "Reversement des retenues à la source", [D("4478", "Retenue à la source", ret), C("5211", "Retenue à la source", ret)]);
    };
    const vendre = (t: Tiers, date: string, reference: string, ventes: [string, number, Record<string, string>][], delai: number, paye: boolean) => {
      const ht = somme(ventes, (v) => v[1]);
      const tx = arrondi(ht * tva);
      piece("VT", date, reference, `Facture ${reference} · ${t.nom}`, [D("4111", t.nom, ht + tx, { tiersId: t.id, echeance: addDays(date, 30) }), ...ventes.map(([compte, m, a]) => C(compte, compte === "7051" ? "Travaux facturés" : "Marchandises", m, { an: a })), C(ventes[0][0] === "7051" ? "4433" : "4431", "TVA facturée", tx)]);
      const d = addDays(date, delai);
      if (paye && d <= LIMITE) piece("BQ", d, reference, `Règlement ${t.nom}`, [D("5211", `Virement ${reference}`, ht + tx), C("4111", `Règlement ${reference}`, ht + tx, { tiersId: t.id })]);
    };

    // Ventes de marchandises de janvier à mi-juin, reprises de l'ancien logiciel (3 factures par mois).
    const moyenne = somme(lot.filter((p) => p.societeId === s && p.journal === "VT"), (p) => somme(p.lignes.filter((l) => l.compte.startsWith("70")), (l) => l.credit)) / 5.1;
    const mois2026 = listeMois("2026-01-01", TODAY);
    mois2026.slice(0, 6).forEach((m, i) => {
      for (let k = 0; k < (i === 5 ? 1 : 3); k++) {
        const ht = r((moyenne / 3) * (0.78 + ((i * 3 + k * 5) % 7) * 0.05), 500);
        const ref = `HIS-${m.slice(5)}${k + 1}-${s.toUpperCase()}`;
        const jour = `${m}-${String(4 + k * 9 - (i === 5 ? 1 : 0)).padStart(2, "0")}`;
        vendre(clients[(i * 3 + k) % clients.length], jour, ref, [["7011", ht, { activite: "act-neg" }]], 24 + k * 6, true);
        piece("ST", jour, ref, `Coût des ventes ${ref}`, [D("6031", "Coût des ventes", r(ht / 1.32, 500), { an: { activite: "act-neg" } }), C("311", "Coût des ventes", r(ht / 1.32, 500))]);
      }
    });
    // Chantiers facturés à l'avancement.
    mois2026.slice(0, 10).forEach((m, i) => {
      const n = s === "cm" ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const p = projets[(i + k) % Math.max(1, projets.length)];
        const t = c.tiers.find((x) => x.clientId === p?.clientId && x.compteClient === "4111") ?? clients[(i + k) % clients.length];
        const ht = r(((brut * g.travaux) / n) * (0.9 + ((i * 2 + k * 3) % 5) * 0.05), 5000);
        vendre(t, `${m}-${String(12 + k * 6)}`, `SIT-${m.slice(5)}${k + 1}-${s.toUpperCase()}`, [["7051", ht, { activite: "act-srv", ...(p ? { projet: p.id } : {}) }]], 28 + k * 4, !(i >= 8 && k === 0));
      }
    });
    // Produits fabriqués avant la mise en route du module Production, puis réapprovisionnement du mois.
    const CYCLE = ["f1", "f4", "f2", "f7", "f5", "f1", "f3", "f4", "f6", "f7"];
    mois2026.slice(0, 11).forEach((m, i) => {
      const st = lot.filter((p) => p.societeId === s && p.journal === "ST" && p.date.startsWith(m));
      const mvt = (n: string) => somme(st.flatMap((p) => p.lignes.filter((l) => l.compte === n)), (l) => l.debit - l.credit);
      const jour = i === 10 ? `${m}-06` : `${m}-20`;
      const finis = r(Math.max(0, -mvt("361")), 1000);
      if (finis) piece("ST", jour, `PROD-${m}`, "Produits fabriqués du mois", [D("361", "Entrée de produits finis", finis), C("736", "Production stockée", finis, { an: { activite: "act-prod" } }), D("6031", "Composants consommés", r(finis * 0.86), { an: { activite: "act-prod" } }), C("311", "Composants consommés", r(finis * 0.86))]);
      const besoin = r(Math.max(0, -mvt("311") + finis * 0.86), 1000);
      if (besoin < 100000 || i === 10) return;
      const t = parFournisseur(CYCLE[i]);
      const ref = `FF-${m.slice(2, 4)}${m.slice(5)}-${s.toUpperCase()}`;
      acheter(t, `${m}-08`, ref, t.regime === "Exonéré" ? "6012" : "6011", besoin, "Achats de marchandises", i === 8 ? 70 : 38, { an: { activite: "act-neg" }, usd: t.devise === "USD" ? (m >= "2026-10" ? 596 : 602) : undefined, jointe: true });
      piece("ST", `${m}-10`, ref, "Réapprovisionnement du mois", [D("311", "Entrée en stock", besoin), C("6031", "Entrée en stock", besoin, { an: { activite: "act-neg" } })]);
    });
    // Commandes reçues avant le suivi des factures fournisseurs dans le module Achats.
    for (const x of base.commandesFournisseurs.filter((y) => y.statut === "Reçue" && base.agences.find((a) => a.id === y.agenceId)!.filialeId === s && !base.facturesFournisseurs.some((f) => f.commandeId === y.id))) {
      const t = parFournisseur(x.fournisseurId);
      acheter(t, x.livraisonPrevue, `FC-${x.numero.slice(-8)}`, t.regime === "Exonéré" ? "6012" : "6011", somme(x.lignes, (l) => l.recu * l.prixUnitaire), "Achats de marchandises", 30, { an: { activite: "act-neg" }, origine: `reprise-achat:${x.id}` });
    }
    // Charges courantes, paie, emprunt, impôts.
    const f = frais[s];
    mois2026.slice(0, 11).forEach((m, i) => {
      const ms = m.slice(5);
      acheter(f.bailleur, `${m}-02`, `LOY-${ms}-${s.toUpperCase()}`, "6222", r(brut * 0.045), "Loyer du mois", 8);
      if (i < 10) {
        acheter(f.energie, `${m}-24`, `ELEC-${ms}-${s.toUpperCase()}`, "6052", r(brut * (0.021 + (i % 3) * 0.002)), "Électricité", 20);
        acheter(f.telecom, `${m}-26`, `TEL-${ms}-${s.toUpperCase()}`, "628", r(brut * 0.012), "Télécommunications", 15);
        if (i % 3 === 2) acheter(f.cabinet, `${m}-28`, `HON-${ms}-${s.toUpperCase()}`, "6324", r(brut * 0.05), "Honoraires du trimestre", 25);
        const pa = ecriturePaie(base, s, m);
        lot.push(pa);
        const de = (n: string) => somme(pa.lignes.filter((l) => l.compte === n), (l) => l.credit);
        piece("BQ", finDeMois(m), `SAL-${m}`, "Virement des salaires", [D("422", "Salaires nets", de("422")), C("5211", "Virement des salaires", de("422"))]);
        piece("BQ", `${moisSuivant(m)}-15`, `CNPS-${m}`, "Cotisations et impôts sur salaires", [D("4311", "Cotisations sociales", de("4311")), D("4472", "Impôts sur salaires", de("4472")), C("5211", "Cotisations et impôts sur salaires", de("4311") + de("4472"))]);
        const interet = r((g.emprunt - i * g.mensualite) * 0.0065, 500);
        piece("BQ", `${m}-05`, `EMP-${ms}`, "Échéance d'emprunt", [D("162", "Capital remboursé", g.mensualite), D("6712", "Intérêts d'emprunt", interet), C("5211", "Échéance d'emprunt", g.mensualite + interet)]);
        piece("BQ", finDeMois(m), `FRB-${ms}`, "Frais de tenue de compte", [D("6318", "Frais bancaires", 24000 + (i % 4) * 3500, { an }), C("5211", "Frais bancaires", 24000 + (i % 4) * 3500)]);
      }
      // Caisse : alimentée par la banque, dépensée en missions, carburant et fournitures.
      const depenses: [string, string, number][] = [["6384", "Frais de mission", r(brut * 0.006, 500)], ["6053", "Carburant", r(brut * 0.011, 500)], ["6055", "Fournitures de bureau", r(brut * 0.003, 500)]];
      const total = somme(depenses, (x) => x[2]);
      piece("BQ", `${m}-03`, `RET-${ms}`, "Alimentation de la caisse", [D("585", "Alimentation de la caisse", total), C("5211", "Retrait", total)]);
      piece("CA", `${m}-03`, `RET-${ms}`, "Alimentation de la caisse", [D("5711", "Alimentation de la caisse", total), C("585", "Retrait", total)]);
      depenses.forEach(([n, lib, v], k) => piece("CA", `${m}-${String(9 + k * 3 - (i === 10 ? 3 : 0)).padStart(2, "0")}`, `PC-${ms}${k + 1}`, lib, [D(n, lib, v, { an }), C("5711", lib, v)]));
      // Mobile Money : l'encaisse du mois est virée à la banque, sauf un fonds de roulement.
      const recu = somme(lot.filter((p) => p.societeId === s && p.journal === "MM" && p.date.startsWith(m) && p.libelle.startsWith("Règlement")).flatMap((p) => p.lignes.filter((l) => l.compte === "552")), (l) => l.debit);
      if (recu > 0 && i < 10) {
        piece("MM", finDeMois(m), `VMM-${ms}`, "Virement Mobile Money vers la banque", [D("585", "Vers la banque", r(recu * 0.92)), C("552", "Vers la banque", r(recu * 0.92))]);
        piece("BQ", finDeMois(m), `VMM-${ms}`, "Virement Mobile Money vers la banque", [D("5211", "Depuis Mobile Money", r(recu * 0.92)), C("585", "Depuis Mobile Money", r(recu * 0.92))]);
      }
    });
    acheter(f.assurance, "2026-01-12", `ASS-26-${s.toUpperCase()}`, "6251", r(brut * 0.14), "Assurance multirisque annuelle", 20);
    // Résultat 2025 : affectation, dividendes ; impôt 2025 puis acomptes 2026.
    const is25 = r(g.resultat * 0.42);
    const legale = r(g.resultat * 0.1), div = r(g.resultat * 0.3);
    piece("OD", "2026-06-20", "AG-2026", "Affectation du résultat 2025", [D("131", "Résultat 2025", g.resultat), C("111", "Réserve légale", legale), C("465", "Dividendes à payer", div), C("1181", "Réserves facultatives", g.resultat - legale - div)]);
    piece("BQ", "2026-07-10", "DIV-2026", "Paiement des dividendes", [D("465", "Dividendes 2025", div), C("5211", "Dividendes 2025", div)]);
    piece("BQ", "2026-04-15", "IS-2025", "Solde de l'impôt 2025", [D("441", "Impôt 2025", is25), C("5211", "Impôt 2025", is25)]);
    for (const m of ["04", "07", "10"]) piece("BQ", `2026-${m}-15`, `AIS-${m}`, "Acompte d'impôt sur les bénéfices", [D("4492", "Acompte d'impôt", r(is25 / 4)), C("5211", "Acompte d'impôt", r(is25 / 4))]);

    /* Ouverture : factures 2025 encore dues, réglées en début d'année sauf une créance douteuse. */
    const tiers: NouvelleLigne[] = [];
    clients.slice(0, 3).forEach((t, k) => {
      const m = r(brut * (0.22 + k * 0.09), 500);
      tiers.push(D("4111", `FAC-2025-${118 + k * 7}`, m, { tiersId: t.id, echeance: `2026-01-${14 + k * 6}` }));
      piece("BQ", `2026-01-${16 + k * 5}`, `FAC-2025-${118 + k * 7}`, `Règlement ${t.nom}`, [D("5211", `Virement FAC-2025-${118 + k * 7}`, m), C("4111", `Règlement FAC-2025-${118 + k * 7}`, m, { tiersId: t.id })]);
    });
    if (s === "cm") tiers.push(D("4162", "FAC-2024-233", 7155000, { tiersId: clients[4].id, echeance: "2025-07-30" }));
    ["f1", "f2", "f5"].forEach((id, k) => {
      const t = parFournisseur(id);
      const m = r(brut * (0.16 + k * 0.07), 500);
      tiers.push(C("4011", `FF-2025-${40 + k}`, m, { tiersId: t.id, echeance: `2026-01-${15 + k * 5}` }));
      piece("BQ", `2026-01-${15 + k * 5}`, `FF-2025-${40 + k}`, `Paiement ${t.nom}`, [D("4011", `Règlement FF-2025-${40 + k}`, m, { tiersId: t.id }), C("5211", `Virement FF-2025-${40 + k}`, m)]);
    });
    const soc12 = r(brut * 0.2), tva12 = r(brut * 0.11);
    piece("BQ", "2026-01-15", "CNPS-2025-12", "Cotisations de décembre", [D("4311", "Cotisations sociales", soc12), C("5211", "Cotisations de décembre", soc12)]);
    piece("BQ", "2026-01-15", "TVA-2025-12", "TVA de décembre", [D("4441", "TVA de décembre", tva12), C("5211", "TVA de décembre", tva12)]);
    ouvertures.set(s, { tiers, autres: [C("1013", "Capital social", g.capital), C("111", "Réserve légale", r(g.capital * 0.08)), C("131", "Résultat 2025", g.resultat), C("162", "Emprunt bancaire", g.emprunt), C("441", "Impôt 2025", is25), C("4311", "Cotisations de décembre", soc12), C("4441", "TVA de décembre", tva12), D("5711", "Caisse", 350000), D("552", "Mobile Money", 480000), ...(s === "cm" ? [C("4912", "Dépréciation des créances douteuses", 3000000)] : [])] });
  }
  c = posterLot(c, lot, { par: AUTEUR }).c;

  /* ----- Registre des immobilisations ----- */
  let immo: Immo = { familles: FAMILLES, biens: [], demandes: [], campagnes: [], contrats: [], avances: [], services: ["Administration", "Direction", "Logistique", "Production", "Projets", "Ventes"] };
  const O = "2026-01-01";
  for (const [s, ag, designation, familleId, valeur, service, sv, responsable, serie] of PARC) {
    const f = FAMILLES.find((x) => x.id === familleId)!;
    const param = c.parametres.find((p) => p.societeId === s)!;
    const residuelle = arrondi(valeur * f.residuelle);
    const total = f.duree * 30;
    const ecoules = f.duree ? Math.min(total, jours360(`${service.slice(0, 7)}-01`, O)) : 0;
    const ouverture = f.duree ? arrondi(((valeur - residuelle) * ecoules) / total) : 0;
    const reste = f.duree - ecoules / 30;
    const numero = numeroImmo(immo, `IMMO-${s.toUpperCase()}-`);
    const groupe = designation.startsWith("Groupe électrogène");
    const b: Bien = {
      id: idc("im"), numero, societeId: s, agenceId: ag, designation, familleId, serie, code: numero, facture: `FA-${service.slice(0, 4)}-${numero.slice(-3)}`, mode: "Achat", acquisition: service, service,
      valeur, detail: { prix: valeur, droits: 0, transport: 0, installation: 0 }, residuelle, convention: f.convention,
      segments: !f.duree ? [{ debut: O, base: valeur, duree: 0, methode: "Non amortissable", taux: 0 }] : reste > 0 ? [nouveauSegment({ convention: "Mois" }, param, O, valeur - residuelle - ouverture, reste, groupe ? "Unités d'œuvre" : f.methode)] : [{ debut: O, base: 0, duree: 1, methode: "Linéaire", taux: 0 }],
      unites: groupe ? { libelle: "heures", total: 6000, releves: Object.fromEntries(listeMois(O, "2026-09-30").map((m, i) => [m, 120 + ((i * 37) % 90)])) } : undefined,
      affectation: { service: sv, responsable, centre: `cc-${ag}` }, statut: "En service", ouverture, dateOuverture: O, dotations: {}, derogatoires: {}, depreciation: 0, reevaluation: 0, jointes: [],
      mouvements: [{ id: idc("mi"), date: O, type: "Reprise de données", montant: valeur, detail: "Repris de l'ancien registre", par: "Victor Samba" }],
    };
    immo = { ...immo, biens: [...immo.biens, b] };
  }
  for (const s of societes) {
    const t = new Map<string, number>();
    for (const b of immo.biens.filter((x) => x.societeId === s)) {
      const f = FAMILLES.find((x) => x.id === b.familleId)!;
      t.set(f.compteImmo, (t.get(f.compteImmo) ?? 0) + b.valeur);
      if (b.ouverture) t.set(f.compteAmort, (t.get(f.compteAmort) ?? 0) - b.ouverture);
    }
    ouvertures.get(s)!.autres.push(...[...t].map(([n, v]) => (v > 0 ? D(n, "Immobilisations", v) : C(n, "Amortissements", -v))));
  }

  let d = { ...base, compta: c, immo };
  const faire = <T extends { d: typeof d; erreurs: string[] }>(x: T) => { if (x.erreurs.length) throw new Error(`Données de démonstration : ${x.erreurs.join(" ")}`); d = x.d; return x; };
  const GEST = "Victor Samba";
  const bien = (s: string, agenceId: string, designation: string, familleId: string, prix: number, jour: string, service: string | null, sv: string, responsable: string, plus: Partial<SaisieBien> = {}): SaisieBien => {
    const f = FAMILLES.find((x) => x.id === familleId)!;
    return {
      designation, familleId, societeId: s, agenceId, serie: "", tiersId: frais[s].equipement.id, facture: `EQ-${jour.slice(2, 4)}${jour.slice(5, 7)}-${s.toUpperCase()}${familleId.slice(-1).toUpperCase()}`, mode: "Achat", acquisition: jour, service, detail: { prix, droits: 0, transport: 0, installation: 0 },
      tva: arrondi(prix * base.filiales.find((x) => x.id === s)!.tva), residuelle: 0, duree: f.duree, methode: f.methode, affectation: { service: sv, responsable, centre: `cc-${agenceId}` }, quantite: 1, jointes: [{ nom: "facture.pdf", taille: 212000 }], ...plus,
    };
  };
  const parMois: Record<string, (() => void)[]> = {
    "2026-03": [() => { faire(creerBiens(d, bien("cm", "dla", "Extension de l'atelier de Bonabéri", "fa-bat", 22000000, "2026-03-16", null, "Production", "Gisèle Manga"), GEST)); }],
    "2026-04": [
      () => { faire(creerBiens(d, bien("cm", "dla", "Poste de soudure inverter", "fa-ind", 1200000, "2026-04-01", "2026-04-01", "Production", "Rodrigue Ngando", { serie: "SOUD-7714" }), GEST)); },
      () => { faire(creerContrat(d, { societeId: "cm", agenceId: "dla", bailleur: "Crédit-bail Démonstration", objet: "Chariot élévateur 2,5 tonnes", type: "Location-acquisition", debut: "2026-04-01", valeur: 18000000, taux: 0.09, mois: 36, option: 900000 }, { familleId: "fa-ind", duree: 60, centre: "cc-dla" }, GEST)); },
    ],
    "2026-05": [
      () => { faire(creerBiens(d, bien("ci", "abj", "Étiqueteuse industrielle", "fa-ind", 3800000, "2026-05-11", "2026-05-18", "Production", "Koffi N'Guessan", { serie: "ETQ-0932" }), GEST)); },
      () => { const x = d.immo.biens.find((b) => b.designation === "Banc de test onduleurs")!; faire(rattacherSubvention(d, x.id, 2760000, "2026-05-05", "Fonds d'appui à l'industrie", GEST)); },
    ],
    "2026-06": [() => { faire(creerBiens(d, bien("cm", "yde", "Ordinateurs portables chantier", "fa-inf", 2880000, "2026-06-08", "2026-06-08", "Projets", "Aïcha Njoya", { quantite: 4, serie: "LAP-26" }), GEST)); }, () => { faire(creerBiens(d, bien("ga", "lbv", "Mobilier du showroom", "fa-mob", 2400000, "2026-06-15", "2026-06-15", "Ventes", "Pascal Nzé"), GEST)); }],
    "2026-07": [() => { const x = d.immo.biens.find((b) => b.designation === "Berline de direction")!; faire(sortir(d, x.id, { date: "2026-07-15", motif: "Cession", prix: 6500000, tva: arrondi(6500000 * 0.1925), tiersId: frais.cm.equipement.id, facture: "CES-2026-01", quotite: 1, constat: "Renouvellement du parc" }, "Estelle Bikoï")); }],
    "2026-08": [() => { faire(creerBiens(d, bien("cm", "dla", "Logiciel de dimensionnement solaire", "fa-log", 4200000, "2026-08-03", "2026-08-10", "Projets", "Thierry Tchoua"), GEST)); }, () => { faire(creerBiens(d, bien("sn", "dkr", "Onduleur de secours du dépôt", "fa-ind", 1650000, "2026-08-17", "2026-08-20", "Logistique", "Fatou Ndiaye"), GEST)); }],
    "2026-10": [() => { faire(verserAvance(d, { societeId: "cm", agenceId: "dla", fournisseurId: frais.cm.equipement.id, objet: "Acompte machine de découpe", montant: 5000000, date: "2026-10-12" }, GEST)); }, () => { faire(creerBiens(d, bien("cm", "dla", "Compresseur d'atelier", "fa-ind", 2350000, "2026-10-05", "2026-10-12", "Production", "Francis Mballa", { serie: "CMP-5510" }), GEST)); }],
  };
  for (const m of listeMois(O, "2026-11-01")) {
    parMois[m]?.forEach((f) => f());
    const loc = d.immo.contrats[0];
    if (loc && m >= "2026-05") faire(payerEcheance(d, loc.id, `${m}-05`, "Irène Mouelle"));
    if (m <= "2026-09") for (const s of societes) faire(comptabiliserDotations(d, { societeId: s, jusqua: m }, AUTEUR));
  }
  // Paiement des biens acquis et encaissement de la cession.
  const reglesImmo: NouvellePiece[] = [];
  for (const p of d.compta.pieces.filter((x) => x.journal === "IM")) {
    for (const l of p.lignes.filter((x) => x.tiersId && (x.compte.startsWith("481") || x.compte.startsWith("485")))) {
      const m = l.credit || l.debit;
      const date = addDays(p.date, l.credit ? 32 : 24);
      if (date <= LIMITE) reglesImmo.push({ societeId: p.societeId, agenceId: p.agenceId, journal: "BQ", date, reference: p.reference, libelle: l.credit ? "Paiement d'immobilisation" : "Encaissement de cession", lignes: l.credit ? [D(l.compte, `Règlement ${p.reference}`, m, { tiersId: l.tiersId }), C("5211", `Virement ${p.reference}`, m)] : [D("5211", `Virement ${p.reference}`, m), C(l.compte, `Règlement ${p.reference}`, m, { tiersId: l.tiersId })] });
    }
  }
  d = { ...d, compta: posterLot(d.compta, reglesImmo, { par: "Irène Mouelle" }).c };
  for (const s of ["cm"]) d = { ...d, compta: posterLot(d.compta, [{ societeId: s, agenceId: "dla", journal: "BQ", date: "2026-07-20", reference: "SUB-2026", libelle: "Subvention encaissée", lignes: [D("5211", "Fonds d'appui à l'industrie", 2760000), C("4494", "Fonds d'appui à l'industrie", 2760000)] }], { par: "Irène Mouelle" }).c };

  /* ----- TVA de janvier à septembre ----- */
  for (const s of societes) {
    for (const m of listeMois(O, "2026-09-01")) {
      const x = declarerTva(d, s, siegeDe(base, s), m, AUTEUR);
      if (x.erreurs.length) continue;
      d = { ...d, compta: x.c };
      const dec = d.compta.declarations.at(-1)!;
      if (dec.aPayer) d = { ...d, compta: payerTva(d.compta, dec.id, `bq-${s}`, `${moisSuivant(m)}-15`, siegeDe(base, s), "Irène Mouelle").c };
    }
    d = { ...d, compta: { ...d.compta, declarations: d.compta.declarations.map((x) => (x.societeId === s ? { ...x, date: `${moisSuivant(x.mois)}-10` } : x)) } };
  }
  // Engagements hors bilan.
  for (const e of [
    { societeId: "cm", sens: "Donné" as const, nature: "Caution" as const, tiers: "Mairie de Bafoussam", objet: "Caution de bonne exécution, éclairage public", montant: 2200000, date: "2026-08-04", echeance: "2027-02-28" },
    { societeId: "cm", sens: "Reçu" as const, nature: "Financement" as const, tiers: "Banque de démonstration Cameroun", objet: "Découvert autorisé", montant: 30000000, date: "2026-01-15", echeance: "2026-12-31" },
    { societeId: "ci", sens: "Donné" as const, nature: "Garantie" as const, tiers: "Hôtel Lagune", objet: "Garantie décennale, centrale toiture", montant: 5800000, date: "2026-09-21", echeance: "2027-09-21" },
  ]) d = { ...d, compta: enregistrerEngagement(d.compta, e, siegeDe(base, e.societeId), "Estelle Bikoï").c };

  /* ----- À-nouveaux : stock, banque puis réserves, pour un bilan d'ouverture équilibré ----- */
  c = d.compta;
  const jourDe = (p: { date: string }) => p.date;
  for (const s of societes) {
    const mv = soldes(c, s);
    const phys = valeurStockPhysique(base, s);
    const lignes = [...ouvertures.get(s)!.tiers, ...ouvertures.get(s)!.autres];
    const st = phys.marchandises - (mv.get("311")?.solde ?? 0), fi = phys.finis - (mv.get("361")?.solde ?? 0);
    lignes.push(st >= 0 ? D("311", "Stock de marchandises", st) : C("311", "Stock de marchandises", -st), fi >= 0 ? D("361", "Stock de produits finis", fi) : C("361", "Stock de produits finis", -fi));
    let solde = 0, mini = 0;
    const jours = new Map<string, number>();
    for (const p of piecesDe(c, s)) for (const l of p.lignes) if (l.compte === "5211") jours.set(jourDe(p), (jours.get(jourDe(p)) ?? 0) + l.debit - l.credit);
    for (const [, v] of [...jours].sort((a, b) => a[0].localeCompare(b[0]))) { solde += v; mini = Math.min(mini, solde); }
    lignes.push(D("5211", "Banque", r(REGLAGES[s].coussin - mini, 1000)));
    const ecart = somme(lignes, (l) => l.debit - l.credit);
    lignes.push(ecart >= 0 ? C("1181", "Réserves facultatives", ecart) : D("129", "Report à nouveau", -ecart));
    c = posterLot(c, [{ societeId: s, agenceId: siegeDe(base, s), journal: "AN", date: O, reference: "AN-2026", libelle: "À-nouveaux 2026", origine: `an:${s}-2026`, lignes }], { par: "Estelle Bikoï" }).c;
  }
  if (c.anomalies.length) throw new Error(`Données de démonstration : ${c.anomalies[0].origine} ${c.anomalies[0].motifs.join(" ")}`);

  /* ----- Lettrage, relevés bancaires ----- */
  c = lettrerDocuments(c, auto.docs);
  for (const s of societes) c = lettrageAutomatique(c, s).c;
  for (const s of societes) {
    const lignes = piecesDe(c, s).filter((p) => p.journal !== "AN").flatMap((p) => p.lignes.filter((l) => l.compte === "5211").map((l) => ({ p, l })));
    let initial = piecesDe(c, s).find((p) => p.journal === "AN")!.lignes.find((l) => l.compte === "5211")!.debit;
    const pointes = new Map<string, string>();
    for (const m of listeMois(O, "2026-10-01")) {
      const du = lignes.filter((x) => x.p.date.startsWith(m)).sort((a, b) => a.p.date.localeCompare(b.p.date));
      const ouvert = m === "2026-10";
      // En octobre, le dernier virement émis n'est pas encore passé en banque.
      const oublie = ouvert ? du.filter((x) => x.l.credit > 0 && x.p.libelle.startsWith("Paiement")).at(-1) : undefined;
      const releve: Releve = { id: idc("rv"), societeId: s, tresorerieId: `bq-${s}`, mois: m, initial, final: 0, lignes: [], ...(ouvert ? {} : { valide: { par: "Irène Mouelle", date: `${moisSuivant(m)}-06` } }) };
      for (const x of du) {
        if (x === oublie) continue;
        const id = idc("lr");
        releve.lignes.push({ id, date: x.p.date, libelle: x.p.libelle, reference: x.p.reference, montant: x.l.debit - x.l.credit });
        if (!ouvert) pointes.set(x.l.id, id);
      }
      if (ouvert) {
        releve.lignes.push({ id: idc("lr"), date: "2026-10-30", libelle: "Agios et commissions de mouvement", reference: "AGIOS-10", montant: -48500 });
        if (s === "cm") releve.lignes.push({ id: idc("lr"), date: "2026-10-29", libelle: "Virement reçu, remettant non identifié", reference: "VIR-773120", montant: 1250000 });
      }
      releve.final = initial + somme(releve.lignes, (l) => l.montant);
      initial = releve.final;
      c = { ...c, releves: [...c.releves, releve] };
    }
    c = modifierLignes(c, new Set(pointes.keys()), (l) => ({ ...l, pointe: pointes.get(l.id) }));
  }

  /* ----- Mise en ordre : pièces par date, numéros continus, exercice 2025 archivé, mois clôturés ----- */
  const compteurs: Record<string, number> = {};
  const rang = (j: string) => (j === "AN" ? 0 : 1);
  const tries = [...c.pieces].sort((a, b) => a.date.localeCompare(b.date) || rang(a.journal) - rang(b.journal)).map((p) => {
    const k = `${p.societeId}:${p.journal}:${p.exerciceId}`;
    compteurs[k] = (compteurs[k] ?? 0) + 1;
    return { ...p, numero: `${p.journal}-2026-${String(compteurs[k]).padStart(5, "0")}`, creeLe: p.date };
  });
  c = { ...c, pieces: tries, compteurs, audit: [] };
  for (const s of societes) {
    const fige: Record<string, number> = {};
    for (const l of piecesDe(c, s).find((p) => p.journal === "AN")!.lignes) if (l.compte !== "131") fige[l.compte] = (fige[l.compte] ?? 0) + l.debit - l.credit;
    let net = 0;
    for (const x of soldes(c, s, { exerciceId: `${s}-2026` }).values()) if (/^[678]/.test(x.compte) && x.solde) { const v = r(x.solde * 1.04, 500); fige[x.compte] = v; net += v; }
    fige["891"] = r(REGLAGES[s].resultat * 0.42);
    net += fige["891"];
    // Le chiffre d'affaires 2025 équilibre la balance figée sur le résultat affecté en 2026.
    fige["7051"] = (fige["7051"] ?? 0) - (net + REGLAGES[s].resultat);
    c = { ...c, exercices: c.exercices.map((e) => (e.id === `${s}-2025` ? { ...e, soldes: fige, periodes: e.periodes.map((p) => ({ ...p, statut: "Clôturé définitivement" as const })), archive: { date: "2026-04-28", par: "Estelle Bikoï", resultat: REGLAGES[s].resultat, empreinte: "a41f09c2e77b5d13" } } : e.id === `${s}-2026` ? { ...e, periodes: e.periodes.map((p) => (p.mois <= "2026-09" ? { ...p, statut: "Clôturé provisoirement" as const } : p)) } : e)) };
  }

  /* ----- Travaux en attente pour la démonstration ----- */
  const brouillard = (p: Omit<NouvellePiece, "societeId" | "agenceId">) => { c = { ...c, pieces: [...c.pieces, { ...p, societeId: "cm", agenceId: "dla", id: idc("pc"), exerciceId: "cm-2026", numero: "Brouillard", etat: "Brouillard", lignes: p.lignes.map((l) => ({ ...l, id: idc("l") })), creePar: AUTEUR, creeLe: addDays(TODAY, -1) }] }; };
  brouillard({ journal: "OD", date: "2026-11-12", reference: "OD-FORM", libelle: "Formation habilitation électrique", lignes: [D("633", "Formation de l'équipe de pose", 850000, { an: { centre: "cc-dla" } }), C("4712", "Organisme de formation", 850000)] });
  brouillard({ journal: "AC", date: "2026-11-13", reference: "PUB-118", libelle: "Salon de l'énergie, stand", lignes: [D("627", "Location du stand", 1400000, { an: { centre: "cc-dla" } }), D("4454", "TVA récupérable", 269500), C("4011", frais.cm.telecom.nom, 1669500, { tiersId: frais.cm.telecom.id, echeance: "2026-12-13" })] });
  c = { ...c, anomalies: [{ id: idc("an"), date: addDays(TODAY, -2), origine: "import:carburant-09", motifs: ["La période 09/2026 est clôturée provisoirement : saisie refusée."], piece: { societeId: "cm", agenceId: "yde", journal: "AC", date: "2026-09-28", reference: "CARB-0928", libelle: "Carburant flotte Yaoundé", origine: "import:carburant-09", lignes: [D("6053", "Carburant", 312000, { an: { centre: "cc-yde" } }), C("4011", frais.cm.energie.nom, 312000, { tiersId: frais.cm.energie.id, echeance: "2026-10-28" })] } }] };
  c = { ...c, modeles: [
    { id: idc("mo"), nom: "Provision électricité", societeId: "cm", journal: "OD", libelle: "Provision électricité", recurrence: "Mensuelle", dernier: "2026-10", lignes: [D("6052", "Électricité estimée", 780000, { an: { centre: "cc-dla" } }), C("4486", "Électricité estimée", 780000)] },
    { id: idc("mo"), nom: "Frais de mission", societeId: "cm", journal: "CA", libelle: "Frais de mission", recurrence: "Aucune", lignes: [D("6384", "Frais de mission", 60000, { an: { centre: "cc-dla" } }), C("5711", "Frais de mission", 60000)] },
  ] };
  const retards = facturesOuvertes(postesOuverts(c, "cm"), "client").filter((p) => p.ligne.compte === "4111" && (p.ligne.echeance ?? "") < addDays(TODAY, -20));
  const premier = retards[0];
  if (premier) c = { ...c, relances: [{ id: idc("re"), societeId: "cm", tiersId: premier.ligne.tiersId!, date: addDays(TODAY, -12), niveau: 1, canal: "E-mail", montant: premier.reste, texte: `Votre facture ${premier.piece.reference}, échue le ${dateFr(premier.ligne.echeance!)}, reste à régler.`, par: "Blaise Nkolo" }] };
  const dettes = facturesOuvertes(postesOuverts(c, "cm"), "fournisseur").filter((p) => p.ligne.compte === "4011").slice(0, 3);
  if (dettes.length) c = creerLot(c, "cm", "bq-cm", dettes, addDays(TODAY, -1), "Irène Mouelle");
  // Budgets : réalisé annualisé, avec un écart par section.
  const reel = new Map<string, number>();
  for (const p of c.pieces) for (const l of p.lignes) if (/^[67]/.test(l.compte) && l.an) for (const [axe, sec] of Object.entries(l.an)) if (axe !== "projet") reel.set(sec, (reel.get(sec) ?? 0) + (axe === "centre" ? l.debit - l.credit : l.credit - l.debit));
  c = { ...c, axes: c.axes.map((a) => (a.id !== "centre" ? a : { ...a, sections: a.sections.map((x, i) => ({ ...x, budget: r(Math.abs(reel.get(x.id) ?? 0) * 1.14 * (0.92 + ((i * 3) % 5) * 0.05), 100000) })) })) };

  d = { ...d, compta: c };
  const trouver = (n: string) => d.immo.biens.find((b) => b.designation === n)!;
  faire(demander(d, { bienId: trouver("Ordinateurs portables Yaoundé").id, type: "Rebut", motif: "Matériel hors service, totalement amorti", donnees: { date: "2026-11-14" } }, "Aïcha Njoya"));
  faire(demander(d, { bienId: trouver("Camion porteur 8 tonnes").id, type: "Changement d'estimation", motif: "Usage moins intensif que prévu", donnees: { date: "2026-11-01", duree: "36", residuelle: "3200000", methode: "Linéaire" } }, GEST));
  const camp = faire(creerCampagne(d, { nom: "Inventaire Douala 2026", societeId: "cm", agenceId: "dla", familleId: "", date: addDays(TODAY, -3) }, GEST));
  camp.d.immo.campagnes[0].lignes.slice(0, 4).forEach((l, i) => { d = pointerBien(d, camp.id!, l.bienId, i === 2 ? "Détérioré" : "Présent", i === 2 ? "Unité extérieure endommagée" : "", "Odile Nkana"); });
  c = { ...d.compta, audit: [] };
  for (const [par, action, objet, detail, motif] of [
    ["Estelle Bikoï", "Exercice clôturé définitivement", "cm-2025", "Balance archivée", ""], ["Estelle Bikoï", "Période clôturée", "CM 2026-09", "", ""],
    ["Estelle Bikoï", "Période rouverte", "CM 2026-08", "", "Facture d'énergie oubliée"], ["Estelle Bikoï", "Période clôturée", "CM 2026-08", "", ""],
    ["Blaise Nkolo", "Coordonnées bancaires à valider", parFournisseur("f2").code, "10005-88214", ""], ["Irène Mouelle", "Lot de paiement préparé", "LOT-0001", `${dettes.length} factures`, ""],
  ]) c = auditer(c, par, action, objet, detail, motif || undefined);
  finInitialisation();
  return { compta: c, immo: d.immo };
}
