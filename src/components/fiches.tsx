"use client";

/**
 * Fiches de base : création et modification des salariés, fournisseurs, articles, clients, projets et opportunités.
 * Chaque fiche contrôle ses doublons et sa cohérence avant d'enregistrer.
 */
import { useState } from "react";
import { TODAY } from "@/lib/format";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { Article, Client, Employe, Etape, Fournisseur, Opportunite, Projet } from "@/lib/types";
import { Bouton, CLASSE_CHAMP, ChampLibre, FormulaireModale, Modale, cn, lireNombre, type Champ } from "./ui";

const opts = (liste: string[]) => liste.map((v) => ({ valeur: v, libelle: v }));
const memeTexte = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* ---------- Client ---------- */

export function FicheClient({ client, onFermer, onEnregistre }: { client: Client | "nouveau" | null; onFermer: () => void; onEnregistre?: (id: string) => void }) {
  const app = useApp();
  const { data, maj, toast } = app;
  const c = client && client !== "nouveau" ? client : null;
  const champs: Champ[] = [
    { nom: "nom", libelle: "Raison sociale", defaut: c?.nom, large: true },
    { nom: "secteur", libelle: "Secteur d'activité", defaut: c?.secteur },
    { nom: "agenceId", libelle: "Agence qui suit le client", type: "choix", defaut: c?.agenceId ?? app.agenceParDefaut, options: app.agencesVisibles.map((a) => ({ valeur: a.id, libelle: a.nom })) },
    { nom: "adresse", libelle: "Adresse", placeholder: "Quartier, rue", defaut: c?.adresse },
    { nom: "ville", libelle: "Ville", requis: false, defaut: c?.ville, aide: "Par défaut, la ville de l'agence." },
    { nom: "contact", libelle: "Contact principal", defaut: c?.contact },
    { nom: "telephone", libelle: "Téléphone", type: "telephone", requis: false, placeholder: "+237 6…", defaut: c && c.telephone !== "—" ? c.telephone : "" },
    { nom: "email", libelle: "E-mail", type: "email", requis: false, defaut: c && c.email !== "—" ? c.email : "", large: true },
  ];
  return (
    <FormulaireModale
      titre={c ? `Modifier ${c.nom}` : "Nouveau client"} ouverte={!!client} onFermer={onFermer} large
      libelleValider={c ? "Enregistrer" : "Ajouter le client"} champs={champs}
      verifier={(v) => {
        const filiale = data.agences.find((a) => a.id === v.agenceId)?.filialeId;
        const doublon = data.clients.find((x) => x.id !== c?.id && memeTexte(x.nom, v.nom) && data.agences.find((a) => a.id === x.agenceId)?.filialeId === filiale);
        return doublon ? `Un client « ${doublon.nom} » existe déjà (agence ${app.nomAgence(doublon.agenceId)}).` : null;
      }}
      onValider={(v) => {
        const id = c?.id ?? nouvelId("cl");
        const ville = v.ville || data.agences.find((a) => a.id === v.agenceId)?.ville || "";
        const principal = { nom: v.contact, fonction: c?.contacts[0]?.fonction ?? "Contact principal", telephone: v.telephone || "—", email: v.email || "—" };
        const fiche: Client = {
          ...(c ?? { contacts: [], interneFilialeId: null }), id, agenceId: v.agenceId, nom: v.nom, secteur: v.secteur, ville, adresse: v.adresse,
          contact: v.contact, telephone: v.telephone || "—", email: v.email || "—", contacts: [principal, ...(c?.contacts.slice(1) ?? [])],
        };
        maj((d) => ({ ...d, clients: c ? d.clients.map((x) => (x.id === id ? fiche : x)) : [fiche, ...d.clients] }));
        toast(c ? `Fiche de ${v.nom} mise à jour.` : `Client « ${v.nom} » ajouté.`);
        onFermer();
        onEnregistre?.(id);
      }}
    />
  );
}

/* ---------- Opportunité ---------- */

const ETAPES: Etape[] = ["Prospect", "Qualifié", "Proposition", "Négociation", "Gagné"];

