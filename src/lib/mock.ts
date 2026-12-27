/**
 * Données de démonstration de l'ERP WISED (MVP). Générées de façon déterministe :
 * même jeu à chaque réinitialisation, aucune donnée réelle.
 */
import { creerFinance } from "./compta/seed";
import { circuitAchat, coutStandard, totalAchat, totaux } from "./calculs";
import { TODAY, addDays, diffDays, estOuvre, jourSemaine, joursOuvres, lundiDe } from "./format";
import type {
  Agence, Article, CleApi, Client, CommandeFournisseur, Comptage, Conge, Connecteur, DemandeAchat, DemandePrix, Devis, Devise,
  Employe, Entrepot, Etape, Facture, FactureFournisseur, FeuilleTemps, FicheProduit, Filiale, Fournisseur, Groupe, Ligne, LigneAchat, Lot, Mouvement,
  Operation, Opportunite, OrdreFabrication, ParametresProduction, Pointage, Poste, Projet, Reception, Region, Regle, ReglesTemps, Role, SeuilsAchat,
  Societe, Stock, Tache, Transfert, Utilisateur, Webhook, CommandeClient, LigneCommande, Livraison, Compte, EvenementSecurite, PolitiqueSecurite,
} from "./types";
import { MOT_DE_PASSE_DEMO, empreinte } from "./securite";

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(2026);
const int = (min: number, max: number) => Math.floor(rnd() * (max - min + 1)) + min;
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
const day = (offset: number) => addDays(TODAY, offset);
let seq = 0;
const uid = (p: string) => `${p}${(++seq).toString(36)}`;

/* ---------- Organisation ---------- */

export const societe: Societe = {
  nom: "Helios Énergies SA", activite: "Matériel et installations solaires",
  rccm: "RC/DLA/2016/B/2417", niu: "M041612345678Z", adresse: "Rue Joss, Bonanjo · BP 4521 Douala",
  telephone: "+237 233 42 18 60", email: "contact@helios.exemple.cm",
  banque: "Banque de démonstration", rib: "10005 00001 12345678901 42",
};

/* ---------- Groupe multi-pays ---------- */

export const groupe: Groupe = { nom: "Groupe Helios Énergies", deviseConsolidation: "XAF", tauxMisAJour: TODAY };

/** Taux exprimés en euros. XAF et XOF ont une parité fixe avec l'euro ; USD est indicatif et modifiable. */
export const devises: Devise[] = [
  { code: "XAF", nom: "Franc CFA (Afrique centrale, BEAC)", symbole: "FCFA", tauxEur: 1 / 655.957 },
  { code: "XOF", nom: "Franc CFA (Afrique de l'Ouest, BCEAO)", symbole: "FCFA", tauxEur: 1 / 655.957 },
  { code: "EUR", nom: "Euro", symbole: "€", tauxEur: 1 },
  { code: "USD", nom: "Dollar américain", symbole: "$", tauxEur: 0.92 },
];

export const regions: Region[] = [
  { id: "rc", nom: "Afrique centrale", dirigeant: "Christelle Obiang" },
  { id: "ro", nom: "Afrique de l'Ouest", dirigeant: "Moussa Diallo" },
];

const MENTION_TVA_18 = "TVA au taux normal de 18 %.";
export const filiales: Filiale[] = [
  { id: "cm", nom: "Helios Énergies Cameroun SA", pays: "Cameroun", codePays: "CM", regionId: "rc", devise: "XAF", tva: 0.1925,
    mentionTva: "TVA 19,25 % : TVA 17,5 % et centimes additionnels communaux 10 %.", rccm: "RC/DLA/2016/B/2417", idFiscalLibelle: "NIU", idFiscal: "M041612345678Z",
    adresse: "Rue Joss, Bonanjo · BP 4521 Douala", telephone: "+237 233 42 18 60", email: "contact@helios.exemple.cm", banque: "Banque de démonstration Cameroun", rib: "10005 00001 12345678901 42", dirigeant: "Marc Essomba" },
  { id: "ga", nom: "Helios Énergies Gabon SA", pays: "Gabon", codePays: "GA", regionId: "rc", devise: "XAF", tva: 0.18,
    mentionTva: MENTION_TVA_18, rccm: "RG LBV 2019 B 13025", idFiscalLibelle: "NIF", idFiscal: "201905 X",
    adresse: "Boulevard Triomphal · BP 2210 Libreville", telephone: "+241 011 76 44 20", email: "contact@helios.exemple.ga", banque: "Banque de démonstration Gabon", rib: "40001 09070 00012345601 18", dirigeant: "Pascal Nzé" },
  { id: "ci", nom: "Helios Énergies Côte d'Ivoire SA", pays: "Côte d'Ivoire", codePays: "CI", regionId: "ro", devise: "XOF", tva: 0.18,
    mentionTva: MENTION_TVA_18, rccm: "CI-ABJ-2018-B-21456", idFiscalLibelle: "NCC", idFiscal: "1820456 K",
    adresse: "Boulevard de Marseille, Zone 4 · Abidjan", telephone: "+225 27 21 35 40 10", email: "contact@helios.exemple.ci", banque: "Banque de démonstration Côte d'Ivoire", rib: "CI042 01001 012345678901 77", dirigeant: "Aya Kouassi" },
  { id: "sn", nom: "Helios Énergies Sénégal SA", pays: "Sénégal", codePays: "SN", regionId: "ro", devise: "XOF", tva: 0.18,
    mentionTva: MENTION_TVA_18, rccm: "SN.DKR.2021.B.9876", idFiscalLibelle: "NINEA", idFiscal: "008765432 2Y3",
    adresse: "Route des Almadies · Dakar", telephone: "+221 33 869 12 40", email: "contact@helios.exemple.sn", banque: "Banque de démonstration Sénégal", rib: "SN012 01201 036182000123 45", dirigeant: "Fatou Ndiaye" },
];

export const agences: Agence[] = [
  { id: "dla", code: "DLA", nom: "Douala (Siège)", ville: "Douala", responsable: "Marc Essomba", siege: true, filialeId: "cm", adresse: "Rue Joss, Bonanjo · BP 4521 Douala", telephone: "+237 233 42 18 60" },
  { id: "yde", code: "YDE", nom: "Yaoundé", ville: "Yaoundé", responsable: "Aïcha Njoya", siege: false, filialeId: "cm", adresse: "Avenue Kennedy · BP 1180 Yaoundé", telephone: "+237 222 23 51 07" },
  { id: "baf", code: "BAF", nom: "Bafoussam", ville: "Bafoussam", responsable: "Hervé Kamga", siege: false, filialeId: "cm", adresse: "Route de Foumban · BP 310 Bafoussam", telephone: "+237 233 44 12 90" },
  { id: "gra", code: "GRA", nom: "Garoua", ville: "Garoua", responsable: "Fadimatou Bello", siege: false, filialeId: "cm", adresse: "Quartier Roumdé Adjia · BP 92 Garoua", telephone: "+237 222 27 30 15" },
  { id: "lbv", code: "LBV", nom: "Libreville", ville: "Libreville", responsable: "Pascal Nzé", siege: true, filialeId: "ga", adresse: "Boulevard Triomphal · BP 2210 Libreville", telephone: "+241 011 76 44 20" },
  { id: "abj", code: "ABJ", nom: "Abidjan", ville: "Abidjan", responsable: "Aya Kouassi", siege: true, filialeId: "ci", adresse: "Boulevard de Marseille, Zone 4 · Abidjan", telephone: "+225 27 21 35 40 10" },
  { id: "dkr", code: "DKR", nom: "Dakar", ville: "Dakar", responsable: "Fatou Ndiaye", siege: true, filialeId: "sn", adresse: "Route des Almadies · Dakar", telephone: "+221 33 869 12 40" },
];
const paysDe = (agenceId: string) => filiales.find((f) => f.id === agences.find((a) => a.id === agenceId)?.filialeId)?.codePays ?? "CM";

export const entrepots: Entrepot[] = [
  { id: "e1", agenceId: "dla", nom: "Entrepôt Bonabéri" },
  { id: "e2", agenceId: "dla", nom: "Magasin Akwa" },
  { id: "e3", agenceId: "yde", nom: "Entrepôt Mvan" },
  { id: "e4", agenceId: "baf", nom: "Dépôt Bafoussam" },
  { id: "e5", agenceId: "gra", nom: "Dépôt Garoua" },
  { id: "e6", agenceId: "lbv", nom: "Entrepôt Owendo" },
  { id: "e7", agenceId: "abj", nom: "Entrepôt Vridi" },
  { id: "e8", agenceId: "dkr", nom: "Dépôt Hann" },
];

const TOUS_MODULES: Role["modules"] = ["tableau-de-bord", "moi", "groupe", "ventes", "achats", "stocks", "magasin", "production", "atelier", "projets", "rh", "comptabilite", "immobilisations", "agences", "integrations", "utilisateurs", "import"];
const MODULES_DIRECTION: Role["modules"] = ["tableau-de-bord", "moi", "groupe", "ventes", "achats", "stocks", "magasin", "production", "atelier", "projets", "rh", "comptabilite", "immobilisations", "agences"];

