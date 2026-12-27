/**
 * Écritures automatiques : ventes, encaissements, achats, stocks et production déversent leurs écritures ici.
 * Chaque document porte une clé d'origine : il n'est jamais comptabilisé deux fois.
 */
import { filialeDe, totalLigne } from "../calculs";
import type { Donnees } from "../mock";
import type { Article, Client, Facture, Fournisseur, MoyenPaiement } from "../types";
import { arrondi, auditer, compteSchema, echeancier, idc, lettrerDocuments, posterLot, somme } from "./moteur";
import type { Compta, NouvelleLigne, NouvellePiece, Tiers } from "./types";

type Metier = Pick<Donnees, "agences" | "filiales" | "clients" | "fournisseurs" | "factures" | "livraisons" | "receptions" | "commandesFournisseurs" | "facturesFournisseurs" | "comptages" | "ordresFabrication" | "articles" | "stocks" | "entrepots" | "transferts">;
export type DonneesCompta = Metier & { compta: Compta };

const ligne = (compte: string, libelle: string, debit: number, credit: number, autre: Partial<NouvelleLigne> = {}): NouvelleLigne => ({ compte, libelle, debit, credit, ...autre });

/* ---------- Tiers créés depuis les fiches clients et fournisseurs ---------- */

const codeSuivant = (tiers: Tiers[], lettre: string) =>
  `${lettre}${String(tiers.filter((t) => t.code.startsWith(lettre)).reduce((m, t) => Math.max(m, Number(t.code.slice(1)) || 0), 0) + 1).padStart(4, "0")}`;
const base = (): Omit<Tiers, "id" | "code" | "nom" | "roles"> => ({
  idFiscal: "", rccm: "", adresse: "", contact: "", telephone: "", email: "", devise: "XAF", regime: "Assujetti à la TVA", retenue: 0, mode: "Virement",
  tranches: [{ part: 1, jours: 30 }], coordonnees: { banque: "", compte: "" }, plafond: 0, douteux: false, compteClient: "4111", compteFournisseur: "4011", historique: [],
});
export const nouveauTiers = (tiers: Tiers[], lettre: string, t: Partial<Tiers> & Pick<Tiers, "nom" | "roles">): Tiers => ({ ...base(), id: idc("t"), code: codeSuivant(tiers, lettre), ...t });

export function tiersDepuisClient(d: Pick<Metier, "agences" | "filiales">, tiers: Tiers[], cl: Client): Tiers {
  const f = filialeDe(d, cl.agenceId);
  const interne = cl.interneFilialeId ? d.filiales.find((x) => x.id === cl.interneFilialeId) : undefined;
  return nouveauTiers(tiers, "C", {
    nom: cl.nom, roles: ["Client"], clientId: cl.id, societeId: f?.id, adresse: cl.adresse, contact: cl.contact, telephone: cl.telephone, email: cl.email, devise: f?.devise ?? "XAF",
    compteClient: interne ? "4112" : "4111", idFiscal: interne?.idFiscal ?? "", rccm: interne?.rccm ?? "", plafond: interne ? 0 : 60000000,
  });
}
export function tiersDepuisFournisseur(tiers: Tiers[], fo: Fournisseur): Tiers {
  const horsZone = fo.ville.startsWith("Import");
  return nouveauTiers(tiers, "F", {
    nom: fo.nom, roles: ["Fournisseur"], fournisseurId: fo.id, adresse: fo.ville, contact: fo.contact, telephone: fo.telephone, email: fo.email,
    tranches: [{ part: 1, jours: 45 }], devise: horsZone ? "USD" : "XAF", regime: horsZone ? "Exonéré" : "Assujetti à la TVA",
  });
}

/* ---------- Brouillons d'écritures par document ---------- */

/** Compte de trésorerie qui reçoit un paiement, selon son moyen. */
function tresoreriePour(c: Compta, societeId: string, moyen: MoyenPaiement) {
  const type = moyen === "Mobile Money" ? "Mobile Money" : moyen === "Espèces" ? "Caisse" : "Banque";
  return c.tresoreries.find((t) => t.societeId === societeId && t.type === type)!;
}
const critereArticle = (a: Article) => (a.fabrique ? "Produit fabriqué" : a.categorie);
/** Compte de stock d'un article : produits finis ou marchandises. */
const compteStock = (c: Compta, a: Article) => compteSchema(c, a.fabrique ? "Stock de produits finis" : "Stock de marchandises");
const compteVariation = (c: Compta, a: Article) => compteSchema(c, a.fabrique ? "Variation de stock de produits finis" : "Variation de stock de marchandises");

