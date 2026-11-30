"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { coutStandard } from "@/lib/calculs";
import { TODAY, date, nombre, pct } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { Article, FicheProduit } from "@/lib/types";
import { Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, CLASSE_CHAMP, ChampLibre, EnTete, Modale, Retour, cn } from "@/components/ui";

type Ligne = FicheProduit & { article: Article; cout: number; marge: number };

export default function FichesProduits() {
  const app = useApp();
  const { data, maj, toast } = app;
  const router = useRouter();
  const [creation, setCreation] = useState(false);

  const lignes: Ligne[] = data.fichesProduit.map((f) => {
    const article = data.articles.find((a) => a.id === f.articleId)!;
    const cout = coutStandard(data, f.articleId).total;
    return { ...f, article, cout, marge: article.prixVente ? (article.prixVente - cout) / article.prixVente : 0 };
  });

  const colonnes: Colonne<Ligne>[] = [
    { id: "produit", titre: "Produit", valeur: (l) => l.article.nom, cellule: (l) => (<><span className="block font-medium text-slate-900">{l.article.nom}</span><span className="font-mono text-xs text-slate-500">{l.article.ref} · {l.article.categorie}</span></>) },
    { id: "composants", titre: "Composants", cellule: (l) => l.composants.length, valeur: (l) => l.composants.length, droite: true },
    { id: "operations", titre: "Opérations", cellule: (l) => l.operations.length, valeur: (l) => l.operations.length, droite: true },
    { id: "lot", titre: "Lot économique", cellule: (l) => l.lotEconomique, valeur: (l) => l.lotEconomique, droite: true, secondaire: true },
    { id: "cout", titre: "Coût standard", cellule: (l) => nombre(l.cout), valeur: (l) => l.cout, droite: true },
    { id: "prix", titre: "Prix de vente", cellule: (l) => nombre(l.article.prixVente), valeur: (l) => l.article.prixVente, droite: true, secondaire: true },
    { id: "marge", titre: "Marge", cellule: (l) => <span className={cn("font-semibold", l.marge < 0.15 ? "text-rose-700" : "text-brand-700")}>{pct(l.marge)}</span>, valeur: (l) => l.marge, droite: true },
    { id: "maj", titre: "Mise à jour", cellule: (l) => date(l.misAJour), valeur: (l) => l.misAJour, secondaire: true },
  ];

  return (
    <>
      <Retour href="/production">Production</Retour>
      <EnTete
        titre="Fiches produits"
        description="Pour chaque produit fabriqué : ses composants (nomenclature), ses étapes de fabrication (gamme) et son coût de revient standard."
        action={<Bouton icone={Plus} onClick={() => setCreation(true)}>Nouvelle fiche produit</Bouton>}
      />
      <Tableau lignes={lignes} colonnes={colonnes} cle={(l) => l.articleId} onLigne={(l) => router.push(`/production/produits/${l.articleId}`)}
        texte={(l) => `${l.article.nom} ${l.article.ref}`} rechercher="Rechercher un produit…" exportNom="fiches-produits"
        vide={{ titre: "Aucune fiche produit", action: <Bouton icone={Plus} onClick={() => setCreation(true)}>Nouvelle fiche produit</Bouton> }} />

      <Modale titre="Nouvelle fiche produit" ouverte={creation} onFermer={() => setCreation(false)}>
        {creation && <FormNouvelle onAnnuler={() => setCreation(false)} onValider={(article, nouvel) => {
          maj((d) => ({
            ...d,
            articles: nouvel ? [...d.articles, article] : d.articles.map((a) => (a.id === article.id ? { ...a, fabrique: true } : a)),
            stocks: nouvel ? [...d.stocks, ...d.entrepots.map((e) => ({ articleId: article.id, entrepotId: e.id, physique: 0, reserve: 0, seuil: 0, emplacement: "À définir", dernierComptage: TODAY }))] : d.stocks,
            fichesProduit: [...d.fichesProduit, { articleId: article.id, composants: [], operations: [], lotEconomique: 10, delaiJours: 3, misAJour: TODAY }],
          }));
          setCreation(false);
          toast(`Fiche de « ${article.nom} » créée. Ajoutez ses composants et ses opérations.`);
          router.push(`/production/produits/${article.id}`);
        }} />}
      </Modale>
    </>
  );
}

