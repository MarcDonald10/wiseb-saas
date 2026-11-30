"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, CircleSlash, Lock, MonitorSmartphone, PlayCircle, Printer, ShoppingCart } from "lucide-react";
import { annulerOF, cloturerOF, disponibilitesOF, lancerOF } from "@/lib/actions";
import { avancementOF, coutReelOF, coutStandard, enRetardOF } from "@/lib/calculs";
import { TODAY, date, decimal, heure, maintenant, nombre, pct } from "@/lib/format";
import { nouvelId, numeroSuivant } from "@/lib/mock";
import { useApp } from "@/lib/store";
import { TON_OF } from "@/components/production";
import { Badge, Bouton, Carte, Definition, Etapes, EtatVide, Progression, Retour, TitreCarte, cn } from "@/components/ui";

const ETAPES = ["Planifié", "Lancé", "En cours", "Terminé", "Clôturé"] as const;

export default function PageOrdre() {
  const { id } = useParams<{ id: string }>();
  const app = useApp();
  const { data, maj, toast, user } = app;
  const of = data.ordresFabrication.find((o) => o.id === id);

  if (!of || !app.dansScope(of.agenceId)) {
    return (
      <>
        <Retour href="/production">Production</Retour>
        <Carte><EtatVide titre="Ordre introuvable" texte="Cet ordre de fabrication n'existe pas ou dépend d'une agence hors de votre périmètre." /></Carte>
      </>
    );
  }

  const article = (aid: string) => data.articles.find((a) => a.id === aid)!;
  const produit = article(of.articleId);
  const dispos = disponibilitesOF(data, of);
  const manquants = dispos.filter((c) => c.manque > 0);
  const peut = app.droit("production.lancer");
  const retard = enRetardOF(of);
  const std = coutStandard(data, of.articleId);
  const reel = coutReelOF(data, of);
  const devis = of.devisId ? data.devis.find((d) => d.id === of.devisId) : null;
  const rebuts = of.operations.reduce((s, o) => s + o.qteRebut, 0);
  const arrets = of.journal.filter((j) => j.type === "Arrêt");
  const fmt = (n: number) => app.argent(n, of.agenceId);
  const indexStatut = of.statut === "Annulé" ? -1 : ETAPES.indexOf(of.statut as (typeof ETAPES)[number]);

  function demanderAchats() {
    maj((d) => {
      let liste = d.demandesAchat;
      for (const m of manquants.filter((x) => !d.fichesProduit.some((f) => f.articleId === x.articleId))) {
        liste = [{ id: nouvelId("da"), numero: numeroSuivant("DA", of!.agenceId, liste), agenceId: of!.agenceId, articleId: m.articleId, quantite: m.manque, origine: "Besoin de production" as const, statut: "À valider" as const, date: TODAY, demandeur: user!.nom }, ...liste];
      }
      return { ...d, demandesAchat: liste };
    });
    toast("Demandes d'achat créées pour les composants manquants. Elles attendent validation dans Achats.");
  }

  return (
    <>
      <div className="print:hidden"><Retour href="/production">Production</Retour></div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">Ordre de fabrication {of.numero}</p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900 sm:text-4xl">{of.quantite} × {produit.nom}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <Badge ton={retard ? "rouge" : TON_OF[of.statut]}>{retard ? "En retard" : of.statut}</Badge>
            {of.priorite === "Urgente" && <Badge ton="rouge">Urgent</Badge>}
            <span>{app.nomAgence(of.agenceId)} · {data.entrepots.find((e) => e.id === of.entrepotId)?.nom} · du {date(of.debut)} au {date(of.fin)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Bouton variante="secondaire" icone={Printer} onClick={() => window.print()}>Dossier de fabrication</Bouton>
          {(of.statut === "Lancé" || of.statut === "En cours") && app.peut("atelier") && (
            <Link href="/atelier" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-300 bg-paper px-5 text-sm font-medium text-slate-800 hover:bg-slate-50"><MonitorSmartphone className="h-4 w-4" aria-hidden />Écran atelier</Link>
          )}
          {peut && of.statut === "Planifié" && (
            <>
              <Bouton variante="danger" icone={CircleSlash} onClick={() => { if (window.confirm("Annuler cet ordre de fabrication ?")) { maj((d) => annulerOF(d, of.id, user!.nom, maintenant())); toast("Ordre annulé."); } }}>Annuler</Bouton>
              <Bouton icone={PlayCircle} disabled={manquants.length > 0} title={manquants.length ? "Des composants manquent" : undefined}
                onClick={() => { maj((d) => lancerOF(d, of.id, user!.nom, maintenant())); toast("Ordre lancé : composants réservés, l'atelier peut commencer."); }}>Lancer</Bouton>
            </>
          )}
          {peut && of.statut === "Lancé" && (
            <Bouton variante="danger" icone={CircleSlash} onClick={() => { if (window.confirm("Annuler cet ordre ? Les composants réservés seront libérés.")) { maj((d) => annulerOF(d, of.id, user!.nom, maintenant())); toast("Ordre annulé, réservations libérées."); } }}>Annuler</Bouton>
          )}
          {peut && of.statut === "Terminé" && (
            <Bouton icone={Lock} onClick={() => { maj((d) => cloturerOF(d, of.id, user!.nom, maintenant())); toast("Ordre clôturé : coûts arrêtés."); }}>Clôturer</Bouton>
          )}
        </div>
      </div>

      {of.statut !== "Annulé" && (
        <Carte className="mb-6 overflow-x-auto p-6">
          <Etapes etapes={ETAPES.map((e, i) => ({
            libelle: e,
            detail: e === "Planifié" ? of.creePar : e === "Lancé" ? (of.lanceLe ? date(of.lanceLe) : "—") : e === "Terminé" ? (of.termineLe ? date(of.termineLe) : "—") : e === "Clôturé" ? (of.clotureLe ? date(of.clotureLe) : "—") : `${Math.round(avancementOF(of) * 100)} %`,
            etat: i < indexStatut ? ("fait" as const) : i === indexStatut ? (e === "Clôturé" ? ("fait" as const) : ("encours" as const)) : ("attente" as const),
          }))} />
        </Carte>
      )}

      {of.statut === "Planifié" && manquants.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-rose-50 px-5 py-4 text-sm text-rose-800 ring-1 ring-inset ring-rose-100">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1"><strong>{manquants.length} composant{manquants.length > 1 ? "s manquent" : " manque"}</strong> pour lancer cet ordre : {manquants.map((m) => `${m.manque} ${article(m.articleId).ref}`).join(", ")}.</p>
          {app.peut("achats") && <Bouton variante="secondaire" taille="sm" icone={ShoppingCart} onClick={demanderAchats}>Demander les achats</Bouton>}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Carte>
            <TitreCarte titre="Composants" aide={of.statut === "Planifié" ? "Disponibles dans l'entrepôt, hors réservations d'autres ordres" : "Prévu, consommé et lots utilisés"} />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                    <th scope="col" className="px-6 py-2.5 text-left font-semibold">Composant</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Prévu</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">{of.statut === "Planifié" ? "Disponible" : "Consommé"}</th>
                    <th scope="col" className="px-6 py-2.5 text-left font-semibold">{of.statut === "Planifié" ? "État" : "Lots"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {dispos.map((c) => {
                    const a = article(c.articleId);
                    const fabrique = data.fichesProduit.some((f) => f.articleId === c.articleId);
                    return (
                      <tr key={c.articleId}>
                        <th scope="row" className="px-6 py-3 text-left font-normal">
                          <span className="block text-slate-900">{a.nom} {fabrique && <Badge ton="bleu">Sous-ensemble</Badge>}</span>
                          <span className="font-mono text-xs text-slate-500">{a.ref}</span>
                        </th>
                        <td className="px-3 py-3 text-right">{decimal(c.prevue, 2)} <span className="text-xs text-slate-500">{a.unite}</span></td>
                        <td className="px-3 py-3 text-right">{of.statut === "Planifié" ? nombre(c.disponible) : decimal(c.consommee, 2)}</td>
                        <td className="px-6 py-3">
                          {of.statut === "Planifié"
                            ? (c.manque > 0 ? <Badge ton="rouge">{`Manque ${c.manque}`}</Badge> : <Badge ton="vert">Disponible</Badge>)
                            : c.lots.length ? <span className="font-mono text-xs text-slate-600">{c.lots.map((l) => l.numero).join(", ")}</span> : <span className="text-xs text-slate-400">{c.consommee ? "sans lot" : "pas encore sorti"}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Carte>

          <Carte>
            <TitreCarte titre="Opérations" aide={`${of.quantite} à produire · ${rebuts} rebut${rebuts > 1 ? "s" : ""} · ${arrets.length} arrêt${arrets.length > 1 ? "s" : ""}`} />
            <ol className="mt-4 divide-y divide-slate-100">
              {of.operations.map((o, i) => {
                const poste = data.postes.find((p) => p.id === o.posteId);
                const fiche = data.fichesProduit.find((f) => f.articleId === of.articleId)?.operations.find((x) => x.id === o.operationId);
                return (
                  <li key={o.operationId} className="grid gap-3 px-6 py-4 md:grid-cols-[2rem_1fr_12rem]">
                    <span className={cn("flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold", o.statut === "Terminée" ? "bg-brand-600 text-white" : o.statut === "En cours" ? "bg-accent-400 text-ink" : "bg-slate-200 text-slate-600")}>
                      {o.statut === "Terminée" ? "✓" : i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{o.nom}</p>
                      <p className="text-xs text-slate-500">{poste?.nom} · {poste?.type === "Machine" ? "machine" : "manuel"}{o.operateur && ` · ${o.operateur}`}</p>
                      {fiche?.consignes && <p className="mt-1 text-xs text-slate-600">Consigne : {fiche.consignes}</p>}
                    </div>
                    <div className="text-sm tabular-nums">
                      <p className="text-slate-700"><strong className="font-semibold text-slate-900">{o.qteBonne}</strong> bonnes{o.qteRebut > 0 && <span className="text-rose-700"> · {o.qteRebut} rebut{o.qteRebut > 1 ? "s" : ""}</span>}</p>
                      <p className="text-xs text-slate-500">{o.tempsReel ? `${o.tempsReel} min réelles` : "—"} / {o.prevu} min prévues</p>
                      <div className="mt-1.5"><Progression valeur={o.statut === "Terminée" ? 1 : o.qteBonne / Math.max(1, of.quantite)} alerte={o.tempsReel > o.prevu * 1.15} /></div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Carte>

          <Carte>
            <TitreCarte titre="Journal" aide="Tout ce qui s'est passé sur cet ordre" />
            <ol className="relative mt-3 px-6 pb-5">
              <span aria-hidden className="absolute bottom-6 left-[2.2rem] top-3 w-px bg-slate-200" />
              {[...of.journal].reverse().map((j, i) => (
                <li key={i} className="relative flex gap-3 py-2">
                  <span className={cn("z-10 mt-1 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-paper", j.type === "Arrêt" ? "bg-rose-500" : j.type === "Déclaration" && j.qteRebut ? "bg-accent-400" : j.type === "Fin" || j.type === "Clôture" ? "bg-brand-600" : "bg-slate-400")} />
                  <div className="min-w-0 text-sm">
                    <p className="text-slate-800"><strong className="font-medium">{j.type}</strong> · {j.texte}{j.motif && <span className="text-slate-500"> · {j.motif}</span>}</p>
                    <p className="text-xs text-slate-500">{date(j.date.slice(0, 10))} à {heure(j.date)} · {j.par}{j.posteId && ` · ${data.postes.find((p) => p.id === j.posteId)?.nom}`}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Carte>
        </div>

        <aside className="space-y-6">
          <Carte className="p-6">
            <dl className="grid grid-cols-2 gap-4">
              <Definition libelle="Origine">{of.origine}</Definition>
              <Definition libelle="Commande">{devis ? <Link href={`/ventes/devis/${devis.id}`} className="font-mono text-xs underline">{devis.numero}</Link> : "—"}</Definition>
              <Definition libelle="Lot produit">{of.lot ? <span className="font-mono text-xs">{of.lot}</span> : "—"}</Definition>
              <Definition libelle="Produits bons">{of.qteProduite || "—"}</Definition>
            </dl>
          </Carte>
          <Carte className="p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">Coût de revient</h2>
            <p className="mt-0.5 text-sm text-slate-500">Prévu pour {of.quantite}, réel selon les consommations et temps déclarés</p>
            <table className="mt-4 w-full text-sm tabular-nums">
              <thead>
                <tr className="text-[11px] uppercase tracking-[0.1em] text-slate-500"><th className="pb-1 text-left font-semibold" /><th className="pb-1 text-right font-semibold">Prévu</th><th className="pb-1 text-right font-semibold">Réel</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {([["Matière", std.matiere, reel.matiere], ["Main-d'œuvre", std.mainOeuvre, reel.mainOeuvre], ["Machine", std.machine, reel.machine], ["Frais généraux", std.frais, reel.frais]] as const).map(([l, p, r]) => (
                  <tr key={l}><th scope="row" className="py-1.5 text-left font-normal text-slate-600">{l}</th><td className="py-1.5 text-right">{nombre(p * of.quantite)}</td><td className="py-1.5 text-right">{r ? nombre(r) : "—"}</td></tr>
                ))}
                <tr className="font-semibold text-slate-900"><th scope="row" className="py-2 text-left">Total</th><td className="py-2 text-right">{nombre(std.total * of.quantite)}</td><td className="py-2 text-right">{reel.total ? nombre(reel.total) : "—"}</td></tr>
              </tbody>
            </table>
            {reel.unitaire !== null && (
              <div className={cn("mt-4 rounded-2xl p-4", reel.unitaire > std.total * 1.03 ? "bg-rose-50 text-rose-900" : "bg-brand-50 text-brand-900")}>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70">Coût réel par unité bonne</p>
                <p className="mt-1 font-display text-2xl font-semibold">{fmt(reel.unitaire)}</p>
                <p className="text-xs opacity-80">
                  {reel.unitaire > std.total ? "+" : ""}{pct((reel.unitaire - std.total) / std.total)} par rapport au standard · marge {pct((produit.prixVente - reel.unitaire) / produit.prixVente)}
                </p>
              </div>
            )}
          </Carte>
          {of.statut === "Terminé" && (
            <p className="flex items-start gap-2 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-900 print:hidden">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {of.qteProduite} {produit.unite}(s) sont entrés en stock. Clôturez l&apos;ordre pour arrêter ses coûts.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