export function FicheOpportunite({ opportunite, onFermer }: { opportunite: Opportunite | "nouvelle" | null; onFermer: () => void }) {
  const app = useApp();
  const { data, maj, toast, user } = app;
  const o = opportunite && opportunite !== "nouvelle" ? opportunite : null;
  const clients = app.filtrer(data.clients).filter((c) => !c.interneFilialeId);
  return (
    <FormulaireModale
      titre={o ? "Modifier l'opportunité" : "Nouvelle opportunité"} ouverte={!!opportunite} onFermer={onFermer}
      libelleValider={o ? "Enregistrer" : "Ajouter au pipeline"}
      champs={[
        { nom: "titre", libelle: "Objet", placeholder: "Ex. centrale solaire 30 kWc", defaut: o?.titre },
        { nom: "clientId", libelle: "Client", type: "choix", defaut: o?.clientId ?? clients[0]?.id, options: clients.map((c) => ({ valeur: c.id, libelle: app.consolide ? `${c.nom} · ${c.ville}` : c.nom })) },
        { nom: "montant", libelle: "Montant estimé HT (devise du pays)", type: "nombre", defaut: o ? String(o.montant) : "" },
        { nom: "etape", libelle: "Étape", type: "choix", defaut: o?.etape ?? "Prospect", options: opts(ETAPES) },
        { nom: "commercial", libelle: "Commercial", defaut: o?.commercial ?? user?.nom },
      ]}
      onValider={(v) => {
        const agenceId = data.clients.find((c) => c.id === v.clientId)!.agenceId;
        const fiche: Opportunite = { id: o?.id ?? nouvelId("op"), agenceId, clientId: v.clientId, titre: v.titre, montant: Number(v.montant), etape: v.etape as Etape, commercial: v.commercial };
        maj((d) => ({ ...d, opportunites: o ? d.opportunites.map((x) => (x.id === fiche.id ? fiche : x)) : [fiche, ...d.opportunites] }));
        toast(o ? "Opportunité mise à jour." : `Opportunité « ${v.titre} » ajoutée au pipeline.`);
        onFermer();
      }}
    />
  );
}

/* ---------- Salarié ---------- */

export function FicheSalarie({ employe, onFermer }: { employe: Employe | "nouveau" | null; onFermer: () => void }) {
  const app = useApp();
  const { data, maj, toast } = app;
  const e = employe && employe !== "nouveau" ? employe : null;
  const departements = [...new Set(data.employes.map((x) => x.departement))].sort();
  const voitTaux = app.droit("rh.taux");
  const champs: Champ[] = [
    { nom: "nom", libelle: "Prénom et nom", defaut: e?.nom },
    { nom: "poste", libelle: "Poste", defaut: e?.poste },
    { nom: "departement", libelle: "Département", type: "choix", defaut: e?.departement ?? departements[0], options: opts(departements) },
    { nom: "agenceId", libelle: "Agence", type: "choix", defaut: e?.agenceId ?? app.agenceParDefaut, options: app.agencesVisibles.map((a) => ({ valeur: a.id, libelle: a.nom })) },
    { nom: "contrat", libelle: "Contrat", type: "choix", defaut: e?.contrat ?? "CDI", options: opts(["CDI", "CDD", "Stage"]) },
    { nom: "dateEntree", libelle: "Date d'entrée", type: "date", defaut: e?.dateEntree ?? TODAY },
    { nom: "email", libelle: "E-mail professionnel", type: "email", defaut: e?.email },
    { nom: "telephone", libelle: "Téléphone", type: "telephone", defaut: e?.telephone },
    ...(voitTaux ? [{ nom: "tauxHoraire", libelle: "Taux horaire (devise du pays)", type: "nombre", defaut: e ? String(e.tauxHoraire) : "" } as Champ] : []),
    { nom: "congesAcquis", libelle: "Congés acquis sur l'année (jours)", type: "nombre", zero: true, decimal: true, defaut: String(e?.congesAcquis ?? 26) },
  ];
  return (
    <FormulaireModale
      titre={e ? `Modifier ${e.nom}` : "Nouveau salarié"} ouverte={!!employe} onFermer={onFermer} large
      libelleValider={e ? "Enregistrer" : "Ajouter le salarié"} champs={champs}
      introduction={e ? <>Matricule <strong className="font-mono text-slate-900">{e.matricule}</strong>.</> : "Le matricule est attribué automatiquement."}
      verifier={(v) => {
        const doublon = data.employes.find((x) => x.id !== e?.id && memeTexte(x.email, v.email));
        return doublon ? `L'adresse ${v.email} est déjà celle de ${doublon.nom}.` : null;
      }}
      onValider={(v) => {
        const id = e?.id ?? nouvelId("emp");
        const max = data.employes.reduce((m, x) => Math.max(m, Number(x.matricule.replace(/\D/g, "")) || 0), 0);
        const fiche: Employe = {
          ...(e ?? { statut: "Présent" as const, tauxHoraire: 2000 }), id, matricule: e?.matricule ?? `HE-${String(max + 1).padStart(5, "0")}`,
          nom: v.nom, poste: v.poste, departement: v.departement, agenceId: v.agenceId, contrat: v.contrat as Employe["contrat"], dateEntree: v.dateEntree,
          email: v.email, telephone: v.telephone, congesAcquis: Number(v.congesAcquis), ...(voitTaux ? { tauxHoraire: Number(v.tauxHoraire) } : {}),
        };
        maj((d) => ({ ...d, employes: e ? d.employes.map((x) => (x.id === id ? fiche : x)) : [...d.employes, fiche] }));
        toast(e ? `Fiche de ${v.nom} mise à jour.` : `${v.nom} ajouté(e), matricule ${fiche.matricule}.`);
        onFermer();
      }}
    />
  );
}