function ecritureVente(d: DonneesCompta, f: Facture, tiers: Tiers): NouvellePiece {
  const c = d.compta;
  const soc = filialeDe(d, f.agenceId)!.id;
  const groupe = tiers.compteClient === "4112";
  const parCompte = new Map<string, { ht: number; libelle: string; an: string }>();
  let tvaBiens = 0, tvaServices = 0;
  for (const l of f.lignes) {
    const t = totalLigne(l);
    const a = l.articleId ? d.articles.find((x) => x.id === l.articleId) : undefined;
    const compte = a ? (groupe ? compteSchema(c, "Vente d'article", "Groupe") : compteSchema(c, "Vente d'article", critereArticle(a))) : compteSchema(c, "Vente de service");
    const x = parCompte.get(compte) ?? { ht: 0, libelle: a ? (a.fabrique ? "Produits fabriqués" : "Marchandises") : "Services", an: a ? (a.fabrique ? "act-prod" : "act-neg") : "act-srv" };
    x.ht += t.ht;
    parCompte.set(compte, x);
    if (a) tvaBiens += t.tva;
    else tvaServices += t.tva;
  }
  const ventes = [...parCompte].map(([compte, x]) => ligne(compte, x.libelle, 0, arrondi(x.ht), { an: { activite: x.an } }));
  const services = tvaBiens > 0 ? arrondi(tvaServices) : 0;
  const tva = f.montant - somme(ventes, (l) => l.credit);
  return {
    societeId: soc, agenceId: f.agenceId, journal: "VT", date: f.date, reference: f.numero, libelle: `Facture ${f.numero} · ${tiers.nom}`, origine: `facture:${f.id}`, doc: f.id,
    lignes: [
      ...echeancier(tiers, f.date, f.montant, f.echeance).map((e) => ligne(tiers.compteClient, tiers.nom, e.montant, 0, { tiersId: tiers.id, echeance: e.echeance })),
      ...ventes,
      ligne(tvaBiens > 0 ? "4431" : "4432", "TVA facturée", 0, tva - services),
      ...(services ? [ligne("4432", "TVA sur services", 0, services)] : []),
    ],
  };
}

function ecritureStock(c: Compta, p: Omit<NouvellePiece, "lignes" | "journal">, mvts: { article: Article; quantite: number }[]): NouvellePiece | null {
  const m = new Map<string, number>();
  for (const { article, quantite } of mvts) {
    const v = quantite * article.prixAchat;
    m.set(compteStock(c, article), (m.get(compteStock(c, article)) ?? 0) + v);
    m.set(compteVariation(c, article), (m.get(compteVariation(c, article)) ?? 0) - v);
  }
  const lignes = [...m].map(([compte, v]) => ligne(compte, p.libelle, Math.max(0, arrondi(v)), Math.max(0, -arrondi(v)), /^[67]/.test(compte) ? { an: { activite: compte[0] === "7" ? "act-prod" : "act-neg" } } : {})).filter((l) => l.debit || l.credit);
  if (!lignes.length) return null;
  // Les arrondis s'absorbent sur la dernière ligne.
  const ecart = somme(lignes, (l) => l.debit - l.credit);
  const der = lignes.at(-1)!;
  if (ecart > 0) { if (der.credit) der.credit += ecart; else der.debit -= ecart; } else if (ecart < 0) { if (der.debit) der.debit -= ecart; else der.credit += ecart; }
  return { ...p, journal: "ST", lignes };
}