export const roles: Role[] = [
  { id: "r-pdg", nom: "PDG", description: "Tout le groupe, tous les pays, tous les modules et le dernier niveau de validation.",
    modules: TOUS_MODULES, droits: ["conge.responsable", "conge.rh", "temps.valider", "rh.taux", "achat.agence", "achat.filiale", "achat.region", "achat.groupe", "production.lancer"] },
  { id: "r-dgr", nom: "DG de sous-région", description: "Les filiales de sa sous-région : pilotage et validation des achats importants.",
    modules: MODULES_DIRECTION, droits: ["conge.responsable", "temps.valider", "rh.taux", "achat.region", "production.lancer"] },
  { id: "r-dgf", nom: "DG de filiale", description: "Toutes les agences d'un pays : pilotage et validation des achats du pays.",
    modules: [...MODULES_DIRECTION, "utilisateurs"], droits: ["conge.responsable", "temps.valider", "rh.taux", "achat.agence", "achat.filiale", "production.lancer"] },
  { id: "r-admin", nom: "Administrateur", description: "Paramétrage, utilisateurs, intégrations et reprise des données.",
    modules: ["tableau-de-bord", "moi", "groupe", "agences", "integrations", "utilisateurs", "import", "comptabilite", "immobilisations"], droits: ["compta.parametrer", "immo.parametrer"] },
  { id: "r-da", nom: "Direction d'agence", description: "Pilotage complet de son agence et premier niveau de validation.",
    modules: ["tableau-de-bord", "moi", "ventes", "achats", "stocks", "magasin", "production", "projets", "rh", "agences", "immobilisations"],
    droits: ["conge.responsable", "temps.valider", "achat.agence", "rh.taux", "production.lancer"] },
  { id: "r-prod", nom: "Responsable de production", description: "Fiches produits, ordres de fabrication, atelier et paramètres de production.",
    modules: ["tableau-de-bord", "moi", "production", "atelier", "stocks", "achats"], droits: ["production.lancer", "temps.valider"] },
  { id: "r-op", nom: "Opérateur de production", description: "Écran atelier : opérations, quantités, rebuts et arrêts.", modules: ["moi", "atelier"], droits: [] },
  { id: "r-com", nom: "Commercial", description: "Clients, devis, factures ; consultation du stock.",
    modules: ["tableau-de-bord", "moi", "ventes", "stocks"], droits: [] },
  { id: "r-ach", nom: "Acheteur", description: "Demandes de prix, commandes et fournisseurs.",
    modules: ["tableau-de-bord", "moi", "achats", "stocks"], droits: [] },
  { id: "r-mag", nom: "Magasinier", description: "Réceptions, transferts, inventaires et application mobile.",
    modules: ["tableau-de-bord", "moi", "achats", "stocks", "magasin"], droits: [] },
  { id: "r-cp", nom: "Chef de projet", description: "Planification, suivi des coûts et validation des temps de son équipe.",
    modules: ["tableau-de-bord", "moi", "projets", "stocks"], droits: ["temps.valider"] },
  { id: "r-rh", nom: "Ressources humaines", description: "Dossiers du personnel, second niveau de validation des congés.",
    modules: ["tableau-de-bord", "moi", "rh", "import"], droits: ["conge.rh", "temps.valider", "rh.taux"] },
  { id: "r-daf", nom: "Directeur financier", description: "États, trésorerie, budgets et clôtures de toutes les sociétés, en lecture seule.",
    modules: ["tableau-de-bord", "moi", "groupe", "ventes", "achats", "comptabilite", "immobilisations"], droits: [] },
  { id: "r-chef", nom: "Chef comptable", description: "Valide les écritures et les lots de paiement, clôture et rouvre les périodes, approuve les cessions.",
    modules: ["tableau-de-bord", "moi", "ventes", "achats", "comptabilite", "immobilisations"], droits: ["compta.saisir", "compta.valider", "compta.cloturer", "compta.tiers", "compta.tresorerie", "immo.valider"] },
  { id: "r-compta", nom: "Comptable", description: "Saisie, lettrage, TVA et dotations aux amortissements.",
    modules: ["moi", "comptabilite", "immobilisations"], droits: ["compta.saisir"] },
  { id: "r-tiers", nom: "Comptable clients et fournisseurs", description: "Fiches tiers, règlements, lettrage et relances.",
    modules: ["moi", "ventes", "achats", "comptabilite"], droits: ["compta.tiers"] },
  { id: "r-treso", nom: "Trésorier", description: "Banques, caisses, lots de paiement et rapprochement bancaire.",
    modules: ["moi", "comptabilite"], droits: ["compta.tresorerie"] },
  { id: "r-cac", nom: "Commissaire aux comptes", description: "Consultation de toutes les écritures, des états et de la piste d'audit.",
    modules: ["comptabilite", "immobilisations"], droits: [] },
  { id: "r-immo", nom: "Gestionnaire d'immobilisations", description: "Fiches, mouvements et inventaire des immobilisations.",
    modules: ["moi", "immobilisations"], droits: ["immo.gerer", "immo.inventaire"] },
  { id: "r-inv", nom: "Contrôleur d'inventaire", description: "Pointage des biens sur le terrain, sans accès aux valeurs.",
    modules: ["moi", "immobilisations"], droits: ["immo.inventaire"] },
  { id: "r-emp", nom: "Employé", description: "Espace personnel : badgeage, congés et feuilles de temps.", modules: ["moi"], droits: [] },
  { id: "r-four", nom: "Fournisseur", description: "Portail fournisseur : demandes de prix, commandes et factures.", modules: [], droits: [], externe: true },
];


const AG_POIDS = ["dla", "dla", "dla", "dla", "yde", "yde", "yde", "baf", "baf", "gra", "lbv", "lbv", "abj", "abj", "abj", "dkr", "dkr"] as const;
const agenceAuHasard = () => pick(AG_POIDS);

const compteurs: Record<string, number> = {};
function numero(type: string, agenceId: string) {
  const k = `${type}-${agenceId.toUpperCase()}`;
  compteurs[k] = (compteurs[k] ?? 0) + 1;
  return `${k}-2026-${String(compteurs[k]).padStart(5, "0")}`;
}
/** Numéro suivant pour un document créé dans l'interface (numérotation par agence). */
export function numeroSuivant(type: string, agenceId: string, existants: { numero: string }[]) {
  const prefixe = `${type}-${agenceId.toUpperCase()}-2026-`;
  const max = existants.filter((e) => e.numero.startsWith(prefixe)).reduce((m, e) => Math.max(m, Number(e.numero.slice(prefixe.length)) || 0), 0);
  return `${prefixe}${String(max + 1).padStart(5, "0")}`;
}

/* ---------- RH ---------- */

const PRENOMS = ["Marc", "Aïcha", "Paul", "Brice", "Hervé", "Fadimatou", "Carine", "Yannick", "Estelle", "Serge", "Nadège", "Ibrahim", "Solange", "Thierry", "Mireille", "Joël", "Clarisse", "Oumarou"];
const NOMS = ["Essomba", "Njoya", "Tchoua", "Fotso", "Kamga", "Bello", "Mbarga", "Ngono", "Talla", "Abena", "Wamba", "Hamadou", "Ekani", "Nkeng", "Djomo", "Atangana", "Simo", "Moussa", "Biya'a", "Kouam", "Ndzie", "Tagne", "Onana"];
const POSTES: [string, string][] = [
  ["Direction d'agence", "Direction"], ["Commercial", "Ventes"], ["Commercial", "Ventes"], ["Acheteur", "Achats"],
  ["Magasinier", "Logistique"], ["Magasinier", "Logistique"], ["Technicien installation", "Projets"],
  ["Technicien installation", "Projets"], ["Chef de projet", "Projets"], ["Assistant RH", "Ressources humaines"],
  ["Comptable", "Finance"], ["Chauffeur-livreur", "Logistique"], ["Commercial", "Ventes"],
  ["Technicien installation", "Projets"], ["Assistant administratif", "Direction"],
];
const nomComplet = (i: number) => `${PRENOMS[i % PRENOMS.length]} ${NOMS[(i * 7 + 3) % NOMS.length]}`;
const courriel = (nom: string, pays = "CM") =>
  `${nom.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f']/g, "").replace(/\s+/g, ".")}@helios.exemple.${pays.toLowerCase()}`;
const telephone = (pays = "CM") => {
  const n = () => `${int(10, 99)}`;
  if (pays === "GA") return `+241 07 ${n()} ${n()} ${n()}`;
  if (pays === "CI") return `+225 07 ${n()} ${n()} ${n()} ${n()}`;
  if (pays === "SN") return `+221 77 ${int(100, 999)} ${n()} ${n()}`;
  return `+237 6${int(50, 99)} ${n()} ${n()} ${n()}`;
};

const EFFECTIFS: [string, number][] = [["dla", 15], ["yde", 11], ["baf", 7], ["gra", 5], ["lbv", 6], ["abj", 8], ["dkr", 5]];
const REPARTITION = EFFECTIFS.flatMap(([a, n]) => Array.from({ length: n }, (_, rang) => ({ agenceId: a, rang })));
export const employes: Employe[] = REPARTITION.map(({ agenceId, rang }, i) => {
  const [poste, departement] = POSTES[rang];
  const pays = paysDe(agenceId);
  const responsable = agences.find((a) => a.id === agenceId)!.responsable;
  const tirage = rnd();
  const nom = rang === 0 ? responsable : nomComplet(i + 5);
  return {
    id: `emp${i + 1}`, matricule: `HE-${String(1040 + i * 7).padStart(5, "0")}`, agenceId, nom, poste, departement,
    contrat: tirage < 0.75 ? "CDI" : tirage < 0.93 ? "CDD" : "Stage",
    dateEntree: day(-int(60, 2400)), tauxHoraire: int(18, 70) * 100, email: courriel(nom, pays), telephone: telephone(pays),
    congesAcquis: 22 + int(0, 6),
    statut: rang === 0 ? "Présent" : tirage > 0.9 ? "En congé" : tirage > 0.84 ? "Absent" : "Présent",
  };
});

/** Salariés qui correspondent aux comptes de démonstration. */
function personnaliser(agenceId: string, poste: string, nom: string, autre?: Partial<Employe>) {
  const e = employes.find((x) => x.agenceId === agenceId && x.poste === poste)!;
  Object.assign(e, { nom, email: courriel(nom), statut: "Présent" }, autre);
  return e.id;
}
const EMP_MARC = employes.find((e) => e.nom === "Marc Essomba")!.id;
const EMP_AICHA = employes.find((e) => e.nom === "Aïcha Njoya")!.id;
const EMP_PAUL = personnaliser("dla", "Commercial", "Paul Tchoua");
const EMP_BRICE = personnaliser("baf", "Magasinier", "Brice Fotso");
const EMP_CARINE = personnaliser("dla", "Assistant RH", "Carine Mbarga", { poste: "Responsable RH" });
const EMP_JOEL = personnaliser("dla", "Technicien installation", "Joël Talla", { tauxHoraire: 2800 });
const EMP_THIERRY = personnaliser("dla", "Chef de projet", "Thierry Tchoua");

/** Salariés ajoutés : direction du groupe et équipes de production. */
function ajouter(id: string, agenceId: string, nom: string, poste: string, departement: string, tauxHoraire: number): string {
  const pays = paysDe(agenceId);
  employes.push({
    id, matricule: `HE-${String(2000 + employes.length * 7).padStart(5, "0")}`, agenceId, nom, poste, departement, contrat: "CDI",
    dateEntree: day(-int(200, 3000)), tauxHoraire, email: courriel(nom, pays), telephone: telephone(pays), congesAcquis: 26, statut: "Présent",
  });
  return id;
}
const EMP_PDG = ajouter("emp-pdg", "dla", "Samuel Ekwalla", "Président-directeur général", "Direction", 9500);
const EMP_DGR_C = ajouter("emp-dgrc", "lbv", "Christelle Obiang", "DG sous-région Afrique centrale", "Direction", 8200);
const EMP_DGR_O = ajouter("emp-dgro", "abj", "Moussa Diallo", "DG sous-région Afrique de l'Ouest", "Direction", 8200);
const EMP_AYA = employes.find((e) => e.nom === "Aya Kouassi")!.id;
const EMP_GISELE = ajouter("emp-prod1", "dla", "Gisèle Manga", "Responsable de production", "Production", 4200);
const EMP_RODRIGUE = ajouter("emp-prod2", "dla", "Rodrigue Ngando", "Opérateur de production", "Production", 2100);
ajouter("emp-prod3", "dla", "Sylvie Ebongue", "Opératrice de production", "Production", 2000);
ajouter("emp-prod4", "dla", "Francis Mballa", "Technicien de test", "Production", 2600);
ajouter("emp-prod5", "abj", "Koffi N'Guessan", "Chef d'atelier", "Production", 3600);
ajouter("emp-prod6", "abj", "Awa Traoré", "Opératrice de production", "Production", 1900);