/* ---------- Fournisseur ---------- */

export function FicheFournisseur({ fournisseur, onFermer }: { fournisseur: Fournisseur | "nouveau" | null; onFermer: () => void }) {
  const { data, maj, toast } = useApp();
  const f = fournisseur && fournisseur !== "nouveau" ? fournisseur : null;
  const categories = [...new Set(data.articles.map((a) => a.categorie))].sort();
  return (
    <FormulaireModale
      titre={f ? `Modifier ${f.nom}` : "Nouveau fournisseur"} ouverte={!!fournisseur} onFermer={onFermer} large
      libelleValider={f ? "Enregistrer" : "Ajouter le fournisseur"}
      champs={[
        { nom: "nom", libelle: "Raison sociale", defaut: f?.nom },
        { nom: "categorie", libelle: "Activité", placeholder: "Ex. Panneaux & onduleurs", defaut: f?.categorie },
        { nom: "categoriesArticles", libelle: "Catégories d'articles fournies", defaut: f?.categoriesArticles.join(", "), large: true, aide: `Séparées par des virgules, parmi : ${categories.join(", ")}.` },
        { nom: "ville", libelle: "Ville ou pays", defaut: f?.ville },
        { nom: "delaiJours", libelle: "Délai de livraison habituel (jours)", type: "nombre", defaut: f ? String(f.delaiJours) : "" },
        { nom: "contact", libelle: "Contact", defaut: f?.contact },
        { nom: "telephone", libelle: "Téléphone", type: "telephone", defaut: f?.telephone },
        { nom: "email", libelle: "E-mail", type: "email", defaut: f?.email, large: true, aide: "Les commandes et demandes de prix partent à cette adresse." },
      ]}
      verifier={(v) => {
        if (data.fournisseurs.some((x) => x.id !== f?.id && memeTexte(x.nom, v.nom))) return `Le fournisseur « ${v.nom} » existe déjà.`;
        const inconnues = v.categoriesArticles.split(",").map((x) => x.trim()).filter((x) => x && !categories.some((c) => memeTexte(c, x)));
        return inconnues.length ? `Catégorie inconnue : ${inconnues.join(", ")}.` : null;
      }}
      onValider={(v) => {
        const fiche: Fournisseur = {
          id: f?.id ?? nouvelId("f"), nom: v.nom, categorie: v.categorie, ville: v.ville, delaiJours: Number(v.delaiJours), note: f?.note ?? 0,
          categoriesArticles: v.categoriesArticles.split(",").map((x) => categories.find((c) => memeTexte(c, x)) ?? "").filter(Boolean),
          contact: v.contact, email: v.email, telephone: v.telephone,
        };
        maj((d) => ({ ...d, fournisseurs: f ? d.fournisseurs.map((x) => (x.id === fiche.id ? fiche : x)) : [...d.fournisseurs, fiche] }));
        toast(f ? `Fiche de ${v.nom} mise à jour.` : `Fournisseur « ${v.nom} » ajouté.`);
        onFermer();
      }}
    />
  );
}

/* ---------- Projet ---------- */

