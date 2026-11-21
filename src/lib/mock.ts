/**
 * Données de démonstration de l'ERP WISED (MVP). Générées de façon déterministe :
 * même jeu à chaque réinitialisation, aucune donnée réelle.
 */
import { TVA, circuitAchat, totalAchat, totaux } from "./calculs";
import { TODAY, addDays, diffDays, estOuvre, jourSemaine, joursOuvres, lundiDe } from "./format";
import type {
  Agence, Article, CleApi, Client, CommandeFournisseur, Comptage, Conge, Connecteur, DemandeAchat, DemandePrix, Devis,
  Employe, Entrepot, Etape, Facture, FactureFournisseur, FeuilleTemps, Fournisseur, Ligne, LigneAchat, Lot, Mouvement,
  Opportunite, Pointage, Projet, Reception, Regle, ReglesTemps, Role, SeuilsAchat, Societe, Stock, Tache, Transfert,
  Utilisateur, Webhook,
} from "./types";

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

export const agences: Agence[] = [
  { id: "dla", code: "DLA", nom: "Douala (Siège)", ville: "Douala", responsable: "Marc Essomba", siege: true, adresse: "Rue Joss, Bonanjo · BP 4521 Douala", telephone: "+237 233 42 18 60" },
  { id: "yde", code: "YDE", nom: "Yaoundé", ville: "Yaoundé", responsable: "Aïcha Njoya", siege: false, adresse: "Avenue Kennedy · BP 1180 Yaoundé", telephone: "+237 222 23 51 07" },
  { id: "baf", code: "BAF", nom: "Bafoussam", ville: "Bafoussam", responsable: "Hervé Kamga", siege: false, adresse: "Route de Foumban · BP 310 Bafoussam", telephone: "+237 233 44 12 90" },
  { id: "gra", code: "GRA", nom: "Garoua", ville: "Garoua", responsable: "Fadimatou Bello", siege: false, adresse: "Quartier Roumdé Adjia · BP 92 Garoua", telephone: "+237 222 27 30 15" },
];

export const entrepots: Entrepot[] = [
  { id: "e1", agenceId: "dla", nom: "Entrepôt Bonabéri" },
  { id: "e2", agenceId: "dla", nom: "Magasin Akwa" },
  { id: "e3", agenceId: "yde", nom: "Entrepôt Mvan" },
  { id: "e4", agenceId: "baf", nom: "Dépôt Bafoussam" },
  { id: "e5", agenceId: "gra", nom: "Dépôt Garoua" },
];

export const roles: Role[] = [
  { id: "r-dg", nom: "Direction générale", description: "Tout le groupe, tous les modules et toutes les validations.",
    modules: ["tableau-de-bord", "moi", "ventes", "achats", "stocks", "magasin", "projets", "rh", "agences", "integrations", "utilisateurs", "import"],
    droits: ["conge.responsable", "conge.rh", "temps.valider", "achat.agence", "achat.groupe", "rh.taux"] },
  { id: "r-admin", nom: "Administrateur", description: "Paramétrage, utilisateurs, intégrations et reprise des données.",
    modules: ["tableau-de-bord", "moi", "agences", "integrations", "utilisateurs", "import"], droits: [] },
  { id: "r-da", nom: "Direction d'agence", description: "Pilotage complet de son agence et premier niveau de validation.",
    modules: ["tableau-de-bord", "moi", "ventes", "achats", "stocks", "magasin", "projets", "rh", "agences"],
    droits: ["conge.responsable", "temps.valider", "achat.agence", "rh.taux"] },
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
  { id: "r-emp", nom: "Employé", description: "Espace personnel : badgeage, congés et feuilles de temps.", modules: ["moi"], droits: [] },
  { id: "r-four", nom: "Fournisseur", description: "Portail fournisseur : demandes de prix, commandes et factures.", modules: [], droits: [], externe: true },
];

