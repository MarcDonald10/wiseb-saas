"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Banknote, ExternalLink, Link2, MessageCircle, Printer } from "lucide-react";
import { TODAY, date, diffDays, nombre } from "@/lib/format";
import { useApp } from "@/lib/store";
import { Badge, Bouton, Carte, EtatVide, Progression, Retour, TitreCarte } from "@/components/ui";
import { DocumentVente, ModaleEncaissement } from "@/components/vente";

export default function PageFacture() {
  const { id } = useParams<{ id: string }>();
  const app = useApp();
  const { data, toast } = app;
  const [encaisser, setEncaisser] = useState(false);
  const f = data.factures.find((x) => x.id === id);

  if (!f || !app.agencesVisibles.some((a) => a.id === f.agenceId)) {
    return (
      <>
        <Retour href="/ventes">Ventes</Retour>
        <Carte><EtatVide titre="Facture introuvable" texte="Cette facture n'existe pas ou n'appartient pas à vos agences." /></Carte>
      </>
    );
  }

  const client = data.clients.find((c) => c.id === f.clientId)!;
  const devis = f.devisId ? data.devis.find((d) => d.id === f.devisId) : null;
  const livraison = f.livraisonId ? data.livraisons.find((l) => l.id === f.livraisonId) : null;
  const reste = f.montant - f.paye;
  const lien = typeof window !== "undefined" ? `${window.location.origin}/payer/${f.id}` : `/payer/${f.id}`;
  const retard = f.statut !== "Payée" ? diffDays(f.echeance, TODAY) : 0;

  return (
    <>
      <div className="print:hidden">
        <Retour href="/ventes">Ventes</Retour>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">Facture {f.numero}</p>
            <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900">
              <Link href={`/ventes/clients/${client.id}`} className="hover:underline">{client.nom}</Link>
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <Badge>{f.statut}</Badge>
              <span>émise le {date(f.date)} · échéance {date(f.echeance)}{retard > 0 && <strong className="font-medium text-rose-700"> · {retard} jours de retard</strong>}</span>
              {devis && <span>· issue du devis <Link href={`/ventes/devis/${devis.id}`} className="font-mono underline underline-offset-2">{devis.numero}</Link></span>}
              {livraison && <span>· livraison <Link href={`/ventes/livraisons/${livraison.id}`} className="font-mono underline underline-offset-2">{livraison.numero}</Link></span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Bouton variante="secondaire" icone={Printer} onClick={() => window.print()}>Imprimer ou PDF</Bouton>
            {reste > 0 && <Bouton icone={Banknote} onClick={() => setEncaisser(true)}>Enregistrer un paiement</Bouton>}
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_21rem]">
        <DocumentVente
          type="Facture" numero={f.numero} dateDoc={f.date} echeance={f.echeance} echeanceLibelle="Échéance" agenceId={f.agenceId}
          client={client} lignes={f.lignes} commercial={devis?.commercial ?? app.nomAgence(f.agenceId)} paye={f.paye} lienPaiement={lien.replace(/^https?:\/\//, "")}
        />

        <aside className="space-y-6 print:hidden xl:sticky xl:top-24 xl:self-start">
          <Carte className="p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Reste à payer</p>
            <p className="mt-1 font-display text-4xl font-semibold text-slate-900">{nombre(reste)} <span className="text-base font-sans font-medium text-slate-500">FCFA</span></p>
            <div className="mt-4"><Progression valeur={f.paye / f.montant} /></div>
            <p className="mt-2 text-sm text-slate-500">{nombre(f.paye)} réglés sur {nombre(f.montant)} FCFA</p>
          </Carte>

          {reste > 0 && (
            <Carte className="p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">Paiement en ligne</h2>
              <p className="mt-1 text-sm text-slate-500">Le client règle par Mobile Money, carte ou virement, en une ou plusieurs fois.</p>
              <p className="mt-4 break-all rounded-xl bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-700 ring-1 ring-inset ring-slate-200">{lien}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Bouton variante="secondaire" taille="sm" icone={Link2} onClick={() => { navigator.clipboard?.writeText(lien).catch(() => {}); toast("Lien de paiement copié.", "info"); }}>Copier</Bouton>
                <Bouton variante="secondaire" taille="sm" icone={MessageCircle} onClick={() => toast(`Lien envoyé par WhatsApp au ${client.telephone}.`)}>WhatsApp</Bouton>
                <a href={`/payer/${f.id}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium text-brand-700 hover:bg-brand-50">
                  <ExternalLink className="h-4 w-4" aria-hidden /> Ouvrir la page client
                </a>
              </div>
            </Carte>
          )}

          <Carte>
            <TitreCarte titre="Paiements reçus" />
            {f.paiements.length === 0 ? (
              <p className="px-6 py-6 text-sm text-slate-500">Aucun paiement pour le moment.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 pb-2">
                {f.paiements.map((p) => (
                  <li key={p.id} className="flex items-baseline justify-between gap-3 px-6 py-3 text-sm">
                    <span>
                      <span className="block font-medium text-slate-900">{p.moyen}</span>
                      <span className="text-xs text-slate-500">{date(p.date)} · {p.reference}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-brand-700">+{nombre(p.montant)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Carte>
        </aside>
      </div>

      <ModaleEncaissement facture={encaisser ? f : null} onFermer={() => setEncaisser(false)} />
    </>
  );
}