const P = (niveau: Utilisateur["perimetre"]["niveau"], ...ids: string[]): Utilisateur["perimetre"] => ({ niveau, ids });
export const utilisateurs: Utilisateur[] = [
  { id: "u0", nom: "Samuel Ekwalla", email: courriel("Samuel Ekwalla"), roleId: "r-pdg", perimetre: P("groupe"), employeId: EMP_PDG, fournisseurId: null, actif: true },
  { id: "u9", nom: "Christelle Obiang", email: courriel("Christelle Obiang", "GA"), roleId: "r-dgr", perimetre: P("region", "rc"), employeId: EMP_DGR_C, fournisseurId: null, actif: true },
  { id: "u10", nom: "Moussa Diallo", email: courriel("Moussa Diallo", "CI"), roleId: "r-dgr", perimetre: P("region", "ro"), employeId: EMP_DGR_O, fournisseurId: null, actif: true },
  { id: "u1", nom: "Marc Essomba", email: courriel("Marc Essomba"), roleId: "r-dgf", perimetre: P("filiale", "cm"), employeId: EMP_MARC, fournisseurId: null, actif: true },
  { id: "u11", nom: "Aya Kouassi", email: courriel("Aya Kouassi", "CI"), roleId: "r-dgf", perimetre: P("filiale", "ci"), employeId: EMP_AYA, fournisseurId: null, actif: true },
  { id: "u2", nom: "Aïcha Njoya", email: courriel("Aïcha Njoya"), roleId: "r-da", perimetre: P("agence", "yde"), employeId: EMP_AICHA, fournisseurId: null, actif: true },
  { id: "u3", nom: "Paul Tchoua", email: courriel("Paul Tchoua"), roleId: "r-com", perimetre: P("agence", "dla"), employeId: EMP_PAUL, fournisseurId: null, actif: true },
  { id: "u4", nom: "Brice Fotso", email: courriel("Brice Fotso"), roleId: "r-mag", perimetre: P("agence", "baf"), employeId: EMP_BRICE, fournisseurId: null, actif: true },
  { id: "u5", nom: "Carine Mbarga", email: courriel("Carine Mbarga"), roleId: "r-rh", perimetre: P("filiale", "cm"), employeId: EMP_CARINE, fournisseurId: null, actif: true },
  { id: "u8", nom: "Thierry Tchoua", email: courriel("Thierry Tchoua"), roleId: "r-cp", perimetre: P("agence", "dla"), employeId: EMP_THIERRY, fournisseurId: null, actif: true },
  { id: "u12", nom: "Gisèle Manga", email: courriel("Gisèle Manga"), roleId: "r-prod", perimetre: P("agence", "dla"), employeId: EMP_GISELE, fournisseurId: null, actif: true },
  { id: "u13", nom: "Rodrigue Ngando", email: courriel("Rodrigue Ngando"), roleId: "r-op", perimetre: P("agence", "dla"), employeId: EMP_RODRIGUE, fournisseurId: null, actif: true },
  { id: "u6", nom: "Joël Talla", email: courriel("Joël Talla"), roleId: "r-emp", perimetre: P("agence", "dla"), employeId: EMP_JOEL, fournisseurId: null, actif: true },
  { id: "u7", nom: "Linda Ngo", email: "linda.ngo@solartech.exemple.com", roleId: "r-four", perimetre: P("agence"), employeId: null, fournisseurId: "f1", actif: true },
  { id: "u14", nom: "Régine Mvogo", email: courriel("Régine Mvogo"), roleId: "r-daf", perimetre: P("groupe"), employeId: "emp-daf", fournisseurId: null, actif: true },
  { id: "u15", nom: "Estelle Bikoï", email: courriel("Estelle Bikoi"), roleId: "r-chef", perimetre: P("filiale", "cm"), employeId: "emp-chef", fournisseurId: null, actif: true },
  { id: "u16", nom: "Rosine Ateba", email: courriel("Rosine Ateba"), roleId: "r-compta", perimetre: P("filiale", "cm"), employeId: "emp-compta", fournisseurId: null, actif: true },
  { id: "u17", nom: "Blaise Nkolo", email: courriel("Blaise Nkolo"), roleId: "r-tiers", perimetre: P("filiale", "cm"), employeId: "emp-tiers", fournisseurId: null, actif: true },
  { id: "u18", nom: "Irène Mouelle", email: courriel("Irène Mouelle"), roleId: "r-treso", perimetre: P("filiale", "cm"), employeId: "emp-treso", fournisseurId: null, actif: true },
  { id: "u19", nom: "Victor Samba", email: courriel("Victor Samba"), roleId: "r-immo", perimetre: P("filiale", "cm"), employeId: "emp-immo", fournisseurId: null, actif: true },
  { id: "u20", nom: "Odile Nkana", email: courriel("Odile Nkana"), roleId: "r-inv", perimetre: P("filiale", "cm"), employeId: "emp-inv", fournisseurId: null, actif: true },
  { id: "u21", nom: "Mariam Coulibaly", email: courriel("Mariam Coulibaly", "CI"), roleId: "r-chef", perimetre: P("region", "ro"), employeId: "emp-chefo", fournisseurId: null, actif: true },
  { id: "u22", nom: "Jean-Paul Eyenga", email: "jp.eyenga@audit.exemple.com", roleId: "r-cac", perimetre: P("groupe"), employeId: null, fournisseurId: null, actif: true },
  { id: "u23", nom: "Olivier Tabi", email: courriel("Olivier Tabi"), roleId: "r-admin", perimetre: P("groupe"), employeId: null, fournisseurId: null, actif: true },
];


const TYPES_CONGE = ["Congé annuel", "Congé annuel", "Congé annuel", "Congé maladie", "Permission exceptionnelle"];
const MOTIFS = ["Vacances en famille", "Événement familial", "Repos", "Déplacement au village", "Rendez-vous médical"];
const directeurDe = (agenceId: string) => agences.find((a) => a.id === agenceId)!.responsable;

export const conges: Conge[] = Array.from({ length: 18 }, (_, i) => {
  const e = i === 16 ? employes.find((x) => x.id === EMP_JOEL)! : i === 17 ? employes.find((x) => x.id === EMP_PAUL)! : employes[(i * 5 + 2) % employes.length];
  let debut = day(int(-25, 40));
  while (!estOuvre(debut)) debut = addDays(debut, 1);
  const duree = int(1, 10);
  const fin = addDays(debut, duree + Math.floor(duree / 5) * 2);
  const jours = joursOuvres(debut, fin);
  const type = pick(TYPES_CONGE);
  const enAttente = i < 6 || i === 16;
  const etape = enAttente ? (i % 2 === 0 ? "Responsable" : "RH") : null;
  const statut: Conge["statut"] = enAttente ? "En attente" : i === 15 ? "Refusé" : "Approuvé";
  const dDemande = day(int(-30, -3));
  const historique: Conge["historique"] = [{ etape: "Demande", decision: "Demande envoyée", par: e.nom, date: dDemande }];
  if (etape === "RH" || !enAttente) historique.push({ etape: "Responsable", decision: statut === "Refusé" ? "Refusé : période de forte activité" : "Approuvé", par: directeurDe(e.agenceId), date: addDays(dDemande, 1) });
  if (!enAttente && statut === "Approuvé") historique.push({ etape: "RH", decision: "Approuvé", par: "Carine Mbarga", date: addDays(dDemande, 2) });
  return { id: `cg${i + 1}`, agenceId: e.agenceId, employeId: e.id, type, debut, fin, jours, motif: pick(MOTIFS), statut, etape, historique };
});

const JOURS_OUVRES: string[] = [];
for (let d = TODAY; JOURS_OUVRES.length < 5; d = addDays(d, -1)) if (estOuvre(d)) JOURS_OUVRES.push(d);

export const pointages: Pointage[] = [];
for (const jour of JOURS_OUVRES) {
  const aujourdhui = jour === TODAY;
  for (const e of employes) {
    if (aujourdhui && (e.statut !== "Présent" || e.id === EMP_JOEL)) continue;
    if (rnd() < 0.05) continue;
    const hEntree = 7 + (rnd() < 0.8 ? 0 : 1);
    const mEntree = int(20, 59);
    const heures = aujourdhui ? 0 : int(70, 100) / 10;
    const totalMin = hEntree * 60 + mEntree + Math.round(heures * 60) + 60;
    pointages.push({
      id: `pt${pointages.length + 1}`, agenceId: e.agenceId, employeId: e.id, date: jour,
      entree: `${String(hEntree).padStart(2, "0")}:${String(mEntree).padStart(2, "0")}`,
      sortie: aujourdhui ? null : `${String(Math.floor(totalMin / 60)).padStart(2, "0")}:${String(totalMin % 60).padStart(2, "0")}`,
      heures, heuresSup: Math.max(0, Math.round((heures - 8) * 10) / 10),
    });
  }
}

export const reglesTemps: ReglesTemps = {
  dureeLegale: 40,
  tranches: [{ jusqua: 48, taux: 0.2 }, { jusqua: 56, taux: 0.3 }, { jusqua: null, taux: 0.4 }],
  majorationNuit: 0.5, nuitDebut: "22:00", nuitFin: "06:00",
};

/* ---------- Tiers ---------- */

const NOMS_CLIENTS: [string, string][] = [
  ["Brasseries du Littoral", "Agroalimentaire"], ["Clinique Sainte-Anne", "Santé"], ["Hôtel Le Wouri", "Hôtellerie"],
  ["Cimenterie du Sud", "Industrie"], ["Collège Polyvalent Excellence", "Éducation"], ["Transports Nkam Express", "Transport"],
  ["Supermarché Bon Prix", "Distribution"], ["Minoterie Centrale", "Agroalimentaire"], ["Pharmacie de la Paix", "Santé"],
  ["Coopérative Cacao Mbam", "Agriculture"], ["Imprimerie Moderne", "Services"], ["Résidence Les Palmiers", "Immobilier"],
  ["Laiterie des Hauts Plateaux", "Agroalimentaire"], ["Garage Auto Plus", "Automobile"], ["Mairie de Dschang", "Secteur public"],
  ["Hôtel Bénoué Palace", "Hôtellerie"], ["Coton du Nord", "Agriculture"], ["Station Service Sahel", "Énergie"],
  ["Boulangerie La Mie Dorée", "Agroalimentaire"], ["Institut Supérieur du Golfe", "Éducation"], ["Scierie de l'Est", "Industrie"],
  ["Centre Médical Espoir", "Santé"], ["Quincaillerie Générale", "Distribution"], ["Ferme Avicole du Noun", "Agriculture"],
  ["Hôtel Okoumé Palace", "Hôtellerie"], ["Société Forestière de l'Estuaire", "Industrie"], ["Clinique El Rapha", "Santé"],
  ["Résidence Les Cocotiers", "Immobilier"], ["Groupe Scolaire La Lagune", "Éducation"], ["Supermarché Prima Center", "Distribution"],
  ["Coopérative Cacao de Soubré", "Agriculture"], ["Imprimerie du Plateau", "Services"], ["Hôtel Terrou-Bi Rivage", "Hôtellerie"],
  ["Ferme Maraîchère des Niayes", "Agriculture"], ["Pharmacie Mermoz", "Santé"], ["Atelier Mécanique de Thiaroye", "Automobile"],
];
const AG_CLIENTS = ["dla", "yde", "dla", "dla", "yde", "dla", "yde", "dla", "yde", "yde", "dla", "dla", "baf", "dla", "baf", "gra", "gra", "gra", "baf", "dla", "yde", "baf", "yde", "baf",
  "lbv", "lbv", "lbv", "abj", "abj", "abj", "abj", "abj", "dkr", "dkr", "dkr", "dkr"];
const FONCTIONS = ["Directeur général", "Responsable technique", "Directeur financier", "Responsable des achats", "Gérant"];
const QUARTIERS = ["Akwa", "Bonapriso", "Bastos", "Mvog-Mbi", "Tamdja", "Djeleng", "Plateau", "Bonamoussadi"];