/** Écritures à passer pour tous les documents métier qui n'en ont pas encore. */
export function ecrituresAutomatiques(d: DonneesCompta, deja: Set<string>): { pieces: NouvellePiece[]; docs: Set<string> } {
  const c = d.compta;
  const soc = (agenceId: string) => filialeDe(d, agenceId)!.id;
  const article = new Map(d.articles.map((a) => [a.id, a]));
  const tClient = new Map(c.tiers.filter((t) => t.clientId).map((t) => [t.clientId!, t]));
  const tFour = new Map(c.tiers.filter((t) => t.fournisseurId).map((t) => [t.fournisseurId!, t]));
  const r: NouvellePiece[] = [];
  const docs = new Set<string>();
  const neuf = (k: string) => !deja.has(k);

  for (const f of d.factures) {
    const t = tClient.get(f.clientId);
    if (!t) continue;
    if (neuf(`facture:${f.id}`)) { r.push(ecritureVente(d, f, t)); docs.add(f.id); }
    if (!f.livraisonId && neuf(`sortie:${f.id}`)) {
      const p = ecritureStock(c, { societeId: soc(f.agenceId), agenceId: f.agenceId, date: f.date, reference: f.numero, libelle: `Coût des ventes ${f.numero}`, origine: `sortie:${f.id}` },
        f.lignes.filter((l) => l.articleId && article.has(l.articleId)).map((l) => ({ article: article.get(l.articleId!)!, quantite: -l.quantite })));
      if (p) r.push(p);
    }
    for (const pa of f.paiements) {
      if (pa.pieceId || pa.montant <= 0 || !neuf(`paiement:${pa.id}`)) continue;
      const tr = tresoreriePour(c, soc(f.agenceId), pa.moyen);
      docs.add(f.id);
      r.push({
        societeId: soc(f.agenceId), agenceId: f.agenceId, journal: tr.journal, date: pa.date, reference: pa.reference, libelle: `Règlement ${f.numero} · ${t.nom}`, origine: `paiement:${pa.id}`, doc: f.id,
        lignes: [ligne(tr.compte, `${pa.moyen} ${pa.reference}`, pa.montant, 0), ligne(t.compteClient, `Règlement ${f.numero}`, 0, pa.montant, { tiersId: t.id })],
      });
    }
  }

  for (const b of d.livraisons) {
    if (!neuf(`livraison:${b.id}`)) continue;
    const p = ecritureStock(c, { societeId: soc(b.agenceId), agenceId: b.agenceId, date: b.date, reference: b.numero, libelle: `Coût des ventes ${b.numero}`, origine: `livraison:${b.id}` },
      b.lignes.filter((l) => l.articleId && article.has(l.articleId)).map((l) => ({ article: article.get(l.articleId!)!, quantite: -l.quantite })));
    if (p) r.push(p);
  }

  for (const x of d.receptions) {
    if (!neuf(`reception:${x.id}`)) continue;
    const p = ecritureStock(c, { societeId: soc(x.agenceId), agenceId: x.agenceId, date: x.date, reference: x.numero, libelle: `Entrée en stock ${x.numero}`, origine: `reception:${x.id}` },
      x.lignes.filter((l) => article.has(l.articleId)).map((l) => ({ article: article.get(l.articleId)!, quantite: l.quantite })));
    if (p) r.push(p);
  }

  for (const f of d.facturesFournisseurs) {
    if (f.statut !== "Conforme" || !neuf(`achat:${f.id}`)) continue;
    const t = tFour.get(f.fournisseurId);
    if (!t) continue;
    const s = soc(f.agenceId);
    const tx = t.regime === "Exonéré" ? undefined : c.taxes.find((x) => x.societeId === s && x.actif && x.taux > 0);
    const tva = tx ? arrondi(f.montant * tx.taux) : 0;
    const projet = d.commandesFournisseurs.find((x) => x.id === f.commandeId)?.lignes.find((l) => l.projetId)?.projetId;
    r.push({
      societeId: s, agenceId: f.agenceId, journal: "AC", date: f.date, reference: f.numero, libelle: `Facture ${f.numero} · ${t.nom}`, origine: `achat:${f.id}`,
      lignes: [
        ligne(compteSchema(c, "Achat d'article", t.regime === "Exonéré" ? "Hors région" : "*"), "Achats de marchandises", f.montant, 0, { an: { activite: "act-neg", ...(projet ? { projet } : {}) } }),
        ...(tva ? [ligne(tx!.deductible, tx!.libelle, tva, 0)] : []),
        ...echeancier(t, f.date, f.montant + tva, f.echeance).map((e) => ligne(t.compteFournisseur, t.nom, 0, e.montant, { tiersId: t.id, echeance: e.echeance })),
      ],
    });
  }

  for (const x of d.comptages) {
    if (!neuf(`comptage:${x.id}`)) continue;
    const ecarts = x.lignes.filter((l) => l.compte !== l.theorique && article.has(l.articleId));
    const p = ecarts.length ? ecritureStock(c, { societeId: soc(x.agenceId), agenceId: x.agenceId, date: x.date, reference: x.numero, libelle: `Écarts d'inventaire ${x.numero}`, origine: `comptage:${x.id}` }, ecarts.map((l) => ({ article: article.get(l.articleId)!, quantite: l.compte - l.theorique }))) : null;
    if (p) r.push(p);
  }

  for (const o of d.ordresFabrication) {
    const commun = { societeId: soc(o.agenceId), agenceId: o.agenceId, reference: o.numero };
    if (o.statut !== "Annulé" && neuf(`ofc:${o.id}`)) {
      const pris = o.consommations.filter((x) => x.consommee > 0 && article.has(x.articleId));
      const p = pris.length ? ecritureStock(c, { ...commun, date: (o.operations[0]?.debut ?? o.debut).slice(0, 10), libelle: `Composants consommés ${o.numero}`, origine: `ofc:${o.id}` }, pris.map((x) => ({ article: article.get(x.articleId)!, quantite: -x.consommee }))) : null;
      if (p) r.push(p);
    }
    if (o.termineLe && o.qteProduite > 0 && article.has(o.articleId) && neuf(`off:${o.id}`)) {
      const p = ecritureStock(c, { ...commun, date: o.termineLe, libelle: `Produits fabriqués ${o.numero}`, origine: `off:${o.id}` }, [{ article: article.get(o.articleId)!, quantite: o.qteProduite }]);
      if (p) r.push(p);
    }
  }
  return { pieces: r, docs };
}