export function FicheProjet({ projet, onFermer }: { projet: Projet | null; onFermer: () => void }) {
  const app = useApp();
  const { data, maj, toast } = app;
  const p = projet;
  return (
    <FormulaireModale
      titre="Modifier le projet" ouverte={!!projet} onFermer={onFermer} large
      champs={p ? [
        { nom: "nom", libelle: "Nom du projet", defaut: p.nom, large: true },
        { nom: "clientId", libelle: "Client", type: "choix", defaut: p.clientId, options: data.clients.filter((c) => app.dansScope(c.agenceId)).map((c) => ({ valeur: c.id, libelle: c.nom })) },
        { nom: "chef", libelle: "Chef de projet", defaut: p.chef },
        { nom: "debut", libelle: "Début", type: "date", defaut: p.debut },
        { nom: "fin", libelle: "Fin prévue", type: "date", defaut: p.fin },
        { nom: "prixVente", libelle: "Prix de vente (devise du pays)", type: "nombre", defaut: String(p.prixVente) },
        { nom: "budget", libelle: "Budget de coûts (devise du pays)", type: "nombre", defaut: String(p.budget) },
        { nom: "statut", libelle: "Statut", type: "choix", defaut: p.statut, options: opts(["Planifié", "En cours", "En retard", "Terminé"]) },
      ] : []}
      verifier={(v) => (v.fin < v.debut ? "La fin prévue doit être après le début." : null)}
      onValider={(v) => {
        if (!p) return;
        maj((d) => ({
          ...d,
          projets: d.projets.map((x) => (x.id === p.id ? {
            ...x, nom: v.nom, clientId: v.clientId, chef: v.chef, debut: v.debut, fin: v.fin, prixVente: Number(v.prixVente), budget: Number(v.budget),
            statut: v.statut as Projet["statut"], avancement: v.statut === "Terminé" ? 100 : x.avancement,
          } : x)),
        }));
        toast("Projet mis à jour.");
        onFermer();
      }}
    />
  );
}

/* ---------- Article (avec seuils par entrepôt) ---------- */

const UNITES = ["pièce", "kit", "paire", "rouleau", "mètre", "cartouche", "carton", "sac", "litre", "kg", "unité"];

/** Chiffre de contrôle EAN-13. */
function eanValide(ean: string) {
  if (!/^\d{13}$/.test(ean)) return false;
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(ean[i]) * (i % 2 ? 3 : 1);
  return (10 - (s % 10)) % 10 === Number(ean[12]);
}
function eanSuivant(existants: string[]) {
  for (let n = existants.length + 1; ; n++) {
    const base = `20412600${String(n).padStart(4, "0")}`;
    let s = 0;
    for (let i = 0; i < 12; i++) s += Number(base[i]) * (i % 2 ? 3 : 1);
    const ean = base + ((10 - (s % 10)) % 10);
    if (!existants.includes(ean)) return ean;
  }
}

export function FicheArticle({ article, onFermer, onEnregistre }: { article: Article | "nouveau" | null; onFermer: () => void; onEnregistre?: (id: string) => void }) {
  const a = article && article !== "nouveau" ? article : null;
  return (
    <Modale titre={a ? `Modifier ${a.ref}` : "Nouvel article"} ouverte={!!article} onFermer={onFermer} large>
      {article && <FormArticle article={a} onAnnuler={onFermer} onEnregistre={(id) => { onFermer(); onEnregistre?.(id); }} />}
    </Modale>
  );
}

