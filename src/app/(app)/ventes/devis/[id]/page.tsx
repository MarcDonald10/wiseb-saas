"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Check, Copy, Eye, Factory, PencilLine, Plus, Printer, Save, Send, Trash2, X } from "lucide-react";
import { totalLigne, totaux, tvaDe } from "@/lib/calculs";
import { TODAY, addDays, date, diffDays, nombre, taux } from "@/lib/format";
import { nouvelId, numeroSuivant } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { Devis, Ligne } from "@/lib/types";
import { ModaleCommande } from "@/components/commande";
import { Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, EtatVide, Retour, TitreCarte, cn } from "@/components/ui";
import { DocumentVente } from "@/components/vente";

export default function PageDevis() {
  return (
    <Suspense fallback={null}>
      <EditeurDevis />
    </Suspense>
  );
}

const PETIT = "h-10 w-full rounded-lg border border-slate-300 bg-paper px-2.5 text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";

function EditeurDevis() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const app = useApp();
  const { data, maj, toast, user } = app;
  const existant = data.devis.find((d) => d.id === id);
  const clients = app.filtrer(data.clients);

  const [brouillon, setBrouillon] = useState<Devis>(() => existant ?? {
    id: "", numero: "", agenceId: "", clientId: params.get("client") ?? "", date: TODAY, validite: addDays(TODAY, 30),
    commercial: user!.nom, lignes: [], montant: 0, notes: "Délai de livraison : 10 jours ouvrés après acceptation.\nInstallation et mise en service incluses.", statut: "Brouillon",
  });
  const [apercu, setApercu] = useState(false);
  const [commande, setCommande] = useState(false);
  const [soumis, setSoumis] = useState(false);

  const client = data.clients.find((c) => c.id === brouillon.clientId);
  const agenceId = client?.agenceId ?? app.agenceParDefaut;
  const t = totaux(brouillon.lignes);
  const TVA = tvaDe(data, agenceId);
  const pays = app.filiale(agenceId);
  const facturesLiees = data.factures.filter((f) => existant && f.devisId === existant.id);
  const commandesLiees = data.commandesClients.filter((c) => existant && c.devisId === existant.id);

  const entrepotsAgence = useMemo(() => data.entrepots.filter((e) => e.agenceId === agenceId).map((e) => e.id), [data.entrepots, agenceId]);
  const disponible = (articleId: string) =>
    data.stocks.filter((s) => s.articleId === articleId && entrepotsAgence.includes(s.entrepotId)).reduce((s, x) => s + x.physique - x.reserve, 0);
  const marge = brouillon.lignes.reduce((s, l) => {
    const a = l.articleId && data.articles.find((x) => x.id === l.articleId);
    return a ? s + totalLigne(l).ht - l.quantite * a.prixAchat : s;
  }, 0);
  const htMateriel = brouillon.lignes.filter((l) => l.articleId).reduce((s, l) => s + totalLigne(l).ht, 0);

  if (id !== "nouveau" && !existant) {
    return (
      <>
        <Retour href="/ventes">Ventes</Retour>
        <Carte><EtatVide titre="Devis introuvable" texte="Ce devis n'existe pas ou a été supprimé." /></Carte>
      </>
    );
  }
  if (existant && !app.agencesVisibles.some((a) => a.id === existant.agenceId)) {
    return <Carte><EtatVide titre="Accès refusé" texte="Ce devis appartient à une agence hors de votre périmètre." /></Carte>;
  }

  const modifiable = brouillon.statut === "Brouillon";
  const majLigne = (lid: string, patch: Partial<Ligne>) => setBrouillon((b) => ({ ...b, lignes: b.lignes.map((l) => (l.id === lid ? { ...l, ...patch } : l)) }));
  const ajouter = (articleId: string | null) => {
    const a = articleId ? data.articles.find((x) => x.id === articleId) : null;
    setBrouillon((b) => ({
      ...b,
      lignes: [...b.lignes, { id: nouvelId("l"), articleId: a?.id ?? null, designation: a?.nom ?? "", quantite: 1, prixUnitaire: a?.prixVente ?? 0, remise: 0, tva: TVA }],
    }));
  };

  const erreurs = [
    !client && "Choisissez un client.",
    brouillon.lignes.length === 0 && "Ajoutez au moins une ligne.",
    brouillon.lignes.some((l) => !l.designation.trim()) && "Chaque ligne doit avoir une désignation.",
    brouillon.lignes.some((l) => !(l.quantite > 0) || l.prixUnitaire < 0) && "Les quantités doivent être supérieures à 0.",
  ].filter(Boolean) as string[];

  function enregistrer(statut: Devis["statut"]) {
    setSoumis(true);
    if (erreurs.length) return null;
    const devisId = brouillon.id || nouvelId("dv");
    const numero = brouillon.numero || numeroSuivant("DEV", agenceId, data.devis);
    const final: Devis = { ...brouillon, id: devisId, numero, agenceId, montant: totaux(brouillon.lignes).ttc, statut };
    maj((d) => ({ ...d, devis: d.devis.some((x) => x.id === devisId) ? d.devis.map((x) => (x.id === devisId ? final : x)) : [final, ...d.devis] }));
    setBrouillon(final);
    if (!brouillon.id) router.replace(`/ventes/devis/${devisId}`);
    return final;
  }


  function changerStatut(statut: Devis["statut"], message: string) {
    maj((d) => ({ ...d, devis: d.devis.map((x) => (x.id === brouillon.id ? { ...x, statut } : x)) }));
    setBrouillon((b) => ({ ...b, statut }));
    toast(message);
  }

  function dupliquer() {
    const nid = nouvelId("dv");
    const copie: Devis = {
      ...brouillon, id: nid, numero: numeroSuivant("DEV", brouillon.agenceId, data.devis), date: TODAY, validite: addDays(TODAY, 30), statut: "Brouillon",
      lignes: brouillon.lignes.map((l) => ({ ...l, id: nouvelId("l") })), commercial: user!.nom,
    };
    maj((d) => ({ ...d, devis: [copie, ...d.devis] }));
    toast(`Copie ${copie.numero} créée en brouillon.`);
    router.push(`/ventes/devis/${nid}`);
  }

  const document = client && (
    <DocumentVente
      type="Devis" numero={brouillon.numero || "DEV-…"} dateDoc={brouillon.date} echeance={brouillon.validite} echeanceLibelle="Valable jusqu'au"
      agenceId={agenceId} client={client} lignes={brouillon.lignes} commercial={brouillon.commercial} notes={brouillon.notes}
    />
  );

  return (
    <>
      <div className="print:hidden">
        <Retour href="/ventes">Ventes</Retour>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">{brouillon.numero ? `Devis ${brouillon.numero}` : "Nouveau devis"}</p>
            <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900">{client?.nom ?? "Nouveau devis"}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <Badge>{brouillon.statut}</Badge>
              {brouillon.numero && <span>créé le {date(brouillon.date)} · valable jusqu&apos;au {date(brouillon.validite)}</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {modifiable ? (
              <>
                <Bouton variante="secondaire" icone={apercu ? PencilLine : Eye} onClick={() => setApercu(!apercu)} disabled={!client}>{apercu ? "Modifier" : "Aperçu"}</Bouton>
                <Bouton variante="secondaire" icone={Save} onClick={() => enregistrer("Brouillon") && toast("Brouillon enregistré.")}>Enregistrer</Bouton>
                <Bouton icone={Send} onClick={() => { const f = enregistrer("Envoyé"); if (f) toast(`Devis ${f.numero} envoyé à ${client?.contact} (${client?.email}).`); }}>Envoyer au client</Bouton>
              </>
            ) : (
              <>
                <Bouton variante="secondaire" icone={Printer} onClick={() => window.print()}>Imprimer</Bouton>
                <Bouton variante="secondaire" icone={Copy} onClick={dupliquer}>Dupliquer</Bouton>
                {(brouillon.statut === "Accepté" || brouillon.statut === "Envoyé") && app.peut("production") && app.droit("production.lancer")
                  && brouillon.lignes.some((l) => l.articleId && data.fichesProduit.some((f) => f.articleId === l.articleId)) && (
                  <Bouton variante="secondaire" icone={Factory} onClick={() => router.push(`/production?devis=${brouillon.id}`)}>Lancer la fabrication</Bouton>
                )}
                {brouillon.statut === "Envoyé" && (
                  <>
                    <Bouton variante="danger" icone={X} onClick={() => changerStatut("Refusé", "Devis marqué comme refusé.")}>Refusé</Bouton>
                    <Bouton icone={Check} onClick={() => setCommande(true)}>Accepté : créer la commande</Bouton>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {soumis && erreurs.length > 0 && (
          <div role="alert" className="mb-5 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-inset ring-rose-100">
            {erreurs.map((e) => <p key={e}>{e}</p>)}
          </div>
        )}
        {commandesLiees.length > 0 && (
          <p className="mb-5 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
            Commande :{" "}
            {commandesLiees.map((c) => <Link key={c.id} href={`/ventes/commandes/${c.id}`} className="mr-2 font-mono font-semibold underline underline-offset-2">{c.numero}</Link>)}
            · {commandesLiees[0].statut.toLowerCase()}
          </p>
        )}
        {facturesLiees.length > 0 && (
          <p className="mb-5 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
            Facturé :{" "}
            {facturesLiees.map((f) => <Link key={f.id} href={`/ventes/factures/${f.id}`} className="font-mono font-semibold underline underline-offset-2">{f.numero}</Link>)}
          </p>
        )}
      </div>

      {!modifiable || apercu ? (
        document ?? null
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
          <div className="space-y-6">
            <Carte className="p-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <ChampLibre libelle="Client" className="sm:col-span-2" erreur={soumis && !client ? "Choisissez un client." : null}>
                  <select value={brouillon.clientId} onChange={(e) => setBrouillon({ ...brouillon, clientId: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
                    <option value="">Choisir un client…</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.nom}{app.consolide ? ` · ${c.ville}` : ""}</option>)}
                  </select>
                </ChampLibre>
                <ChampLibre libelle="Validité">
                  <select value={diffDays(brouillon.date, brouillon.validite)} onChange={(e) => setBrouillon({ ...brouillon, validite: addDays(brouillon.date, Number(e.target.value)) })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
                    {[15, 30, 60, 90].map((j) => <option key={j} value={j}>{j} jours</option>)}
                  </select>
                </ChampLibre>
              </div>
              {client && <p className="mt-3 text-sm text-slate-500">{client.contact} · {client.email} · agence de {app.nomAgence(client.agenceId)} · {pays?.pays}, TVA {taux(TVA)}, {pays?.devise}</p>}
            </Carte>

            <Carte>
              <TitreCarte titre="Lignes du devis" aide="Prix catalogue proposés ; modifiables ligne par ligne." />
              <div className="mt-4 hidden grid-cols-[minmax(0,1fr)_5rem_8rem_5.5rem_6.5rem_7.5rem_2.5rem] gap-2 border-b border-slate-200 px-6 pb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 lg:grid">
                <span>Désignation</span><span className="text-right">Qté</span><span className="text-right">Prix unit. HT</span><span className="text-right">Remise %</span><span>TVA</span><span className="text-right">Total HT</span><span />
              </div>
              <ul className="divide-y divide-slate-100">
                {brouillon.lignes.map((l) => {
                  const a = l.articleId ? data.articles.find((x) => x.id === l.articleId) : null;
                  const dispo = a ? disponible(a.id) : null;
                  const sousCout = a && l.prixUnitaire * (1 - l.remise) < a.prixAchat;
                  return (
                    <li key={l.id} className="grid grid-cols-2 gap-2 px-6 py-3 lg:grid-cols-[minmax(0,1fr)_5rem_8rem_5.5rem_6.5rem_7.5rem_2.5rem] lg:items-start">
                      <div className="col-span-2 lg:col-span-1">
                        <input aria-label="Désignation" value={l.designation} onChange={(e) => majLigne(l.id, { designation: e.target.value })} placeholder="Désignation de la prestation" className={PETIT.replace("tabular-nums", "")} />
                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                          {a ? <span className="font-mono">{a.ref}</span> : <span>Prestation</span>}
                          {dispo !== null && (
                            <span className={cn(dispo < l.quantite ? "font-medium text-rose-700" : "text-brand-700")}>
                              {dispo < l.quantite ? <AlertTriangle className="mr-1 inline h-3 w-3" aria-hidden /> : null}
                              {nombre(Math.max(0, dispo))} disponible{dispo > 1 ? "s" : ""} en agence
                            </span>
                          )}
                          {sousCout && <span className="font-medium text-rose-700">Prix sous le coût d&apos;achat ({nombre(a.prixAchat)})</span>}
                        </p>
                      </div>
                      <label><span className="text-[10px] uppercase text-slate-500 lg:sr-only">Qté</span>
                        <input inputMode="numeric" value={l.quantite || ""} onChange={(e) => majLigne(l.id, { quantite: Math.max(0, Number(e.target.value.replace(/\D/g, ""))) })} className={cn(PETIT, "text-right")} />
                      </label>
                      <label><span className="text-[10px] uppercase text-slate-500 lg:sr-only">Prix unitaire HT</span>
                        <input inputMode="numeric" value={l.prixUnitaire ? nombre(l.prixUnitaire) : ""} onChange={(e) => majLigne(l.id, { prixUnitaire: Number(e.target.value.replace(/\D/g, "")) })} className={cn(PETIT, "text-right")} />
                      </label>
                      <label><span className="text-[10px] uppercase text-slate-500 lg:sr-only">Remise %</span>
                        <input inputMode="decimal" value={l.remise ? String(Math.round(l.remise * 1000) / 10).replace(".", ",") : ""} placeholder="0" onChange={(e) => majLigne(l.id, { remise: Math.min(100, Math.max(0, Number(e.target.value.replace(",", ".")) || 0)) / 100 })} className={cn(PETIT, "text-right")} />
                      </label>
                      <label><span className="text-[10px] uppercase text-slate-500 lg:sr-only">TVA</span>
                        <select value={l.tva} onChange={(e) => majLigne(l.id, { tva: Number(e.target.value) })} className={PETIT}>
                          <option value={TVA}>{taux(TVA)}</option>
                          {l.tva !== TVA && l.tva !== 0 && <option value={l.tva}>{taux(l.tva)}</option>}
                          <option value={0}>Exonéré</option>
                        </select>
                      </label>
                      <p className="self-center text-right font-semibold tabular-nums text-slate-900 lg:pt-2.5">{nombre(totalLigne(l).ht)}</p>
                      <div className="flex justify-end lg:pt-0.5">
                        <Bouton variante="discret" taille="sm" icone={Trash2} aria-label={`Retirer ${l.designation || "la ligne"}`} onClick={() => setBrouillon((b) => ({ ...b, lignes: b.lignes.filter((x) => x.id !== l.id) }))} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              {brouillon.lignes.length === 0 && <p className="px-6 py-8 text-center text-sm text-slate-500">Ajoutez un article du catalogue ou une prestation.</p>}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 px-6 py-4">
                <label className="min-w-0 flex-1 sm:max-w-sm">
                  <span className="sr-only">Ajouter un article</span>
                  <select value="" onChange={(e) => e.target.value && ajouter(e.target.value)} className="h-10 w-full rounded-full border border-slate-300 bg-paper px-4 text-sm">
                    <option value="">+ Ajouter un article du catalogue…</option>
                    {[...new Set(data.articles.map((a) => a.categorie))].map((cat) => (
                      <optgroup key={cat} label={cat}>
                        {data.articles.filter((a) => a.categorie === cat).map((a) => <option key={a.id} value={a.id}>{a.ref} · {a.nom} · {nombre(a.prixVente)} FCFA</option>)}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <Bouton variante="secondaire" taille="sm" icone={Plus} className="h-10" onClick={() => ajouter(null)}>Prestation</Bouton>
              </div>
            </Carte>

            <Carte className="p-6">
              <ChampLibre libelle="Conditions et remarques imprimées sur le devis">
                <textarea rows={3} value={brouillon.notes} onChange={(e) => setBrouillon({ ...brouillon, notes: e.target.value })} className={cn(CLASSE_CHAMP, "h-auto border-slate-300 py-2.5")} />
              </ChampLibre>
            </Carte>
          </div>

          <aside className="xl:sticky xl:top-24 xl:self-start">
            <Carte className="p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">Total</h2>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600"><dt>Total brut HT</dt><dd className="tabular-nums">{nombre(t.brut)}</dd></div>
                <div className="flex justify-between text-slate-600"><dt>Remises</dt><dd className="tabular-nums">{t.remise ? `−${nombre(t.remise)}` : "—"}</dd></div>
                <div className="flex justify-between text-slate-600"><dt>Total HT</dt><dd className="tabular-nums">{nombre(t.ht)}</dd></div>
                <div className="flex justify-between text-slate-600"><dt>TVA</dt><dd className="tabular-nums">{nombre(t.tva)}</dd></div>
                <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
                  <dt className="font-semibold text-slate-900">Total TTC</dt>
                  <dd className="font-display text-3xl font-semibold tabular-nums text-slate-900">{nombre(t.ttc)}</dd>
                </div>
                <p className="text-right text-xs text-slate-500">FCFA</p>
              </dl>
              <div className="mt-5 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-inset ring-slate-200/70">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Marge sur le matériel</p>
                <p className={cn("mt-1 font-display text-2xl font-semibold", marge < 0 ? "text-rose-700" : "text-brand-700")}>{nombre(marge)} <span className="text-sm font-sans font-medium">FCFA</span></p>
                <p className="text-xs text-slate-500">{htMateriel ? `${taux(Math.round((marge / htMateriel) * 1000) / 1000)} du matériel vendu` : "Aucun article du catalogue"} · usage interne, non imprimé</p>
              </div>
            </Carte>
          </aside>
        </div>
      )}
      <ModaleCommande
        devis={commande ? brouillon : null}
        onFermer={() => setCommande(false)}
        onCreee={(c) => {
          setCommande(false);
          toast(`Commande ${c.numero} confirmée. Le stock est réservé.`);
          router.push(`/ventes/commandes/${c.id}`);
        }}
      />
    </>
  );
}
