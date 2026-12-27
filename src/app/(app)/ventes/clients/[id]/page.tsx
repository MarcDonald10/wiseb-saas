"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, Banknote, FileText, Mail, MapPin, Pencil, Phone, Plus, Receipt, Target, TrendingUp, Wallet } from "lucide-react";
import { FicheClient as ModaleClient } from "@/components/fiches";
import { TODAY, addDays, date, diffDays, nombre } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { Devis, Facture } from "@/lib/types";
import { Tableau, type Colonne } from "@/components/tableau";
import { Avatar, Badge, Bouton, Carte, EtatVide, Indicateur, Onglets, Retour, cn } from "@/components/ui";

type Onglet = "historique" | "factures" | "devis" | "contacts";

export default function FicheClient() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const app = useApp();
  const { data } = app;
  const [onglet, setOnglet] = useState<Onglet>("historique");
  const [edition, setEdition] = useState(false);
  const c = data.clients.find((x) => x.id === id);

  if (!c || !app.agencesVisibles.some((a) => a.id === c.agenceId)) {
    return (
      <>
        <Retour href="/ventes">Ventes</Retour>
        <Carte><EtatVide titre="Client introuvable" texte="Ce client n'existe pas ou dépend d'une agence hors de votre périmètre." /></Carte>
      </>
    );
  }

  const factures = data.factures.filter((f) => f.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const devis = data.devis.filter((d) => d.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const opportunites = data.opportunites.filter((o) => o.clientId === c.id && o.etape !== "Gagné");
  const ca12 = factures.filter((f) => f.date >= addDays(TODAY, -365)).reduce((s, f) => s + f.montant, 0);
  const encours = factures.reduce((s, f) => s + f.montant - f.paye, 0);
  const retard = factures.filter((f) => f.statut === "En retard");
  const delais = factures.filter((f) => f.paiements.length).map((f) => diffDays(f.date, f.paiements.at(-1)!.date));
  const delaiMoyen = delais.length ? Math.round(delais.reduce((s, d) => s + d, 0) / delais.length) : null;
  const devisOuverts = devis.filter((d) => d.statut === "Envoyé" || d.statut === "Brouillon");

  // Historique : tous les événements du client, du plus récent au plus ancien.
  const evenements = [
    ...devis.map((d) => ({ date: d.date, icone: FileText, titre: `Devis ${d.numero} · ${d.statut.toLowerCase()}`, montant: d.montant, href: `/ventes/devis/${d.id}` })),
    ...factures.map((f) => ({ date: f.date, icone: Receipt, titre: `Facture ${f.numero} émise`, montant: f.montant, href: `/ventes/factures/${f.id}` })),
    ...factures.flatMap((f) => f.paiements.map((p) => ({ date: p.date, icone: Banknote, titre: `Paiement ${p.moyen} reçu · ${f.numero}`, montant: p.montant, href: `/ventes/factures/${f.id}`, encaisse: true }))),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const colFactures: Colonne<Facture>[] = [
    { id: "numero", titre: "Facture", cellule: (f) => <span className="whitespace-nowrap font-medium text-slate-900">{f.numero}</span>, valeur: (f) => f.numero },
    { id: "date", titre: "Date", cellule: (f) => date(f.date), valeur: (f) => f.date },
    { id: "echeance", titre: "Échéance", cellule: (f) => date(f.echeance), valeur: (f) => f.echeance, secondaire: true },
    { id: "montant", titre: "Montant", cellule: (f) => app.argent(f.montant, f.agenceId), valeur: (f) => f.montant, droite: true },
    { id: "reste", titre: "Reste dû", cellule: (f) => (f.montant - f.paye ? nombre(f.montant - f.paye) : "—"), valeur: (f) => f.montant - f.paye, droite: true },
    { id: "statut", titre: "Statut", cellule: (f) => <Badge>{f.statut}</Badge>, valeur: (f) => f.statut },
  ];
  const colDevis: Colonne<Devis>[] = [
    { id: "numero", titre: "Devis", cellule: (d) => <span className="whitespace-nowrap font-medium text-slate-900">{d.numero}</span>, valeur: (d) => d.numero },
    { id: "date", titre: "Date", cellule: (d) => date(d.date), valeur: (d) => d.date },
    { id: "validite", titre: "Valable jusqu'au", cellule: (d) => date(d.validite), valeur: (d) => d.validite, secondaire: true },
    { id: "montant", titre: "Montant TTC", cellule: (d) => app.argent(d.montant, d.agenceId), valeur: (d) => d.montant, droite: true },
    { id: "statut", titre: "Statut", cellule: (d) => <Badge>{d.statut}</Badge>, valeur: (d) => d.statut },
  ];

  return (
    <>
      <Retour href="/ventes">Ventes</Retour>
      <div className="monte mb-7 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-700 font-display text-xl font-semibold text-accent-300">
            {c.nom.split(" ").filter((m) => m.length > 2).slice(0, 2).map((m) => m[0]).join("")}
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">{c.secteur} · {app.nomAgence(c.agenceId)}</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-slate-900 sm:text-4xl">{c.nom}</h1>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden />{c.adresse}</span>
              <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" aria-hidden />{c.telephone}</span>
              <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" aria-hidden />{c.email}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Bouton variante="secondaire" icone={Pencil} onClick={() => setEdition(true)}>Modifier</Bouton>
          <Bouton icone={Plus} onClick={() => router.push(`/ventes/devis/nouveau?client=${c.id}`)}>Nouveau devis</Bouton>
        </div>
      </div>
      <ModaleClient client={edition ? c : null} onFermer={() => setEdition(false)} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur libelle="Facturé sur 12 mois" valeur={app.argentCourt(ca12, c.agenceId).split(" ")[0]} unite={app.argentCourt(ca12, c.agenceId).split(" ").slice(1).join(" ")} detail={`${factures.length} factures au total`} icone={TrendingUp} />
        <Indicateur libelle="Encours" valeur={app.argentCourt(encours, c.agenceId).split(" ")[0]} unite={app.argentCourt(encours, c.agenceId).split(" ").slice(1).join(" ")} detail={retard.length ? `dont ${app.argentCourt(retard.reduce((s, f) => s + f.montant - f.paye, 0), c.agenceId)} en retard` : "aucun retard"} icone={Wallet} alerte={retard.length > 0} />
        <Indicateur libelle="Délai moyen de paiement" valeur={delaiMoyen === null ? "—" : `${delaiMoyen}`} unite={delaiMoyen === null ? undefined : "jours"} detail="de l'émission au règlement" icone={Banknote} />
        <Indicateur libelle="En cours" valeur={`${devisOuverts.length}`} unite="devis" detail={`${opportunites.length} opportunité${opportunites.length > 1 ? "s" : ""} · ${app.argentCourt(opportunites.reduce((s, o) => s + o.montant, 0), c.agenceId)}`} icone={Target} />
      </div>

      {retard.length > 0 && (
        <p className="mt-5 flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-inset ring-rose-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {retard.length} facture{retard.length > 1 ? "s" : ""} en retard : {retard.map((f) => f.numero).join(", ")}. Pensez à relancer avant tout nouveau devis.
        </p>
      )}

      <div className="mt-7">
        <Onglets
          valeur={onglet}
          onChange={setOnglet}
          onglets={[
            { id: "historique", libelle: "Historique", compte: evenements.length },
            { id: "factures", libelle: "Factures", compte: factures.length },
            { id: "devis", libelle: "Devis", compte: devis.length },
            { id: "contacts", libelle: "Contacts", compte: c.contacts.length },
          ]}
        />
      </div>

      {onglet === "historique" && (
        <Carte>
          {evenements.length === 0 ? (
            <EtatVide titre="Aucun échange" texte="Les devis, factures et paiements de ce client apparaîtront ici." />
          ) : (
            <ol className="relative px-6 py-5">
              <span aria-hidden className="absolute bottom-8 left-[2.45rem] top-8 w-px bg-slate-200" />
              {evenements.slice(0, 25).map((e, i) => (
                <li key={i} className="relative flex items-center gap-4 py-2.5">
                  <span className={cn("z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-paper", "encaisse" in e ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600")}>
                    <e.icone className="h-4 w-4" aria-hidden />
                  </span>
                  <Link href={e.href} className="min-w-0 flex-1 text-sm text-slate-800 hover:underline">{e.titre}</Link>
                  <span className={cn("shrink-0 text-sm tabular-nums", "encaisse" in e ? "font-semibold text-brand-700" : "text-slate-700")}>{"encaisse" in e ? "+" : ""}{nombre(e.montant)}</span>
                  <span className="hidden w-24 shrink-0 text-right text-xs text-slate-500 sm:block">{date(e.date)}</span>
                </li>
              ))}
            </ol>
          )}
        </Carte>
      )}
      {onglet === "factures" && (
        <Tableau lignes={factures} colonnes={colFactures} cle={(f) => f.id} onLigne={(f) => router.push(`/ventes/factures/${f.id}`)} vide={{ titre: "Aucune facture" }} />
      )}
      {onglet === "devis" && (
        <Tableau lignes={devis} colonnes={colDevis} cle={(d) => d.id} onLigne={(d) => router.push(`/ventes/devis/${d.id}`)}
          vide={{ titre: "Aucun devis", action: <Bouton icone={Plus} onClick={() => router.push(`/ventes/devis/nouveau?client=${c.id}`)}>Nouveau devis</Bouton> }} />
      )}
      {onglet === "contacts" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {c.contacts.map((k, i) => (
            <Carte key={k.email + i} className="p-5">
              <div className="flex items-center gap-3">
                <Avatar nom={k.nom} />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{k.nom}</p>
                  <p className="text-sm text-slate-500">{k.fonction}</p>
                </div>
                {i === 0 && <span className="ml-auto"><Badge ton="vert">Principal</Badge></span>}
              </div>
              <p className="mt-4 flex items-center gap-2 text-sm text-slate-700"><Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden />{k.telephone}</p>
              <p className="mt-1 flex items-center gap-2 break-all text-sm text-slate-700"><Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />{k.email}</p>
            </Carte>
          ))}
        </div>
      )}
    </>
  );
}