const AG_POIDS = ["dla", "dla", "dla", "dla", "yde", "yde", "yde", "baf", "baf", "gra"] as const;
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
const courriel = (nom: string) =>
  `${nom.toLowerCase().normalize("NFD").replace(/[̀-ͯ']/g, "").replace(/\s+/g, ".")}@helios.exemple.cm`;
const telephone = () => `+237 6${int(50, 99)} ${int(10, 99)} ${int(10, 99)} ${int(10, 99)}`;

export const employes: Employe[] = Array.from({ length: 38 }, (_, i) => {
  const agenceId = i < 15 ? "dla" : i < 26 ? "yde" : i < 33 ? "baf" : "gra";
  const rang = i < 15 ? i : i < 26 ? i - 15 : i < 33 ? i - 26 : i - 33;
  const [poste, departement] = POSTES[rang];
  const responsable = agences.find((a) => a.id === agenceId)!.responsable;
  const tirage = rnd();
  const nom = rang === 0 ? responsable : nomComplet(i + 5);
  return {
    id: `emp${i + 1}`, matricule: `HE-${String(1040 + i * 7).padStart(5, "0")}`, agenceId, nom, poste, departement,
    contrat: tirage < 0.75 ? "CDI" : tirage < 0.93 ? "CDD" : "Stage",
    dateEntree: day(-int(60, 2400)), tauxHoraire: int(18, 70) * 100, email: courriel(nom), telephone: telephone(),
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

export const utilisateurs: Utilisateur[] = [
  { id: "u1", nom: "Marc Essomba", email: courriel("Marc Essomba"), roleId: "r-dg", scope: "all", employeId: EMP_MARC, fournisseurId: null, actif: true },
  { id: "u2", nom: "Aïcha Njoya", email: courriel("Aïcha Njoya"), roleId: "r-da", scope: ["yde"], employeId: EMP_AICHA, fournisseurId: null, actif: true },
  { id: "u3", nom: "Paul Tchoua", email: courriel("Paul Tchoua"), roleId: "r-com", scope: ["dla"], employeId: EMP_PAUL, fournisseurId: null, actif: true },
  { id: "u4", nom: "Brice Fotso", email: courriel("Brice Fotso"), roleId: "r-mag", scope: ["baf"], employeId: EMP_BRICE, fournisseurId: null, actif: true },
  { id: "u5", nom: "Carine Mbarga", email: courriel("Carine Mbarga"), roleId: "r-rh", scope: "all", employeId: EMP_CARINE, fournisseurId: null, actif: true },
  { id: "u8", nom: "Thierry Tchoua", email: courriel("Thierry Tchoua"), roleId: "r-cp", scope: ["dla"], employeId: EMP_THIERRY, fournisseurId: null, actif: true },
  { id: "u6", nom: "Joël Talla", email: courriel("Joël Talla"), roleId: "r-emp", scope: ["dla"], employeId: EMP_JOEL, fournisseurId: null, actif: true },
  { id: "u7", nom: "Linda Ngo", email: "linda.ngo@solartech.exemple.com", roleId: "r-four", scope: [], employeId: null, fournisseurId: "f1", actif: true },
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
];
const AG_CLIENTS = ["dla", "yde", "dla", "dla", "yde", "dla", "yde", "dla", "yde", "yde", "dla", "dla", "baf", "dla", "baf", "gra", "gra", "gra", "baf", "dla", "yde", "baf", "yde", "baf"];
const FONCTIONS = ["Directeur général", "Responsable technique", "Directeur financier", "Responsable des achats", "Gérant"];
const QUARTIERS = ["Akwa", "Bonapriso", "Bastos", "Mvog-Mbi", "Tamdja", "Djeleng", "Plateau", "Bonamoussadi"];

export const clients: Client[] = NOMS_CLIENTS.map(([nom, secteur], i) => {
  const agenceId = AG_CLIENTS[i];
  const ville = agences.find((a) => a.id === agenceId)!.ville;
  const domaine = nom.toLowerCase().normalize("NFD").replace(/[̀-ͯ']/g, "").replace(/[^a-z]+/g, "").slice(0, 14);
  const contacts = Array.from({ length: 1 + (i % 3) }, (_, k) => {
    const n = nomComplet(i * 3 + 1 + k * 5);
    return { nom: n, fonction: FONCTIONS[(i + k) % FONCTIONS.length], telephone: telephone(), email: `${n.split(" ")[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}@${domaine}.exemple.cm` };
  });
  return {
    id: `cl${i + 1}`, agenceId, nom, secteur, ville, adresse: `${pick(QUARTIERS)}, ${ville}`,
    contact: contacts[0].nom, telephone: contacts[0].telephone, email: contacts[0].email, contacts,
  };
});
const clientDe = (agenceId: string) => pick(clients.filter((c) => c.agenceId === agenceId));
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
];
const ZONES: Record<string, string> = { Panneaux: "A", Onduleurs: "B", Batteries: "C", Régulation: "B", Câbles: "D", Appareillage: "E", Fixations: "F", Éclairage: "G" };

export const stocks: Stock[] = articles.flatMap((a, i) =>
  entrepots.map((e, j) => {
    const base = a.prixAchat > 200000 ? 12 : a.prixAchat > 50000 ? 40 : 260;
    const facteur = [1, 0.35, 0.7, 0.4, 0.25][j];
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

function lignesVente(): Ligne[] {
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
  const lignes = lignesVente();
  const d = day(-age * 2);
  return {
    id: `dv${i + 1}`, numero: numero("DEV", agenceId), agenceId, clientId: clientDe(agenceId).id, date: d, validite: addDays(d, 30),
    commercial: commercialDe(agenceId), lignes, montant: totaux(lignes).ttc, notes: "",
    statut: age < 4 ? (t < 0.5 ? "Brouillon" : "Envoyé") : t < 0.55 ? "Accepté" : t < 0.8 ? "Envoyé" : "Refusé",
  };
});

const MOYENS = ["Virement", "Mobile Money", "Carte", "Mobile Money", "Virement"] as const;
export const factures: Facture[] = Array.from({ length: 96 }, (_, i) => {
  const agenceId = agenceAuHasard();
  const age = Math.round((96 - i) * 1.55) + 4;
  const dateF = day(-age);
  const lignes = lignesVente();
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

/* ---------- Achats ---------- */

export const seuilsAchat: Record<string, SeuilsAchat> = {
  dla: { libre: 500000, agence: 10000000 },
  yde: { libre: 300000, agence: 5000000 },
  baf: { libre: 300000, agence: 5000000 },
  gra: { libre: 300000, agence: 5000000 },
};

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
  return v.map((x) => ({ ...x, statut: "Approuvé" as const, par: x.niveau === 1 ? directeurDe(agenceId) : "Marc Essomba", date: d }));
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
    validations: approuver(circuitAchat(montant, seuilsAchat[agenceId]), agenceId, dateC),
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
    validations: etat(circuitAchat(montant, seuilsAchat[agenceId])),
    creePar: agenceId === "baf" ? "Brice Fotso" : pick(employes.filter((e) => e.agenceId === agenceId && e.poste === "Acheteur")).nom,
    note: "", confirmeeLe: null,
  };
}
commandesFournisseurs.push(commande("yde", "f4", "En validation", 1, (v) => v));
commandesFournisseurs.push(commande("dla", "f7", "En validation", 3, (v) => v.map((x) => (x.niveau === 1 ? { ...x, statut: "Approuvé" as const, par: "Marc Essomba", date: day(-1) } : x))));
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

export const donneesInitiales = {
  agences, entrepots, roles, utilisateurs, employes, conges, pointages, feuillesTemps, reglesTemps,
  clients, opportunites, devis, factures, fournisseurs, demandesAchat, demandesPrix, commandesFournisseurs, receptions,
  facturesFournisseurs, seuilsAchat, articles, stocks, lots, mouvements, transferts, comptages, projets, taches,
  connecteurs, webhooks, regles, clesApi,
};
export type Donnees = typeof donneesInitiales;

/** Identifiant unique pour un enregistrement créé dans l'interface. */
export const nouvelId = (prefixe: string) => `${prefixe}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
