"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FileText, Printer, Receipt } from "lucide-react";
import { facturerLivraison } from "@/lib/actions";
import { date } from "@/lib/format";
import { useApp } from "@/lib/store";
import { Badge, Bouton, Carte, EtatVide, Retour } from "@/components/ui";
import { BonLivraison } from "@/components/commande";

export default function PageLivraison() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const app = useApp();
  const { data, maj, toast } = app;
  const bl = data.livraisons.find((x) => x.id === id);

  if (!bl || !app.agencesVisibles.some((a) => a.id === bl.agenceId)) {
    return (
      <>
        <Retour href="/ventes">Ventes</Retour>
        <Carte><EtatVide titre="Bon de livraison introuvable" texte="Ce bon n'existe pas ou dépend d'une agence hors de votre périmètre." /></Carte>
      </>
    );
  }
  const commande = data.commandesClients.find((c) => c.id === bl.commandeId);
  const facture = bl.factureId ? data.factures.find((f) => f.id === bl.factureId) : null;
  const client = data.clients.find((c) => c.id === bl.clientId);

  return (
    <>
      <div className="print:hidden">
        <Retour href={commande ? `/ventes/commandes/${commande.id}` : "/ventes"}>{commande ? `Commande ${commande.numero}` : "Ventes"}</Retour>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">Bon de livraison {bl.numero}</p>
            <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900">{client?.nom}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <Badge>{facture ? "Facturé" : "À facturer"}</Badge>
              <span>livré le {date(bl.date)} par {bl.par}</span>
              {facture && <span>· facture <Link href={`/ventes/factures/${facture.id}`} className="font-mono underline underline-offset-2">{facture.numero}</Link></span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Bouton variante="secondaire" icone={Printer} onClick={() => window.print()}>Imprimer ou PDF</Bouton>
            {facture ? (
              <Bouton variante="secondaire" icone={FileText} onClick={() => router.push(`/ventes/factures/${facture.id}`)}>Voir la facture</Bouton>
            ) : commande?.statut !== "Annulée" && (
              <Bouton icone={Receipt} onClick={() => {
                const r = facturerLivraison(data, bl.id);
                maj(() => r.donnees);
                toast(`Facture ${r.facture.numero} créée à partir de la livraison.`);
                router.push(`/ventes/factures/${r.facture.id}`);
              }}>Facturer cette livraison</Bouton>
            )}
          </div>
        </div>
      </div>
      <BonLivraison livraison={bl} />
    </>
  );
}