function FormNouvelle({ onValider, onAnnuler }: { onValider: (a: Article, nouvel: boolean) => void; onAnnuler: () => void }) {
  const { data } = useApp();
  const candidats = data.articles.filter((a) => !data.fichesProduit.some((f) => f.articleId === a.id));
  const [mode, setMode] = useState<"nouveau" | "existant">("nouveau");
  const [existant, setExistant] = useState(candidats[0]?.id ?? "");
  const [a, setA] = useState({ ref: "", nom: "", categorie: "", unite: "pièce", prixVente: "", suivi: "Lot" as Article["suivi"] });
  const [soumis, setSoumis] = useState(false);
  const ref = a.ref.trim().toUpperCase();
  const erreurs = {
    ref: !ref ? "Obligatoire." : data.articles.some((x) => x.ref === ref) ? "Cette référence existe déjà." : null,
    nom: !a.nom.trim() ? "Obligatoire." : null,
  };
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      setSoumis(true);
      if (mode === "existant") { const x = data.articles.find((y) => y.id === existant); if (x) onValider(x, false); return; }
      if (erreurs.ref || erreurs.nom) return;
      onValider({ id: ref.toLowerCase(), ref, ean: "", nom: a.nom.trim(), categorie: a.categorie.trim() || "Produits fabriqués", unite: a.unite.trim() || "pièce", prixAchat: 0, prixVente: Number(a.prixVente.replace(/\D/g, "")) || 0, suivi: a.suivi, rotation: "FIFO", conservation: null, fabrique: true }, true);
    }} className="space-y-4">
      <div role="radiogroup" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        {([["nouveau", "Nouveau produit"], ["existant", "Article existant"]] as const).map(([m, l]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cn("rounded-lg py-1.5 text-sm font-medium", mode === m ? "bg-paper shadow-xs" : "text-slate-600")}>{l}</button>
        ))}
      </div>
      {mode === "existant" ? (
        <ChampLibre libelle="Article à fabriquer désormais" aide="Utile pour un article acheté que vous allez assembler vous-même.">
          <select value={existant} onChange={(e) => setExistant(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            {candidats.map((x) => <option key={x.id} value={x.id}>{x.ref} · {x.nom}</option>)}
          </select>
        </ChampLibre>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <ChampLibre libelle="Référence" erreur={soumis ? erreurs.ref : null}><input value={a.ref} onChange={(e) => setA({ ...a, ref: e.target.value })} placeholder="Ex. KIT-2K" className={cn(CLASSE_CHAMP, "border-slate-300 font-mono")} /></ChampLibre>
            <ChampLibre libelle="Catégorie"><input value={a.categorie} onChange={(e) => setA({ ...a, categorie: e.target.value })} placeholder="Ex. Kits solaires" className={cn(CLASSE_CHAMP, "border-slate-300")} /></ChampLibre>
          </div>
          <ChampLibre libelle="Désignation" erreur={soumis ? erreurs.nom : null}><input value={a.nom} onChange={(e) => setA({ ...a, nom: e.target.value })} placeholder="Ex. Kit solaire autonome 2 kWc" className={cn(CLASSE_CHAMP, "border-slate-300")} /></ChampLibre>
          <div className="grid grid-cols-3 gap-3">
            <ChampLibre libelle="Unité"><input value={a.unite} onChange={(e) => setA({ ...a, unite: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} /></ChampLibre>
            <ChampLibre libelle="Prix de vente HT"><input inputMode="numeric" value={a.prixVente} onChange={(e) => setA({ ...a, prixVente: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} /></ChampLibre>
            <ChampLibre libelle="Suivi">
              <select value={a.suivi} onChange={(e) => setA({ ...a, suivi: e.target.value as Article["suivi"] })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
                <option value="Lot">Par lot</option><option value="Série">Par série</option><option value="Aucun">Quantité</option>
              </select>
            </ChampLibre>
          </div>
          <p className="text-xs text-slate-500">Le suivi par lot ou par série permet de retrouver les composants de chaque produit fini. <Badge ton="vert">Recommandé</Badge></p>
        </>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit">Créer la fiche</Bouton>
      </div>
    </form>
  );
}
