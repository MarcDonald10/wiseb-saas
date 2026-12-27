"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { TODAY, date } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { Client, CommandeClient, Devis, Etape, Facture, Livraison, Opportunite } from "@/lib/types";
import { useColonneAgence } from "@/components/agence";
import { FicheClient, FicheOpportunite } from "@/components/fiches";
import { Kanban } from "@/components/kanban";
import { Filtre, Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, EnTete, Onglets, Progression, cn } from "@/components/ui";
import { ModaleEncaissement } from "@/components/vente";

type Onglet = "factures" | "devis" | "commandes" | "livraisons" | "pipeline" | "clients";
const ONGLETS: Onglet[] = ["factures", "devis", "commandes", "livraisons", "pipeline", "clients"];
const ETAPES: Etape[] = ["Prospect", "Qualifié", "Proposition", "Négociation", "Gagné"];

export default function PageVentes() {
  return (
    <Suspense fallback={null}>
      <Ventes />
    </Suspense>
  );
}

function Ventes() {
  const app = useApp();
  const { data, maj, toast } = app;
  const router = useRouter();
  const params = useSearchParams();
  const [onglet, setOnglet] = useState<Onglet>(() => {
    const o = params.get("onglet") as Onglet | null;
    return o && ONGLETS.includes(o) ? o : "factures";
  });
  const [form, setForm] = useState(false);
  const [opportunite, setOpportunite] = useState<Opportunite | "nouvelle" | null>(null);
  const [statutCommande, setStatutCommande] = useState("");
  const [statutFacture, setStatutFacture] = useState("");
  const [statutDevis, setStatutDevis] = useState("");
  const [encaissement, setEncaissement] = useState<Facture | null>(null);

  const client = (id: string) => data.clients.find((c) => c.id === id)?.nom ?? "—";
  const clients = app.filtrer(data.clients);
  const devis = app.filtrer(data.devis).filter((d) => !statutDevis || d.statut === statutDevis).sort((a, b) => b.date.localeCompare(a.date));
  const factures = app.filtrer(data.factures).filter((f) => !statutFacture || f.statut === statutFacture).sort((a, b) => b.date.localeCompare(a.date));
  const opportunites = app.filtrer(data.opportunites);
  const commandes = app.filtrer(data.commandesClients).filter((c) => !statutCommande || c.statut === statutCommande).sort((a, b) => b.date.localeCompare(a.date));
  const livraisons = app.filtrer(data.livraisons).sort((a, b) => b.date.localeCompare(a.date));
  const aLivrer = app.filtrer(data.commandesClients).filter((c) => c.statut === "Confirmée" || c.statut === "Livrée partiellement").length;
  const aFacturer = livraisons.filter((l) => !l.factureId).length;

  const colCommandes: Colonne<CommandeClient>[] = [
    { id: "numero", titre: "Commande", cellule: (c) => <span className="whitespace-nowrap font-medium text-slate-900">{c.numero}</span>, valeur: (c) => c.numero },
    { id: "client", titre: "Client", cellule: (c) => client(c.clientId), valeur: (c) => client(c.clientId) },
    ...useColonneAgence<CommandeClient>(),
    { id: "date", titre: "Date", cellule: (c) => date(c.date), valeur: (c) => c.date, secondaire: true },
    {
      id: "livraison", titre: "Livraison prévue", valeur: (c) => c.livraisonPrevue,
      cellule: (c) => <span className={cn(c.livraisonPrevue < TODAY && ["Confirmée", "Livrée partiellement"].includes(c.statut) && "font-medium text-rose-700")}>{date(c.livraisonPrevue)}</span>,
    },
    {
      id: "avancement", titre: "Livré", valeur: (c) => c.lignes.reduce((s, l) => s + l.livre, 0) / Math.max(1, c.lignes.reduce((s, l) => s + l.quantite, 0)), secondaire: true,
      cellule: (c) => {
        const p = Math.round((c.lignes.reduce((s, l) => s + l.livre, 0) / Math.max(1, c.lignes.reduce((s, l) => s + l.quantite, 0))) * 100);
        return <span className="flex w-28 items-center gap-2"><span className="flex-1"><Progression valeur={p} /></span><span className="text-xs tabular-nums text-slate-500">{p} %</span></span>;
      },
    },
    { id: "montant", titre: "Montant TTC", cellule: (c) => app.argent(c.montant, c.agenceId), valeur: (c) => c.montant, droite: true },
    { id: "statut", titre: "Statut", cellule: (c) => <Badge>{c.statut}</Badge>, valeur: (c) => c.statut },
  ];

  const colLivraisons: Colonne<Livraison>[] = [
    { id: "numero", titre: "Bon de livraison", cellule: (l) => <span className="whitespace-nowrap font-medium text-slate-900">{l.numero}</span>, valeur: (l) => l.numero },
    { id: "client", titre: "Client", cellule: (l) => client(l.clientId), valeur: (l) => client(l.clientId) },
    ...useColonneAgence<Livraison>(),
    { id: "date", titre: "Date", cellule: (l) => date(l.date), valeur: (l) => l.date },
    { id: "commande", titre: "Commande", cellule: (l) => data.commandesClients.find((c) => c.id === l.commandeId)?.numero ?? "—", valeur: (l) => l.commandeId, secondaire: true },
    { id: "quantite", titre: "Unités", cellule: (l) => l.lignes.reduce((s, x) => s + x.quantite, 0), valeur: (l) => l.lignes.reduce((s, x) => s + x.quantite, 0), droite: true, secondaire: true },
    {
      id: "facture", titre: "Facture", valeur: (l) => (l.factureId ? "Facturé" : "À facturer"),
      cellule: (l) => l.factureId ? <span className="font-mono text-xs text-brand-700">{data.factures.find((f) => f.id === l.factureId)?.numero}</span> : <Badge>À facturer</Badge>,
    },
  ];

  const colFactures: Colonne<Facture>[] = [
    { id: "numero", titre: "Facture", cellule: (f) => <span className="whitespace-nowrap font-medium text-slate-900">{f.numero}</span>, valeur: (f) => f.numero },
    { id: "client", titre: "Client", cellule: (f) => client(f.clientId), valeur: (f) => client(f.clientId) },
    ...useColonneAgence<Facture>(),
    { id: "echeance", titre: "Échéance", cellule: (f) => date(f.echeance), valeur: (f) => f.echeance, secondaire: true },
    { id: "montant", titre: "Montant", cellule: (f) => app.argent(f.montant, f.agenceId), valeur: (f) => f.montant, droite: true },
    { id: "reste", titre: "Reste dû", cellule: (f) => (f.montant - f.paye ? app.argent(f.montant - f.paye, f.agenceId) : "—"), valeur: (f) => f.montant - f.paye, droite: true, secondaire: true },
    { id: "statut", titre: "Statut", cellule: (f) => <Badge>{f.statut}</Badge>, valeur: (f) => f.statut },
    {
      id: "actions", titre: "", droite: true,
      cellule: (f) => f.statut === "Payée" ? null : (
        <Bouton variante="secondaire" taille="sm" onClick={(e) => { e.stopPropagation(); setEncaissement(f); }}>Encaisser</Bouton>
      ),
    },
  ];

  const colDevis: Colonne<Devis>[] = [
    { id: "numero", titre: "Devis", cellule: (d) => <span className="whitespace-nowrap font-medium text-slate-900">{d.numero}</span>, valeur: (d) => d.numero },
    { id: "client", titre: "Client", cellule: (d) => client(d.clientId), valeur: (d) => client(d.clientId) },
    ...useColonneAgence<Devis>(),
    { id: "date", titre: "Date", cellule: (d) => date(d.date), valeur: (d) => d.date, secondaire: true },
    { id: "validite", titre: "Valable jusqu'au", cellule: (d) => date(d.validite), valeur: (d) => d.validite, secondaire: true },
    { id: "montant", titre: "Montant TTC", cellule: (d) => app.argent(d.montant, d.agenceId), valeur: (d) => d.montant, droite: true },
    { id: "statut", titre: "Statut", cellule: (d) => <Badge>{d.statut}</Badge>, valeur: (d) => d.statut },
  ];

  const colClients: Colonne<Client>[] = [
    { id: "nom", titre: "Client", cellule: (c) => <span className="font-medium text-slate-900">{c.nom}</span>, valeur: (c) => c.nom },
    { id: "secteur", titre: "Secteur", cellule: (c) => c.secteur, valeur: (c) => c.secteur, secondaire: true },
    ...useColonneAgence<Client>(),
    { id: "contact", titre: "Contact", cellule: (c) => c.contact, valeur: (c) => c.contact },
    { id: "telephone", titre: "Téléphone", cellule: (c) => <span className="whitespace-nowrap">{c.telephone}</span>, valeur: (c) => c.telephone, secondaire: true },
    {
      id: "encours", titre: "Encours", droite: true,
      cellule: (c) => app.argentCourt(data.factures.filter((f) => f.clientId === c.id).reduce((s, f) => s + f.montant - f.paye, 0), c.agenceId),
      valeur: (c) => data.factures.filter((f) => f.clientId === c.id).reduce((s, f) => s + f.montant - f.paye, 0),
    },
  ];

  return (
    <>
      <EnTete
        titre="Ventes"
        description="Clients, opportunités, devis et factures. Cliquez sur une ligne pour ouvrir sa fiche."
        action={
          <>
            {onglet === "pipeline" && <Bouton variante="secondaire" icone={Plus} onClick={() => setOpportunite("nouvelle")}>Opportunité</Bouton>}
            <Bouton variante="secondaire" icone={Plus} onClick={() => setForm(true)}>Client</Bouton>
            <Bouton icone={Plus} onClick={() => router.push("/ventes/devis/nouveau")}>Nouveau devis</Bouton>
          </>
        }
      />

      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        onglets={[
          { id: "factures", libelle: "Factures", compte: app.filtrer(data.factures).length },
          { id: "devis", libelle: "Devis", compte: app.filtrer(data.devis).length },
          { id: "commandes", libelle: "Commandes", compte: aLivrer },
          { id: "livraisons", libelle: "Livraisons", compte: aFacturer },
          { id: "pipeline", libelle: "Pipeline", compte: opportunites.length },
          { id: "clients", libelle: "Clients", compte: clients.length },
        ]}
      />

      {onglet === "factures" && (
        <Tableau
          lignes={factures} colonnes={colFactures} cle={(f) => f.id} exportNom="factures" onLigne={(f) => router.push(`/ventes/factures/${f.id}`)}
          texte={(f) => `${f.numero} ${client(f.clientId)}`} rechercher="Rechercher une facture ou un client…"
          filtres={<Filtre libelle="Statut" valeur={statutFacture} onChange={setStatutFacture} options={["En attente", "Partielle", "En retard", "Payée"]} />}
          vide={{ titre: "Aucune facture", texte: "Les factures apparaissent ici dès qu'un devis est accepté." }}
        />
      )}

      {onglet === "devis" && (
        <Tableau
          lignes={devis} colonnes={colDevis} cle={(d) => d.id} exportNom="devis" onLigne={(d) => router.push(`/ventes/devis/${d.id}`)}
          texte={(d) => `${d.numero} ${client(d.clientId)}`} rechercher="Rechercher un devis ou un client…"
          filtres={<Filtre libelle="Statut" valeur={statutDevis} onChange={setStatutDevis} options={["Brouillon", "Envoyé", "Accepté", "Refusé"]} />}
          vide={{ titre: "Aucun devis", texte: "Créez votre premier devis.", action: <Bouton icone={Plus} onClick={() => router.push("/ventes/devis/nouveau")}>Nouveau devis</Bouton> }}
        />
      )}

      {onglet === "commandes" && (
        <Tableau
          lignes={commandes} colonnes={colCommandes} cle={(c) => c.id} exportNom="commandes-clients" onLigne={(c) => router.push(`/ventes/commandes/${c.id}`)}
          texte={(c) => `${c.numero} ${client(c.clientId)} ${c.reference}`} rechercher="Rechercher une commande, un client ou une référence…"
          filtres={<Filtre libelle="Statut" valeur={statutCommande} onChange={setStatutCommande} options={["Confirmée", "Livrée partiellement", "Livrée", "Facturée", "Annulée"]} />}
          vide={{ titre: "Aucune commande", texte: "Une commande naît d'un devis accepté. Ouvrez un devis envoyé et cliquez sur « Accepté : créer la commande »." }}
        />
      )}

      {onglet === "livraisons" && (
        <Tableau
          lignes={livraisons} colonnes={colLivraisons} cle={(l) => l.id} exportNom="livraisons" onLigne={(l) => router.push(`/ventes/livraisons/${l.id}`)}
          texte={(l) => `${l.numero} ${client(l.clientId)}`} rechercher="Rechercher un bon de livraison ou un client…"
          vide={{ titre: "Aucune livraison", texte: "Les bons de livraison sont créés depuis les commandes." }}
        />
      )}

      {onglet === "pipeline" && (
        <Kanban<Opportunite, Etape>
          colonnes={ETAPES.map((e) => ({ id: e, libelle: e, total: app.totalCourt(opportunites.filter((o) => o.etape === e).reduce((s, o) => s + app.versVue(o.montant, o.agenceId), 0)) }))}
          elements={opportunites}
          cle={(o) => o.id}
          colonne={(o) => o.etape}
          libelle={(o) => o.titre}
          onDeplacer={(o, etape) => {
            maj((d) => ({ ...d, opportunites: d.opportunites.map((x) => (x.id === o.id ? { ...x, etape } : x)) }));
            toast(`« ${o.titre} » déplacée vers ${etape}.`);
          }}
          carte={(o) => (
            <>
              <div className="flex items-start gap-1">
                <p className="flex-1 pr-1 text-sm font-medium text-slate-900">{o.titre}</p>
                <button type="button" onClick={() => setOpportunite(o)} aria-label={`Modifier « ${o.titre} »`} className="-mr-1 -mt-1 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
              <p className="mt-0.5 text-sm text-slate-500">{client(o.clientId)}</p>
              <p className="mt-2 font-display text-lg font-semibold tabular-nums text-slate-900">{app.argentCourt(o.montant, o.agenceId)}</p>
              <p className="mt-0.5 text-xs text-slate-500">{o.commercial}{app.consolide && ` · ${app.nomAgence(o.agenceId)}`}</p>
            </>
          )}
        />
      )}

      {onglet === "clients" && (
        <Tableau
          lignes={clients} colonnes={colClients} cle={(c) => c.id} exportNom="clients" onLigne={(c) => router.push(`/ventes/clients/${c.id}`)}
          texte={(c) => `${c.nom} ${c.secteur} ${c.contact}`} rechercher="Rechercher un client…"
          vide={{ titre: "Aucun client", texte: "Ajoutez votre premier client.", action: <Bouton icone={Plus} onClick={() => setForm(true)}>Client</Bouton> }}
        />
      )}

      <ModaleEncaissement facture={encaissement} onFermer={() => setEncaissement(null)} />

      <FicheClient client={form ? "nouveau" : null} onFermer={() => setForm(false)} onEnregistre={(id) => router.push(`/ventes/clients/${id}`)} />
      <FicheOpportunite opportunite={opportunite} onFermer={() => setOpportunite(null)} />
    </>
  );
}
