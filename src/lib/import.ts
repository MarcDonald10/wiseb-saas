/**
 * Import des données de base (articles, clients, fournisseurs, salariés) depuis un fichier CSV.
 * Analyse, contrôle ligne par ligne, puis ajout des seules lignes valides.
 */
import { TODAY } from "./format";
import { nouvelId, type Donnees } from "./mock";

export type TypeImport = "articles" | "clients" | "fournisseurs" | "salaries";
type Regle = "texte" | "nombre" | "agence" | "email" | "date" | "ean" | { choix: string[] };
export type ColonneImport = { cle: string; libelle: string; requis: boolean; regle: Regle; exemple: string; aide?: string };

export const MODELES: Record<TypeImport, { titre: string; description: string; colonnes: ColonneImport[]; cleUnique: string }> = {
  articles: {
    titre: "Articles", description: "Catalogue : références, prix, mode de suivi.", cleUnique: "ref",
    colonnes: [
      { cle: "ref", libelle: "Référence", requis: true, regle: "texte", exemple: "PAN-550" },
      { cle: "nom", libelle: "Désignation", requis: true, regle: "texte", exemple: "Panneau solaire bifacial 550 W" },
      { cle: "categorie", libelle: "Catégorie", requis: true, regle: "texte", exemple: "Panneaux" },
      { cle: "unite", libelle: "Unité", requis: true, regle: "texte", exemple: "pièce" },
      { cle: "prix_achat", libelle: "Prix d'achat HT", requis: true, regle: "nombre", exemple: "108000" },
      { cle: "prix_vente", libelle: "Prix de vente HT", requis: false, regle: "nombre", exemple: "142500", aide: "Par défaut : prix d'achat + 32 %" },
      { cle: "suivi", libelle: "Suivi", requis: false, regle: { choix: ["Aucun", "Lot", "Série"] }, exemple: "Série" },
      { cle: "ean", libelle: "Code EAN-13", requis: false, regle: "ean", exemple: "", aide: "Généré si absent" },
      { cle: "seuil", libelle: "Seuil d'alerte", requis: false, regle: "nombre", exemple: "10" },
    ],
  },
  clients: {
    titre: "Clients", description: "Raison sociale, agence de rattachement, contact.", cleUnique: "nom",
    colonnes: [
      { cle: "nom", libelle: "Raison sociale", requis: true, regle: "texte", exemple: "Hôtel La Falaise" },
      { cle: "secteur", libelle: "Secteur", requis: true, regle: "texte", exemple: "Hôtellerie" },
      { cle: "agence", libelle: "Code agence", requis: true, regle: "agence", exemple: "DLA" },
      { cle: "adresse", libelle: "Adresse", requis: false, regle: "texte", exemple: "Bonanjo, Douala" },
      { cle: "contact", libelle: "Contact", requis: true, regle: "texte", exemple: "Sylvie Ebongue" },
      { cle: "telephone", libelle: "Téléphone", requis: false, regle: "texte", exemple: "+237 699 12 34 56" },
      { cle: "email", libelle: "E-mail", requis: false, regle: "email", exemple: "direction@lafalaise.exemple.cm" },
    ],
  },
  fournisseurs: {
    titre: "Fournisseurs", description: "Coordonnées, catégorie et délai de livraison.", cleUnique: "nom",
    colonnes: [
      { cle: "nom", libelle: "Raison sociale", requis: true, regle: "texte", exemple: "Visserie du Littoral" },
      { cle: "categorie", libelle: "Catégorie", requis: true, regle: "texte", exemple: "Fixations" },
      { cle: "ville", libelle: "Ville", requis: true, regle: "texte", exemple: "Douala" },
      { cle: "delai_jours", libelle: "Délai (jours)", requis: false, regle: "nombre", exemple: "4" },
      { cle: "contact", libelle: "Contact", requis: true, regle: "texte", exemple: "Jean Moukoko" },
      { cle: "telephone", libelle: "Téléphone", requis: false, regle: "texte", exemple: "+237 677 00 11 22" },
      { cle: "email", libelle: "E-mail", requis: false, regle: "email", exemple: "ventes@visserie.exemple.cm" },
    ],
  },
  salaries: {
    titre: "Salariés", description: "Dossiers du personnel pour l'espace employé et le temps.", cleUnique: "matricule",
    colonnes: [
      { cle: "matricule", libelle: "Matricule", requis: true, regle: "texte", exemple: "HE-01420" },
      { cle: "nom", libelle: "Nom complet", requis: true, regle: "texte", exemple: "Rose Mballa" },
      { cle: "poste", libelle: "Poste", requis: true, regle: "texte", exemple: "Technicienne installation" },
      { cle: "departement", libelle: "Département", requis: true, regle: "texte", exemple: "Projets" },
      { cle: "agence", libelle: "Code agence", requis: true, regle: "agence", exemple: "YDE" },
      { cle: "contrat", libelle: "Contrat", requis: false, regle: { choix: ["CDI", "CDD", "Stage"] }, exemple: "CDI" },
      { cle: "date_entree", libelle: "Date d'entrée", requis: false, regle: "date", exemple: "03/02/2025" },
      { cle: "taux_horaire", libelle: "Taux horaire", requis: false, regle: "nombre", exemple: "2500" },
      { cle: "email", libelle: "E-mail", requis: false, regle: "email", exemple: "rose.mballa@helios.exemple.cm" },
    ],
  },
};