function FormArticle({ article: a, onAnnuler, onEnregistre }: { article: Article | null; onAnnuler: () => void; onEnregistre: (id: string) => void }) {
  const app = useApp();
  const { data, maj, toast } = app;
  const categories = [...new Set(data.articles.map((x) => x.categorie))].sort();
  const entrepots = data.entrepots.filter((e) => app.dansScope(e.agenceId));
  const [v, setV] = useState({
    ref: a?.ref ?? "", nom: a?.nom ?? "", ean: a?.ean ?? "", categorie: a?.categorie ?? categories[0], nouvelleCategorie: "",
    unite: a?.unite ?? "pièce", prixAchat: a ? String(a.prixAchat) : "", prixVente: a ? String(a.prixVente) : "",
    suivi: a?.suivi ?? "Aucun", rotation: a?.rotation ?? "FIFO", conservation: a?.conservation ? String(a.conservation) : "",
  });
  const [seuils, setSeuils] = useState<Record<string, { seuil: string; emplacement: string }>>(() =>
    Object.fromEntries(entrepots.map((e) => {
      const s = a ? data.stocks.find((x) => x.articleId === a.id && x.entrepotId === e.id) : null;
      return [e.id, { seuil: s ? String(s.seuil) : "", emplacement: s?.emplacement ?? "" }];
    })));
  const [soumis, setSoumis] = useState(false);
  const champ = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) });

  const ref = v.ref.trim().toUpperCase();
  const achat = lireNombre(v.prixAchat);
  const vente = lireNombre(v.prixVente);
  const conservation = lireNombre(v.conservation);
  const categorie = v.categorie === "__autre" ? v.nouvelleCategorie.trim() : v.categorie;
  const erreurs: Record<string, string | null> = {
    ref: !ref ? "Saisissez une référence." : !/^[A-Z0-9-]{2,20}$/.test(ref) ? "Lettres, chiffres et tirets, 20 caractères au plus." : data.articles.some((x) => x.id !== a?.id && x.ref === ref) ? "Cette référence existe déjà." : null,
    nom: !v.nom.trim() ? "Saisissez la désignation." : null,
    ean: v.ean && !eanValide(v.ean) ? "Code EAN-13 invalide (13 chiffres, clé de contrôle)." : v.ean && data.articles.some((x) => x.id !== a?.id && x.ean === v.ean) ? "Ce code-barres est déjà utilisé." : null,
    categorie: !categorie ? "Choisissez ou saisissez une catégorie." : null,
    prixAchat: !(achat >= 0) || !v.prixAchat.trim() ? "Saisissez un prix d'achat." : null,
    prixVente: !(vente >= 0) || !v.prixVente.trim() ? "Saisissez un prix de vente." : null,
    conservation: v.rotation === "FEFO" && !(conservation > 0) ? "En FEFO, indiquez la durée de conservation." : null,
  };
  const seuilsInvalides = Object.values(seuils).some((s) => s.seuil.trim() && !(lireNombre(s.seuil) >= 0));
  const valide = Object.values(erreurs).every((e) => !e) && !seuilsInvalides;
  const err = (k: string) => (soumis ? erreurs[k] : null);
  const classe = (k: string) => cn(CLASSE_CHAMP, err(k) ? "border-rose-400" : "border-slate-300");

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        setSoumis(true);
        if (!valide) return;
        const id = a?.id ?? (data.articles.some((x) => x.id === ref.toLowerCase()) ? nouvelId("art") : ref.toLowerCase());
        const ean = v.ean || eanSuivant(data.articles.map((x) => x.ean));
        const fiche: Article = {
          ...(a ?? {}), id, ref, ean, nom: v.nom.trim(), categorie, unite: v.unite, prixAchat: achat, prixVente: vente,
          suivi: v.suivi as Article["suivi"], rotation: v.rotation as Article["rotation"], conservation: conservation > 0 ? conservation : null,
        };
        maj((d) => {
          const existants = new Set(d.stocks.filter((s) => s.articleId === id).map((s) => s.entrepotId));
          const stocks = d.stocks.map((s) => {
            const r = s.articleId === id ? seuils[s.entrepotId] : undefined;
            return r ? { ...s, seuil: lireNombre(r.seuil) || 0, emplacement: r.emplacement.trim() || s.emplacement } : s;
          });
          // Un nouvel article (ou un entrepôt sans ligne) reçoit une ligne de stock vide dans chaque entrepôt.
          const ajouts = d.entrepots.filter((e) => !existants.has(e.id)).map((e) => ({
            articleId: id, entrepotId: e.id, physique: 0, reserve: 0, seuil: lireNombre(seuils[e.id]?.seuil ?? "") || 0,
            emplacement: seuils[e.id]?.emplacement.trim() || "À définir", dernierComptage: TODAY,
          }));
          return { ...d, articles: a ? d.articles.map((x) => (x.id === id ? fiche : x)) : [...d.articles, fiche], stocks: [...stocks, ...ajouts] };
        });
        toast(a ? `Article ${ref} mis à jour.` : `Article ${ref} créé. Code-barres ${ean}.`);
        onEnregistre(id);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ChampLibre libelle="Référence" erreur={err("ref")}><input {...champ("ref")} className={cn(classe("ref"), "font-mono uppercase")} placeholder="Ex. PAN-550" /></ChampLibre>
        <ChampLibre libelle="Code-barres EAN-13" aide="Laissez vide pour en générer un." erreur={err("ean")}><input {...champ("ean")} inputMode="numeric" className={cn(classe("ean"), "font-mono")} /></ChampLibre>
        <ChampLibre libelle="Désignation" className="sm:col-span-2" erreur={err("nom")}><input {...champ("nom")} className={classe("nom")} /></ChampLibre>
        <ChampLibre libelle="Catégorie" erreur={err("categorie")}>
          <select {...champ("categorie")} className={classe("categorie")}>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__autre">Nouvelle catégorie…</option>
          </select>
        </ChampLibre>
        {v.categorie === "__autre" ? (
          <ChampLibre libelle="Nom de la nouvelle catégorie" erreur={err("categorie")}><input {...champ("nouvelleCategorie")} className={classe("categorie")} /></ChampLibre>
        ) : (
          <ChampLibre libelle="Unité"><select {...champ("unite")} className={classe("unite")}>{UNITES.map((u) => <option key={u} value={u}>{u}</option>)}</select></ChampLibre>
        )}
        <ChampLibre libelle="Prix d'achat HT" erreur={err("prixAchat")}><input {...champ("prixAchat")} inputMode="numeric" className={classe("prixAchat")} /></ChampLibre>
        <ChampLibre libelle="Prix de vente HT" erreur={err("prixVente")} aide={achat > 0 && vente > 0 ? `Marge ${Math.round(((vente - achat) / vente) * 100)} %${vente < achat ? " : vente sous le coût !" : ""}` : undefined}>
          <input {...champ("prixVente")} inputMode="numeric" className={classe("prixVente")} />
        </ChampLibre>
        <ChampLibre libelle="Suivi"><select {...champ("suivi")} className={classe("suivi")}><option value="Aucun">Aucun</option><option value="Lot">Par lot</option><option value="Série">Par numéro de série</option></select></ChampLibre>
        <ChampLibre libelle="Ordre de sortie"><select {...champ("rotation")} className={classe("rotation")}><option value="FIFO">FIFO : premier entré, premier sorti</option><option value="FEFO">FEFO : premier périmé, premier sorti</option></select></ChampLibre>
        {(v.rotation === "FEFO" || v.conservation) && (
          <ChampLibre libelle="Durée de conservation (jours)" erreur={err("conservation")}><input {...champ("conservation")} inputMode="numeric" className={classe("conservation")} /></ChampLibre>
        )}
        {v.categorie === "__autre" && (
          <ChampLibre libelle="Unité"><select {...champ("unite")} className={classe("unite")}>{UNITES.map((u) => <option key={u} value={u}>{u}</option>)}</select></ChampLibre>
        )}
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-slate-800">Seuils d&apos;alerte et emplacements par entrepôt</legend>
        <p className="mt-0.5 text-xs text-slate-500">Sous le seuil, une demande d&apos;achat est proposée automatiquement.</p>
        <div className="mt-3 overflow-hidden rounded-2xl ring-1 ring-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-[0.1em] text-slate-500">
              <tr><th className="px-4 py-2 text-left font-semibold">Entrepôt</th><th className="px-2 py-2 text-right font-semibold">Seuil</th><th className="px-4 py-2 text-left font-semibold">Emplacement</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entrepots.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-2">
                    <span className="text-slate-900">{e.nom}</span>
                    {app.consolide && <span className="block text-xs text-slate-500">{app.nomAgence(e.agenceId)}</span>}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <input inputMode="numeric" aria-label={`Seuil : ${e.nom}`} value={seuils[e.id]?.seuil ?? ""} placeholder="0"
                      onChange={(x) => setSeuils({ ...seuils, [e.id]: { ...seuils[e.id], seuil: x.target.value } })}
                      className="h-9 w-20 rounded-lg border border-slate-300 bg-paper px-2.5 text-right tabular-nums focus:border-brand-500 focus:outline-none" />
                  </td>
                  <td className="px-4 py-2">
                    <input aria-label={`Emplacement : ${e.nom}`} value={seuils[e.id]?.emplacement ?? ""} placeholder="Ex. A-01-2"
                      onChange={(x) => setSeuils({ ...seuils, [e.id]: { ...seuils[e.id], emplacement: x.target.value } })}
                      className="h-9 w-32 rounded-lg border border-slate-300 bg-paper px-2.5 font-mono text-xs uppercase focus:border-brand-500 focus:outline-none" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {soumis && seuilsInvalides && <p className="mt-2 text-xs font-medium text-rose-700">Les seuils doivent être des nombres positifs.</p>}
      </fieldset>

      {soumis && !valide && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">Corrigez les champs signalés.</p>}
      <div className="flex justify-end gap-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit">{a ? "Enregistrer" : "Créer l'article"}</Bouton>
      </div>
    </form>
  );
}
