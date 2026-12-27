/**
 * Moteur comptable : contrôle, numérotation et enregistrement des écritures, soldes, lettrage, audit.
 * Toutes les fonctions sont pures : elles renvoient un nouvel état. Le serveur appliquera les mêmes règles.
 */
import { TODAY, addDays, maintenant } from "../format";
import { estCollectif, natureCompte, sensCompte } from "./plan";
import type { Anomalie, Audit, Compta, CompteTresorerie, Exercice, LigneEcriture, NouvelleLigne, NouvellePiece, Piece, StatutPeriode, Tiers } from "./types";

/* ---------- Identifiants ---------- */

let compteurId = 0;
let initialisation = true;
/** Pendant la création des données de démonstration, les identifiants sont déterministes ; ensuite ils sont uniques. */
export const finInitialisation = () => { initialisation = false; };
export const idc = (prefixe: string) => {
  compteurId++;
  return initialisation ? `${prefixe}${compteurId.toString(36)}` : `${prefixe}${Date.now().toString(36)}${compteurId.toString(36)}`;
};

export const arrondi = (n: number) => Math.round(n);
export const somme = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);
export const finDeMois = (mois: string) => addDays(`${moisSuivant(mois)}-01`, -1);
export const moisSuivant = (mois: string, n = 1) => {
  const [a, m] = mois.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
export function listeMois(debut: string, fin: string) {
  const r: string[] = [];
  for (let m = debut.slice(0, 7); m <= fin.slice(0, 7); m = moisSuivant(m)) r.push(m);
  return r;
}

/** Empreinte courte, enchaînée d'un événement au suivant : toute modification du journal d'audit se voit. */
export function empreinteTexte(texte: string) {
  let a = 0x811c9dc5, b = 0x9e3779b1;
  for (let i = 0; i < texte.length; i++) {
    a = Math.imul(a ^ texte.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ texte.charCodeAt(i), 0x85ebca6b);
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}
const texteAudit = (e: Omit<Audit, "empreinte">, precedente: string) => [precedente, e.id, e.date, e.par, e.action, e.objet, e.detail, e.motif ?? ""].join("|");
export function auditer(c: Compta, par: string, action: string, objet: string, detail = "", motif?: string): Compta {
  const e = { id: idc("au"), date: initialisation ? `${TODAY}T07:30` : maintenant(), par, action, objet, detail, ...(motif ? { motif } : {}) };
  return { ...c, audit: [...c.audit, { ...e, empreinte: empreinteTexte(texteAudit(e, c.audit.at(-1)?.empreinte ?? "")) }] };
}
/** Renvoie l'indice du premier événement altéré, ou -1 si la chaîne est intacte. */
export const verifierAudit = (audit: Audit[]) => audit.findIndex((e, i) => e.empreinte !== empreinteTexte(texteAudit(e, i ? audit[i - 1].empreinte : "")));

/* ---------- Exercices et périodes ---------- */

export const exerciceDe = (c: Compta, societeId: string, date: string) => c.exercices.find((e) => e.societeId === societeId && e.debut <= date && e.fin >= date);
/** Exercice de travail : celui de la date du jour, sinon le dernier ouvert. */
export const exerciceCourant = (c: Compta, societeId: string): Exercice =>
  exerciceDe(c, societeId, TODAY) ?? c.exercices.filter((e) => e.societeId === societeId).sort((a, b) => b.debut.localeCompare(a.debut))[0];
export function creerExercice(societeId: string, debut: string, fin: string): Exercice {
  return { id: `${societeId}-${debut.slice(0, 4)}${debut.slice(5) === "01-01" ? "" : `-${debut.slice(5, 7)}`}`, societeId, debut, fin, statut: "Ouvert", periodes: listeMois(debut, fin).map((mois) => ({ mois, statut: "Ouvert" })) };
}
export function statutPeriode(c: Compta, societeId: string, date: string): StatutPeriode | null {
  const e = exerciceDe(c, societeId, date);
  if (!e) return null;
  return e.statut !== "Ouvert" ? e.statut : (e.periodes.find((p) => p.mois === date.slice(0, 7))?.statut ?? null);
}
/** Première date ouverte à la saisie à partir d'une date donnée. */
export function premiereDateOuverte(c: Compta, societeId: string, date: string) {
  let d = date;
  for (let i = 0; i < 36; i++) {
    if (statutPeriode(c, societeId, d) === "Ouvert") return d;
    d = `${moisSuivant(d.slice(0, 7))}-01`;
  }
  return null;
}

/* ---------- Comptes ---------- */

const cacheComptes = new WeakMap<object, Map<string, Compta["plan"][number]>>();
export function comptesParNumero(c: Compta) {
  let m = cacheComptes.get(c.plan);
  if (!m) {
    m = new Map(c.plan.map((x) => [x.numero, x]));
    cacheComptes.set(c.plan, m);
  }
  return m;
}
export const compte = (c: Compta, numero: string) => comptesParNumero(c).get(numero);
export function intitule(c: Compta, numero: string) {
  const m = comptesParNumero(c);
  for (let n = numero; n; n = n.slice(0, -1)) {
    const x = m.get(n);
    if (x) return x.intitule;
  }
  return "Compte inconnu";
}
/** Ajoute une subdivision d'un compte officiel. */
export function ajouterCompte(c: Compta, numero: string, libelle: string, par: string): { c: Compta; erreur?: string } {
  if (!/^\d{4,8}$/.test(numero)) return { c, erreur: "Le numéro d'une subdivision comporte de 4 à 8 chiffres." };
  if (compte(c, numero)) return { c, erreur: `Le compte ${numero} existe déjà.` };
  const parent = c.plan.filter((x) => x.officiel && numero.startsWith(x.numero)).sort((a, b) => b.numero.length - a.numero.length)[0];
  if (!parent || parent.numero.length < 2) return { c, erreur: "Ce numéro ne se rattache à aucun compte du plan SYSCOHADA." };
  const plan = [...c.plan, { numero, intitule: libelle, nature: natureCompte(numero), sens: sensCompte(numero), officiel: false, actif: true }].sort((a, b) => a.numero.localeCompare(b.numero));
  return { c: auditer({ ...c, plan }, par, "Compte créé", numero, `${libelle} (subdivision de ${parent.numero})`) };
}
export const compteMouvemente = (c: Compta, numero: string) => c.pieces.some((p) => p.lignes.some((l) => l.compte === numero));

/* ---------- Lecture des pièces ---------- */

const cacheSociete = new WeakMap<Piece[], Map<string, Piece[]>>();
export function piecesDe(c: Compta, societeId: string): Piece[] {
  let m = cacheSociete.get(c.pieces);
  if (!m) {
    m = new Map();
    for (const p of c.pieces) {
      const l = m.get(p.societeId);
      if (l) l.push(p);
      else m.set(p.societeId, [p]);
    }
    cacheSociete.set(c.pieces, m);
  }
  return m.get(societeId) ?? [];
}

export type Solde = { compte: string; ouverture: number; debit: number; credit: number; /** solde net : débiteur positif */ solde: number; tiers: Map<string, number> };
export type FiltreSoldes = { exerciceId?: string; du?: string; au?: string; brouillards?: boolean; /** inclure l'écriture de détermination du résultat */ cloture?: boolean; agences?: string[] };

/** Soldes par compte. L'ouverture regroupe les à-nouveaux et les mouvements antérieurs à « du » dans l'exercice. */
export function soldes(c: Compta, societeId: string, f: FiltreSoldes = {}): Map<string, Solde> {
  const r = new Map<string, Solde>();
  const ligne = (n: string) => {
    let s = r.get(n);
    if (!s) r.set(n, (s = { compte: n, ouverture: 0, debit: 0, credit: 0, solde: 0, tiers: new Map() }));
    return s;
  };
  const exo = f.exerciceId ? c.exercices.find((e) => e.id === f.exerciceId) : undefined;
  if (exo?.soldes) {
    for (const [n, v] of Object.entries(exo.soldes)) {
      const s = ligne(n);
      s.solde = v;
      if (v > 0) s.debit = v;
      else s.credit = -v;
    }
    return r;
  }
  for (const p of piecesDe(c, societeId)) {
    if (f.exerciceId && p.exerciceId !== f.exerciceId) continue;
    if (p.etat !== "Validée" && !f.brouillards) continue;
    if (p.cloture && !f.cloture) continue;
    if (f.au && p.date > f.au) continue;
    if (f.agences && !f.agences.includes(p.agenceId)) continue;
    const ouverture = p.journal === "AN" || (!!f.du && p.date < f.du);
    for (const l of p.lignes) {
      const s = ligne(l.compte);
      if (ouverture) s.ouverture += l.debit - l.credit;
      else {
        s.debit += l.debit;
        s.credit += l.credit;
      }
      s.solde += l.debit - l.credit;
      if (l.tiersId) s.tiers.set(l.tiersId, (s.tiers.get(l.tiersId) ?? 0) + l.debit - l.credit);
    }
  }
  return r;
}
/** Somme des soldes nets des comptes commençant par l'un des préfixes. */
export function totalPrefixes(s: Map<string, Solde>, prefixes: string[]) {
  let t = 0;
  for (const x of s.values()) if (prefixes.some((p) => x.compte.startsWith(p))) t += x.solde;
  return t;
}
export const soldeCompte = (c: Compta, societeId: string, numero: string, au?: string, brouillards = false) =>
  soldes(c, societeId, { exerciceId: exerciceDe(c, societeId, au ?? TODAY)?.id ?? exerciceCourant(c, societeId).id, au, brouillards }).get(numero)?.solde ?? 0;

/* ---------- Contrôle et enregistrement ---------- */

type Options = { par: string; /** autorise une caisse négative (données d'ouverture) */ sansCaisse?: boolean };

export function controlerPiece(c: Compta, p: NouvellePiece, sansCaisse = false): string[] {
  const erreurs: string[] = [];
  const exo = exerciceDe(c, p.societeId, p.date);
  const statut = statutPeriode(c, p.societeId, p.date);
  if (!exo || !statut) erreurs.push(`Aucun exercice ouvert au ${p.date.split("-").reverse().join("/")}.`);
  else if (statut !== "Ouvert") erreurs.push(`La période ${p.date.slice(5, 7)}/${p.date.slice(0, 4)} est ${statut.toLowerCase().replace("clôturé", "clôturée")} : saisie refusée.`);
  if (p.lignes.length < 2) erreurs.push("Une écriture comporte au moins deux lignes.");
  const debit = somme(p.lignes, (l) => l.debit), credit = somme(p.lignes, (l) => l.credit);
  if (Math.abs(debit - credit) > 0.001) erreurs.push(`Écriture déséquilibrée : débit ${debit}, crédit ${credit}.`);
  if (debit === 0) erreurs.push("Le montant de l'écriture est nul.");
  const comptes = comptesParNumero(c);
  for (const l of p.lignes) {
    const x = comptes.get(l.compte);
    if (!x) erreurs.push(`Compte ${l.compte || "(vide)"} inconnu dans le plan comptable.`);
    else if (!x.actif) erreurs.push(`Compte ${l.compte} désactivé.`);
    else if (l.compte.length < 3) erreurs.push(`Le compte ${l.compte} est un compte de regroupement.`);
    if (l.debit < 0 || l.credit < 0) erreurs.push(`Montant négatif sur le compte ${l.compte}.`);
    if (l.debit > 0 && l.credit > 0) erreurs.push(`Le compte ${l.compte} est à la fois débité et crédité sur la même ligne.`);
    if (x && estCollectif(l.compte) && !l.tiersId && p.journal !== "AN") erreurs.push(`Le compte collectif ${l.compte} exige un tiers.`);
  }
  if (!sansCaisse && exo && !erreurs.length) {
    const caisses = new Set(p.lignes.filter((l) => l.compte.startsWith("57")).map((l) => l.compte));
    for (const n of caisses) {
      const apres = soldeCompte(c, p.societeId, n, p.date, true) + somme(p.lignes.filter((l) => l.compte === n), (l) => l.debit - l.credit);
      if (apres < 0) erreurs.push(`La caisse ${n} deviendrait négative (${apres}) au ${p.date.split("-").reverse().join("/")}.`);
    }
  }
  return [...new Set(erreurs)];
}

const cleCompteur = (p: { societeId: string; journal: string }, exo: Exercice) => `${p.societeId}:${p.journal}:${exo.id}`;
const numeroPiece = (journal: string, exo: Exercice, n: number) => `${journal}-${exo.debut.slice(0, 4)}-${String(n).padStart(5, "0")}`;

const propre = (l: NouvelleLigne): LigneEcriture => {
  const r: LigneEcriture = { ...l, id: idc("l"), debit: arrondi(l.debit), credit: arrondi(l.credit) };
  for (const k of Object.keys(r) as (keyof LigneEcriture)[]) if (r[k] === undefined) delete r[k];
  return r;
};

/** Enregistre un lot de pièces validées. Celles qui échouent au contrôle partent dans la file d'anomalies. */
export function posterLot(c: Compta, nouvelles: NouvellePiece[], o: Options & { valideePar?: string }): { c: Compta; pieces: Piece[] } {
  const compteurs = { ...c.compteurs };
  const pieces: Piece[] = [];
  const anomalies: Anomalie[] = [];
  for (const n of nouvelles) {
    const p = { ...n, lignes: n.lignes.filter((l) => arrondi(l.debit) !== 0 || arrondi(l.credit) !== 0) };
    const motifs = controlerPiece(c, p, o.sansCaisse ?? true);
    if (motifs.length) {
      anomalies.push({ id: idc("an"), date: TODAY, origine: p.origine ?? "", motifs, piece: n });
      continue;
    }
    const exo = exerciceDe(c, p.societeId, p.date)!;
    const k = cleCompteur(p, exo);
    compteurs[k] = (compteurs[k] ?? 0) + 1;
    pieces.push({ ...p, id: idc("pc"), exerciceId: exo.id, numero: numeroPiece(p.journal, exo, compteurs[k]), etat: "Validée", lignes: p.lignes.map(propre), creePar: o.par, creeLe: TODAY, valideePar: o.valideePar ?? o.par });
  }
  return { c: { ...c, compteurs, pieces: [...c.pieces, ...pieces], anomalies: [...c.anomalies, ...anomalies] }, pieces };
}

export type Resultat = { c: Compta; piece?: Piece; erreurs: string[] };
/** Enregistre une pièce validée, ou renvoie les erreurs sans rien écrire. */
export function poster(c: Compta, p: NouvellePiece, o: Options): Resultat {
  const net = { ...p, lignes: p.lignes.filter((l) => arrondi(l.debit) !== 0 || arrondi(l.credit) !== 0) };
  const erreurs = controlerPiece(c, net, o.sansCaisse);
  if (erreurs.length) return { c, erreurs };
  const r = posterLot(c, [net], o);
  return { c: auditer(r.c, o.par, "Écriture enregistrée", r.pieces[0].numero, net.libelle), piece: r.pieces[0], erreurs: [] };
}
/** Enregistre ou remplace un brouillard : modifiable et sans numéro définitif. */
export function enregistrerBrouillard(c: Compta, p: NouvellePiece, par: string, id?: string): Resultat {
  const erreurs = controlerPiece(c, p).filter((e) => !e.startsWith("Écriture déséquilibrée"));
  if (erreurs.length) return { c, erreurs };
  const ancien = id ? c.pieces.find((x) => x.id === id) : undefined;
  if (ancien && ancien.etat !== "Brouillard") return { c, erreurs: ["Une écriture validée n'est plus modifiable : passez par une contre-passation."] };
  const piece: Piece = { ...p, id: ancien?.id ?? idc("pc"), exerciceId: exerciceDe(c, p.societeId, p.date)!.id, numero: "Brouillard", etat: "Brouillard", lignes: p.lignes.map(propre), creePar: ancien?.creePar ?? par, creeLe: ancien?.creeLe ?? TODAY };
  const pieces = ancien ? c.pieces.map((x) => (x.id === ancien.id ? piece : x)) : [...c.pieces, piece];
  return { c: auditer({ ...c, pieces }, par, ancien ? "Brouillard modifié" : "Brouillard créé", piece.reference || piece.libelle, piece.libelle), piece, erreurs: [] };
}
export function validerPiece(c: Compta, id: string, par: string): Resultat {
  const p = c.pieces.find((x) => x.id === id)!;
  if (p.etat === "Validée") return { c, erreurs: [] };
  const sans = { ...c, pieces: c.pieces.filter((x) => x.id !== id) };
  const erreurs = controlerPiece(sans, p);
  if (erreurs.length) return { c, erreurs };
  const exo = exerciceDe(c, p.societeId, p.date)!;
  const k = cleCompteur(p, exo);
  const n = (c.compteurs[k] ?? 0) + 1;
  const piece: Piece = { ...p, exerciceId: exo.id, etat: "Validée", numero: numeroPiece(p.journal, exo, n), valideePar: par };
  return { c: auditer({ ...c, compteurs: { ...c.compteurs, [k]: n }, pieces: [...sans.pieces, piece] }, par, "Écriture validée", piece.numero, piece.libelle), piece, erreurs: [] };
}
export function supprimerBrouillard(c: Compta, id: string, par: string): Compta {
  const p = c.pieces.find((x) => x.id === id);
  if (!p || p.etat !== "Brouillard") return c;
  return auditer({ ...c, pieces: c.pieces.filter((x) => x.id !== id) }, par, "Brouillard supprimé", p.reference || p.libelle, p.libelle);
}
/** Contre-passation : l'original reste intact, une écriture inverse l'annule. */
export function contrePasser(c: Compta, id: string, date: string, motif: string, par: string): Resultat {
  const p = c.pieces.find((x) => x.id === id)!;
  if (p.etat !== "Validée") return { c, erreurs: ["Un brouillard se modifie ou se supprime : la contre-passation concerne les écritures validées."] };
  if (p.contrePasseePar) return { c, erreurs: ["Cette écriture est déjà contre-passée."] };
  if (p.lignes.some((l) => l.pointe)) return { c, erreurs: ["Cette écriture est pointée sur un relevé bancaire : retirez le pointage avant de la contre-passer."] };
  const propreC = delettrerLignes(c, p.lignes.map((l) => l.id));
  const r = poster(propreC, {
    societeId: p.societeId, agenceId: p.agenceId, journal: p.journal, date, reference: p.reference, libelle: `Contre-passation de ${p.numero} : ${motif}`, contrePasse: p.id,
    lignes: p.lignes.map((l) => ({ compte: l.compte, libelle: `Annulation ${p.numero}`, debit: l.credit, credit: l.debit, tiersId: l.tiersId, an: l.an })),
  }, { par, sansCaisse: true });
  if (!r.piece) return r;
  let suite: Compta = { ...r.c, pieces: r.c.pieces.map((x) => (x.id === id ? { ...x, contrePasseePar: r.piece!.id } : x)) };
  suite = auditer(suite, par, "Écriture contre-passée", p.numero, r.piece.numero, motif);
  // L'original et son annulation se lettrent entre eux.
  for (const l of p.lignes.filter((x) => x.tiersId)) {
    const inverse = r.piece.lignes.find((x) => x.tiersId === l.tiersId && x.compte === l.compte && x.debit === l.credit && x.credit === l.debit);
    if (inverse) suite = lettrer(suite, [l.id, inverse.id]).c;
  }
  return { c: suite, piece: r.piece, erreurs: [] };
}

/* ---------- Lettrage ---------- */

export function codeLettre(n: number) {
  let s = "";
  let x = n;
  for (let i = 0; i < 3 || x > 0; i++) {
    s = String.fromCharCode(65 + (x % 26)) + s;
    x = Math.floor(x / 26);
  }
  return s;
}
const majLignes = (c: Compta, ids: Set<string>, f: (l: LigneEcriture) => LigneEcriture): Compta => ({
  ...c, pieces: c.pieces.map((p) => (p.lignes.some((l) => ids.has(l.id)) ? { ...p, lignes: p.lignes.map((l) => (ids.has(l.id) ? f(l) : l)) } : p)),
});
export const modifierLignes = majLignes;
const sansLettre = (l: LigneEcriture): LigneEcriture => { const r = { ...l }; delete r.lettre; return r; };

/** Lettre un groupe de lignes d'un même tiers et d'un même compte. Solde nul : lettrage total ; sinon partiel. */
export function lettrer(c: Compta, ids: string[]): { c: Compta; erreur?: string; lettre?: string } {
  const demande = new Set(ids);
  let lignes = c.pieces.flatMap((p) => p.lignes.filter((l) => demande.has(l.id)));
  if (lignes.length < 2) return { c, erreur: "Choisissez au moins deux lignes." };
  if (new Set(lignes.map((l) => `${l.compte}|${l.tiersId ?? ""}`)).size > 1) return { c, erreur: "Les lignes doivent appartenir au même compte et au même tiers." };
  if (lignes.some((l) => l.lettre && l.lettre === l.lettre.toUpperCase())) return { c, erreur: "Une des lignes est déjà lettrée en totalité." };
  if (c.pieces.some((p) => p.etat === "Brouillard" && p.lignes.some((l) => demande.has(l.id)))) return { c, erreur: "Validez l'écriture avant de la lettrer." };
  const partiels = new Set(lignes.map((l) => l.lettre).filter(Boolean));
  if (partiels.size) lignes = c.pieces.flatMap((p) => p.lignes.filter((l) => demande.has(l.id) || (l.lettre && partiels.has(l.lettre))));
  if (!lignes.some((l) => l.debit > 0) || !lignes.some((l) => l.credit > 0)) return { c, erreur: "Il faut au moins un débit et un crédit." };
  const solde = somme(lignes, (l) => l.debit - l.credit);
  const code = codeLettre(c.compteurLettre);
  const lettre = solde === 0 ? code : code.toLowerCase();
  return { c: { ...majLignes(c, new Set(lignes.map((l) => l.id)), (l) => ({ ...l, lettre })), compteurLettre: c.compteurLettre + 1 }, lettre };
}
export function delettrerLignes(c: Compta, ids: string[]): Compta {
  const s = new Set(ids);
  const lettres = new Set(c.pieces.flatMap((p) => p.lignes.filter((l) => s.has(l.id) && l.lettre).map((l) => l.lettre!)));
  if (!lettres.size) return c;
  const cibles = new Set(c.pieces.flatMap((p) => p.lignes.filter((l) => l.lettre && lettres.has(l.lettre)).map((l) => l.id)));
  return majLignes(c, cibles, sansLettre);
}
/** Délettrage demandé par l'utilisateur : tracé, et refusé si une des pièces est en période clôturée. */
export function delettrer(c: Compta, lettre: string, par: string): { c: Compta; erreur?: string } {
  const pieces = c.pieces.filter((p) => p.lignes.some((l) => l.lettre === lettre));
  const close = pieces.find((p) => statutPeriode(c, p.societeId, p.date) !== "Ouvert");
  if (close) return { c, erreur: `Délettrage refusé : la pièce ${close.numero} est en période clôturée.` };
  return { c: auditer(delettrerLignes(c, pieces.flatMap((p) => p.lignes.filter((l) => l.lettre === lettre).map((l) => l.id))), par, "Délettrage", lettre, pieces.map((p) => p.numero).join(", ")) };
}

/** Lettre les factures de vente et leurs règlements à partir du document d'origine (traitement par lot). */
export function lettrerDocuments(c: Compta, docs: Set<string>): Compta {
  if (!docs.size) return c;
  const groupes = new Map<string, LigneEcriture[]>();
  for (const p of c.pieces) {
    if (!p.doc || !docs.has(p.doc) || p.etat !== "Validée" || p.contrePasse || p.contrePasseePar) continue;
    for (const l of p.lignes) if (l.tiersId && l.compte.startsWith("411")) groupes.set(`${p.doc}|${l.compte}`, [...(groupes.get(`${p.doc}|${l.compte}`) ?? []), l]);
  }
  const lettres = new Map<string, string>();
  let n = c.compteurLettre;
  for (const lignes of groupes.values()) {
    if (!lignes.some((l) => l.credit > 0) || !lignes.some((l) => l.debit > 0)) continue;
    const solde = somme(lignes, (l) => l.debit - l.credit);
    const code = codeLettre(n++);
    for (const l of lignes) lettres.set(l.id, solde === 0 ? code : code.toLowerCase());
  }
  if (!lettres.size) return c;
  return { ...c, compteurLettre: n, pieces: c.pieces.map((p) => (p.lignes.some((l) => lettres.has(l.id)) ? { ...p, lignes: p.lignes.map((l) => (lettres.has(l.id) ? { ...l, lettre: lettres.get(l.id) } : l)) } : p)) };
}

export type Poste = { piece: Piece; ligne: LigneEcriture; /** reste dû : débiteur positif, créditeur négatif */ reste: number };
/** Lignes de tiers non soldées, avec leur reste dû après lettrage partiel (le règlement s'impute sur l'échéance la plus ancienne). */
export function postesOuverts(c: Compta, societeId: string, tiersId?: string): Poste[] {
  const clos = new Set(c.exercices.filter((e) => e.statut === "Clôturé définitivement").map((e) => e.id));
  const postes: Poste[] = [];
  const partiels = new Map<string, Poste[]>();
  for (const piece of piecesDe(c, societeId)) {
    if (piece.etat !== "Validée" || clos.has(piece.exerciceId)) continue;
    for (const ligne of piece.lignes) {
      if (!ligne.tiersId || !estCollectif(ligne.compte) || (tiersId && ligne.tiersId !== tiersId)) continue;
      if (ligne.lettre && ligne.lettre === ligne.lettre.toUpperCase()) continue;
      const p = { piece, ligne, reste: ligne.debit - ligne.credit };
      postes.push(p);
      if (ligne.lettre) partiels.set(ligne.lettre, [...(partiels.get(ligne.lettre) ?? []), p]);
    }
  }
  for (const g of partiels.values()) {
    const total = somme(g, (p) => p.reste);
    const signe = total >= 0 ? 1 : -1;
    let aImputer = somme(g.filter((p) => p.reste * signe < 0), (p) => Math.abs(p.reste));
    for (const p of g) if (p.reste * signe < 0) p.reste = 0;
    for (const p of g.filter((x) => x.reste !== 0).sort((a, b) => (a.ligne.echeance ?? a.piece.date).localeCompare(b.ligne.echeance ?? b.piece.date))) {
      const q = Math.min(aImputer, Math.abs(p.reste));
      p.reste -= q * signe;
      aImputer -= q;
    }
  }
  return postes.filter((p) => p.reste !== 0);
}
/** Factures à régler d'un tiers, hors avances et factures non parvenues. */
export const facturesOuvertes = (postes: Poste[], sens: "client" | "fournisseur") =>
  postes.filter((p) => (sens === "client" ? /^(411|412|416|485)/ : /^(401|402|481)/).test(p.ligne.compte) && (sens === "client" ? p.reste > 0 : p.reste < 0))
    .sort((a, b) => (a.ligne.echeance ?? a.piece.date).localeCompare(b.ligne.echeance ?? b.piece.date));

/** Lettrage automatique : même référence puis même montant. */
export function lettrageAutomatique(c: Compta, societeId: string, tiersId?: string): { c: Compta; groupes: number } {
  let suite = c;
  let groupes = 0;
  const parCompte = new Map<string, Poste[]>();
  for (const p of postesOuverts(c, societeId, tiersId)) {
    if (p.ligne.lettre) continue;
    const k = `${p.ligne.compte}|${p.ligne.tiersId}`;
    parCompte.set(k, [...(parCompte.get(k) ?? []), p]);
  }
  for (const liste of parCompte.values()) {
    const pris = new Set<string>();
    const tenter = (g: Poste[]) => {
      if (g.length < 2 || somme(g, (p) => p.reste) !== 0) return;
      const r = lettrer(suite, g.map((p) => p.ligne.id));
      if (r.lettre) { suite = r.c; groupes++; g.forEach((p) => pris.add(p.ligne.id)); }
    };
    const refs = new Map<string, Poste[]>();
    for (const p of liste) if (p.piece.reference) refs.set(p.piece.reference, [...(refs.get(p.piece.reference) ?? []), p]);
    for (const g of refs.values()) tenter(g);
    for (const p of liste) {
      if (pris.has(p.ligne.id)) continue;
      const q = liste.find((x) => !pris.has(x.ligne.id) && x !== p && x.reste === -p.reste);
      if (q) tenter([p, q]);
    }
  }
  return { c: suite, groupes };
}

/* ---------- Échéances et tiers ---------- */

/** Échéancier d'une facture selon les conditions du tiers (plusieurs échéances possibles). */
export function echeancier(t: Tiers | undefined, date: string, montant: number, defaut?: string): { echeance: string; montant: number }[] {
  const tr = t?.tranches ?? [];
  if (tr.length < 2) return [{ echeance: defaut ?? addDays(date, tr[0]?.jours ?? 30), montant }];
  let reste = montant;
  return tr.map((x, i) => {
    const m = i === tr.length - 1 ? reste : arrondi(montant * x.part);
    reste -= m;
    return { echeance: addDays(date, x.jours), montant: m };
  });
}
export const tiersDe = (c: Compta, id?: string) => (id ? c.tiers.find((t) => t.id === id) : undefined);
export const tresoreriesDe = (c: Compta, societeId: string): CompteTresorerie[] => c.tresoreries.filter((t) => t.societeId === societeId);
export const parametresDe = (c: Compta, societeId: string) => c.parametres.find((p) => p.societeId === societeId)!;
export function compteSchema(c: Compta, operation: string, critere = "*") {
  return (c.schemas.find((s) => s.operation === operation && s.critere === critere) ?? c.schemas.find((s) => s.operation === operation && s.critere === "*"))?.compte ?? "4718";
}
/** Dernier taux connu d'une devise à une date. Les francs CFA sont à parité fixe entre eux. */
export function tauxDe(c: Compta, devise: string, date: string) {
  if (devise === "XAF" || devise === "XOF") return 1;
  return c.tauxChange.filter((t) => t.devise === devise && t.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0]?.taux ?? 0;
}
