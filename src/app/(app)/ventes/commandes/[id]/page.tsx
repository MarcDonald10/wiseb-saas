"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, Ban, FileText, Receipt, Truck } from "lucide-react";
import { annulerCommandeClient, changerEntrepotCommande, disponibilitesCommande, facturerLivraison } from "@/lib/actions";
import { totalLigne, totaux } from "@/lib/calculs";
import { date, nombre } from "@/lib/format";
import { useApp } from "@/lib/store";
import { Badge, Bouton, CLASSE_CHAMP, Carte, EtatVide, Etapes, Retour, TitreCarte, cn } from "@/components/ui";
import { ModaleLivraison } from "@/components/commande";

export default function PageCommande() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const app = useApp();
  const { data, maj, toast } = app;
  const [livrer, setLivrer] = useState(false);
  const c = data.commandesClients.find((x) => x.id === id);

  if (!c || !app.agencesVisibles.some((a) => a.id === c.agenceId)) {
    return (
      <>
        <Retour href="/ventes">Ventes</Retour>
        <Carte><EtatVide titre="Commande introuvable" texte="Cette commande n'existe pas ou dépend d'une agence hors de votre périmètre." /></Carte>
      </>
    );
  }

  const client = data.clients.find((x) => x.id === c.clientId);
  const devis = c.devisId ? data.devis.find((x) => x.id === c.devisId) : null;
  const livraisons = data.livraisons.filter((l) => l.commandeId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const aFacturer = livraisons.filter((l) => !l.factureId);
  const dispo = disponibilitesCommande(data, c);
  const resteALivrer = c.lignes.some((l) => l.livre < l.quantite);
  const active = c.statut !== "Annulée";
  const t = totaux(c.lignes);
  const manques = dispo.filter((x) => x.manque > 0);

  const etat = (fait: boolean, enCours: boolean) => (fait ? ("fait" as const) : enCours ? ("encours" as const) : ("attente" as const));
  const livreTout = !resteALivrer;
  const factureTout = c.lignes.every((l) => l.facture >= l.quantite);

  function facturerTout() {
    let d = data;
    const numeros: string[] = [];
    let derniere = "";
    for (const bl of aFacturer) {
      const r = facturerLivraison(d, bl.id);
      d = r.donnees;
      numeros.push(r.facture.numero);
      derniere = r.facture.id;
    }
    maj(() => d);
    toast(numeros.length > 1 ? `${numeros.length} factures créées.` : `Facture ${numeros[0]} créée à partir de la livraison.`);
    if (numeros.length === 1) router.push(`/ventes/factures/${derniere}`);
  }

  return (
    <>
      <Retour href="/ventes?onglet=commandes">Ventes</Retour>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">Commande {c.numero}</p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900">
            {client ? <Link href={`/ventes/clients/${client.id}`} className="hover:underline">{client.nom}</Link> : "—"}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <Badge>{c.statut}</Badge>
            <span>du {date(c.date)} · livraison prévue le {date(c.livraisonPrevue)}</span>
            {devis && <span>· devis <Link href={`/ventes/devis/${devis.id}`} className="font-mono underline underline-offset-2">{devis.numero}</Link></span>}
            {c.reference && <span>· réf. client {c.reference}</span>}
          </div>
        </div>
        {active && (
          <div className="flex flex-wrap gap-2">
            {!c.lignes.some((l) => l.livre > 0) && (
              <Bouton variante="danger" icone={Ban} onClick={() => {
                if (!window.confirm(`Annuler la commande ${c.numero} ? Le stock réservé sera libéré.`)) return;
                maj((d) => annulerCommandeClient(d, c.id));
                toast("Commande annulée. Le stock réservé est libéré.", "info");
              }}>Annuler la commande</Bouton>
            )}
            {aFacturer.length > 0 && <Bouton variante="secondaire" icone={Receipt} onClick={facturerTout}>Facturer {aFacturer.length > 1 ? `les ${aFacturer.length} livraisons` : "la livraison"}</Bouton>}
            {resteALivrer && <Bouton icone={Truck} onClick={() => setLivrer(true)} disabled={dispo.every((x) => x.reste === 0 || x.disponible === 0)}>Livrer</Bouton>}
          </div>
        )}
      </div>

      <Carte className="mb-6 overflow-x-auto p-6">
        <Etapes etapes={[
          { libelle: "Devis accepté", detail: devis ? date(devis.date) : undefined, etat: "fait" },
          { libelle: "Commande", detail: active ? "Stock réservé" : "Annulée", etat: active ? "fait" : "refuse" },
          { libelle: "Livraison", detail: livreTout ? "Tout livré" : livraisons.length ? `${livraisons.length} livraison${livraisons.length > 1 ? "s" : ""}` : "À faire", etat: active ? etat(livreTout, true) : "attente" },
          { libelle: "Facture", detail: factureTout ? "Tout facturé" : aFacturer.length ? "À facturer" : "Après livraison", etat: active ? etat(factureTout, livraisons.length > 0) : "attente" },
        ]} />
      </Carte>

      {active && resteALivrer && manques.length > 0 && (
        <p className="mb-6 flex items-start gap-2 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-900 ring-1 ring-inset ring-accent-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Stock insuffisant pour {manques.length} ligne{manques.length > 1 ? "s" : ""}. Livrez ce qui est disponible, ou changez d&apos;entrepôt, demandez un transfert ou lancez une fabrication.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Carte>
            <TitreCarte
              titre="Lignes de la commande"
              action={active && resteALivrer ? (
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <span className="hidden sm:inline">Expédié depuis</span>
                  <select value={c.entrepotId} onChange={(e) => { maj((d) => changerEntrepotCommande(d, c.id, e.target.value)); toast("Entrepôt modifié : la réservation a suivi."); }}
                    className={cn(CLASSE_CHAMP, "h-9 w-auto border-slate-300 py-0")}>
                    {data.entrepots.filter((e) => e.agenceId === c.agenceId).map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
                  </select>
                </label>
              ) : <span className="text-sm text-slate-500">{data.entrepots.find((e) => e.id === c.entrepotId)?.nom}</span>}
            />
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase tracking-[0.1em] text-slate-500">
                    <th className="px-6 py-2 text-left font-semibold">Désignation</th>
                    <th className="px-2 py-2 text-right font-semibold">Commandé</th>
                    <th className="px-2 py-2 text-right font-semibold">Livré</th>
                    <th className="px-2 py-2 text-right font-semibold">Facturé</th>
                    <th className="px-2 py-2 text-right font-semibold">Disponible</th>
                    <th className="px-6 py-2 text-right font-semibold">Total HT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {c.lignes.map((l) => {
                    const d = dispo.find((x) => x.ligneId === l.id)!;
                    const a = l.articleId ? data.articles.find((x) => x.id === l.articleId) : null;
                    return (
                      <tr key={l.id}>
                        <td className="px-6 py-3">
                          <span className="text-slate-900">{l.designation}</span>
                          <span className="block font-mono text-[11px] text-slate-400">{a ? a.ref : "Prestation"}</span>
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums">{nombre(l.quantite)}</td>
                        <td className={cn("px-2 py-3 text-right tabular-nums", l.livre >= l.quantite ? "text-brand-700" : "text-slate-700")}>{nombre(l.livre)}</td>
                        <td className="px-2 py-3 text-right tabular-nums text-slate-700">{nombre(l.facture)}</td>
                        <td className={cn("px-2 py-3 text-right tabular-nums", d.manque > 0 && active ? "font-medium text-rose-700" : "text-slate-500")}>
                          {!a || d.reste === 0 || !active ? "—" : d.manque > 0 ? `${nombre(d.disponible)} · manque ${nombre(d.manque)}` : nombre(d.disponible)}
                        </td>
                        <td className="px-6 py-3 text-right tabular-nums text-slate-900">{nombre(totalLigne(l).ht)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Carte>

          <Carte>
            <TitreCarte titre="Livraisons" aide="Chaque bon de livraison sort le stock ; la facture se fait à partir de lui." />
            {livraisons.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-slate-500">Aucune livraison pour le moment.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {livraisons.map((bl) => {
                  const f = bl.factureId ? data.factures.find((x) => x.id === bl.factureId) : null;
                  return (
                    <li key={bl.id} className="flex flex-wrap items-center gap-3 px-6 py-3.5 text-sm">
                      <Truck className="h-4 w-4 text-slate-400" aria-hidden />
                      <Link href={`/ventes/livraisons/${bl.id}`} className="font-mono font-semibold text-slate-900 underline-offset-2 hover:underline">{bl.numero}</Link>
                      <span className="text-slate-500">{date(bl.date)} · {bl.lignes.reduce((s, l) => s + l.quantite, 0)} unités · reçu par {bl.receptionnaire}</span>
                      <span className="ml-auto">
                        {f ? (
                          <Link href={`/ventes/factures/${f.id}`} className="inline-flex items-center gap-1.5 font-mono text-sm text-brand-700 underline-offset-2 hover:underline"><FileText className="h-3.5 w-3.5" aria-hidden />{f.numero}</Link>
                        ) : active ? (
                          <Bouton variante="secondaire" taille="sm" icone={Receipt} onClick={() => {
                            const r = facturerLivraison(data, bl.id);
                            maj(() => r.donnees);
                            toast(`Facture ${r.facture.numero} créée.`);
                            router.push(`/ventes/factures/${r.facture.id}`);
                          }}>Facturer</Bouton>
                        ) : <Badge>À facturer</Badge>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Carte>
        </div>

        <aside className="space-y-6 xl:sticky xl:top-24 xl:self-start">
          <Carte className="p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">Montant</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600"><dt>Total HT</dt><dd className="tabular-nums">{nombre(t.ht)}</dd></div>
              <div className="flex justify-between text-slate-600"><dt>TVA</dt><dd className="tabular-nums">{nombre(t.tva)}</dd></div>
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
                <dt className="font-semibold text-slate-900">Total TTC</dt>
                <dd className="font-display text-2xl font-semibold tabular-nums text-slate-900">{app.argent(t.ttc, c.agenceId)}</dd>
              </div>
            </dl>
          </Carte>
          <Carte className="p-6 text-sm">
            <h2 className="font-display text-lg font-semibold text-slate-900">Livraison</h2>
            <p className="mt-3 text-slate-700">{c.adresseLivraison}</p>
            {c.note && <p className="mt-2 text-slate-500">Consigne : {c.note}</p>}
            <p className="mt-2 text-slate-500">Commercial : {c.commercial}</p>
          </Carte>
        </aside>
      </div>

      <ModaleLivraison
        commande={livrer ? c : null}
        onFermer={() => setLivrer(false)}
        onLivree={(bl) => {
          setLivrer(false);
          toast(`Bon de livraison ${bl.numero} créé. Le stock est sorti.`);
          router.push(`/ventes/livraisons/${bl.id}`);
        }}
      />
    </>
  );
}
