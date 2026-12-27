/**
 * Tests de bout en bout de l'interface WISED, pilotés par le protocole DevTools d'Edge ou de Chrome.
 *
 *   npm run build && npx next start -p 3457
 *   node tests/e2e.mjs [http://localhost:3457]
 *
 * Variables : NAVIGATEUR (chemin d'Edge ou de Chrome), PORT_DEBUG (9340 par défaut).
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3457";
const PORT = Number(process.env.PORT_DEBUG ?? 9340);
const NAVIGATEURS = [
  process.env.NAVIGATEUR,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const MDP = "Wised2026!";
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Pilotage du navigateur ---------- */

const profil = mkdtempSync(join(tmpdir(), "wised-e2e-"));
const exe = NAVIGATEURS.find((p) => existsSync(p));
if (!exe) throw new Error("Aucun navigateur Edge ou Chrome trouvé (variable NAVIGATEUR).");
const nav = spawn(exe, [`--remote-debugging-port=${PORT}`, "--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${profil}`, "--window-size=1440,1000", "about:blank"], { stdio: "ignore" });

let ws;
let suivant = 0;
const enAttente = new Map();
const erreursJs = [];
async function connecter() {
  for (let i = 0; i < 50; i++) {
    try {
      const cibles = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = cibles.find((c) => c.type === "page");
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, e) => { ws.onopen = r; ws.onerror = e; });
        ws.onmessage = (m) => {
          const msg = JSON.parse(m.data);
          if (msg.id && enAttente.has(msg.id)) {
            enAttente.get(msg.id)(msg);
            enAttente.delete(msg.id);
          } else if (msg.method === "Runtime.exceptionThrown") {
            erreursJs.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
          }
        };
        await cdp("Runtime.enable");
        await cdp("Page.enable");
        return;
      }
    } catch { /* le navigateur démarre */ }
    await attendre(200);
  }
  throw new Error("Impossible de joindre le navigateur.");
}
function cdp(method, params = {}) {
  const id = ++suivant;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((r) => enAttente.set(id, r));
}
async function js(expression) {
  const r = await cdp("Runtime.evaluate", { expression: `(async () => { ${AIDES}; return (${expression}); })()`, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(`${expression.slice(0, 80)} → ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
  return r.result?.result?.value;
}
async function aller(chemin) {
  await cdp("Page.navigate", { url: BASE + chemin });
  await attendre(400);
  await jusqua(() => js(`document.readyState === "complete" && !document.querySelector('[role=status] .animate-spin')`), `chargement de ${chemin}`);
  await attendre(300);
}
async function jusqua(f, quoi, ms = 8000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    try { if (await f()) return; } catch { /* pas encore */ }
    await attendre(150);
  }
  throw new Error(`Délai dépassé : ${quoi}`);
}
const texte = (t) => jusqua(() => js(`document.body.innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`), `texte « ${t} »`);
const contient = (t) => js(`document.body.innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`);
const cliquer = async (t, dans = "") => { await jusqua(() => js(`!!bouton(${JSON.stringify(t)}, ${JSON.stringify(dans)})`), `bouton « ${t} »`); await js(`bouton(${JSON.stringify(t)}, ${JSON.stringify(dans)}).click()`); await attendre(250); };
const remplir = (selecteur, valeur) => js(`remplir(${JSON.stringify(selecteur)}, ${JSON.stringify(valeur)})`);
const remplirLibelle = (libelle, valeur) => js(`remplir(champ(${JSON.stringify(libelle)}), ${JSON.stringify(valeur)})`);

/** Aides injectées dans la page. */
const AIDES = `
  const visibles = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null || e.getClientRects().length);
  const bouton = (t, dans) => {
    const racine = dans ? document.querySelector(dans) : document;
    if (!racine) return null;
    const liste = [...racine.querySelectorAll("button, a, [role=switch]")].filter((e) => e.offsetParent !== null && !e.disabled);
    const n = (s) => s.replace(/\\s+/g, " ").trim().toLowerCase();
    return liste.find((e) => n(e.innerText || e.getAttribute("aria-label") || "") === n(t)) || liste.find((e) => n(e.innerText || e.getAttribute("aria-label") || "").includes(n(t)));
  };
  const champ = (libelle) => {
    const l = [...document.querySelectorAll("label")].find((x) => x.offsetParent !== null && x.textContent.replace(/\\s+/g, " ").trim().toLowerCase().startsWith(libelle.toLowerCase()));
    if (!l) throw new Error("libellé introuvable : " + libelle);
    return l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector("input, select, textarea") || l.parentElement.querySelector("input, select, textarea");
  };
  const remplir = (cible, valeur) => {
    const el = typeof cible === "string" ? document.querySelector(cible) : cible;
    if (!el) throw new Error("champ introuvable : " + cible);
    const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, valeur);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    return true;
  };
`;

/* ---------- Petit cadre de test ---------- */

const resultats = [];
const FILTRE = process.env.FILTRE ? new RegExp(process.env.FILTRE, "i") : null;
let actif = true;
function entrer(section) {
  actif = !FILTRE || FILTRE.test(section);
  if (actif) console.log("");
  if (actif) console.log(section);
}
async function test(nom, f) {
  if (!actif) return;
  const avant = erreursJs.length;
  try {
    await f();
    if (erreursJs.length > avant) throw new Error(`erreur JavaScript : ${erreursJs.slice(avant).join(" | ").slice(0, 300)}`);
    resultats.push({ nom, ok: true });
    console.log(`  ✓ ${nom}`);
  } catch (e) {
    resultats.push({ nom, ok: false, e: e.message });
    console.log(`  ✗ ${nom}\n      ${e.message}`);
    const extrait = await js(`location.pathname + " | " + document.body.innerText.replace(/\\s+/g, " ").slice(0, 500)`).catch(() => "");
    console.log(`      page : ${extrait}`);
    if (erreursJs.length > avant) console.log(`      erreurs JS : ${erreursJs.slice(avant).join(" | ").slice(0, 600)}`);
    if (process.env.CAPTURES) {
      const shot = await cdp("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(process.env.CAPTURES, `echec-${resultats.length}.png`), Buffer.from(shot.result.data, "base64"));
    }
  }
}
const verifier = (cond, message) => { if (!cond) throw new Error(message); };

async function repartirDeZero() {
  await aller("/login");
  await js(`(localStorage.clear(), sessionStorage.clear(), true)`);
  await aller("/login");
}
async function seConnecter(email, mdp = MDP) {
  await aller("/login");
  if (!(await js(`!!document.querySelector("#mdp")`))) {
    await js(`(localStorage.removeItem("wised.session"), true)`);
    await aller("/login");
  }
  await remplir("input[type=email]", email);
  await remplir("#mdp", mdp);
  await cliquer("Se connecter");
}
/** Active ou coupe le réseau simulé, quel que soit son état actuel. */
const coupure = async (active) => {
  await jusqua(() => js(`!!document.querySelector('[role=switch][aria-label="Simuler une coupure réseau"]')`), "interrupteur de coupure");
  await js(`(() => { const b = document.querySelector('[role=switch][aria-label="Simuler une coupure réseau"]'); if ((b.getAttribute("aria-checked") === "true") !== ${active}) b.click(); return true; })()`);
  await attendre(300);
};
const emailDe = (nom) => js(`JSON.parse(localStorage.getItem("wised.donnees")).d.utilisateurs.find((u) => u.nom === ${JSON.stringify(nom)}).email`);
const donnees = (expr) => js(`((d) => ${expr})(JSON.parse(localStorage.getItem("wised.donnees")).d)`);

/* ---------- Scénarios ---------- */

await connecter();
console.log(`Tests de bout en bout sur ${BASE}\n`);

await repartirDeZero();
// Première visite : les données de démonstration s'écrivent dans le navigateur.
await jusqua(() => js(`!!localStorage.getItem("wised.donnees")`), "données de démonstration");

entrer("Connexion sécurisée");
await test("mauvais mot de passe refusé, sans dire si le compte existe", async () => {
  await repartirDeZero();
  await seConnecter("inconnu@exemple.com", "faux");
  await texte("Adresse e-mail ou mot de passe incorrect");
  await seConnecter(await emailDe("Paul Tchoua"), "faux");
  await texte("Adresse e-mail ou mot de passe incorrect");
});
await test("connexion d'un commercial sans double vérification", async () => {
  await seConnecter(await emailDe("Paul Tchoua"));
  await jusqua(() => js(`location.pathname === "/tableau-de-bord"`), "tableau de bord");
  await js(`(localStorage.removeItem("wised.session"), true)`);
});
await test("PDG : double vérification par code, code faux puis bon", async () => {
  await seConnecter(await emailDe("Samuel Ekwalla"));
  await texte("Double vérification");
  await remplir("#code", "000000");
  await texte("Code incorrect");
  const code = await js(`document.body.innerText.match(/votre code est (\\d{6})/i)[1]`);
  await remplir("#code", code);
  await jusqua(() => js(`location.pathname === "/tableau-de-bord"`), "tableau de bord du PDG");
  await js(`(localStorage.removeItem("wised.session"), true)`);
});
await test("compte bloqué après 5 essais, débloqué par l'administrateur", async () => {
  const email = await emailDe("Joël Talla");
  for (let i = 0; i < 5; i++) await seConnecter(email, `faux${i}`);
  await texte("Ce compte est bloqué jusqu'à");
  await seConnecter(email);
  await texte("Ce compte est bloqué jusqu'à");
  verifier(await donnees(`d.comptes.find((c) => c.utilisateurId === "u6").bloqueJusqua !== null`), "blocage non enregistré");
  // Déblocage par le PDG (onglet Sécurité des comptes)
  await seConnecter(await emailDe("Samuel Ekwalla"));
  const code = await js(`document.body.innerText.match(/votre code est (\\d{6})/i)[1]`);
  await remplir("#code", code);
  await jusqua(() => js(`location.pathname === "/tableau-de-bord"`), "connexion PDG");
  await aller("/utilisateurs");
  await cliquer("Sécurité des comptes");
  await remplir("input[type=search]", "Joël");
  await texte("Bloqué jusqu'à");
  await cliquer("Débloquer");
  await texte("Compte de Joël Talla débloqué");
  await js(`(localStorage.removeItem("wised.session"), true)`);
  await seConnecter(email);
  await jusqua(() => js(`location.pathname !== "/login"`), "connexion après déblocage");
  await js(`(localStorage.removeItem("wised.session"), true)`);
});
await test("mot de passe oublié : lien, règles, nouveau mot de passe", async () => {
  const email = await emailDe("Aïcha Njoya");
  await aller("/login");
  await cliquer("Mot de passe oublié ?");
  await remplirLibelle("Adresse e-mail", email);
  await cliquer("Envoyer le lien");
  await texte("Vérifiez vos e-mails");
  await cliquer("Ouvrir le lien reçu");
  await remplirLibelle("Nouveau mot de passe", "court");
  await remplirLibelle("Confirmez", "court");
  await cliquer("Enregistrer le mot de passe");
  verifier(await contient("Nouveau mot de passe"), "un mot de passe trop court a été accepté");
  await remplirLibelle("Nouveau mot de passe", "Soleil-Yaounde-2027");
  await remplirLibelle("Confirmez", "Soleil-Yaounde-2027");
  await cliquer("Enregistrer le mot de passe");
  await texte("Mot de passe modifié");
  await seConnecter(email, MDP);
  await texte("incorrect");
  await seConnecter(email, "Soleil-Yaounde-2027");
  await jusqua(() => js(`location.pathname === "/tableau-de-bord"`), "connexion avec le nouveau mot de passe");
});
await test("Mon profil : changer le mot de passe et activer la double vérification", async () => {
  await aller("/profil");
  await texte("Activité du compte");
  await remplirLibelle("Mot de passe actuel", "mauvais");
  await remplirLibelle("Nouveau mot de passe", "Baobab-Centre-2027");
  await remplirLibelle("Confirmez le nouveau", "Baobab-Centre-2027");
  await cliquer("Changer le mot de passe");
  await texte("Mot de passe actuel incorrect");
  await remplirLibelle("Mot de passe actuel", "Soleil-Yaounde-2027");
  await cliquer("Changer le mot de passe");
  await texte("Mot de passe modifié");
  await cliquer("Activer");
  await cliquer("Envoyer le code");
  const code = await js(`document.querySelector("[role=dialog]").innerText.match(/votre code est (\\d{6})/i)[1]`);
  await remplirLibelle("Code à 6 chiffres", code);
  await cliquer("Activer", "[role=dialog]");
  await texte("Double vérification activée");
  verifier(await donnees(`d.comptes.find((c) => c.utilisateurId === "u2").doubleFacteur`), "double vérification non enregistrée");
});
await test("fin de session après inactivité, avec message", async () => {
  await js(`(localStorage.setItem("wised.activite", String(Date.now() - 31 * 60000)), true)`);
  await jusqua(() => js(`location.pathname === "/login"`), "retour à la connexion", 6000);
  await texte("sans activité");
});

entrer("\nCommande client et livraison");
await test("devis accepté → commande qui réserve le stock", async () => {
  await repartirDeZero();
  await seConnecter(await emailDe("Paul Tchoua"));
  await jusqua(() => js(`location.pathname === "/tableau-de-bord"`), "connexion");
  const devis = await donnees(`d.devis.find((x) => x.statut === "Envoyé" && x.agenceId === "dla" && x.lignes.some((l) => l.articleId))?.id`);
  verifier(devis, "aucun devis envoyé à Douala dans les données");
  const avant = await donnees(`d.stocks.filter((s) => s.entrepotId === "e1" || s.entrepotId === "e2").reduce((t, s) => t + s.reserve, 0)`);
  await aller(`/ventes/devis/${devis}`);
  await cliquer("Accepté : créer la commande");
  await texte("Confirmer la commande");
  await cliquer("Confirmer la commande", "[role=dialog]");
  await jusqua(() => js(`location.pathname.startsWith("/ventes/commandes/")`), "page de la commande");
  await texte("Stock réservé");
  const apres = await donnees(`d.stocks.filter((s) => s.entrepotId === "e1" || s.entrepotId === "e2").reduce((t, s) => t + s.reserve, 0)`);
  verifier(apres > avant, `réservation non faite (${avant} → ${apres})`);
});
await test("livraison partielle → bon de livraison → facture", async () => {
  const id = await js(`location.pathname.split("/").pop()`);
  const physiqueAvant = await donnees(`d.stocks.reduce((t, s) => t + s.physique, 0)`);
  await cliquer("Livrer");
  await texte("Préparer la livraison");
  // On livre 1 unité de la première ligne seulement.
  await js(`(() => { let premier = true; for (const e of document.querySelectorAll("[role=dialog] input[inputmode=numeric]")) { const v = Number(e.value) || 0; remplir(e, v > 0 && premier ? "1" : "0"); if (v > 0) premier = false; } return true; })()`);
  await cliquer("Valider la livraison");
  await jusqua(() => js(`location.pathname.startsWith("/ventes/livraisons/")`), "page du bon de livraison");
  await texte("Bon de livraison");
  await texte("Reçu en bon état par");
  verifier((await donnees(`d.stocks.reduce((t, s) => t + s.physique, 0)`)) === physiqueAvant - 1, "le stock n'a pas baissé d'une unité");
  verifier(await donnees(`d.commandesClients.find((c) => c.id === ${JSON.stringify(id)}).statut === "Livrée partiellement"`), "statut de commande incorrect");
  await cliquer("Facturer cette livraison");
  await jusqua(() => js(`location.pathname.startsWith("/ventes/factures/")`), "page de la facture");
  await texte("livraison BL-");
  const f = await donnees(`d.factures[0]`);
  verifier(f.lignes.length === 1 && f.lignes[0].quantite === 1, "la facture ne reprend pas la quantité livrée");
});
await test("onglets Commandes et Livraisons des ventes", async () => {
  await aller("/ventes?onglet=commandes");
  await texte("Livraison prévue");
  await cliquer("Livraisons");
  await texte("Bon de livraison");
});

entrer("\nFiches de base");
await test("nouveau client, doublon refusé, modification", async () => {
  await repartirDeZero();
  await seConnecter(await emailDe("Paul Tchoua"));
  await jusqua(() => js(`location.pathname === "/tableau-de-bord"`), "connexion");
  await aller("/ventes");
  await cliquer("Client");
  await remplirLibelle("Raison sociale", "Brasserie du Littoral");
  await remplirLibelle("Secteur", "Agroalimentaire");
  await remplirLibelle("Adresse", "Bassa, Douala");
  await remplirLibelle("Contact principal", "Rose Ndedi");
  await remplirLibelle("E-mail", "rose@brasserie");
  await cliquer("Ajouter le client");
  await texte("adresse e-mail valide");
  await remplirLibelle("E-mail", "rose@brasserie.exemple.cm");
  await cliquer("Ajouter le client");
  await jusqua(() => js(`location.pathname.startsWith("/ventes/clients/")`), "fiche du client");
  await cliquer("Modifier");
  await remplirLibelle("Secteur", "Boissons");
  await cliquer("Enregistrer", "[role=dialog]");
  await texte("Boissons");
  await aller("/ventes");
  await cliquer("Client");
  await remplirLibelle("Raison sociale", "brasserie du littoral");
  await remplirLibelle("Secteur", "x");
  await remplirLibelle("Adresse", "x");
  await remplirLibelle("Contact principal", "x");
  await cliquer("Ajouter le client");
  await texte("existe déjà");
});
await test("opportunité ajoutée au pipeline", async () => {
  await aller("/ventes?onglet=pipeline");
  await cliquer("Opportunité");
  await remplirLibelle("Objet", "Centrale solaire brasserie");
  await remplirLibelle("Montant", "12 500 000");
  await cliquer("Ajouter au pipeline");
  await texte("Centrale solaire brasserie");
  verifier(await donnees(`d.opportunites[0].montant === 12500000`), "montant mal lu");
});

await test("nouvel article avec seuils par entrepôt (directeur de filiale)", async () => {
  await seConnecter(await emailDe("Marc Essomba"));
  const code = await js(`document.body.innerText.match(/votre code est (\\d{6})/i)[1]`);
  await remplir("#code", code);
  await jusqua(() => js(`location.pathname === "/tableau-de-bord"`), "connexion");
  await aller("/stocks");
  await cliquer("Article");
  await remplirLibelle("Référence", "PAN-550");
  await cliquer("Créer l'article");
  await texte("Corrigez les champs signalés");
  await remplirLibelle("Désignation", "Panneau solaire bifacial 550 W");
  await remplirLibelle("Prix d'achat", "110000");
  await remplirLibelle("Prix de vente", "145000");
  await js(`remplir(document.querySelector('[aria-label="Seuil : Entrepôt Bonabéri"]'), "12")`);
  await cliquer("Créer l'article");
  await jusqua(() => js(`location.pathname === "/stocks/articles/pan-550"`), "fiche article");
  verifier(await donnees(`d.stocks.find((s) => s.articleId === "pan-550" && s.entrepotId === "e1").seuil === 12`), "seuil non enregistré");
  verifier(await donnees(`d.stocks.filter((s) => s.articleId === "pan-550").length === d.entrepots.length`), "lignes de stock manquantes");
  await cliquer("Modifier");
  await remplirLibelle("Référence", "PAN-450");
  await cliquer("Enregistrer");
  await texte("Cette référence existe déjà");
});
await test("nouveau salarié et nouveau fournisseur", async () => {
  await aller("/rh");
  await cliquer("Salarié");
  await remplirLibelle("Prénom et nom", "Arsène Mbida");
  await remplirLibelle("Poste", "Technicien installation");
  await remplirLibelle("E-mail", "arsene.mbida@helios.exemple.cm");
  await remplirLibelle("Téléphone", "+237 677 11 22 33");
  await js(`(() => { try { remplir(champ("Taux horaire"), "2500"); } catch {} return true; })()`);
  await cliquer("Ajouter le salarié");
  await texte("matricule HE-");
  await aller("/achats");
  await js(`[...document.querySelectorAll("button")].find((b) => b.innerText.trim().startsWith("Fournisseurs")).click(), true`);
  await attendre(300);
  await cliquer("Fournisseur");
  await remplirLibelle("Raison sociale", "Solaire Express");
  await remplirLibelle("Activité", "Panneaux");
  await remplirLibelle("Catégories", "Panneaux, Licornes");
  await remplirLibelle("Ville", "Douala");
  await remplirLibelle("Délai", "8");
  await remplirLibelle("Contact", "Ali Moussa");
  await remplirLibelle("Téléphone", "+237 699 00 11 22");
  await remplirLibelle("E-mail", "ali@solaire.exemple.cm");
  await cliquer("Ajouter le fournisseur");
  await texte("Catégorie inconnue : Licornes");
  await remplirLibelle("Catégories", "Panneaux, Onduleurs");
  await cliquer("Ajouter le fournisseur");
  await texte("Solaire Express");
});
await test("modification d'un projet", async () => {
  const p = await donnees(`d.projets.find((x) => ["dla", "yde", "baf", "gra"].includes(x.agenceId)).id`);
  await aller(`/projets/${p}`);
  await cliquer("Modifier");
  await remplirLibelle("Nom du projet", "Projet renommé par le test");
  await cliquer("Enregistrer", "[role=dialog]");
  await texte("Projet renommé par le test");
});

entrer("\nTravail sans réseau");
await test("magasin : saisie hors ligne mise en file, envoyée au retour du réseau", async () => {
  await repartirDeZero();
  await seConnecter(await emailDe("Brice Fotso"));
  await jusqua(() => js(`location.pathname !== "/login"`), "connexion du magasinier");
  await aller("/magasin");
  await texte("Votre journée");
  await coupure(true);
  await texte("Hors ligne");
  await cliquer("Inventaire");
  await cliquer("Plus");
  await cliquer("Terminer le comptage");
  await cliquer("Valider et ajuster le stock");
  await jusqua(() => js(`JSON.parse(localStorage.getItem("wised.file") || "[]").length === 1`), "saisie mise en file");
  await cliquer("Accueil");
  await texte("En attente d'envoi");
  await coupure(false);
  await jusqua(() => js(`JSON.parse(localStorage.getItem("wised.file") || "[]").length === 0`), "file envoyée", 6000);
});
await test("magasin : livrer une commande client", async () => {
  // Une commande à livrer depuis Bafoussam
  const avant = await donnees(`d.livraisons.length`);
  await js(`(() => {
    const s = JSON.parse(localStorage.getItem("wised.donnees"));
    const c = s.d.commandesClients[0];
    c.entrepotId = "e4"; c.agenceId = "baf"; c.statut = "Confirmée"; c.lignes = c.lignes.map((l) => ({ ...l, livre: 0, facture: 0 }));
    localStorage.setItem("wised.donnees", JSON.stringify(s));
    return true;
  })()`);
  await aller("/magasin");
  await cliquer("commandes clients à livrer");
  await texte("Livrer les clients");
  await js(`document.querySelector("main ul button").click(), true`);
  await texte("Réceptionnaire chez le client");
  await cliquer("Valider la livraison");
  await texte("Bon de livraison");
  verifier((await donnees(`d.livraisons.length`)) === avant + 1, "livraison non créée");
});
await test("badgeage : entrée hors ligne, heure réelle conservée", async () => {
  await repartirDeZero();
  await seConnecter(await emailDe("Joël Talla"));
  await jusqua(() => js(`location.pathname !== "/login"`), "connexion de l'employé");
  await aller("/badgeage");
  await texte("Ma semaine");
  await coupure(true);
  await cliquer("Entrée");
  await texte("envoi au retour du réseau");
  verifier(await js(`JSON.parse(localStorage.getItem("wised.file")).at(-1).libelle.startsWith("Entrée de Joël Talla")`), "badgeage non mis en file");
  await coupure(false);
  await jusqua(() => js(`JSON.parse(localStorage.getItem("wised.file") || "[]").length === 0`), "file envoyée", 6000);
});
await test("manifestes, icônes et service worker servis", async () => {
  for (const f of ["/manifest-magasin.webmanifest", "/manifest-badgeage.webmanifest", "/sw.js", "/icones/magasin-512.png", "/icones/badgeage-192.png"]) {
    const r = await fetch(BASE + f);
    verifier(r.ok, `${f} : ${r.status}`);
  }
  await aller("/magasin");
  verifier(await js(`document.querySelector('link[rel="manifest"]')?.getAttribute("href") === "/manifest-magasin.webmanifest"`), "manifeste absent de /magasin");
  await jusqua(() => js(`navigator.serviceWorker.getRegistration().then((r) => !!r)`), "service worker enregistré");
});

entrer("\nToutes les pages, par profil");
const PAGES = ["/tableau-de-bord", "/moi", "/profil", "/groupe", "/ventes", "/ventes?onglet=commandes", "/achats", "/stocks", "/production", "/projets", "/rh", "/agences", "/utilisateurs", "/import", "/integrations", "/magasin", "/badgeage", "/atelier"];
for (const nom of ["Samuel Ekwalla", "Aya Kouassi", "Paul Tchoua", "Brice Fotso", "Gisèle Manga", "Joël Talla"]) {
  await test(`${nom} : pages sans erreur`, async () => {
    await repartirDeZero();
    await seConnecter(await emailDe(nom));
    if (await js(`!!document.querySelector("#code")`)) {
      const code = await js(`document.body.innerText.match(/votre code est (\\d{6})/i)[1]`);
      await remplir("#code", code);
    }
    await jusqua(() => js(`location.pathname !== "/login"`), "connexion");
    const ids = await donnees(`({ c: d.commandesClients[0].id, l: d.livraisons[0].id })`);
    for (const p of [...PAGES, `/ventes/commandes/${ids.c}`, `/ventes/livraisons/${ids.l}`]) {
      await aller(p);
      verifier(!(await contient("Application error")), `${p} : erreur d'application`);
    }
  });
}

/* ---------- Bilan ---------- */

const ko = resultats.filter((r) => !r.ok);
console.log(`\n${resultats.length - ko.length}/${resultats.length} vérifications réussies.`);
ws.close();
nav.kill();
await attendre(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* profil encore verrouillé */ }
process.exit(ko.length ? 1 : 0);
