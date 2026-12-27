"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, PackageCheck, Truck } from "lucide-react";
import { creerCommandeClient, disponibilitesCommande, livrerCommande } from "@/lib/actions";
import { etatLot, lotsOrdonnes } from "@/lib/calculs";
import { TODAY, addDays, date, nombre } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { CommandeClient, Devis, Livraison } from "@/lib/types";
import { Bouton, CLASSE_CHAMP, ChampLibre, Modale, cn } from "./ui";

const PETIT = "h-10 w-20 rounded-lg border border-slate-300 bg-paper px-2.5 text-right text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";

/* ---------- Devis accepté → commande ---------- */

export function ModaleCommande({ devis, onFermer, onCreee }: { devis: Devis | null; onFermer: () => void; onCreee: (c: CommandeClient) => void }) {
  return (
    <Modale titre="Confirmer la commande" ouverte={!!devis} onFermer={onFermer} large>
      {devis && <FormCommande devis={devis} onAnnuler={onFermer} onCreee={onCreee} />}
    </Modale>
  );
}

function FormCommande({ devis, onAnnuler, onCreee }: { devis: Devis; onAnnuler: () => void; onCreee: (c: CommandeClient) => void }) {
  const { data, maj, user } = useApp();
  const client = data.clients.find((c) => c.id === devis.clientId);
  const entrepots = data.entrepots.filter((e) => e.agenceId === devis.agenceId);
  const dispo = (articleId: string, entrepotId: string) => {
    const s = data.stocks.find((x) => x.articleId === articleId && x.entrepotId === entrepotId);
    return s ? Math.max(0, s.physique - s.reserve) : 0;
  };
  const articles = devis.lignes.filter((l) => l.articleId);
  // Entrepôt proposé : celui qui couvre le plus de lignes.
  const meilleur = [...entrepots].sort((a, b) =>
    articles.filter((l) => dispo(l.articleId!, b.id) >= l.quantite).length - articles.filter((l) => dispo(l.articleId!, a.id) >= l.quantite).length)[0];
  const [entrepotId, setEntrepotId] = useState(meilleur?.id ?? "");
  const [livraison, setLivraison] = useState(addDays(TODAY, 7));
  const [adresse, setAdresse] = useState(client?.adresse ?? "");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [soumis, setSoumis] = useState(false);
  const manques = articles.filter((l) => dispo(l.articleId!, entrepotId) < l.quantite);
  const erreurs = [!entrepotId && "Choisissez l'entrepôt d'expédition.", livraison < TODAY && "La date de livraison ne peut pas être passée.", !adresse.trim() && "Indiquez l'adresse de livraison."].filter(Boolean) as string[];

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        setSoumis(true);
        if (erreurs.length) return;
        const { donnees, commande } = creerCommandeClient(data, devis.id, { entrepotId, livraisonPrevue: livraison, adresseLivraison: adresse.trim(), reference: reference.trim(), note: note.trim(), par: user!.nom });
        maj(() => donnees);
        onCreee(commande);
      }}
    >
      <p className="text-sm text-slate-600">
        Le devis {devis.numero} est accepté par {client?.nom}. La commande réserve les articles dans l&apos;entrepôt choisi jusqu&apos;à la livraison.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChampLibre libelle="Entrepôt d'expédition">
          <select value={entrepotId} onChange={(e) => setEntrepotId(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            {entrepots.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
          </select>
        </ChampLibre>
        <ChampLibre libelle="Livraison prévue le" erreur={soumis && livraison < TODAY ? "La date ne peut pas être passée." : null}>
          <input type="date" value={livraison} min={TODAY} onChange={(e) => setLivraison(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        <ChampLibre libelle="Adresse de livraison" className="sm:col-span-2" erreur={soumis && !adresse.trim() ? "Indiquez l'adresse de livraison." : null}>
          <input value={adresse} onChange={(e) => setAdresse(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        <ChampLibre libelle="Référence de commande du client" aide="Facultatif. Reprise sur le bon de livraison et la facture.">
          <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Ex. BC 2026-118" className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        <ChampLibre libelle="Consigne de livraison" aide="Facultatif.">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. livrer avant 10 h, accès par l'arrière" className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
      </div>

      {articles.length > 0 && (
        <div className="overflow-hidden rounded-2xl ring-1 ring-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-[0.1em] text-slate-500">
              <tr><th className="px-4 py-2 text-left font-semibold">Article</th><th className="px-3 py-2 text-right font-semibold">Commandé</th><th className="px-4 py-2 text-right font-semibold">Disponible</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {articles.map((l) => {
                const d = dispo(l.articleId!, entrepotId);
                return (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 text-slate-900">{l.designation}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{nombre(l.quantite)}</td>
                    <td className={cn("px-4 py-2.5 text-right tabular-nums", d < l.quantite ? "font-medium text-rose-700" : "text-brand-700")}>
                      {d < l.quantite ? `${nombre(d)} · manque ${nombre(l.quantite - d)}` : <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" aria-hidden />{nombre(d)}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {manques.length > 0 && (
        <p className="flex items-start gap-2 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-900 ring-1 ring-inset ring-accent-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {manques.length} article{manques.length > 1 ? "s" : ""} en quantité insuffisante. La commande est quand même enregistrée : vous pourrez livrer en plusieurs fois, après réception, transfert ou fabrication.
        </p>
      )}
      {soumis && erreurs.length > 0 && <div role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">{erreurs.map((e) => <p key={e}>{e}</p>)}</div>}
      <div className="flex justify-end gap-2 pt-1">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit" icone={PackageCheck}>Confirmer la commande</Bouton>
      </div>
    </form>
  );
}

/* ---------- Livraison ---------- */

export function ModaleLivraison({ commande, onFermer, onLivree }: { commande: CommandeClient | null; onFermer: () => void; onLivree: (bl: Livraison) => void }) {
  return (
    <Modale titre="Préparer la livraison" ouverte={!!commande} onFermer={onFermer} large>
      {commande && <FormLivraison commande={commande} onAnnuler={onFermer} onLivree={onLivree} />}
    </Modale>
  );
}

function FormLivraison({ commande, onAnnuler, onLivree }: { commande: CommandeClient; onAnnuler: () => void; onLivree: (bl: Livraison) => void }) {
  const { data, maj, user } = useApp();
  const client = data.clients.find((c) => c.id === commande.clientId);
  const dispo = useMemo(() => disponibilitesCommande(data, commande), [data, commande]);
  const lignes = commande.lignes.filter((l) => l.quantite > l.livre);
  const [quantites, setQuantites] = useState<Record<string, number>>(() =>
    Object.fromEntries(lignes.map((l) => [l.id, Math.min(l.quantite - l.livre, dispo.find((x) => x.ligneId === l.id)!.disponible)])));
  const [transporteur, setTransporteur] = useState("Véhicule de l'agence");
  const [receptionnaire, setReceptionnaire] = useState(client?.contact ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const total = Object.values(quantites).reduce((s, q) => s + q, 0);

  /** Lots qui seront pris, dans l'ordre FEFO ou FIFO, hors lots périmés. */
  const lotsPrevus = (articleId: string, q: number) => {
    const article = data.articles.find((a) => a.id === articleId);
    if (!article || article.suivi !== "Lot" || q <= 0) return [];
    const res: string[] = [];
    let reste = q;
    for (const l of lotsOrdonnes(data.lots.filter((x) => x.articleId === articleId && x.entrepotId === commande.entrepotId && etatLot(x) !== "Expiré"), article)) {
      if (reste <= 0) break;
      const pris = Math.min(reste, l.quantite);
      res.push(`${l.numero} × ${nombre(pris)}${l.peremption ? ` (pér. ${date(l.peremption)})` : ""}`);
      reste -= pris;
    }
    return res;
  };

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (total <= 0) { setErreur("Indiquez au moins une quantité à livrer."); return; }
        if (!receptionnaire.trim()) { setErreur("Indiquez qui réceptionne chez le client."); return; }
        const { donnees, livraison } = livrerCommande(data, commande.id, Object.entries(quantites).map(([ligneId, quantite]) => ({ ligneId, quantite })), {
          par: user!.nom, transporteur: transporteur.trim() || "—", receptionnaire: receptionnaire.trim(),
        });
        if (!livraison) { setErreur("Rien n'est disponible à livrer pour le moment."); return; }
        maj(() => donnees);
        onLivree(livraison);
      }}
    >
      <p className="text-sm text-slate-600">
        Depuis <strong className="font-medium text-slate-900">{data.entrepots.find((x) => x.id === commande.entrepotId)?.nom}</strong>. Les quantités proposées sont celles disponibles ; vous pouvez livrer moins et compléter plus tard.
      </p>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-200">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-[0.1em] text-slate-500">
            <tr>
              <th className="px-4 py-2 text-left font-semibold">Désignation</th>
              <th className="px-3 py-2 text-right font-semibold">Reste</th>
              <th className="px-3 py-2 text-right font-semibold">Dispo.</th>
              <th className="px-4 py-2 text-right font-semibold">À livrer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lignes.map((l) => {
              const d = dispo.find((x) => x.ligneId === l.id)!;
              const max = Math.min(d.reste, d.disponible);
              const q = quantites[l.id] ?? 0;
              const lots = l.articleId ? lotsPrevus(l.articleId, q) : [];
              return (
                <tr key={l.id} className="align-top">
                  <td className="px-4 py-2.5">
                    <span className="text-slate-900">{l.designation}</span>
                    {!l.articleId && <span className="block text-xs text-slate-500">Prestation</span>}
                    {lots.length > 0 && <span className="block text-xs text-slate-500">Lots : {lots.join(" · ")}</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{nombre(d.reste)}</td>
                  <td className={cn("px-3 py-2.5 text-right tabular-nums", d.manque > 0 ? "font-medium text-rose-700" : "text-slate-600")}>{l.articleId ? nombre(d.disponible) : "—"}</td>
                  <td className="px-4 py-2 text-right">
                    <label>
                      <span className="sr-only">Quantité à livrer : {l.designation}</span>
                      <input inputMode="numeric" value={q || ""} placeholder="0" className={PETIT}
                        onChange={(e) => { setErreur(null); setQuantites({ ...quantites, [l.id]: Math.min(max, Number(e.target.value.replace(/\D/g, "")) || 0) }); }} />
                    </label>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChampLibre libelle="Transporteur">
          <input value={transporteur} onChange={(e) => setTransporteur(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        <ChampLibre libelle="Réceptionnaire chez le client">
          <input value={receptionnaire} onChange={(e) => { setReceptionnaire(e.target.value); setErreur(null); }} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
      </div>
      {erreur && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">{erreur}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit" icone={Truck}>Valider la livraison</Bouton>
      </div>
    </form>
  );
}

/* ---------- Bon de livraison imprimable ---------- */

export function BonLivraison({ livraison }: { livraison: Livraison }) {
  const { data } = useApp();
  const commande = data.commandesClients.find((c) => c.id === livraison.commandeId);
  const client = data.clients.find((c) => c.id === livraison.clientId);
  const agence = data.agences.find((a) => a.id === livraison.agenceId);
  const societe = data.filiales.find((f) => f.id === agence?.filialeId) ?? data.filiales[0];
  const entrepot = data.entrepots.find((e) => e.id === livraison.entrepotId);

  return (
    <article className="mx-auto w-full max-w-[210mm] rounded-2xl bg-white p-6 shadow-card ring-1 ring-slate-200/80 sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none print:ring-0">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="text-sm">
          <p className="font-display text-xl font-semibold text-slate-900">{societe.nom}</p>
          <p className="text-slate-600">Agence de {agence?.ville} · {agence?.adresse}</p>
          <p className="text-xs text-slate-500">{agence?.telephone} · {societe.email}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-700">Bon de livraison</p>
          <p className="mt-1 font-mono text-lg font-semibold text-slate-900">{livraison.numero}</p>
          <p className="mt-2 text-sm text-slate-600">Date : {date(livraison.date)}</p>
          {commande && <p className="text-sm text-slate-600">Commande : {commande.numero}</p>}
          {commande?.reference && <p className="text-sm text-slate-600">Votre référence : {commande.reference}</p>}
        </div>
      </header>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4 text-sm print:bg-transparent print:p-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Livré à</p>
          <p className="mt-1.5 font-semibold text-slate-900">{client?.nom}</p>
          <p className="text-slate-600">{commande?.adresseLivraison ?? client?.adresse}</p>
          <p className="text-slate-600">Réceptionnaire : {livraison.receptionnaire}</p>
        </div>
        <div className="text-sm sm:text-right">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Expédié depuis</p>
          <p className="mt-1.5 font-semibold text-slate-900">{entrepot?.nom}</p>
          <p className="text-slate-600">Transport : {livraison.transporteur}</p>
          {commande?.note && <p className="text-slate-600">Consigne : {commande.note}</p>}
        </div>
      </section>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b-2 border-slate-900 text-left text-[10px] uppercase tracking-[0.12em] text-slate-500">
              <th className="py-2 pr-3 font-semibold">Désignation</th>
              <th className="py-2 pr-3 font-semibold">Lots ou numéros</th>
              <th className="py-2 pr-3 text-right font-semibold">Commandé</th>
              <th className="py-2 text-right font-semibold">Livré</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {livraison.lignes.map((l) => {
              const a = l.articleId ? data.articles.find((x) => x.id === l.articleId) : null;
              const lc = commande?.lignes.find((x) => x.id === l.ligneId);
              return (
                <tr key={l.ligneId} className="align-top">
                  <td className="py-2.5 pr-3">
                    <span className="text-slate-900">{l.designation}</span>
                    {a && <span className="block font-mono text-[11px] text-slate-400">{a.ref}</span>}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">{l.lots.length ? l.lots.map((x) => `${x.numero} × ${nombre(x.quantite)}`).join(", ") : "—"}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{lc ? nombre(lc.quantite) : "—"}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums text-slate-900">{nombre(l.quantite)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="mt-10 grid gap-6 sm:grid-cols-2">
        {["Livré par", "Reçu en bon état par"].map((t) => (
          <div key={t} className="rounded-xl border border-slate-300 p-4 text-sm">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{t}</p>
            <p className="mt-1 text-slate-700">{t === "Livré par" ? livraison.par : livraison.receptionnaire}</p>
            <p className="mt-10 border-t border-dashed border-slate-300 pt-1 text-xs text-slate-500">Date, nom et signature</p>
          </div>
        ))}
      </section>

      <footer className="mt-8 border-t border-slate-200 pt-3 text-center text-[10px] text-slate-500">
        {societe.nom} · RCCM {societe.rccm} · {societe.idFiscalLibelle} {societe.idFiscal} · {societe.adresse}
      </footer>
    </article>
  );
}