export const clients: Client[] = NOMS_CLIENTS.map(([nom, secteur], i) => {
  const agenceId = AG_CLIENTS[i];
  const ville = agences.find((a) => a.id === agenceId)!.ville;
  const domaine = nom.toLowerCase().normalize("NFD").replace(/[̀-ͯ']/g, "").replace(/[^a-z]+/g, "").slice(0, 14);
  const contacts = Array.from({ length: 1 + (i % 3) }, (_, k) => {
    const n = nomComplet(i * 3 + 1 + k * 5);
    return { nom: n, fonction: FONCTIONS[(i + k) % FONCTIONS.length], telephone: telephone(paysDe(agenceId)), email: `${n.split(" ")[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}@${domaine}.exemple.${paysDe(agenceId).toLowerCase()}` };
  });
  return {
    id: `cl${i + 1}`, agenceId, nom, secteur, ville, adresse: paysDe(agenceId) === "CM" ? `${pick(QUARTIERS)}, ${ville}` : ville,
    contact: contacts[0].nom, telephone: contacts[0].telephone, email: contacts[0].email, contacts,
  };
});
// Des filiales clientes d'autres filiales du groupe (ventes internes, neutralisées en consolidation).
clients.push(
  { id: "cl-int-ga", agenceId: "dla", nom: "Helios Énergies Gabon SA", secteur: "Filiale du groupe", ville: "Libreville", adresse: "Boulevard Triomphal, Libreville", contact: "Pascal Nzé", telephone: "+241 011 76 44 20", email: "achats@helios.exemple.ga", contacts: [{ nom: "Pascal Nzé", fonction: "Directeur général", telephone: "+241 011 76 44 20", email: "achats@helios.exemple.ga" }], interneFilialeId: "ga" },
  { id: "cl-int-sn", agenceId: "abj", nom: "Helios Énergies Sénégal SA", secteur: "Filiale du groupe", ville: "Dakar", adresse: "Route des Almadies, Dakar", contact: "Fatou Ndiaye", telephone: "+221 33 869 12 40", email: "achats@helios.exemple.sn", contacts: [{ nom: "Fatou Ndiaye", fonction: "Directrice générale", telephone: "+221 33 869 12 40", email: "achats@helios.exemple.sn" }], interneFilialeId: "sn" },
);
const clientDe = (agenceId: string) => pick(clients.filter((c) => c.agenceId === agenceId && !c.interneFilialeId));
const commercialDe = (agenceId: string) =>
  pick(employes.filter((e) => e.agenceId === agenceId && (e.departement === "Ventes" || e.departement === "Direction"))).nom;

const F = (id: string, nom: string, categorie: string, categoriesArticles: string[], ville: string, delaiJours: number, note: number, contact: string): Fournisseur => ({
  id, nom, categorie, categoriesArticles, ville, delaiJours, note, contact, telephone: telephone(),
  email: `${contact.split(" ")[0].toLowerCase()}@${nom.toLowerCase().replace(/[^a-z]+/g, "").slice(0, 12)}.exemple.com`,
});
export const fournisseurs: Fournisseur[] = [
  F("f1", "SolarTech Afrique", "Panneaux & onduleurs", ["Panneaux", "Onduleurs", "Régulation"], "Douala", 12, 4.6, "Linda Ngo"),
  F("f2", "Câbleries du Cameroun", "Câbles", ["Câbles"], "Douala", 5, 4.2, "Patrice Eboa"),
  F("f3", "ElectroDistrib SA", "Appareillage", ["Appareillage"], "Yaoundé", 7, 3.9, "Sandrine Mvondo"),
  F("f4", "Batteries Sahel", "Batteries", ["Batteries"], "Garoua", 15, 4.0, "Abdou Saïdou"),
  F("f5", "Import Lumière SARL", "Éclairage", ["Éclairage"], "Douala", 21, 3.5, "Rachel Dikoum"),
  F("f6", "Quincaillerie de l'Ouest", "Fixations & outillage", ["Fixations"], "Bafoussam", 3, 4.4, "Gaston Fokou"),
  F("f7", "Shenzhen Power Co.", "Panneaux & onduleurs", ["Panneaux", "Onduleurs", "Batteries"], "Import (Chine)", 45, 4.1, "Wei Zhang"),
  F("f8", "Générale Électrique du Centre", "Appareillage", ["Appareillage", "Câbles"], "Yaoundé", 6, 3.8, "Didier Owona"),
];

/* ---------- Stocks ---------- */

function ean13(base12: string) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(base12[i]) * (i % 2 ? 3 : 1);
  return base12 + ((10 - (s % 10)) % 10);
}
const A = (n: number, ref: string, nom: string, categorie: string, unite: string, prixAchat: number, suivi: Article["suivi"], rotation: Article["rotation"] = "FIFO", conservation: number | null = null): Article => ({
  id: ref.toLowerCase(), ref, ean: ean13(`20412600${String(n).padStart(4, "0")}`), nom, categorie, unite, prixAchat,
  prixVente: Math.round((prixAchat * 1.32) / 500) * 500, suivi, rotation, conservation,
});
export const articles: Article[] = [
  A(1, "PAN-450", "Panneau solaire monocristallin 450 W", "Panneaux", "pièce", 92000, "Série"),
  A(2, "PAN-330", "Panneau solaire polycristallin 330 W", "Panneaux", "pièce", 64000, "Série"),
  A(3, "OND-5K", "Onduleur hybride 5 kVA", "Onduleurs", "pièce", 485000, "Série"),
  A(4, "OND-3K", "Onduleur hybride 3 kVA", "Onduleurs", "pièce", 310000, "Série"),
  A(5, "BAT-200", "Batterie gel 200 Ah 12 V", "Batteries", "pièce", 168000, "Lot", "FEFO", 540),
  A(6, "BAT-LI5", "Batterie lithium 5 kWh", "Batteries", "pièce", 890000, "Série"),
  A(7, "REG-60", "Régulateur de charge MPPT 60 A", "Régulation", "pièce", 74000, "Série"),
  A(8, "CAB-6", "Câble solaire 6 mm² (rouleau 100 m)", "Câbles", "rouleau", 58000, "Lot"),
  A(9, "CAB-16", "Câble souple 16 mm² (rouleau 50 m)", "Câbles", "rouleau", 96000, "Lot"),
  A(10, "DIS-32", "Disjoncteur DC 32 A", "Appareillage", "pièce", 6500, "Aucun"),
  A(11, "COF-12", "Coffret de protection 12 modules", "Appareillage", "pièce", 18500, "Aucun"),
  A(12, "MC4-PR", "Connecteurs MC4 (paire)", "Appareillage", "paire", 900, "Aucun"),
  A(13, "STR-AL", "Structure de fixation aluminium", "Fixations", "kit", 42000, "Aucun"),
  A(14, "MAS-ETA", "Mastic d'étanchéité toiture (cartouche)", "Fixations", "cartouche", 4500, "Lot", "FEFO", 365),
  A(15, "LED-50", "Projecteur LED 50 W", "Éclairage", "pièce", 9500, "Lot"),
  A(16, "LAM-SOL", "Lampadaire solaire autonome 60 W", "Éclairage", "pièce", 135000, "Série"),
  A(17, "PAR-T2", "Parafoudre DC type 2", "Appareillage", "pièce", 27000, "Aucun"),
  A(18, "MAT-6M", "Mât galvanisé 6 m", "Fixations", "pièce", 68000, "Aucun"),
  A(19, "BOI-IP65", "Boîtier étanche IP65", "Appareillage", "pièce", 14500, "Aucun"),
  // Produits fabriqués dans nos ateliers : le prix d'achat devient le coût standard, recalculé plus bas.
  { ...A(20, "COF-CAB", "Coffret de protection câblé DC/AC", "Coffrets", "pièce", 70000, "Lot"), fabrique: true },
  { ...A(21, "KIT-1K", "Kit solaire autonome 1 kWc", "Kits solaires", "kit", 980000, "Série"), fabrique: true },
  { ...A(22, "LAM-ASM", "Lampadaire solaire 60 W assemblé", "Éclairage", "pièce", 300000, "Série"), fabrique: true },
];
const ZONES: Record<string, string> = { Panneaux: "A", Onduleurs: "B", Batteries: "C", Régulation: "B", Câbles: "D", Appareillage: "E", Fixations: "F", Éclairage: "G", Coffrets: "H", "Kits solaires": "H" };

export const stocks: Stock[] = articles.flatMap((a, i) =>
  entrepots.map((e, j) => {
    const base = a.prixAchat > 200000 ? 12 : a.prixAchat > 50000 ? 40 : 260;
    const facteur = [1, 0.35, 0.7, 0.4, 0.25, 0.35, 0.6, 0.3][j];
    const seuil = Math.max(2, Math.round(base * facteur * 0.3));
    const bas = (i * 3 + j * 5) % 11 === 0;
    const physique = bas ? int(0, seuil - 1) : Math.round(base * facteur * (0.5 + rnd()));
    return {
      articleId: a.id, entrepotId: e.id, physique, reserve: Math.min(physique, int(0, Math.ceil(physique * 0.25))), seuil,
      emplacement: `${ZONES[a.categorie]}-${String((i % 4) + 1).padStart(2, "0")}-${(i % 3) + 1}`, dernierComptage: day(-int(2, 75)),
    };
  }),
);

/** Lots en stock : les quantités de chaque ligne suivie par lot sont réparties sur 1 à 3 lots. */
export const lots: Lot[] = [];
for (const s of stocks) {
  const a = articles.find((x) => x.id === s.articleId)!;
  if (a.suivi !== "Lot" || s.physique === 0) continue;
  const n = Math.min(s.physique, int(1, 3));
  let reste = s.physique;
  for (let k = 0; k < n; k++) {
    const q = k === n - 1 ? reste : Math.max(1, Math.round((reste * int(30, 60)) / 100));
    reste -= q;
    const entree = day(-int(20, 160) - k * 90);
    let peremption: string | null = null;
    if (a.conservation) {
      peremption = addDays(entree, a.conservation);
      // Quelques lots proches de la péremption ou expirés, pour montrer les alertes.
      if (a.id === "bat-200" && s.entrepotId === "e1" && k === n - 1) peremption = day(24);
      if (a.id === "mas-eta" && s.entrepotId === "e3" && k === n - 1) peremption = day(-6);
      if (a.id === "mas-eta" && s.entrepotId === "e4" && k === 0) peremption = day(41);
    }
    lots.push({ id: uid("lot"), articleId: a.id, entrepotId: s.entrepotId, numero: `L${entree.slice(2, 4)}${entree.slice(5, 7)}-${String(int(100, 999))}${k}`, quantite: q, entree, peremption });
  }
}

const TYPES_MVT = ["Entrée", "Sortie", "Sortie", "Sortie", "Transfert", "Ajustement"] as const;
export const mouvements: Mouvement[] = Array.from({ length: 70 }, (_, i) => {
  const e = pick(entrepots);
  const type = pick(TYPES_MVT);
  const prefixe = { Entrée: "REC", Sortie: "BL", Transfert: "TRF", Ajustement: "INV" }[type];
  const a = pick(articles);
  const lot = a.suivi === "Lot" ? (lots.find((l) => l.articleId === a.id && l.entrepotId === e.id)?.numero ?? null) : null;
  return {
    id: `mv${i + 1}`, date: day(-Math.floor(i / 3)), agenceId: e.agenceId, entrepotId: e.id, articleId: a.id, type,
    quantite: type === "Ajustement" ? int(-3, 3) || 1 : int(1, 40), reference: `${prefixe}-${String(1200 - i).padStart(5, "0")}`,
    lot, par: pick(employes.filter((x) => x.agenceId === e.agenceId && x.departement === "Logistique").concat(employes.filter((x) => x.agenceId === e.agenceId)).slice(0, 3)).nom,
  };
});

const STATUTS_TRF = ["Demandé", "Expédié", "En transit", "En transit", "Reçu", "Reçu", "Reçu", "Reçu"] as const;
const AUTRES = ["yde", "baf", "gra"];
export const transferts: Transfert[] = STATUTS_TRF.map((statut, i) => {
  const versSiege = i % 4 === 3;
  const autre = AUTRES[i % 3];
  const agenceId = versSiege ? autre : "dla";
  return {
    id: `tr${i + 1}`, numero: numero("TRF", agenceId), deAgenceId: agenceId, versAgenceId: versSiege ? "dla" : autre,
    articleId: articles[(i * 3) % articles.length].id, quantite: int(4, 60), statut, date: day(-i * 2 - 1),
  };
});

export const comptages: Comptage[] = [
  { e: "e4", j: -3, n: 4 }, { e: "e1", j: -5, n: 6 }, { e: "e3", j: -9, n: 5 },
].map(({ e, j, n }, i) => {
  const ent = entrepots.find((x) => x.id === e)!;
  return {
    id: `cp${i + 1}`, numero: numero("INV", ent.agenceId), date: day(j), agenceId: ent.agenceId, entrepotId: e,
    par: pick(employes.filter((x) => x.agenceId === ent.agenceId && x.departement === "Logistique")).nom,
    lignes: articles.slice(i * 3, i * 3 + n).map((a) => {
      const theorique = stocks.find((s) => s.articleId === a.id && s.entrepotId === e)!.physique;
      return { articleId: a.id, theorique, compte: theorique + (rnd() < 0.7 ? 0 : int(-2, 1)) };
    }),
  };
});

/* ---------- Ventes ---------- */

const SERVICES = [
  { designation: "Main-d'œuvre d'installation (jour-technicien)", prix: 45000 },
  { designation: "Étude technique et dimensionnement", prix: 150000 },
  { designation: "Transport et manutention", prix: 60000 },
];

/** Lignes de vente au taux de TVA du pays de l’agence. */
function lignesVente(agenceId: string): Ligne[] {
  const TVA = filiales.find((f) => f.id === agences.find((a) => a.id === agenceId)!.filialeId)!.tva;
  const n = int(2, 4);
  const choix = new Set<string>();
  while (choix.size < n) choix.add(pick(articles).id);
  const lignes: Ligne[] = [...choix].map((id) => {
    const a = articles.find((x) => x.id === id)!;
    const quantite = a.prixVente > 300000 ? int(1, 4) : a.prixVente > 50000 ? int(2, 24) : int(10, 80);
    return { id: uid("l"), articleId: a.id, designation: a.nom, quantite, prixUnitaire: a.prixVente, remise: rnd() < 0.25 ? 0.05 : 0, tva: TVA };
  });
  const s = pick(SERVICES);
  lignes.push({ id: uid("l"), articleId: null, designation: s.designation, quantite: s.prix === 45000 ? int(2, 10) : 1, prixUnitaire: s.prix, remise: 0, tva: TVA });
  return lignes;
}

const ETAPES: Etape[] = ["Prospect", "Qualifié", "Proposition", "Négociation", "Gagné"];
const OBJETS = ["Installation solaire 20 kWc", "Kit autonome site isolé", "Éclairage public solaire", "Extension parc batteries", "Maintenance annuelle", "Fourniture onduleurs", "Centrale hybride toiture", "Pompage solaire"];
export const opportunites: Opportunite[] = Array.from({ length: 24 }, (_, i) => {
  const agenceId = agenceAuHasard();
  return {
    id: `op${i + 1}`, agenceId, clientId: clientDe(agenceId).id, titre: OBJETS[i % OBJETS.length],
    montant: int(8, 220) * 250000, etape: ETAPES[i % 5], commercial: commercialDe(agenceId),
  };
});

export const devis: Devis[] = Array.from({ length: 42 }, (_, i) => {
  const agenceId = agenceAuHasard();
  const age = 42 - i;
  const t = rnd();
  const lignes = lignesVente(agenceId);
  const d = day(-age * 2);
  return {
    id: `dv${i + 1}`, numero: numero("DEV", agenceId), agenceId, clientId: clientDe(agenceId).id, date: d, validite: addDays(d, 30),
    commercial: commercialDe(agenceId), lignes, montant: totaux(lignes).ttc, notes: "",
    statut: age < 4 ? (t < 0.5 ? "Brouillon" : "Envoyé") : t < 0.55 ? "Accepté" : t < 0.8 ? "Envoyé" : "Refusé",
  };
});

const MOYENS = ["Virement", "Mobile Money", "Carte", "Mobile Money", "Virement"] as const;
export const factures: Facture[] = Array.from({ length: 130 }, (_, i) => {
  const agenceId = agenceAuHasard();
  const age = Math.round((130 - i) * 1.15) + 4;
  const dateF = day(-age);
  const lignes = lignesVente(agenceId);
  const montant = totaux(lignes).ttc;
  const t = rnd();
  let statut: Facture["statut"];
  if (age > 30) statut = t < 0.78 ? "Payée" : t < 0.86 ? "Partielle" : "En retard";
  else statut = t < 0.3 ? "Payée" : t < 0.42 ? "Partielle" : "En attente";
  const paye = statut === "Payée" ? montant : statut === "Partielle" ? Math.round((montant * int(3, 6)) / 10) : 0;
  const moyen = pick(MOYENS);
  const paiements = paye > 0
    ? [{ id: uid("pa"), date: addDays(dateF, Math.min(age - 1, int(3, 25))), montant: paye, moyen, reference: `${moyen === "Mobile Money" ? "MOMO" : moyen === "Carte" ? "CB" : "VIR"}-${int(100000, 999999)}` }]
    : [];
  return {
    id: `fa${i + 1}`, numero: numero("FAC", agenceId), agenceId, clientId: clientDe(agenceId).id, devisId: null, date: dateF,
    echeance: addDays(dateF, 30), lignes, montant, paye, paiements, statut, moyen,
  };
});

// Ventes entre filiales : Douala livre le Gabon, Abidjan livre le Sénégal.
for (const [agenceId, clientId, n] of [["dla", "cl-int-ga", 4], ["abj", "cl-int-sn", 3]] as const) {
  for (let k = 0; k < n; k++) {
    const dateF = day(-(k * 21 + 9));
    const lignes = lignesVente(agenceId);
    const montant = totaux(lignes).ttc;
    const paye = k > 0 ? montant : 0;
    factures.push({
      id: `fa-int-${clientId}-${k}`, numero: numero("FAC", agenceId), agenceId, clientId, devisId: null, date: dateF, echeance: addDays(dateF, 45),
      lignes, montant, paye, paiements: paye ? [{ id: uid("pa"), date: addDays(dateF, 30), montant: paye, moyen: "Virement", reference: `VIR-GRP-${int(1000, 9999)}` }] : [],
      statut: paye ? "Payée" : "En attente", moyen: "Virement",
    });
  }
}

/* ---------- Commandes clients et livraisons ---------- */

/** Quelques devis envoyés deviennent des commandes : confirmées, livrées en partie ou livrées sans être encore facturées. */
export const commandesClients: CommandeClient[] = [];
export const livraisons: Livraison[] = [];
{
  const candidats = devis.filter((d) => d.statut === "Envoyé" && d.date < day(-8) && d.lignes.some((l) => l.articleId)).slice(0, 6);
  const ETATS = ["Confirmée", "Confirmée", "Livrée partiellement", "Livrée", "Confirmée", "Livrée partiellement"] as const;
  candidats.forEach((dv, i) => {
    dv.statut = "Accepté";
    const etat = ETATS[i];
    const entrepotId = entrepots.find((e) => e.agenceId === dv.agenceId)!.id;
    const client = clients.find((c) => c.id === dv.clientId)!;
    const id = `cc${i + 1}`;
    const dateC = addDays(dv.date, 3);
    const lignes: LigneCommande[] = dv.lignes.map((l) => {
      const livre = etat === "Livrée" ? l.quantite : etat === "Livrée partiellement" && l.articleId ? Math.floor(l.quantite / 2) : 0;
      return { ...l, id: uid("lc"), livre, facture: 0 };
    });
    const cde: CommandeClient = {
      id, numero: numero("CC", dv.agenceId), agenceId: dv.agenceId, clientId: dv.clientId, devisId: dv.id, entrepotId, date: dateC,
      livraisonPrevue: day(int(2, 12)), commercial: dv.commercial, adresseLivraison: client.adresse, reference: `BC client ${int(1000, 9999)}`,
      lignes, montant: dv.montant, statut: etat, note: "",
    };
    commandesClients.push(cde);
    // Le reste à livrer est réservé dans l'entrepôt de la commande.
    for (const l of lignes) {
      if (!l.articleId) continue;
      const st = stocks.find((x) => x.articleId === l.articleId && x.entrepotId === entrepotId);
      if (st) { st.reserve += l.quantite - l.livre; st.physique = Math.max(st.physique, st.reserve); }
    }
    if (etat !== "Confirmée") {
      const dateL = addDays(dateC, int(2, 5));
      livraisons.push({
        id: `bl${i + 1}`, numero: numero("BL", dv.agenceId), commandeId: id, agenceId: dv.agenceId, clientId: dv.clientId, entrepotId, date: dateL,
        par: "Magasin", transporteur: "Véhicule de l'agence", receptionnaire: client.contact, factureId: null,
        lignes: lignes.filter((l) => l.livre > 0).map((l) => ({ ligneId: l.id, articleId: l.articleId, designation: l.designation, quantite: l.livre, lots: [] })),
      });
    }
  });
}

/* ---------- Achats ---------- */

/** Seuils par filiale, HT dans sa devise : au-delà de chaque seuil, un niveau de validation de plus. */
export const seuilsAchat: Record<string, SeuilsAchat> = {
  cm: { libre: 500000, agence: 5000000, filiale: 20000000, region: 50000000 },
  ga: { libre: 300000, agence: 3000000, filiale: 10000000, region: 30000000 },
  ci: { libre: 300000, agence: 3000000, filiale: 10000000, region: 30000000 },
  sn: { libre: 300000, agence: 3000000, filiale: 10000000, region: 30000000 },
};
const seuilsAgence = (agenceId: string) => seuilsAchat[agences.find((a) => a.id === agenceId)!.filialeId];

const sousSeuil = stocks.filter((s) => s.physique < s.seuil);
export const demandesAchat: DemandeAchat[] = [
  ...sousSeuil.slice(0, 10).map((s, i): DemandeAchat => {
    const agenceId = entrepots.find((e) => e.id === s.entrepotId)!.agenceId;
    return {
      id: `da${i + 1}`, numero: numero("DA", agenceId), agenceId, articleId: s.articleId, quantite: s.seuil * 3,
      origine: "Automatique (seuil)", statut: i < 5 ? "À valider" : i < 8 ? "Validée" : "Commandée", date: day(-i), demandeur: "Système",
    };
  }),
  ...Array.from({ length: 6 }, (_, i): DemandeAchat => {
    const agenceId = agenceAuHasard();
    return {
      id: `da${i + 11}`, numero: numero("DA", agenceId), agenceId, articleId: pick(articles).id, quantite: int(5, 80),
      origine: "Manuelle", statut: (["À valider", "Validée", "Commandée"] as const)[i % 3], date: day(-i * 2 - 1),
      demandeur: pick(employes.filter((e) => e.agenceId === agenceId)).nom,
    };
  }),
];

/* ---------- Projets (définis avant les achats pour l'imputation) ---------- */

const DEF_PROJETS: [string, string, number, number, number][] = [
  ["Centrale solaire 60 kWc", "dla", 78000000, -74, 120],
  ["Éclairage solaire du campus", "dla", 31500000, -49, 80],
  ["Autonomie énergétique clinique", "yde", 46000000, -64, 90],
  ["Toiture solaire supermarché", "yde", 39000000, -89, 80],
  ["Pompage solaire coopérative", "yde", 18500000, -24, 70],
  ["Mini-réseau laiterie", "baf", 27000000, -54, 100],
  ["Éclairage public mairie", "baf", 22000000, -114, 100],
  ["Kit hybride hôtel", "gra", 34000000, -34, 85],
  ["Alimentation usine coton", "gra", 52000000, 2, 110],
  ["Électrification du lycée d'Owendo", "lbv", 36000000, -40, 90],
  ["Centrale toiture hôtel Lagune", "abj", 58000000, -58, 110],
  ["Pompage maraîcher des Niayes", "dkr", 21000000, -18, 75],
];
/** titre, part de la durée, dépendances (indices) */
const MODELE_TACHES: [string, number, number[]][] = [
  ["Étude technique et relevés", 0.12, []],
  ["Commande du matériel", 0.2, [0]],
  ["Préparation du site", 0.1, [0]],
  ["Pose des structures", 0.15, [2]],
  ["Installation des panneaux", 0.2, [3, 1]],
  ["Câblage et protections", 0.15, [4]],
  ["Mise en service", 0.08, [5]],
  ["Formation des utilisateurs", 0.06, [6]],
];

export const projets: Projet[] = [];
export const taches: Tache[] = [];
DEF_PROJETS.forEach(([nom, agenceId, prixVente, debutJ, duree], i) => {
  const debut = day(debutJ);
  const fin = addDays(debut, duree);
  const ecoule = Math.min(1, Math.max(0, -debutJ / duree));
  const retard = i === 3 || i === 6;
  const avancement = retard ? Math.max(0, ecoule - 0.22) : Math.min(1, ecoule * (0.92 + rnd() * 0.1));
  const budget = Math.round(prixVente * 0.72);
  const derive = retard ? 1.24 : 0.9 + rnd() * 0.18;
  const coutReel = Math.round(budget * avancement * derive);
  const id = `pr${i + 1}`;
  const deLAgence = employes.filter((e) => e.agenceId === agenceId);
  const dediee = deLAgence.filter((e) => e.departement === "Projets");
  const equipe = dediee.length > 0 ? dediee : deLAgence;
  projets.push({
    id, code: `PRJ-${agenceId.toUpperCase()}-${String(i + 1).padStart(3, "0")}`, nom, agenceId, clientId: clientDe(agenceId).id,
    chef: (equipe.find((e) => e.poste === "Chef de projet") ?? equipe[0]).nom, debut, fin, budget, prixVente,
    coutTemps: Math.round(coutReel * 0.34), coutAchats: Math.round(coutReel * 0.66), avancement,
    statut: debutJ > 0 ? "Planifié" : ecoule >= 1 && !retard ? "Terminé" : retard ? "En retard" : "En cours",
  });
  // Planification au plus tôt, en respectant les dépendances fin → début.
  const longueur = 0.86;
  const fins: string[] = [];
  MODELE_TACHES.forEach(([titre, part, deps], k) => {
    const tDebut = deps.length ? deps.map((d) => fins[d]).sort().at(-1)! : debut;
    const tFin = addDays(tDebut, Math.max(2, Math.round((part / longueur) * duree)));
    fins.push(tFin);
    const avance = diffDays(debut, tFin) / duree <= avancement + 0.02;
    const commence = diffDays(debut, tDebut) / duree <= avancement;
    const statut: Tache["statut"] = avance ? "Terminé" : commence ? (k % 3 === 2 ? "En revue" : "En cours") : "À faire";
    taches.push({ id: `${id}-t${k + 1}`, projetId: id, titre, responsable: equipe[k % equipe.length].nom, statut, debut: tDebut, fin: tFin, dependances: deps.map((d) => `${id}-t${d + 1}`), jalon: false });
  });
  const finTravaux = fins.at(-1)!;
  taches.push({ id: `${id}-t9`, projetId: id, titre: "Réception du chantier", responsable: projets.at(-1)!.chef, statut: avancement >= 1 ? "Terminé" : "À faire", debut: finTravaux, fin: finTravaux, dependances: [`${id}-t8`], jalon: true });
});

/* ---------- Commandes fournisseurs ---------- */

function lignesAchat(f: Fournisseur, agenceId: string): LigneAchat[] {
  const candidats = articles.filter((a) => f.categoriesArticles.includes(a.categorie));
  const n = Math.min(candidats.length, int(1, 3));
  const choisis = [...candidats].sort(() => rnd() - 0.5).slice(0, n);
  const projetsAgence = projets.filter((p) => p.agenceId === agenceId && p.statut !== "Terminé");
  return choisis.map((a) => ({
    id: uid("la"), articleId: a.id, quantite: a.prixAchat > 300000 ? int(2, 8) : a.prixAchat > 50000 ? int(6, 40) : int(40, 300),
    prixUnitaire: Math.round((a.prixAchat * (0.95 + rnd() * 0.08)) / 100) * 100, recu: 0,
    projetId: projetsAgence.length && rnd() < 0.35 ? pick(projetsAgence).id : null,
  }));
}

function approuver(v: CommandeFournisseur["validations"], agenceId: string, d: string) {
  const f = filiales.find((x) => x.id === agences.find((a) => a.id === agenceId)!.filialeId)!;
  const valideur = (n: number) => (n === 1 ? directeurDe(agenceId) : n === 2 ? f.dirigeant : n === 3 ? regions.find((r) => r.id === f.regionId)!.dirigeant : "Samuel Ekwalla");
  return v.map((x) => ({ ...x, statut: "Approuvé" as const, par: valideur(x.niveau), date: d }));
}

export const commandesFournisseurs: CommandeFournisseur[] = Array.from({ length: 22 }, (_, i) => {
  const agenceId = agenceAuHasard();
  const f = pick(fournisseurs);
  const age = (22 - i) * 3;
  const dateC = day(-age);
  const lignes = lignesAchat(f, agenceId);
  const montant = totalAchat(lignes);
  const statut: CommandeFournisseur["statut"] =
    age > f.delaiJours + 6 ? "Reçue" : age > f.delaiJours ? "Reçue partiellement" : age > 3 ? "Confirmée" : "Envoyée";
  for (const l of lignes) l.recu = statut === "Reçue" ? l.quantite : statut === "Reçue partiellement" ? Math.ceil(l.quantite / 2) : 0;
  return {
    id: `cf${i + 1}`, numero: numero("BC", agenceId), agenceId, fournisseurId: f.id, date: dateC,
    livraisonPrevue: addDays(dateC, f.delaiJours), lignes, montant, statut,
    validations: approuver(circuitAchat(montant, seuilsAgence(agenceId)), agenceId, dateC),
    creePar: pick(employes.filter((e) => e.agenceId === agenceId && e.departement !== "Projets")).nom, note: "",
    confirmeeLe: statut === "Envoyée" ? null : addDays(dateC, 1),
  };
});

// Commandes en cours de validation, en brouillon, et une commande SolarTech à confirmer sur le portail.
function commande(agenceId: string, fId: string, statut: CommandeFournisseur["statut"], quantites: number, etat: (v: CommandeFournisseur["validations"]) => CommandeFournisseur["validations"]): CommandeFournisseur {
  const f = fournisseurs.find((x) => x.id === fId)!;
  const lignes = lignesAchat(f, agenceId).map((l) => ({ ...l, quantite: l.quantite * quantites }));
  const montant = totalAchat(lignes);
  return {
    id: `cf${commandesFournisseurs.length + 1}`, numero: numero("BC", agenceId), agenceId, fournisseurId: fId, date: day(-1),
    livraisonPrevue: addDays(TODAY, f.delaiJours), lignes, montant, statut,
    validations: etat(circuitAchat(montant, seuilsAgence(agenceId))),
    creePar: agenceId === "baf" ? "Brice Fotso" : pick(employes.filter((e) => e.agenceId === agenceId && e.poste === "Acheteur")).nom,
    note: "", confirmeeLe: null,
  };
}
commandesFournisseurs.push(commande("yde", "f4", "En validation", 1, (v) => v));
commandesFournisseurs.push(commande("dla", "f7", "En validation", 3, (v) => v.map((x) => (x.niveau === 1 ? { ...x, statut: "Approuvé" as const, par: "Marc Essomba", date: day(-1) } : x))));
commandesFournisseurs.push(commande("abj", "f7", "En validation", 6, (v) => v.map((x) => (x.niveau <= 2 ? { ...x, statut: "Approuvé" as const, par: "Aya Kouassi", date: day(-1) } : x))));
commandesFournisseurs.push(commande("baf", "f6", "Brouillon", 1, () => []));
commandesFournisseurs.push(commande("dla", "f1", "Envoyée", 1, (v) => approuver(v, "dla", day(-1))));
commandesFournisseurs.push(commande("yde", "f1", "Confirmée", 1, (v) => approuver(v, "yde", day(-6))));
commandesFournisseurs.at(-1)!.confirmeeLe = day(-5);
commandesFournisseurs.at(-1)!.date = day(-6);

export const receptions: Reception[] = commandesFournisseurs
  .filter((c) => c.lignes.some((l) => l.recu > 0))
  .map((c) => {
    const ent = entrepots.find((e) => e.agenceId === c.agenceId)!;
    return {
      id: uid("rc"), numero: numero("REC", c.agenceId), commandeId: c.id, agenceId: c.agenceId, entrepotId: ent.id,
      date: addDays(c.livraisonPrevue, int(-1, 2)) > TODAY ? TODAY : addDays(c.livraisonPrevue, int(-1, 2)),
      par: pick(employes.filter((e) => e.agenceId === c.agenceId && e.departement === "Logistique")).nom,
      lignes: c.lignes.filter((l) => l.recu > 0).map((l) => ({ ligneId: l.id, articleId: l.articleId, quantite: l.recu, lot: null, peremption: null })),
    };
  });

export const demandesPrix: DemandePrix[] = [
  { article: "pan-450", q: 120, agence: "dla", f: ["f1", "f7"], rep: [{ f: "f7", p: 86000, d: 50 }], limite: 3 },
  { article: "ond-5k", q: 10, agence: "yde", f: ["f1", "f7"], rep: [], limite: 5 },
  { article: "bat-200", q: 40, agence: "gra", f: ["f4", "f7"], rep: [{ f: "f4", p: 171000, d: 15 }, { f: "f7", p: 158000, d: 48 }], limite: -1 },
  { article: "reg-60", q: 25, agence: "baf", f: ["f1"], rep: [{ f: "f1", p: 72500, d: 10 }], limite: -8 },
].map((r, i) => {
  const dt = day(r.limite - 7);
  return {
    id: `dp${i + 1}`, numero: numero("DP", r.agence), agenceId: r.agence, articleId: r.article, quantite: r.q, date: dt, dateLimite: day(r.limite),
    fournisseurIds: r.f, reponses: r.rep.map((x) => ({ fournisseurId: x.f, prixUnitaire: x.p, delaiJours: x.d, commentaire: "", date: addDays(dt, 2) })),
    statut: r.limite < -5 ? "Clôturée" : "Ouverte", retenu: r.limite < -5 ? "f1" : null,
  };
});

export const facturesFournisseurs: FactureFournisseur[] = commandesFournisseurs
  .filter((c) => c.statut === "Reçue")
  .slice(-6)
  .map((c, i) => {
    const valeur = c.lignes.reduce((s, l) => s + l.recu * l.prixUnitaire, 0);
    const d = addDays(c.livraisonPrevue, 2);
    return {
      id: `ff${i + 1}`, numero: `FA-${fournisseurs.find((f) => f.id === c.fournisseurId)!.nom.slice(0, 3).toUpperCase()}-${int(1000, 9999)}`,
      fournisseurId: c.fournisseurId, commandeId: c.id, agenceId: c.agenceId, date: d > TODAY ? TODAY : d, echeance: addDays(d, 45),
      montant: i === 2 ? Math.round(valeur * 1.04) : valeur, fichier: `facture-${c.numero.toLowerCase()}.pdf`,
      statut: i === 2 ? "Écart" : i < 2 ? "Conforme" : "À contrôler",
    };
  });

/* ---------- Feuilles de temps ---------- */

const activites = ["Installation sur site", "Câblage", "Étude et relevés", "Déplacement", "Mise en service"];
export const feuillesTemps: FeuilleTemps[] = [];
const LUNDI = lundiDe(TODAY);
for (const e of employes.filter((x) => x.departement === "Projets")) {
  const projetsAgence = projets.filter((p) => p.agenceId === e.agenceId && p.statut !== "Planifié" && p.statut !== "Terminé");
  for (const semaine of [addDays(LUNDI, -14), addDays(LUNDI, -7), LUNDI]) {
    const courante = semaine === LUNDI;
    if (courante && e.id !== EMP_JOEL) continue;
    const choisis = projetsAgence.length ? [...projetsAgence].sort(() => rnd() - 0.5).slice(0, Math.min(2, projetsAgence.length)) : [null];
    const lignes = choisis.map((p, k) => ({
      id: uid("lt"), projetId: p?.id ?? null, activite: activites[(k + feuillesTemps.length) % activites.length],
      heures: Array.from({ length: 7 }, (_, j) => {
        if (courante && j > jourSemaine(TODAY)) return 0;
        if (j === 6) return 0;
        if (j === 5) return k === 0 && rnd() < 0.4 ? 4 : 0;
        const totalJour = 8 + (rnd() < 0.3 ? int(1, 2) : 0);
        return choisis.length === 1 ? totalJour : k === 0 ? Math.ceil(totalJour * 0.6) : Math.floor(totalJour * 0.4);
      }),
    }));
    const nuit = Array.from({ length: 7 }, (_, j) => (j < 5 && rnd() < 0.15 && !courante ? 2 : 0));
    const statut: FeuilleTemps["statut"] = courante ? "Brouillon" : semaine === addDays(LUNDI, -7) && rnd() < 0.55 ? "Soumise" : "Validée";
    feuillesTemps.push({ id: uid("ft"), employeId: e.id, agenceId: e.agenceId, semaine, lignes, nuit, statut, commentaire: "" });
  }
}

/* ---------- Intégrations ---------- */

export const connecteurs: Connecteur[] = [
  { id: "c1", nom: "WhatsApp Business", description: "Envoi des devis, factures et liens de paiement aux clients.", actif: true, mvp: true },
  { id: "c2", nom: "Slack", description: "Alertes de rupture de stock et validations dans vos canaux.", actif: true, mvp: true },
  { id: "c3", nom: "Microsoft Teams", description: "Notifications et validations dans Teams.", actif: false, mvp: false },
  { id: "c4", nom: "Shopify", description: "Synchronisation du catalogue, des commandes et du stock.", actif: false, mvp: false },
  { id: "c5", nom: "Salesforce", description: "Synchronisation des comptes et des opportunités.", actif: false, mvp: false },
];
export const webhooks: Webhook[] = [
  { id: "w1", url: "https://compta.exemple.cm/hooks/factures", evenement: "facture.validee", actif: true, derniereLivraison: "Aujourd'hui 09:42", succes: 0.998 },
  { id: "w2", url: "https://logistique.exemple.cm/hooks/stock", evenement: "stock.sous_seuil", actif: true, derniereLivraison: "Aujourd'hui 08:15", succes: 0.981 },
  { id: "w3", url: "https://bi.exemple.cm/ingest", evenement: "paiement.recu", actif: false, derniereLivraison: "03/11/2026 17:20", succes: 0.912 },
];
export const regles: Regle[] = [
  { id: "r1", nom: "Réapprovisionnement automatique", quand: "Stock d'un article sous son seuil", alors: "Créer une demande d'achat pour l'agence concernée", actif: true, executions: 46 },
  { id: "r2", nom: "Alerte facture en retard", quand: "Facture échue depuis plus de 7 jours", alors: "Notifier le commercial sur Slack", actif: true, executions: 19 },
  { id: "r3", nom: "Envoi du lien de paiement", quand: "Facture validée", alors: "Envoyer le lien de paiement par WhatsApp", actif: true, executions: 88 },
  { id: "r4", nom: "Transfert reçu", quand: "Transfert inter-agences reçu", alors: "Notifier l'agence d'origine", actif: false, executions: 0 },
];
export const clesApi: CleApi[] = [
  { id: "k1", nom: "Site e-commerce", prefixe: "wsd_live_8f2a", perimetre: "Ventes, Stocks · toutes agences", creeLe: "2026-11-03", dernierUsage: "Aujourd'hui 10:02" },
  { id: "k2", nom: "Application magasinier", prefixe: "wsd_live_c41d", perimetre: "Stocks · toutes agences", creeLe: "2026-11-05", dernierUsage: "Aujourd'hui 09:58" },
  { id: "k3", nom: "Tests d'intégration", prefixe: "wsd_test_17be", perimetre: "Tous modules · Douala", creeLe: "2026-11-09", dernierUsage: "10/11/2026 16:31" },
];

/* ---------- Production ---------- */

export const parametresProduction: ParametresProduction = {
  motifsRebut: ["Composant défectueux", "Erreur de câblage", "Test électrique non conforme", "Choc ou rayure", "Erreur de montage"],
  motifsArret: ["Panne machine", "Manque de matière", "Réglage", "Attente de contrôle", "Coupure de courant"],
  cout: { mainOeuvre: true, machine: true, fraisGeneraux: 12 },
  consommation: "Au démarrage",
};

export const postes: Poste[] = [
  { id: "p1", nom: "Préparation des kits", agenceId: "dla", atelier: "Atelier d'assemblage Bonabéri", type: "Manuel", capacite: 8, coutHoraire: 3500, actif: true },
  { id: "p2", nom: "Câblage électrique", agenceId: "dla", atelier: "Atelier d'assemblage Bonabéri", type: "Manuel", capacite: 16, coutHoraire: 4200, actif: true },
  { id: "p3", nom: "Assemblage mécanique", agenceId: "dla", atelier: "Atelier d'assemblage Bonabéri", type: "Manuel", capacite: 8, coutHoraire: 3800, actif: true },
  { id: "p4", nom: "Banc de test électrique", agenceId: "dla", atelier: "Atelier d'assemblage Bonabéri", type: "Machine", capacite: 7, coutHoraire: 6500, actif: true },
  { id: "p5", nom: "Emballage et étiquetage", agenceId: "dla", atelier: "Atelier d'assemblage Bonabéri", type: "Manuel", capacite: 8, coutHoraire: 2800, actif: true },
  { id: "p6", nom: "Assemblage", agenceId: "abj", atelier: "Atelier Vridi", type: "Manuel", capacite: 8, coutHoraire: 3600, actif: true },
  { id: "p7", nom: "Test et contrôle", agenceId: "abj", atelier: "Atelier Vridi", type: "Machine", capacite: 6, coutHoraire: 6000, actif: true },
];

const op = (id: string, nom: string, posteId: string, reglage: number, unitaire: number, consignes = ""): Operation => ({ id, nom, posteId, reglage, unitaire, consignes });
export const fichesProduit: FicheProduit[] = [
  { articleId: "cof-cab", lotEconomique: 10, delaiJours: 3, misAJour: day(-20),
    composants: [{ articleId: "cof-12", quantite: 1, perte: 0 }, { articleId: "dis-32", quantite: 4, perte: 0.02 }, { articleId: "par-t2", quantite: 1, perte: 0 }, { articleId: "cab-16", quantite: 0.1, perte: 0.05 }],
    operations: [
      op("o1", "Préparation des composants", "p1", 15, 6, "Contrôler les références des disjoncteurs."),
      op("o2", "Câblage du coffret", "p2", 20, 45, "Respecter le schéma unifilaire CF-02. Serrage au couple."),
      op("o3", "Test d'isolement et de continuité", "p4", 10, 12, "Isolement supérieur à 1 MΩ sous 500 V."),
    ] },
  { articleId: "kit-1k", lotEconomique: 5, delaiJours: 5, misAJour: day(-12),
    composants: [
      { articleId: "pan-450", quantite: 2, perte: 0 }, { articleId: "ond-3k", quantite: 1, perte: 0 }, { articleId: "bat-200", quantite: 2, perte: 0 },
      { articleId: "reg-60", quantite: 1, perte: 0 }, { articleId: "cof-cab", quantite: 1, perte: 0 }, { articleId: "str-al", quantite: 1, perte: 0 },
      { articleId: "cab-6", quantite: 0.3, perte: 0.05 }, { articleId: "mc4-pr", quantite: 4, perte: 0.1 },
    ],
    operations: [
      op("o1", "Préparation du kit", "p1", 20, 25, "Vérifier les numéros de série des panneaux et de l'onduleur."),
      op("o2", "Pré-câblage onduleur et batteries", "p2", 15, 60, "Câbles batterie 16 mm², cosses serties."),
      op("o3", "Test fonctionnel complet", "p4", 15, 35, "Charge 30 min, contrôle de la régulation."),
      op("o4", "Emballage et étiquetage", "p5", 10, 20, "Étiquette avec le numéro de série du kit."),
    ] },
  { articleId: "lam-asm", lotEconomique: 8, delaiJours: 4, misAJour: day(-30),
    composants: [
      { articleId: "pan-330", quantite: 1, perte: 0 }, { articleId: "bat-200", quantite: 1, perte: 0 }, { articleId: "led-50", quantite: 1, perte: 0.02 },
      { articleId: "reg-60", quantite: 1, perte: 0 }, { articleId: "mat-6m", quantite: 1, perte: 0 }, { articleId: "boi-ip65", quantite: 1, perte: 0 },
      { articleId: "mas-eta", quantite: 0.5, perte: 0.1 },
    ],
    operations: [
      op("o1", "Câblage de la tête de lampadaire", "p2", 10, 35, "Étanchéité des presse-étoupes."),
      op("o2", "Montage sur mât", "p3", 15, 40, "Fixation de la tête et du panneau, orientation 15°."),
      op("o3", "Test d'allumage et d'autonomie", "p4", 10, 15, "Allumage crépusculaire sous cache."),
    ] },
];

// Coûts standard des produits fabriqués (fiches et postes définis ci-dessus).
for (const f of fichesProduit) {
  const a = articles.find((x) => x.id === f.articleId)!;
  a.prixAchat = coutStandard({ articles, fichesProduit, postes, parametresProduction }, a.id).total;
}
Object.assign(articles.find((a) => a.id === "cof-cab")!, { prixVente: 98000 });
Object.assign(articles.find((a) => a.id === "kit-1k")!, { prixVente: 1490000 });
Object.assign(articles.find((a) => a.id === "lam-asm")!, { prixVente: 425000 });

/** Ordres de fabrication de démonstration, à tous les stades. */
function ordre(i: number, articleId: string, agenceId: string, entrepotId: string, quantite: number, debutJ: number, statut: OrdreFabrication["statut"], origine: OrdreFabrication["origine"], avancement = 0): OrdreFabrication {
  const fiche = fichesProduit.find((f) => f.articleId === articleId)!;
  const debut = day(debutJ);
  const fin = addDays(debut, fiche.delaiJours);
  const termine = statut === "Terminé" || statut === "Clôturé";
  const commence = termine || statut === "En cours";
  const nOps = fiche.operations.length;
  const faites = termine ? nOps : statut === "En cours" ? Math.max(1, Math.round(nOps * avancement)) : 0;
  const rebutTotal = termine && i % 2 === 0 ? 1 : 0;
  const equipe = employes.filter((e) => e.agenceId === agenceId && e.departement === "Production");
  const operations = fiche.operations.map((o, k) => {
    const prevu = o.reglage + o.unitaire * quantite;
    const finie = k < faites;
    const enCours = !finie && commence && k === faites;
    return {
      operationId: o.id, nom: o.nom, posteId: o.posteId, prevu, statut: finie ? ("Terminée" as const) : enCours ? ("En cours" as const) : ("À faire" as const),
      qteBonne: finie ? quantite - (k >= 1 ? rebutTotal : 0) : enCours ? Math.floor(quantite / 2) : 0, qteRebut: finie && k === 1 ? rebutTotal : 0,
      debut: finie || enCours ? `${addDays(debut, k)}T08:${String(10 + k * 7).padStart(2, "0")}` : null,
      tempsReel: finie ? Math.round(prevu * (0.9 + rnd() * 0.3)) : enCours ? Math.round(prevu * 0.45) : 0,
      operateur: finie || enCours ? pick(equipe).nom : null,
    };
  });
  const qteProduite = termine ? quantite - rebutTotal : 0;
  const consommations = fiche.composants.map((c) => {
    const brut = c.quantite * quantite * (1 + c.perte);
    const prevue = ["pièce", "paire", "kit"].includes(articles.find((a) => a.id === c.articleId)!.unite) ? Math.ceil(brut - 1e-9) : Math.round(brut * 100) / 100;
    const lotsArticle = lots.filter((l) => l.articleId === c.articleId && l.entrepotId === entrepotId);
    return {
      articleId: c.articleId, prevue, consommee: commence ? prevue : 0,
      lots: commence && lotsArticle.length ? [{ numero: lotsArticle[0].numero, quantite: prevue }] : [],
    };
  });
  const numeroOF = numero("OF", agenceId);
  const lot = termine ? `PF${debut.slice(2, 4)}${debut.slice(5, 7)}-${numeroOF.slice(-3)}` : null;
  const journal: OrdreFabrication["journal"] = [{ date: `${addDays(debut, -2)}T09:00`, type: "Création", texte: `Ordre créé (${origine.toLowerCase()})`, par: "Gisèle Manga" }];
  if (statut !== "Planifié" && statut !== "Annulé") journal.push({ date: `${addDays(debut, -1)}T15:30`, type: "Lancement", texte: "Composants réservés", par: "Gisèle Manga" });
  if (commence) journal.push({ date: operations[0].debut!, type: "Démarrage", texte: `Démarrage : ${operations[0].nom}`, par: operations[0].operateur!, posteId: operations[0].posteId });
  if (rebutTotal) journal.push({ date: `${addDays(debut, 1)}T14:20`, type: "Déclaration", texte: "1 rebut déclaré", par: operations[1].operateur ?? "—", posteId: operations[1].posteId, motif: "Erreur de câblage", qteRebut: 1, qteBonne: 0 });
  if (statut === "En cours" && i % 2 === 1) journal.push({ date: `${TODAY}T10:05`, type: "Arrêt", texte: "Arrêt de 25 min", par: operations[0].operateur!, posteId: operations[0].posteId, motif: "Réglage", duree: 25 });
  if (termine) journal.push({ date: `${fin}T16:40`, type: "Fin", texte: `${qteProduite} produit(s) entré(s) en stock, lot ${lot}`, par: operations.at(-1)!.operateur! });
  if (statut === "Clôturé") journal.push({ date: `${addDays(fin, 1)}T09:00`, type: "Clôture", texte: "Coûts arrêtés", par: "Gisèle Manga" });
  return {
    id: `of${i}`, numero: numeroOF, agenceId, entrepotId, articleId, quantite, debut, fin, statut, origine,
    devisId: null, priorite: i === 3 ? "Urgente" : "Normale", operations, consommations, journal, lot, qteProduite,
    creePar: "Gisèle Manga", lanceLe: statut === "Planifié" ? null : addDays(debut, -1), termineLe: termine ? fin : null, clotureLe: statut === "Clôturé" ? addDays(fin, 1) : null,
  };
}
export const ordresFabrication: OrdreFabrication[] = [
  ordre(1, "cof-cab", "dla", "e1", 20, -24, "Clôturé", "Stock sous le seuil"),
  ordre(2, "kit-1k", "dla", "e1", 6, -16, "Clôturé", "Commande client"),
  ordre(3, "kit-1k", "dla", "e1", 8, -6, "En cours", "Commande client", 0.5),
  ordre(4, "lam-asm", "dla", "e1", 12, -9, "En cours", "Commande client", 0.34),
  ordre(5, "cof-cab", "dla", "e1", 15, -3, "Terminé", "Stock sous le seuil"),
  ordre(6, "kit-1k", "dla", "e1", 10, 2, "Lancé", "Commande client"),
  ordre(7, "lam-asm", "dla", "e1", 20, 6, "Planifié", "Manuel"),
  ordre(8, "kit-1k", "dla", "e1", 30, 9, "Planifié", "Commande client"),
];
// Atelier d'Abidjan : mêmes produits, postes locaux.
function ordreAbidjan(i: number, articleId: string, quantite: number, debutJ: number, statut: OrdreFabrication["statut"], origine: OrdreFabrication["origine"], avancement = 0) {
  const o = ordre(i, articleId, "abj", "e7", quantite, debutJ, statut, origine, avancement);
  o.operations = o.operations.map((x, k) => ({ ...x, posteId: k === o.operations.length - 1 ? "p7" : "p6" }));
  o.journal = o.journal.map((j) => ({ ...j, par: j.par === "Gisèle Manga" ? "Koffi N'Guessan" : j.par, posteId: j.posteId ? "p6" : undefined }));
  o.creePar = "Koffi N'Guessan";
  return o;
}
ordresFabrication.push(ordreAbidjan(9, "cof-cab", 12, -12, "Clôturé", "Stock sous le seuil"), ordreAbidjan(10, "lam-asm", 10, -2, "En cours", "Commande client", 0.34));

// Les produits finis des ordres terminés sont en stock avec leur lot, et les entrées tracées.
for (const o of ordresFabrication.filter((x) => x.lot)) {
  lots.push({ id: uid("lot"), articleId: o.articleId, entrepotId: o.entrepotId, numero: o.lot!, quantite: Math.max(1, Math.round(o.qteProduite * 0.6)), entree: o.termineLe!, peremption: null });
  mouvements.unshift({ id: uid("mv"), date: o.termineLe!, agenceId: o.agenceId, entrepotId: o.entrepotId, articleId: o.articleId, type: "Entrée", quantite: o.qteProduite, reference: o.numero, lot: o.lot, par: o.creePar });
}
// Les ordres lancés ou en cours réservent leurs composants.
for (const o of ordresFabrication.filter((x) => x.statut === "Lancé")) {
  for (const c of o.consommations) {
    const st = stocks.find((x) => x.articleId === c.articleId && x.entrepotId === o.entrepotId);
    if (st) { st.physique = Math.max(st.physique, st.reserve + Math.ceil(c.prevue)); st.reserve += Math.ceil(c.prevue); }
  }
}
// Un transfert entre filiales : Douala envoie des kits à Libreville.
transferts.unshift({ id: "tr-int", numero: numero("TRF", "dla"), deAgenceId: "dla", versAgenceId: "lbv", articleId: "kit-1k", quantite: 4, statut: "En transit", date: day(-3) });

/* ---------- Équipe comptable ---------- */

// Ajoutée à la fin, sans tirage aléatoire : les autres données de démonstration ne changent pas.
([["emp-daf", "dla", "Régine Mvogo", "Directrice financière", 7600], ["emp-chef", "dla", "Estelle Bikoï", "Chef comptable", 5400], ["emp-compta", "dla", "Rosine Ateba", "Comptable général", 3100],
  ["emp-tiers", "dla", "Blaise Nkolo", "Comptable clients et fournisseurs", 2900], ["emp-treso", "dla", "Irène Mouelle", "Responsable de la trésorerie", 3400], ["emp-immo", "dla", "Victor Samba", "Gestionnaire d'immobilisations", 2800],
  ["emp-inv", "dla", "Odile Nkana", "Contrôle d'inventaire", 2000], ["emp-chefo", "abj", "Mariam Coulibaly", "Chef comptable", 5200]] as const).forEach(([id, agenceId, nom, poste, tauxHoraire], i) => {
  employes.push({
    id, matricule: `HE-${String(3000 + i * 7).padStart(5, "0")}`, agenceId, nom, poste, departement: "Finance", contrat: "CDI", dateEntree: day(-400 - i * 130), tauxHoraire,
    email: courriel(nom.replace("ï", "i"), paysDe(agenceId)), telephone: agenceId === "abj" ? "+225 07 44 18 20 31" : `+237 699 40 1${i} 2${i}`, congesAcquis: 24, statut: "Présent",
  });
});

/* ---------- Sécurité des comptes ---------- */

export const politiqueSecurite: PolitiqueSecurite = { inactivite: 30, longueurMin: 10, tentativesMax: 5, blocage: 15, doubleFacteurRoles: ["r-pdg", "r-dgr", "r-dgf"] };
export const comptes: Compte[] = utilisateurs.map((u, i) => ({
  utilisateurId: u.id, empreinte: empreinte(MOT_DE_PASSE_DEMO, u.id), doubleFacteur: false,
  telephone: employes.find((e) => e.id === u.employeId)?.telephone ?? "+237 699 12 34 56",
  echecs: 0, bloqueJusqua: null, derniereConnexion: `${day(-(i % 4) - 1)}T0${7 + (i % 3)}:${10 + i * 3}`, motDePasseModifie: day(-40 - i * 9),
}));
export const evenementsSecurite: EvenementSecurite[] = comptes.flatMap((c, i) => [
  { id: uid("ev"), utilisateurId: c.utilisateurId, date: c.derniereConnexion!, appareil: i % 2 ? "Chrome sur Android" : "Edge sur Windows", type: "Connexion" as const },
  { id: uid("ev"), utilisateurId: c.utilisateurId, date: `${day(-6)}T08:4${i % 10}`, appareil: "Edge sur Windows", type: "Connexion" as const },
]);

const base = {
  groupe, devises, regions, filiales,
  agences, entrepots, roles, utilisateurs, employes, conges, pointages, feuillesTemps, reglesTemps,
  clients, opportunites, devis, factures, fournisseurs, demandesAchat, demandesPrix, commandesFournisseurs, receptions,
  facturesFournisseurs, seuilsAchat, articles, stocks, lots, mouvements, transferts, comptages, projets, taches,
  connecteurs, webhooks, regles, clesApi,
  postes, fichesProduit, ordresFabrication, parametresProduction,
  commandesClients, livraisons, comptes, evenementsSecurite, politiqueSecurite,
};
export type Base = typeof base;
/** Données de démonstration, avec la comptabilité et les immobilisations déduites des autres modules. */
export const donneesInitiales = { ...base, ...creerFinance(base) };
export type Donnees = typeof donneesInitiales;

/** Identifiant unique pour un enregistrement créé dans l'interface. */
export const nouvelId = (prefixe: string) => `${prefixe}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
