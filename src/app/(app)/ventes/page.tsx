"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { date } from "@/lib/format";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { Client, Devis, Etape, Facture, Opportunite } from "@/lib/types";
import { useChampAgence, useColonneAgence } from "@/components/agence";
import { Kanban } from "@/components/kanban";
import { Filtre, Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, EnTete, FormulaireModale, Onglets } from "@/components/ui";
import { ModaleEncaissement } from "@/components/vente";

type Onglet = "factures" | "devis" | "pipeline" | "clients";
const ETAPES: Etape[] = ["Prospect", "Qualifié", "Proposition", "Négociation", "Gagné"];

export default function Ventes() {
  const app = useApp();
  const { data, maj, toast } = app;
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>("factures");
  const [form, setForm] = useState(false);
  const [statutFacture, setStatutFacture] = useState("");
  const [statutDevis, setStatutDevis] = useState("");
  const [encaissement, setEncaissement] = useState<Facture | null>(null);

  const champAgence = useChampAgence();
  const client = (id: string) => data.clients.find((c) => c.id === id)?.nom ?? "—";
  const clients = app.filtrer(data.clients);
  const devis = app.filtrer(data.devis).filter((d) => !statutDevis || d.statut === statutDevis).sort((a, b) => b.date.localeCompare(a.date));
  const factures = app.filtrer(data.factures).filter((f) => !statutFacture || f.statut === statutFacture).sort((a, b) => b.date.localeCompare(a.date));
  const opportunites = app.filtrer(data.opportunites);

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
              <p className="pr-4 text-sm font-medium text-slate-900">{o.titre}</p>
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

      <FormulaireModale
        titre="Nouveau client" ouverte={form} onFermer={() => setForm(false)} libelleValider="Ajouter le client"
        champs={[
          { nom: "nom", libelle: "Raison sociale" },
          { nom: "secteur", libelle: "Secteur d'activité" },
          champAgence,
          { nom: "adresse", libelle: "Adresse", placeholder: "Quartier, ville" },
          { nom: "contact", libelle: "Nom du contact principal" },
          { nom: "telephone", libelle: "Téléphone", requis: false, placeholder: "+237 6…" },
          { nom: "email", libelle: "E-mail", requis: false },
        ]}
        onValider={(v) => {
          const id = nouvelId("cl");
          maj((d) => ({
            ...d,
            clients: [{
              id, agenceId: v.agenceId, nom: v.nom, secteur: v.secteur, ville: d.agences.find((a) => a.id === v.agenceId)?.ville ?? "", adresse: v.adresse,
              contact: v.contact, telephone: v.telephone || "—", email: v.email || "—",
              contacts: [{ nom: v.contact, fonction: "Contact principal", telephone: v.telephone || "—", email: v.email || "—" }],
            }, ...d.clients],
          }));
          setForm(false);
          toast(`Client « ${v.nom} » ajouté.`);
          router.push(`/ventes/clients/${id}`);
        }}
      />
    </>
  );
}