const normaliser = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** Lecture CSV : séparateur ; , ou tabulation détecté, guillemets gérés, BOM retiré. */
export function lireCsv(texte: string): string[][] {
  const t = texte.replace(/^﻿/, "");
  const premiere = t.split(/\r?\n/)[0] ?? "";
  const sep = [";", "\t", ","].sort((a, b) => premiere.split(b).length - premiere.split(a).length)[0];
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = "";
  let guillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guillemets) {
      if (c === '"' && t[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') guillemets = false;
      else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      ligne.push(champ);
      if (ligne.some((x) => x.trim())) lignes.push(ligne);
      ligne = [];
      champ = "";
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some((x) => x.trim())) lignes.push(ligne);
  return lignes.map((l) => l.map((x) => x.trim()));
}

export function modeleCsv(type: TypeImport, avecErreurs = false) {
  const m = MODELES[type];
  const entete = m.colonnes.map((c) => c.cle).join(";");
  const ok = m.colonnes.map((c) => c.exemple).join(";");
  if (!avecErreurs) return `${entete}\r\n${ok}\r\n`;
  // Exemple pédagogique : des lignes justes et des erreurs typiques.
  const exemples: Record<TypeImport, string[]> = {
    articles: [ok, "BAT-300;Batterie gel 300 Ah 12 V;Batteries;pièce;235000;;Lot;;6", "PAN-450;Doublon de référence;Panneaux;pièce;92000;;;;", "ONDU-8K;Onduleur 8 kVA;Onduleurs;pièce;huit cent mille;;Série;;", ";Article sans référence;Câbles;rouleau;12000;;;;", "LAMP-30;Lampe solaire 30 W;Éclairage;pièce;21000;;Vrac;1234567890123;"],
    clients: [ok, "Boulangerie du Centre;Agroalimentaire;YDE;Mfoundi, Yaoundé;Alain Biyong;+237 655 44 33 22;contact@boulangerie.exemple.cm", "Clinique de l'Espoir;Santé;KRI;Kribi;Dr Ndongo;;", "Transports Rapides;Transport;DLA;;;;", "Pharmacie Moderne;Santé;BAF;Bafoussam;Lucie Tchami;;lucie@pharmacie"],
    fournisseurs: [ok, "Câbles d'Afrique Centrale;Câbles;Yaoundé;6;Bertrand Essono;;", "Import Énergie;Panneaux & onduleurs;;20;Lin Wu;;", "Peinture et Joints;Fixations;Douala;deux semaines;Martin Ewane;;"],
    salaries: [ok, "HE-01427;Bruno Ateba;Magasinier;Logistique;BAF;CDD;15/09/2025;1900;", "HE-01040;Doublon de matricule;Comptable;Finance;DLA;CDI;;;", "HE-01431;Esther Ngo Bassa;Commerciale;Ventes;GRA;Intérim;01/03/2026;2200;", "HE-01433;;Technicien;Projets;DLA;CDI;31/02/2026;;"],
  };
  return `${entete}\r\n${exemples[type].join("\r\n")}\r\n`;
}

export type Erreur = { colonne: string; message: string };
export type LigneAnalysee = { numero: number; valeurs: Record<string, string>; erreurs: Erreur[]; doublon: boolean };
export type Analyse = { colonnesManquantes: string[]; colonnesIgnorees: string[]; lignes: LigneAnalysee[] };

const versNombre = (v: string) => Number(v.replace(/[\s ]/g, "").replace(",", "."));
const versDate = (v: string) => {
  const fr = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = fr ? `${fr[3]}-${fr[2]}-${fr[1]}` : v;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
};
const eanValide = (v: string) => {
  if (!/^\d{13}$/.test(v)) return false;
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(v[i]) * (i % 2 ? 3 : 1);
  return (10 - (s % 10)) % 10 === Number(v[12]);
};

export function analyser(type: TypeImport, lignes: string[][], d: Donnees): Analyse {
  const m = MODELES[type];
  const [entete = [], ...corps] = lignes;
  const index = new Map<string, number>();
  entete.forEach((h, i) => {
    const n = normaliser(h);
    const col = m.colonnes.find((c) => c.cle === n || normaliser(c.libelle) === n);
    if (col) index.set(col.cle, i);
  });
  const colonnesManquantes = m.colonnes.filter((c) => c.requis && !index.has(c.cle)).map((c) => c.libelle);
  const colonnesIgnorees = entete.filter((h) => !m.colonnes.some((c) => c.cle === normaliser(h) || normaliser(c.libelle) === normaliser(h)));

  const existants = new Set(
    (type === "articles" ? d.articles.map((a) => a.ref) : type === "clients" ? d.clients.map((c) => c.nom) : type === "fournisseurs" ? d.fournisseurs.map((f) => f.nom) : d.employes.map((e) => e.matricule)).map((x) => x.toLowerCase()),
  );
  const vus = new Set<string>();

  return {
    colonnesManquantes, colonnesIgnorees,
    lignes: corps.map((l, i) => {
      const valeurs = Object.fromEntries(m.colonnes.map((c) => [c.cle, index.has(c.cle) ? (l[index.get(c.cle)!] ?? "") : ""]));
      const erreurs: Erreur[] = [];
      for (const c of m.colonnes) {
        const v = valeurs[c.cle];
        if (!v) {
          if (c.requis) erreurs.push({ colonne: c.libelle, message: "Valeur obligatoire manquante." });
          continue;
        }
        if (c.regle === "nombre" && !(versNombre(v) >= 0)) erreurs.push({ colonne: c.libelle, message: `« ${v} » n'est pas un nombre.` });
        if (c.regle === "agence" && !d.agences.some((a) => a.code === v.toUpperCase())) erreurs.push({ colonne: c.libelle, message: `Agence « ${v} » inconnue (codes : ${d.agences.map((a) => a.code).join(", ")}).` });
        if (c.regle === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) erreurs.push({ colonne: c.libelle, message: `Adresse « ${v} » invalide.` });
        if (c.regle === "date" && !versDate(v)) erreurs.push({ colonne: c.libelle, message: `Date « ${v} » invalide (format JJ/MM/AAAA).` });
        if (c.regle === "ean" && !eanValide(v)) erreurs.push({ colonne: c.libelle, message: "Code EAN-13 invalide (13 chiffres et clé de contrôle)." });
        if (typeof c.regle === "object" && !c.regle.choix.some((x) => x.toLowerCase() === v.toLowerCase())) erreurs.push({ colonne: c.libelle, message: `« ${v} » non reconnu (valeurs : ${c.regle.choix.join(", ")}).` });
      }
      const cle = (valeurs[m.cleUnique] ?? "").toLowerCase();
      const doublon = !!cle && existants.has(cle);
      if (cle && vus.has(cle)) erreurs.push({ colonne: MODELES[type].colonnes.find((c) => c.cle === m.cleUnique)!.libelle, message: "Présent deux fois dans le fichier." });
      if (cle) vus.add(cle);
      return { numero: i + 2, valeurs, erreurs, doublon };
    }),
  };
}

/** Ajoute les lignes valides et non présentes. Renvoie les nouvelles données et le nombre d'ajouts. */
export function importer(type: TypeImport, lignes: LigneAnalysee[], d: Donnees): { donnees: Donnees; ajouts: number } {
  const valides = lignes.filter((l) => l.erreurs.length === 0 && !l.doublon).map((l) => l.valeurs);
  const agence = (code: string) => d.agences.find((a) => a.code === code.toUpperCase())!.id;
  if (type === "articles") {
    let n = d.articles.length;
    const articles = valides.map((v) => {
      n++;
      const base = `20412601${String(n).padStart(4, "0")}`;
      let s = 0;
      for (let i = 0; i < 12; i++) s += Number(base[i]) * (i % 2 ? 3 : 1);
      const achat = versNombre(v.prix_achat);
      const suivi = (["Aucun", "Lot", "Série"].find((x) => x.toLowerCase() === (v.suivi || "aucun").toLowerCase()) ?? "Aucun") as "Aucun" | "Lot" | "Série";
      return {
        id: v.ref.toLowerCase(), ref: v.ref.toUpperCase(), ean: v.ean || base + ((10 - (s % 10)) % 10), nom: v.nom, categorie: v.categorie, unite: v.unite,
        prixAchat: achat, prixVente: v.prix_vente ? versNombre(v.prix_vente) : Math.round((achat * 1.32) / 500) * 500, suivi, rotation: "FIFO" as const, conservation: null,
      };
    });
    const stocks = articles.flatMap((a, i) => d.entrepots.map((e) => ({
      articleId: a.id, entrepotId: e.id, physique: 0, reserve: 0, seuil: versNombre(valides[i].seuil || "0") || 0, emplacement: "À définir", dernierComptage: TODAY,
    })));
    return { donnees: { ...d, articles: [...d.articles, ...articles], stocks: [...d.stocks, ...stocks] }, ajouts: articles.length };
  }
  if (type === "clients") {
    const clients = valides.map((v) => {
      const agenceId = agence(v.agence);
      return {
        id: nouvelId("cl"), agenceId, nom: v.nom, secteur: v.secteur, ville: d.agences.find((a) => a.id === agenceId)!.ville, adresse: v.adresse || "—",
        contact: v.contact, telephone: v.telephone || "—", email: v.email || "—",
        contacts: [{ nom: v.contact, fonction: "Contact principal", telephone: v.telephone || "—", email: v.email || "—" }],
      };
    });
    return { donnees: { ...d, clients: [...d.clients, ...clients] }, ajouts: clients.length };
  }
  if (type === "fournisseurs") {
    const fournisseurs = valides.map((v) => ({
      id: nouvelId("f"), nom: v.nom, categorie: v.categorie, categoriesArticles: [v.categorie], ville: v.ville, delaiJours: versNombre(v.delai_jours || "7") || 7, note: 0,
      contact: v.contact, telephone: v.telephone || "—", email: v.email || "—",
    }));
    return { donnees: { ...d, fournisseurs: [...d.fournisseurs, ...fournisseurs] }, ajouts: fournisseurs.length };
  }
  const employes = valides.map((v) => ({
    id: nouvelId("emp"), matricule: v.matricule, agenceId: agence(v.agence), nom: v.nom, poste: v.poste, departement: v.departement,
    contrat: ((["CDI", "CDD", "Stage"].find((x) => x.toLowerCase() === (v.contrat || "CDI").toLowerCase()) ?? "CDI") as "CDI" | "CDD" | "Stage"),
    dateEntree: v.date_entree ? versDate(v.date_entree)! : TODAY, tauxHoraire: versNombre(v.taux_horaire || "0") || 0,
    email: v.email || "—", telephone: "—", congesAcquis: 0, statut: "Présent" as const,
  }));
  return { donnees: { ...d, employes: [...d.employes, ...employes] }, ajouts: employes.length };
}
