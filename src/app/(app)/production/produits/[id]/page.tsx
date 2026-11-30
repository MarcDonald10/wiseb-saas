"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Save, Trash2, Wrench } from "lucide-react";
import { besoinsComposants, coutStandard } from "@/lib/calculs";
import { TODAY, date, decimal, nombre, pct } from "@/lib/format";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { FicheProduit } from "@/lib/types";
import { Badge, Bouton, Carte, EtatVide, Retour, TitreCarte, cn } from "@/components/ui";

const PETIT = "h-10 w-full rounded-lg border border-slate-300 bg-paper px-2.5 text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";

export default function EditeurFiche() {
  const { id } = useParams<{ id: string }>();
  const app = useApp();
  const { data } = app;
  const fiche = data.fichesProduit.find((f) => f.articleId === id);
  if (!fiche) {
    return (
      <>
        <Retour href="/production/produits">Fiches produits</Retour>
        <Carte><EtatVide titre="Fiche introuvable" texte="Ce produit n'a pas de fiche de fabrication." /></Carte>
      </>
    );
  }
  return <Editeur key={JSON.stringify(fiche)} initiale={fiche} />;
}

function Editeur({ initiale }: { initiale: FicheProduit }) {
  const app = useApp();
  const { data, maj, toast } = app;
  const [f, setF] = useState(initiale);
  const article = data.articles.find((a) => a.id === f.articleId)!;
  const modifie = JSON.stringify(f) !== JSON.stringify(initiale);

  // Coûts calculés sur le brouillon, sans attendre l'enregistrement.
  const brouillon = useMemo(() => ({ ...data, fichesProduit: data.fichesProduit.map((x) => (x.articleId === f.articleId ? f : x)) }), [data, f]);
  const cout = coutStandard(brouillon, f.articleId);
  const coutComposant = (aid: string) => coutStandard(brouillon, aid).total;

  // Un composant ne peut pas contenir le produit lui-même (pas de boucle dans la nomenclature).
  const contient = (aid: string, cible: string, prof = 0): boolean => {
    if (aid === cible) return true;
    if (prof > 8) return false;
    const sous = brouillon.fichesProduit.find((x) => x.articleId === aid);
    return !!sous?.composants.some((c) => contient(c.articleId, cible, prof + 1));
  };
  const candidats = data.articles.filter((a) => !contient(a.id, f.articleId) && !f.composants.some((c) => c.articleId === a.id));
  const postes = data.postes.filter((p) => p.actif);

  const majComposant = (i: number, patch: Partial<FicheProduit["composants"][number]>) => setF({ ...f, composants: f.composants.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const majOperation = (i: number, patch: Partial<FicheProduit["operations"][number]>) => setF({ ...f, operations: f.operations.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
  const deplacer = (i: number, sens: -1 | 1) => {
    const ops = [...f.operations];
    [ops[i], ops[i + sens]] = [ops[i + sens], ops[i]];
    setF({ ...f, operations: ops });
  };
  const tempsTotal = f.operations.reduce((s, o) => s + o.reglage + o.unitaire * f.lotEconomique, 0);

  function enregistrer() {
    if (f.operations.some((o) => !o.nom.trim())) { toast("Chaque opération doit avoir un nom.", "info"); return; }
    if (f.composants.some((c) => !(c.quantite > 0))) { toast("Chaque composant doit avoir une quantité.", "info"); return; }
    const finale = { ...f, misAJour: TODAY };
    maj((d) => {
      const fiches = d.fichesProduit.map((x) => (x.articleId === f.articleId ? finale : x));
      const standard = coutStandard({ ...d, fichesProduit: fiches }, f.articleId).total;
      return { ...d, fichesProduit: fiches, articles: d.articles.map((a) => (a.id === f.articleId ? { ...a, prixAchat: standard } : a)) };
    });
    toast("Fiche enregistrée. Le coût standard et la valeur du stock sont mis à jour.");
  }

  return (
    <>
      <Retour href="/production/produits">Fiches produits</Retour>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">Fiche produit · <span className="font-mono">{article.ref}</span></p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900 sm:text-4xl">{article.nom}</h1>
          <p className="mt-1 text-sm text-slate-500">Mise à jour le {date(initiale.misAJour)}{modifie && <span className="font-medium text-accent-700"> · modifications non enregistrées</span>}</p>
        </div>
        <Bouton icone={Save} onClick={enregistrer} disabled={!modifie}>Enregistrer</Bouton>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_21rem]">
        <div className="space-y-6">
          <Carte>
            <TitreCarte titre="Composants" aide="Quantités pour une unité de produit fini. Le taux de perte couvre les chutes et casses." />
            <div className="mt-4 hidden grid-cols-[minmax(0,1fr)_6rem_6rem_8rem_2.5rem] gap-2 border-b border-slate-200 px-6 pb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 md:grid">
              <span>Composant</span><span className="text-right">Quantité</span><span className="text-right">Perte %</span><span className="text-right">Coût</span><span />
            </div>
            <ul className="divide-y divide-slate-100">
              {f.composants.map((c, i) => {
                const a = data.articles.find((x) => x.id === c.articleId)!;
                const sous = data.fichesProduit.find((x) => x.articleId === c.articleId);
                return (
                  <li key={c.articleId} className="px-6 py-3">
                    <div className="grid grid-cols-2 items-center gap-2 md:grid-cols-[minmax(0,1fr)_6rem_6rem_8rem_2.5rem]">
                      <div className="col-span-2 min-w-0 md:col-span-1">
                        <p className="truncate text-sm font-medium text-slate-900">{a.nom}</p>
                        <p className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">{a.ref} · {a.unite}{sous && <Badge ton="bleu">Sous-ensemble fabriqué</Badge>}</p>
                      </div>
                      <label><span className="text-[10px] uppercase text-slate-500 md:sr-only">Quantité</span>
                        <input inputMode="decimal" value={String(c.quantite).replace(".", ",")} onChange={(e) => majComposant(i, { quantite: Number(e.target.value.replace(",", ".")) || 0 })} className={cn(PETIT, "text-right")} />
                      </label>
                      <label><span className="text-[10px] uppercase text-slate-500 md:sr-only">Perte %</span>
                        <input inputMode="decimal" value={c.perte ? String(Math.round(c.perte * 1000) / 10).replace(".", ",") : ""} placeholder="0" onChange={(e) => majComposant(i, { perte: Math.min(50, Number(e.target.value.replace(",", ".")) || 0) / 100 })} className={cn(PETIT, "text-right")} />
                      </label>
                      <p className="text-right text-sm tabular-nums text-slate-900">{nombre(c.quantite * (1 + c.perte) * coutComposant(c.articleId))}</p>
                      <div className="flex justify-end"><Bouton variante="discret" taille="sm" icone={Trash2} aria-label={`Retirer ${a.nom}`} onClick={() => setF({ ...f, composants: f.composants.filter((_, j) => j !== i) })} /></div>
                    </div>
                    {sous && (
                      <ul className="mt-2 space-y-0.5 border-l-2 border-brand-100 pl-4 text-xs text-slate-500">
                        {besoinsComposants(sous, c.quantite, data.articles).map((x) => (
                          <li key={x.articleId}>{decimal(x.quantite, 2)} × {data.articles.find((y) => y.id === x.articleId)?.nom}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            {f.composants.length === 0 && <p className="px-6 py-6 text-center text-sm text-slate-500">Ajoutez les composants du produit.</p>}
            <div className="border-t border-slate-200/80 px-6 py-4">
              <label className="block sm:max-w-md">
                <span className="sr-only">Ajouter un composant</span>
                <select value="" onChange={(e) => e.target.value && setF({ ...f, composants: [...f.composants, { articleId: e.target.value, quantite: 1, perte: 0 }] })} className="h-10 w-full rounded-full border border-slate-300 bg-paper px-4 text-sm">
                  <option value="">+ Ajouter un composant…</option>
                  {[...new Set(candidats.map((a) => a.categorie))].map((cat) => (
                    <optgroup key={cat} label={cat}>
                      {candidats.filter((a) => a.categorie === cat).map((a) => <option key={a.id} value={a.id}>{a.ref} · {a.nom}{data.fichesProduit.some((x) => x.articleId === a.id) ? " (fabriqué)" : ""}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
            </div>
          </Carte>

          <Carte>
            <TitreCarte titre="Étapes de fabrication" aide="Dans l'ordre d'exécution. Réglage : une fois par lancement. Temps unitaire : par pièce." />
            <ol className="mt-4 divide-y divide-slate-100">
              {f.operations.map((o, i) => {
                const poste = data.postes.find((p) => p.id === o.posteId);
                return (
                  <li key={o.id} className="grid gap-2 px-6 py-4 md:grid-cols-[2rem_minmax(0,1fr)_minmax(0,12rem)_5.5rem_5.5rem_auto] md:items-start">
                    <span className="mt-2 flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-xs font-semibold text-accent-300">{i + 1}</span>
                    <div className="min-w-0 space-y-1.5">
                      <input aria-label="Nom de l'opération" value={o.nom} onChange={(e) => majOperation(i, { nom: e.target.value })} placeholder="Nom de l'opération" className={PETIT.replace("tabular-nums", "")} />
                      <input aria-label="Consignes" value={o.consignes} onChange={(e) => majOperation(i, { consignes: e.target.value })} placeholder="Consignes pour l'opérateur (facultatif)" className={cn(PETIT.replace("tabular-nums", ""), "h-9 text-xs")} />
                    </div>
                    <label><span className="text-[10px] uppercase text-slate-500">Poste</span>
                      <select value={o.posteId} onChange={(e) => majOperation(i, { posteId: e.target.value })} className={PETIT}>
                        {postes.map((p) => <option key={p.id} value={p.id}>{p.nom} · {app.nomAgence(p.agenceId)}</option>)}
                      </select>
                      <span className="text-[11px] text-slate-500">{poste ? `${nombre(poste.coutHoraire)}/h · ${poste.type.toLowerCase()}` : ""}</span>
                    </label>
                    <label><span className="text-[10px] uppercase text-slate-500">Réglage (min)</span>
                      <input inputMode="numeric" value={o.reglage} onChange={(e) => majOperation(i, { reglage: Number(e.target.value.replace(/\D/g, "")) })} className={cn(PETIT, "text-right")} />
                    </label>
                    <label><span className="text-[10px] uppercase text-slate-500">Par pièce (min)</span>
                      <input inputMode="numeric" value={o.unitaire} onChange={(e) => majOperation(i, { unitaire: Number(e.target.value.replace(/\D/g, "")) })} className={cn(PETIT, "text-right")} />
                    </label>
                    <div className="flex items-end gap-0.5 md:pt-4">
                      <Bouton variante="discret" taille="sm" icone={ArrowUp} aria-label="Monter" disabled={i === 0} onClick={() => deplacer(i, -1)} />
                      <Bouton variante="discret" taille="sm" icone={ArrowDown} aria-label="Descendre" disabled={i === f.operations.length - 1} onClick={() => deplacer(i, 1)} />
                      <Bouton variante="discret" taille="sm" icone={Trash2} aria-label="Supprimer l'opération" onClick={() => setF({ ...f, operations: f.operations.filter((_, j) => j !== i) })} />
                    </div>
                  </li>
                );
              })}
            </ol>
            {f.operations.length === 0 && <p className="px-6 py-6 text-center text-sm text-slate-500">Décrivez les étapes de fabrication.</p>}
            <div className="border-t border-slate-200/80 px-6 py-4">
              <Bouton variante="secondaire" taille="sm" icone={Plus} disabled={!postes.length} onClick={() => setF({ ...f, operations: [...f.operations, { id: nouvelId("o"), nom: "", posteId: postes[0]?.id ?? "", reglage: 10, unitaire: 15, consignes: "" }] })}>Ajouter une étape</Bouton>
            </div>
          </Carte>
        </div>

        <aside className="space-y-6 xl:sticky xl:top-24 xl:self-start">
          <Carte className="p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">Coût standard</h2>
            <p className="mt-0.5 text-sm text-slate-500">Par unité, pour un lot de {f.lotEconomique}</p>
            <dl className="mt-4 space-y-2 text-sm">
              {([["Matière", cout.matiere], ["Main-d'œuvre", cout.mainOeuvre], ["Machine", cout.machine], [`Frais généraux (${data.parametresProduction.cout.fraisGeneraux} %)`, cout.frais]] as const).map(([l, v]) => (
                <div key={l}>
                  <div className="flex justify-between text-slate-600"><dt>{l}</dt><dd className="tabular-nums">{nombre(v)}</dd></div>
                  <div className="mt-1 h-1 rounded-full bg-slate-100"><div className="h-1 rounded-full bg-brand-500" style={{ width: `${cout.total ? (v / cout.total) * 100 : 0}%` }} /></div>
                </div>
              ))}
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
                <dt className="font-semibold text-slate-900">Total</dt>
                <dd className="font-display text-3xl font-semibold tabular-nums text-slate-900">{nombre(cout.total)}</dd>
              </div>
            </dl>
            <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-inset ring-slate-200/70">
              <p className="flex justify-between"><span className="text-slate-600">Prix de vente</span><span className="font-medium tabular-nums">{nombre(article.prixVente)}</span></p>
              <p className="mt-1 flex justify-between"><span className="text-slate-600">Marge standard</span>
                <span className={cn("font-semibold tabular-nums", article.prixVente && (article.prixVente - cout.total) / article.prixVente < 0.15 ? "text-rose-700" : "text-brand-700")}>{article.prixVente ? pct((article.prixVente - cout.total) / article.prixVente) : "—"}</span>
              </p>
            </div>
          </Carte>
          <Carte className="p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">Lancement</h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="text-sm text-slate-700">Lot économique
                <input inputMode="numeric" value={f.lotEconomique} onChange={(e) => setF({ ...f, lotEconomique: Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1) })} className={cn(PETIT, "mt-1 text-right")} />
              </label>
              <label className="text-sm text-slate-700">Délai (jours)
                <input inputMode="numeric" value={f.delaiJours} onChange={(e) => setF({ ...f, delaiJours: Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1) })} className={cn(PETIT, "mt-1 text-right")} />
              </label>
            </div>
            <p className="mt-3 flex items-center gap-2 text-xs text-slate-500"><Wrench className="h-3.5 w-3.5" aria-hidden />{Math.round(tempsTotal / 60 * 10) / 10} h de travail pour un lot de {f.lotEconomique}.</p>
          </Carte>
        </aside>
      </div>
    </>
  );
}