/* ---------- Synchronisation ---------- */

/** Complète les tiers à partir des fiches clients et fournisseurs créées dans les autres modules. */
export function completerTiers(d: DonneesCompta): Compta {
  const connus = new Set(d.compta.tiers.flatMap((t) => [t.clientId, t.fournisseurId]));
  let tiers = d.compta.tiers;
  for (const cl of d.clients) if (!connus.has(cl.id)) tiers = [...tiers, tiersDepuisClient(d, tiers, cl)];
  for (const fo of d.fournisseurs) if (!connus.has(fo.id)) tiers = [...tiers, tiersDepuisFournisseur(tiers, fo)];
  return tiers === d.compta.tiers ? d.compta : { ...d.compta, tiers };
}

const SOURCES = ["factures", "livraisons", "receptions", "facturesFournisseurs", "comptages", "ordresFabrication", "clients", "fournisseurs"] as const;
/** Appelée après chaque opération : ne fait rien si aucun document concerné n'a changé. */
export function comptabiliser<T extends DonneesCompta>(avant: T, apres: T): T {
  if (avant === apres || SOURCES.every((s) => avant[s] === apres[s])) return apres;
  const compta = completerTiers(apres);
  const d = { ...apres, compta };
  const deja = new Set<string>();
  for (const p of compta.pieces) if (p.origine) deja.add(p.origine);
  for (const a of compta.anomalies) if (a.origine) deja.add(a.origine);
  const { pieces, docs } = ecrituresAutomatiques(d, deja);
  if (!pieces.length) return compta === apres.compta ? apres : d;
  const r = posterLot(compta, pieces.sort((a, b) => a.date.localeCompare(b.date)), { par: "Automatique" });
  const ok = r.c.anomalies.length === compta.anomalies.length;
  const c = auditer(lettrerDocuments(r.c, docs), "Automatique", ok ? "Écritures automatiques" : "Écritures automatiques rejetées", pieces.map((p) => p.reference).slice(0, 4).join(", "), `${r.pieces.length} écriture(s) passée(s)${ok ? "" : `, ${r.c.anomalies.length - compta.anomalies.length} en anomalie`}`);
  return { ...d, compta: c };
}

/** Valeur du stock physique d'une société, au coût standard, marchandises en route entre ses agences comprises. */
export function valeurStockPhysique(d: Metier, societeId: string) {
  const agences = new Set(d.agences.filter((a) => a.filialeId === societeId).map((a) => a.id));
  const entrepots = new Set(d.entrepots.filter((e) => agences.has(e.agenceId)).map((e) => e.id));
  const article = new Map(d.articles.map((a) => [a.id, a]));
  let marchandises = 0, finis = 0;
  const ajouter = (articleId: string, q: number) => {
    const a = article.get(articleId);
    if (!a) return;
    if (a.fabrique) finis += q * a.prixAchat;
    else marchandises += q * a.prixAchat;
  };
  for (const s of d.stocks) if (entrepots.has(s.entrepotId)) ajouter(s.articleId, s.physique);
  for (const t of d.transferts) if ((t.statut === "Expédié" || t.statut === "En transit") && agences.has(t.deAgenceId) && agences.has(t.versAgenceId)) ajouter(t.articleId, t.quantite);
  return { marchandises: arrondi(marchandises), finis: arrondi(finis) };
}
