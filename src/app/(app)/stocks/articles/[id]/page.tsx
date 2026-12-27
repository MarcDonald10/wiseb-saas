"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, Pencil, Printer } from "lucide-react";
import { FicheArticle as ModaleArticle } from "@/components/fiches";
import { etatLot, etatStock, lotsOrdonnes } from "@/lib/calculs";
import { TODAY, date, diffDays, fcfa, nombre } from "@/lib/format";
import { useApp } from "@/lib/store";
import { CodeBarres } from "@/components/code-barres";
import { Badge, Bouton, Carte, Definition, EtatVide, Retour, TitreCarte, cn } from "@/components/ui";

export default function FicheArticle() {
  const { id } = useParams<{ id: string }>();
  const app = useApp();
  const { data, dansPerimetre } = app;
  const a = data.articles.find((x) => x.id === id);
  const [edition, setEdition] = useState(false);

  if (!a) {
    return (
      <>
        <Retour href="/stocks">Stocks</Retour>
        <Carte><EtatVide titre="Article introuvable" /></Carte>
      </>
    );
  }

  const entrepots = data.entrepots.filter((e) => dansPerimetre(e.agenceId));
  const ids = entrepots.map((e) => e.id);
  const stocks = data.stocks.filter((s) => s.articleId === a.id && ids.includes(s.entrepotId));
  const physique = stocks.reduce((s, x) => s + x.physique, 0);
  const reserve = stocks.reduce((s, x) => s + x.reserve, 0);
  const lots = lotsOrdonnes(data.lots.filter((l) => l.articleId === a.id && ids.includes(l.entrepotId)), a);
  const mouvements = data.mouvements.filter((m) => m.articleId === a.id && ids.includes(m.entrepotId)).slice(0, 12);
  const nomEntrepot = (eid: string) => data.entrepots.find((e) => e.id === eid)?.nom ?? "—";
  const marge = (a.prixVente - a.prixAchat) / a.prixVente;
  // Numéros de série : échantillon dérivé de la référence (en production : un enregistrement par unité).
  const series = a.suivi === "Série" ? stocks.flatMap((s) => Array.from({ length: Math.min(s.physique, 4) }, (_, i) => ({ numero: `${a.ref}-${s.entrepotId.toUpperCase()}${String(2611000 + i * 37).slice(-6)}`, entrepot: nomEntrepot(s.entrepotId), emplacement: s.emplacement }))) : [];

  return (
    <>
      <div className="print:hidden"><Retour href="/stocks">Stocks</Retour></div>
      <div className="mb-7 flex flex-wrap items-start justify-between gap-6 print:hidden">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">{a.categorie} · <span className="font-mono">{a.ref}</span></p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900 sm:text-4xl">{a.nom}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge ton="neutre">{a.suivi === "Aucun" ? "Suivi en quantité" : `Suivi par ${a.suivi.toLowerCase()}`}</Badge>
            {a.suivi === "Lot" && <Badge ton="bleu">{`Sortie ${a.rotation}`}</Badge>}
            {a.conservation && <Badge ton="ambre">{`Conservation ${Math.round(a.conservation / 30)} mois`}</Badge>}
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl bg-paper p-4 shadow-card ring-1 ring-slate-200/80">
          <div className="w-44"><CodeBarres code={a.ean} /></div>
          <div className="flex flex-col gap-2">
            <Bouton variante="secondaire" taille="sm" icone={Pencil} onClick={() => setEdition(true)}>Modifier</Bouton>
            <Bouton variante="secondaire" taille="sm" icone={Printer} onClick={() => window.print()}>Étiquette</Bouton>
          </div>
        </div>
        <ModaleArticle article={edition ? a : null} onFermer={() => setEdition(false)} />
      </div>

      {/* Étiquette imprimable */}
      <div className="hidden print:block">
        <div className="w-[70mm] border border-black p-3">
          <p className="text-[10pt] font-semibold">{a.nom}</p>
          <p className="font-mono text-[9pt]">{a.ref}</p>
          <CodeBarres code={a.ean} hauteur={48} />
        </div>
      </div>

      <div className="grid gap-6 print:hidden xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Carte>
            <TitreCarte titre="Stock par entrepôt" aide={`${nombre(physique - reserve)} disponibles sur ${nombre(physique)} en stock`} />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                    <th scope="col" className="px-6 py-2.5 font-semibold">Entrepôt</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Emplacement</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Physique</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Réservé</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Seuil</th>
                    <th scope="col" className="px-6 py-2.5 font-semibold">État</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {stocks.map((s) => (
                    <tr key={s.entrepotId}>
                      <th scope="row" className="px-6 py-3 font-normal">
                        <span className="block font-medium text-slate-900">{nomEntrepot(s.entrepotId)}</span>
                        <span className="text-xs text-slate-500">compté le {date(s.dernierComptage)}</span>
                      </th>
                      <td className="px-3 py-3 font-mono text-xs">{s.emplacement}</td>
                      <td className="px-3 py-3 text-right">{nombre(s.physique)}</td>
                      <td className="px-3 py-3 text-right">{nombre(s.reserve)}</td>
                      <td className="px-3 py-3 text-right">{nombre(s.seuil)}</td>
                      <td className="px-6 py-3"><Badge>{etatStock(s.physique, s.reserve, s.seuil)}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Carte>

          {a.suivi === "Lot" && (
            <Carte>
              <TitreCarte titre="Lots en stock" aide={a.rotation === "FEFO" ? "Ordre de sortie FEFO : la péremption la plus proche sort en premier." : "Ordre de sortie FIFO : le lot le plus ancien sort en premier."} />
              {lots.length === 0 ? <p className="px-6 py-6 text-sm text-slate-500">Aucun lot en stock.</p> : (
                <ol className="mt-4 divide-y divide-slate-100 pb-2">
                  {lots.map((l, i) => {
                    const e = etatLot(l);
                    return (
                      <li key={l.id} className={cn("flex flex-wrap items-center gap-3 px-6 py-3", i === 0 && "bg-brand-50/60")}>
                        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i === 0 ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-600")}>{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-mono text-sm font-medium text-slate-900">{l.numero}{i === 0 && <span className="ml-2 font-sans text-xs font-medium text-brand-700">prochain à sortir</span>}</span>
                          <span className="text-xs text-slate-500">{nomEntrepot(l.entrepotId)} · entré le {date(l.entree)}</span>
                        </span>
                        <span className="text-sm tabular-nums text-slate-900">{nombre(l.quantite)} {a.unite}</span>
                        <span className="w-28 text-right text-sm text-slate-600">{l.peremption ? date(l.peremption) : "—"}</span>
                        {e !== "Conforme" ? (
                          <Badge ton={e === "Expiré" ? "rouge" : "ambre"}>{e === "Expiré" ? "Expiré" : `J−${diffDays(TODAY, l.peremption!)}`}</Badge>
                        ) : <span className="w-16" />}
                      </li>
                    );
                  })}
                </ol>
              )}
              {lots.some((l) => etatLot(l) === "Expiré") && (
                <p className="mx-6 mb-5 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Des lots sont expirés : retirez-les du stock vendable.
                </p>
              )}
            </Carte>
          )}

          {a.suivi === "Série" && (
            <Carte>
              <TitreCarte titre="Numéros de série" aide="Chaque unité est tracée de la réception jusqu'au client." />
              <ul className="mt-4 grid gap-2 px-6 pb-6 sm:grid-cols-2">
                {series.map((s) => (
                  <li key={s.numero} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                    <span className="font-mono text-slate-900">{s.numero}</span>
                    <span className="text-xs text-slate-500">{s.entrepot} · {s.emplacement}</span>
                  </li>
                ))}
              </ul>
            </Carte>
          )}

          <Carte>
            <TitreCarte titre="Derniers mouvements" />
            <ul className="mt-3 divide-y divide-slate-100 pb-2">
              {mouvements.map((m) => {
                const q = m.type === "Sortie" ? -m.quantite : m.quantite;
                return (
                  <li key={m.id} className="flex items-center gap-3 px-6 py-2.5 text-sm">
                    <span className="w-24 shrink-0 text-slate-500">{date(m.date)}</span>
                    <Badge ton={m.type === "Entrée" ? "vert" : m.type === "Sortie" ? "bleu" : m.type === "Transfert" ? "ambre" : "neutre"}>{m.type}</Badge>
                    <span className="min-w-0 flex-1 truncate text-slate-600">{nomEntrepot(m.entrepotId)} · <span className="font-mono text-xs">{m.reference}</span>{m.lot && ` · lot ${m.lot}`}</span>
                    <span className={cn("font-semibold tabular-nums", q > 0 ? "text-brand-700" : "text-slate-800")}>{q > 0 ? `+${q}` : q}</span>
                  </li>
                );
              })}
              {mouvements.length === 0 && <li className="px-6 py-4 text-sm text-slate-500">Aucun mouvement récent.</li>}
            </ul>
          </Carte>
        </div>

        <aside className="space-y-6">
          <Carte className="p-6">
            <dl className="grid grid-cols-2 gap-4">
              <Definition libelle="Prix d'achat">{fcfa(a.prixAchat)}</Definition>
              <Definition libelle="Prix de vente">{fcfa(a.prixVente)}</Definition>
              <Definition libelle="Marge">{`${Math.round(marge * 100)} %`}</Definition>
              <Definition libelle="Unité">{a.unite}</Definition>
              <Definition libelle="Valeur en stock">{fcfa(physique * a.prixAchat)}</Definition>
              <Definition libelle="Code EAN-13"><span className="font-mono text-xs">{a.ean}</span></Definition>
            </dl>
          </Carte>
          <Carte className="p-6 text-sm text-slate-600">
            <p className="font-medium text-slate-900">Approvisionnement</p>
            <p className="mt-1">Fournisseurs habituels : {data.fournisseurs.filter((f) => f.categoriesArticles.includes(a.categorie)).map((f) => f.nom).join(", ") || "—"}.</p>
            {app.peut("achats") && <Link href="/achats/commandes/nouvelle" className="mt-3 inline-block font-medium text-brand-700 underline underline-offset-4">Commander cet article</Link>}
          </Carte>
        </aside>
      </div>
    </>
  );
}
