"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle, Boxes, CalendarClock, Cog, Factory, Gauge, MonitorSmartphone, PackageSearch, Plus, Search, ShoppingCart, Wrench,
} from "lucide-react";
import { calculerBesoins, creerOF } from "@/lib/actions";
import { avancementOF, chargePostes, coutReelOF, coutStandard, enRetardOF } from "@/lib/calculs";
import { TODAY, addDays, dateCourte, date, decimal, maintenant, nombre, pct } from "@/lib/format";
import { nouvelId, numeroSuivant } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { OrdreFabrication } from "@/lib/types";
import { TON_OF } from "@/components/production";
import { useColonneAgence } from "@/components/agence";
import { Filtre, Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, EnTete, EtatVide, Indicateur, Modale, Onglets, Progression, TitreCarte, cn } from "@/components/ui";

type Onglet = "ordres" | "planning" | "besoins" | "couts" | "tracabilite";

export default function Production() {
  return (
    <Suspense fallback={null}>
      <PageProduction />
    </Suspense>
  );
}

function PageProduction() {
  const app = useApp();
  const { data, maj, toast } = app;
  const router = useRouter();
  const params = useSearchParams();
  const [onglet, setOnglet] = useState<Onglet>("ordres");
  const [statut, setStatut] = useState("");
  const [creation, setCreation] = useState<null | { articleId?: string; quantite?: number; devisId?: string; agenceId?: string; origine?: OrdreFabrication["origine"] }>(() => {
    const devisId = params.get("devis");
    if (!devisId) return null;
    const d = data.devis.find((x) => x.id === devisId);
    const ligne = d?.lignes.find((l) => l.articleId && data.fichesProduit.some((f) => f.articleId === l.articleId));
    return d && ligne ? { articleId: ligne.articleId!, quantite: ligne.quantite, devisId, agenceId: d.agenceId, origine: "Commande client" } : null;
  });

  const ordres = app.filtrer(data.ordresFabrication).filter((o) => !statut || o.statut === statut).sort((a, b) => b.debut.localeCompare(a.debut));
  const tous = app.filtrer(data.ordresFabrication);
  const enCours = tous.filter((o) => o.statut === "En cours" || o.statut === "Lancé");
  const retards = tous.filter(enRetardOF);
  const termines30 = tous.filter((o) => o.termineLe && o.termineLe >= addDays(TODAY, -30));
  const produits = termines30.reduce((s, o) => s + o.qteProduite, 0);
  const rebuts = termines30.reduce((s, o) => s + o.operations.reduce((t, x) => t + x.qteRebut, 0), 0);
  const charge = useMemo(() => chargePostes(data, 4, app.dansPerimetre), [data, app.dansPerimetre]);
  const saturation = charge.postes.reduce((m, p) => Math.max(m, p.capacite[0] ? p.charge[0] / p.capacite[0] : 0), 0);
  const besoins = useMemo(() => calculerBesoins(data, app.dansPerimetre), [data, app.dansPerimetre]);
  const article = (id: string) => data.articles.find((a) => a.id === id);

  const colOrdres: Colonne<OrdreFabrication>[] = [
    {
      id: "numero", titre: "Ordre", valeur: (o) => o.numero,
      cellule: (o) => (<><span className="block whitespace-nowrap font-medium text-slate-900">{o.numero}</span>{o.priorite === "Urgente" && <span className="text-xs font-medium text-rose-700">Urgent</span>}</>),
    },
    { id: "produit", titre: "Produit", cellule: (o) => <span><span className="block text-slate-900">{article(o.articleId)?.nom}</span><span className="text-xs text-slate-500">{o.origine}</span></span>, valeur: (o) => article(o.articleId)?.nom ?? "" },
    ...useColonneAgence<OrdreFabrication>(),
    { id: "quantite", titre: "Quantité", cellule: (o) => <span className="tabular-nums">{o.qteProduite && o.statut !== "En cours" ? `${o.qteProduite} / ${o.quantite}` : o.quantite}</span>, valeur: (o) => o.quantite, droite: true },
    { id: "dates", titre: "Période", cellule: (o) => <span className={cn("whitespace-nowrap", enRetardOF(o) && "font-medium text-rose-700")}>{dateCourte(o.debut)} → {dateCourte(o.fin)}</span>, valeur: (o) => o.fin, secondaire: true },
    { id: "avancement", titre: "Avancement", cellule: (o) => <span className="flex min-w-24 items-center gap-2"><span className="flex-1"><Progression valeur={o.statut === "Terminé" || o.statut === "Clôturé" ? 1 : avancementOF(o)} alerte={enRetardOF(o)} /></span><span className="w-9 text-right text-xs tabular-nums text-slate-500">{Math.round((o.statut === "Terminé" || o.statut === "Clôturé" ? 1 : avancementOF(o)) * 100)} %</span></span>, valeur: (o) => avancementOF(o), secondaire: true },
    { id: "statut", titre: "Statut", cellule: (o) => <Badge ton={enRetardOF(o) ? "rouge" : TON_OF[o.statut]}>{enRetardOF(o) ? "En retard" : o.statut}</Badge>, valeur: (o) => o.statut },
  ];

  return (
    <>
      <EnTete
        titre="Production"
        description="Ordres de fabrication, charge des ateliers, besoins en composants, coûts réels et traçabilité des lots."
        action={
          <>
            <Link href="/production/produits" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-300 bg-paper px-5 text-sm font-medium text-slate-800 hover:bg-slate-50"><Boxes className="h-4 w-4" aria-hidden />Fiches produits</Link>
            <Link href="/production/postes" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-300 bg-paper px-5 text-sm font-medium text-slate-800 hover:bg-slate-50"><Cog className="h-4 w-4" aria-hidden />Postes et paramètres</Link>
            {app.droit("production.lancer") && <Bouton icone={Plus} onClick={() => setCreation({})}>Nouvel ordre</Bouton>}
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur libelle="Fabrications en cours" valeur={`${enCours.length}`} detail={`${tous.filter((o) => o.statut === "Planifié").length} planifiées`} icone={Factory} />
        <Indicateur libelle="En retard" valeur={`${retards.length}`} detail="date de fin dépassée" icone={AlertTriangle} alerte={retards.length > 0} />
        <Indicateur libelle="Taux de rebut · 30 jours" valeur={produits + rebuts ? pct(rebuts / (produits + rebuts)).replace(" %", "") : "0"} unite="%" detail={`${produits} produits bons, ${rebuts} rebuts`} icone={Gauge} alerte={produits + rebuts > 0 && rebuts / (produits + rebuts) > 0.05} />
        <Indicateur libelle="Poste le plus chargé" valeur={`${Math.round(saturation * 100)}`} unite="%" detail="de la capacité cette semaine" icone={CalendarClock} alerte={saturation > 1} jauge={Math.min(1, saturation)} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Onglets
          valeur={onglet}
          onChange={setOnglet}
          onglets={[
            { id: "ordres", libelle: "Ordres de fabrication", compte: enCours.length },
            { id: "planning", libelle: "Planning de charge" },
            { id: "besoins", libelle: "Besoins", compte: besoins.fabriquer.length + besoins.acheter.length },
            { id: "couts", libelle: "Coûts" },
            { id: "tracabilite", libelle: "Traçabilité" },
          ]}
        />
        {app.peut("atelier") && <Link href="/atelier" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-brand-700 underline-offset-4 hover:underline"><MonitorSmartphone className="h-4 w-4" aria-hidden />Ouvrir l&apos;écran atelier</Link>}
      </div>

      {onglet === "ordres" && (
        <Tableau
          lignes={ordres} colonnes={colOrdres} cle={(o) => o.id} exportNom="ordres-de-fabrication" onLigne={(o) => router.push(`/production/ordres/${o.id}`)}
          texte={(o) => `${o.numero} ${article(o.articleId)?.nom} ${o.lot ?? ""}`} rechercher="Ordre, produit ou lot…"
          filtres={<Filtre libelle="Statut" valeur={statut} onChange={setStatut} options={["Planifié", "Lancé", "En cours", "Terminé", "Clôturé", "Annulé"]} />}
          vide={{ titre: "Aucun ordre de fabrication", texte: "Créez un ordre depuis une commande client ou un stock trop bas.", action: app.droit("production.lancer") ? <Bouton icone={Plus} onClick={() => setCreation({})}>Nouvel ordre</Bouton> : undefined }}
        />
      )}

      {onglet === "planning" && <Planning charge={charge} />}
      {onglet === "besoins" && <Besoins besoins={besoins} onFabriquer={(b) => setCreation({ articleId: b.articleId, quantite: b.quantite, agenceId: b.agenceId, origine: "Stock sous le seuil" })} />}
      {onglet === "couts" && <Couts />}
      {onglet === "tracabilite" && <Tracabilite />}

      <Modale titre="Nouvel ordre de fabrication" ouverte={!!creation} onFermer={() => setCreation(null)}>
        {creation && (
          <FormOrdre
            initial={creation}
            onAnnuler={() => setCreation(null)}
            onValider={(v) => {
              const { of } = creerOF(data, { ...v, par: app.user!.nom, date: maintenant() });
              maj((d) => ({ ...d, ordresFabrication: [...d.ordresFabrication, of] }));
              setCreation(null);
              toast(`Ordre ${of.numero} créé. Vérifiez les composants avant de le lancer.`);
              router.push(`/production/ordres/${of.id}`);
            }}
          />
        )}
      </Modale>
    </>
  );
}

/* ---------- Création d'un ordre ---------- */

function FormOrdre({ initial, onValider, onAnnuler }: {
  initial: { articleId?: string; quantite?: number; devisId?: string; agenceId?: string; origine?: OrdreFabrication["origine"] };
  onValider: (v: { articleId: string; quantite: number; agenceId: string; entrepotId: string; debut: string; origine: OrdreFabrication["origine"]; devisId: string | null; priorite: OrdreFabrication["priorite"] }) => void;
  onAnnuler: () => void;
}) {
  const app = useApp();
  const { data } = app;
  const fiches = data.fichesProduit;
  const agencesAtelier = app.agencesVisibles.filter((a) => data.postes.some((p) => p.agenceId === a.id && p.actif));
  const agences = agencesAtelier.length ? agencesAtelier : app.agencesVisibles;
  const [articleId, setArticleId] = useState(initial.articleId ?? fiches[0]?.articleId ?? "");
  const [quantite, setQuantite] = useState(String(initial.quantite ?? fiches.find((f) => f.articleId === (initial.articleId ?? fiches[0]?.articleId))?.lotEconomique ?? 1));
  const [agenceId, setAgenceId] = useState(initial.agenceId && agences.some((a) => a.id === initial.agenceId) ? initial.agenceId : agences[0]?.id ?? "");
  const entrepots = data.entrepots.filter((e) => e.agenceId === agenceId);
  const [entrepotId, setEntrepotId] = useState(entrepots[0]?.id ?? "");
  const [debut, setDebut] = useState(TODAY);
  const [origine, setOrigine] = useState<OrdreFabrication["origine"]>(initial.origine ?? "Manuel");
  const [devisId, setDevisId] = useState(initial.devisId ?? "");
  const [priorite, setPriorite] = useState<OrdreFabrication["priorite"]>("Normale");
  const [soumis, setSoumis] = useState(false);
  const fiche = fiches.find((f) => f.articleId === articleId);
  const q = Number(quantite);
  const devisAvecProduit = app.filtrer(data.devis).filter((d) => (d.statut === "Accepté" || d.statut === "Envoyé") && d.lignes.some((l) => l.articleId === articleId));
  const entrepotValide = entrepots.some((e) => e.id === entrepotId) ? entrepotId : entrepots[0]?.id ?? "";
  const cout = fiche ? coutStandard(data, articleId) : null;

  if (!fiches.length) return <EtatVide titre="Aucune fiche produit" texte="Créez d'abord la fiche d'un produit fabriqué." action={<Link href="/production/produits" className="text-sm font-medium text-brand-700 underline">Fiches produits</Link>} />;

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setSoumis(true); if (q > 0 && entrepotValide) onValider({ articleId, quantite: q, agenceId, entrepotId: entrepotValide, debut, origine, devisId: origine === "Commande client" && devisId ? devisId : null, priorite }); }} className="space-y-4">
      <ChampLibre libelle="Produit à fabriquer">
        <select value={articleId} onChange={(e) => { setArticleId(e.target.value); setQuantite(String(fiches.find((f) => f.articleId === e.target.value)?.lotEconomique ?? 1)); }} className={cn(CLASSE_CHAMP, "border-slate-300")}>
          {fiches.map((f) => { const a = data.articles.find((x) => x.id === f.articleId); return <option key={f.articleId} value={f.articleId}>{a?.ref} · {a?.nom}</option>; })}
        </select>
      </ChampLibre>
      <div className="grid grid-cols-2 gap-3">
        <ChampLibre libelle="Quantité" erreur={soumis && !(q > 0) ? "Quantité supérieure à 0." : null} aide={fiche ? `Lot économique : ${fiche.lotEconomique}` : undefined}>
          <input inputMode="numeric" value={quantite} onChange={(e) => setQuantite(e.target.value.replace(/\D/g, ""))} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        <ChampLibre libelle="Début" aide={fiche ? `Fin prévue le ${date(addDays(debut, fiche.delaiJours))}` : undefined}>
          <input type="date" value={debut} min={TODAY} onChange={(e) => setDebut(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ChampLibre libelle="Atelier (agence)">
          <select value={agenceId} onChange={(e) => { setAgenceId(e.target.value); setEntrepotId(""); }} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            {agences.map((a) => <option key={a.id} value={a.id}>{a.nom}</option>)}
          </select>
        </ChampLibre>
        <ChampLibre libelle="Entrepôt (composants et produit fini)">
          <select value={entrepotValide} onChange={(e) => setEntrepotId(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            {entrepots.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
          </select>
        </ChampLibre>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ChampLibre libelle="Origine">
          <select value={origine} onChange={(e) => setOrigine(e.target.value as OrdreFabrication["origine"])} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            {(["Manuel", "Commande client", "Stock sous le seuil"] as const).map((o) => <option key={o}>{o}</option>)}
          </select>
        </ChampLibre>
        <ChampLibre libelle="Priorité">
          <select value={priorite} onChange={(e) => setPriorite(e.target.value as OrdreFabrication["priorite"])} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            <option>Normale</option><option>Urgente</option>
          </select>
        </ChampLibre>
      </div>
      {origine === "Commande client" && (
        <ChampLibre libelle="Commande client (devis)" aide={devisAvecProduit.length ? undefined : "Aucun devis envoyé ou accepté ne contient ce produit."}>
          <select value={devisId} onChange={(e) => setDevisId(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            <option value="">Sans lien</option>
            {devisAvecProduit.map((d) => <option key={d.id} value={d.id}>{d.numero} · {data.clients.find((c) => c.id === d.clientId)?.nom}</option>)}
          </select>
        </ChampLibre>
      )}
      {cout && q > 0 && (
        <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
          Coût standard : <strong className="text-slate-900">{app.argent(cout.total, agenceId)}</strong> par unité, soit <strong className="text-slate-900">{app.argent(cout.total * q, agenceId)}</strong> pour {q}.
        </p>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit">Créer l&apos;ordre</Bouton>
      </div>
    </form>
  );
}

/* ---------- Planning de charge ---------- */

function Planning({ charge }: { charge: ReturnType<typeof chargePostes> }) {
  const app = useApp();
  const { data } = app;
  const ordres = app.filtrer(data.ordresFabrication).filter((o) => !["Clôturé", "Annulé"].includes(o.statut) && o.fin >= addDays(TODAY, -7)).sort((a, b) => a.debut.localeCompare(b.debut));
  const debut = charge.lundis[0];
  const jours = 28;
  const x = (iso: string) => Math.min(100, Math.max(0, ((new Date(`${iso}T00:00:00Z`).getTime() - new Date(`${debut}T00:00:00Z`).getTime()) / 86400000 / jours) * 100));
  return (
    <div className="space-y-6">
      <Carte>
        <TitreCarte titre="Charge des postes" aide="Heures restantes à réaliser, comparées aux heures disponibles, sur 4 semaines" />
        {charge.postes.length === 0 ? <p className="px-6 py-8 text-sm text-slate-500">Aucun poste dans ce périmètre.</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                  <th scope="col" className="px-6 py-2.5 text-left font-semibold">Poste</th>
                  {charge.lundis.map((l, i) => <th key={l} scope="col" className="px-3 py-2.5 text-left font-semibold">{i === 0 ? "Cette semaine" : `Sem. du ${dateCourte(l)}`}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {charge.postes.map(({ poste, charge: c, capacite }) => (
                  <tr key={poste.id}>
                    <th scope="row" className="px-6 py-3 text-left font-normal">
                      <span className="block font-medium text-slate-900">{poste.nom}</span>
                      <span className="text-xs text-slate-500">{poste.atelier} · {poste.capacite} h/jour</span>
                    </th>
                    {c.map((h, i) => {
                      const taux = capacite[i] ? h / capacite[i] : h > 0 ? 2 : 0;
                      return (
                        <td key={i} className="px-3 py-3 align-middle">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 rounded-full bg-slate-100">
                              <div className={cn("h-2 rounded-full", taux > 1 ? "bg-rose-500" : taux > 0.85 ? "bg-accent-400" : "bg-brand-500")} style={{ width: `${Math.min(100, taux * 100)}%` }} />
                            </div>
                            <span className={cn("w-10 text-right text-xs tabular-nums", taux > 1 ? "font-semibold text-rose-700" : "text-slate-600")}>{Math.round(taux * 100)} %</span>
                          </div>
                          <span className="text-[11px] text-slate-500">{decimal(h)} h / {capacite[i]} h</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-6 py-4 text-xs text-slate-500">Au-delà de 100 %, le poste est saturé : décalez un ordre, ajoutez une équipe ou augmentez la capacité dans les paramètres.</p>
      </Carte>

      <Carte>
        <TitreCarte titre="Ordres sur 4 semaines" aide={`Du ${date(debut)} au ${date(addDays(debut, jours - 1))}`} />
        <div className="mt-4 px-6 pb-6">
          <div className="relative mb-2 ml-56 hidden h-5 text-[11px] text-slate-500 md:block">
            {charge.lundis.map((l) => <span key={l} className="absolute border-l border-slate-300 pl-1" style={{ left: `${x(l)}%` }}>{dateCourte(l)}</span>)}
          </div>
          <ul className="space-y-2">
            {ordres.map((o) => {
              const a = data.articles.find((x) => x.id === o.articleId);
              const g = x(o.debut);
              const l = Math.max(2, x(addDays(o.fin, 1)) - g);
              return (
                <li key={o.id} className="grid items-center gap-2 md:grid-cols-[14rem_1fr]">
                  <Link href={`/production/ordres/${o.id}`} className="min-w-0 truncate text-sm hover:underline"><span className="font-mono text-xs text-slate-500">{o.numero}</span> <span className="text-slate-800">{a?.nom}</span></Link>
                  <div className="relative h-7 rounded-md bg-slate-100/80">
                    <span aria-hidden className="absolute inset-y-0 w-0.5 bg-rose-500" style={{ left: `${x(TODAY)}%` }} />
                    <span className={cn("absolute inset-y-1 flex items-center overflow-hidden rounded px-2 text-[11px] font-medium",
                      o.statut === "Terminé" ? "bg-brand-500 text-white" : enRetardOF(o) ? "bg-rose-500 text-white" : o.statut === "Planifié" ? "bg-slate-300 text-slate-700" : "bg-accent-400 text-ink")}
                      style={{ left: `${g}%`, width: `${l}%` }} title={`${date(o.debut)} → ${date(o.fin)}`}>
                      <span className="truncate">{o.quantite} u · {o.statut}</span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </Carte>
    </div>
  );
}

/* ---------- Besoins ---------- */

function Besoins({ besoins, onFabriquer }: { besoins: ReturnType<typeof calculerBesoins>; onFabriquer: (b: ReturnType<typeof calculerBesoins>["fabriquer"][number]) => void }) {
  const app = useApp();
  const { data, maj, toast } = app;
  const article = (id: string) => data.articles.find((a) => a.id === id);
  const peutLancer = app.droit("production.lancer");
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Carte>
        <TitreCarte titre="Fabrications proposées" aide="Produits finis sous leur seuil de stock, en tenant compte des ordres déjà ouverts" />
        {besoins.fabriquer.length === 0 ? <p className="px-6 py-8 text-sm text-slate-500">Aucun produit fini sous son seuil.</p> : (
          <ul className="mt-3 divide-y divide-slate-100 pb-2">
            {besoins.fabriquer.map((b) => (
              <li key={b.articleId + b.entrepotId} className="flex flex-wrap items-center gap-3 px-6 py-3">
                <Factory className="h-4 w-4 shrink-0 text-accent-500" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{article(b.articleId)?.nom}</p>
                  <p className="text-xs text-slate-500">{data.entrepots.find((e) => e.id === b.entrepotId)?.nom} · {b.raison}</p>
                </div>
                <span className="text-sm font-semibold tabular-nums">{b.quantite}</span>
                {peutLancer && <Bouton variante="secondaire" taille="sm" onClick={() => onFabriquer(b)}>Créer l&apos;ordre</Bouton>}
              </li>
            ))}
          </ul>
        )}
      </Carte>
      <Carte>
        <TitreCarte titre="Composants à commander" aide="Pour les ordres planifiés : besoin, moins le disponible et les commandes fournisseurs en cours" />
        {besoins.acheter.length === 0 ? <p className="px-6 py-8 text-sm text-slate-500">Tous les composants des ordres planifiés sont couverts.</p> : (
          <ul className="mt-3 divide-y divide-slate-100 pb-2">
            {besoins.acheter.map((b) => (
              <li key={b.articleId + b.entrepotId} className="flex flex-wrap items-center gap-3 px-6 py-3">
                {b.fabrique ? <Wrench className="h-4 w-4 shrink-0 text-brand-600" aria-hidden /> : <ShoppingCart className="h-4 w-4 shrink-0 text-rose-600" aria-hidden />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{article(b.articleId)?.nom}</p>
                  <p className="text-xs text-slate-500">Besoin {decimal(b.besoin, 2)} · disponible {b.disponible} · en commande {b.enCommande} · {b.ordres.join(", ")}</p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-rose-700">−{b.manque}</span>
                {b.fabrique ? (
                  peutLancer && <Bouton variante="secondaire" taille="sm" onClick={() => onFabriquer({ articleId: b.articleId, agenceId: b.agenceId, entrepotId: b.entrepotId, quantite: b.manque, raison: "" })}>Fabriquer</Bouton>
                ) : app.peut("achats") && (
                  <Bouton variante="secondaire" taille="sm" onClick={() => {
                    const numero = numeroSuivant("DA", b.agenceId, data.demandesAchat);
                    maj((d) => ({ ...d, demandesAchat: [{ id: nouvelId("da"), numero, agenceId: b.agenceId, articleId: b.articleId, quantite: b.manque, origine: "Besoin de production" as const, statut: "À valider" as const, date: TODAY, demandeur: app.user!.nom }, ...d.demandesAchat] }));
                    toast(`Demande d'achat ${numero} créée pour ${b.manque} ${article(b.articleId)?.unite}.`);
                  }}>Demander l&apos;achat</Bouton>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="px-6 pb-5 text-xs text-slate-500">Les sous-ensembles fabriqués (icône clé) donnent lieu à un ordre de fabrication plutôt qu&apos;à un achat.</p>
      </Carte>
    </div>
  );
}

/* ---------- Coûts ---------- */

function Couts() {
  const app = useApp();
  const { data } = app;
  const ordres = app.filtrer(data.ordresFabrication).filter((o) => o.qteProduite > 0);
  const lignes = data.fichesProduit.map((f) => {
    const a = data.articles.find((x) => x.id === f.articleId)!;
    const std = coutStandard(data, f.articleId).total;
    const ofs = ordres.filter((o) => o.articleId === f.articleId);
    const totalReel = ofs.reduce((s, o) => s + coutReelOF(data, o).total, 0);
    const qte = ofs.reduce((s, o) => s + o.qteProduite, 0);
    const reel = qte ? totalReel / qte : null;
    return { a, std, reel, qte, nOF: ofs.length, marge: reel !== null ? (a.prixVente - reel) / a.prixVente : (a.prixVente - std) / a.prixVente };
  });
  return (
    <div className="space-y-6">
      <Carte className="overflow-hidden">
        <TitreCarte titre="Coût de revient par produit" aide="Coût standard de la fiche produit, comparé au coût réel moyen des fabrications terminées" />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-y border-slate-200/80 bg-slate-50/60 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                <th scope="col" className="px-6 py-2.5 text-left font-semibold">Produit</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Fabriqués</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Coût standard</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Coût réel moyen</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Écart</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Prix de vente</th>
                <th scope="col" className="px-6 py-2.5 text-right font-semibold">Marge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {lignes.map((l) => {
                const ecart = l.reel !== null ? (l.reel - l.std) / l.std : null;
                return (
                  <tr key={l.a.id}>
                    <th scope="row" className="px-6 py-3 text-left font-normal"><Link href={`/production/produits/${l.a.id}`} className="font-medium text-slate-900 hover:underline">{l.a.nom}</Link><span className="block font-mono text-xs text-slate-500">{l.a.ref}</span></th>
                    <td className="px-3 py-3 text-right">{l.qte} <span className="text-xs text-slate-500">({l.nOF} OF)</span></td>
                    <td className="px-3 py-3 text-right">{nombre(l.std)}</td>
                    <td className="px-3 py-3 text-right">{l.reel !== null ? nombre(l.reel) : "—"}</td>
                    <td className={cn("px-3 py-3 text-right font-medium", ecart === null ? "text-slate-400" : ecart > 0.03 ? "text-rose-700" : ecart < -0.03 ? "text-brand-700" : "text-slate-700")}>{ecart === null ? "—" : `${ecart > 0 ? "+" : ""}${pct(ecart)}`}</td>
                    <td className="px-3 py-3 text-right">{nombre(l.a.prixVente)}</td>
                    <td className={cn("px-6 py-3 text-right font-semibold", l.marge < 0.15 ? "text-rose-700" : "text-brand-700")}>{pct(l.marge)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="px-6 py-4 text-xs text-slate-500">
          Méthode actuelle : matière{data.parametresProduction.cout.mainOeuvre ? " + main-d'œuvre" : ""}{data.parametresProduction.cout.machine ? " + machine" : ""} + {data.parametresProduction.cout.fraisGeneraux} % de frais généraux. Modifiable dans <Link href="/production/postes" className="underline">Postes et paramètres</Link>. Montants dans la devise de chaque atelier.
        </p>
      </Carte>
    </div>
  );
}

/* ---------- Traçabilité ---------- */

function Tracabilite() {
  const app = useApp();
  const { data } = app;
  const [q, setQ] = useState("");
  const terme = q.trim().toUpperCase();
  const ordres = app.filtrer(data.ordresFabrication);
  const commeProduit = terme ? ordres.filter((o) => o.lot?.toUpperCase().includes(terme)) : [];
  const commeComposant = terme ? ordres.filter((o) => o.consommations.some((c) => c.lots.some((l) => l.numero.toUpperCase().includes(terme)))) : [];
  const article = (id: string) => data.articles.find((a) => a.id === id);
  const exemples = [...new Set(ordres.filter((o) => o.lot).map((o) => o.lot!).concat(ordres.flatMap((o) => o.consommations.flatMap((c) => c.lots.map((l) => l.numero)))))].slice(0, 6);

  return (
    <div className="space-y-6">
      <Carte className="p-6">
        <label className="relative block max-w-xl">
          <span className="sr-only">Numéro de lot</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Numéro de lot de produit fini ou de composant" className={cn(CLASSE_CHAMP, "h-12 border-slate-300 pl-12 font-mono text-base")} />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          Exemples :
          {exemples.map((x) => <button key={x} type="button" onClick={() => setQ(x)} className="rounded-full border border-slate-300 bg-paper px-2.5 py-0.5 font-mono text-slate-700 hover:border-brand-500">{x}</button>)}
        </div>
      </Carte>

      {terme && commeProduit.length + commeComposant.length === 0 && (
        <Carte><EtatVide icone={PackageSearch} titre="Aucun lot trouvé" texte="Ce numéro n'apparaît dans aucune fabrication de votre périmètre." /></Carte>
      )}

      {commeProduit.map((o) => (
        <Carte key={o.id} className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200/80 bg-brand-50/50 px-6 py-4">
            <Badge ton="vert">Produit fini</Badge>
            <p className="font-mono font-semibold text-slate-900">{o.lot}</p>
            <p className="text-sm text-slate-600">{o.qteProduite} × {article(o.articleId)?.nom}</p>
            <Link href={`/production/ordres/${o.id}`} className="ml-auto text-sm font-medium text-brand-700 underline-offset-4 hover:underline">{o.numero}</Link>
          </div>
          <div className="grid gap-6 p-6 md:grid-cols-2">
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Composants utilisés (traçabilité descendante)</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {o.consommations.map((c) => (
                  <li key={c.articleId} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                    <span className="text-slate-800">{article(c.articleId)?.nom}</span>
                    <span className="text-xs text-slate-500">{decimal(c.consommee, 2)} {article(c.articleId)?.unite}{c.lots.length ? ` · lot ${c.lots.map((l) => l.numero).join(", ")}` : " · suivi sans lot"}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Fabrication</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {o.operations.map((op) => (
                  <li key={op.operationId} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                    <span className="text-slate-800">{op.nom}</span>
                    <span className="text-xs text-slate-500">{op.operateur ?? "—"} · {data.postes.find((p) => p.id === op.posteId)?.nom}{op.debut ? ` · ${date(op.debut.slice(0, 10))}` : ""}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-500">Entré en stock le {o.termineLe ? date(o.termineLe) : "—"} dans {data.entrepots.find((e) => e.id === o.entrepotId)?.nom}.</p>
            </div>
          </div>
        </Carte>
      ))}

      {commeComposant.length > 0 && (
        <Carte>
          <TitreCarte titre="Où ce lot de composant a été utilisé" aide="Traçabilité ascendante : en cas de défaut, voici les produits concernés" />
          <ul className="mt-3 divide-y divide-slate-100 pb-2">
            {commeComposant.map((o) => {
              const c = o.consommations.find((x) => x.lots.some((l) => l.numero.toUpperCase().includes(terme)))!;
              return (
                <li key={o.id} className="flex flex-wrap items-center gap-3 px-6 py-3 text-sm">
                  <Link href={`/production/ordres/${o.id}`} className="font-mono text-xs font-medium text-brand-700 hover:underline">{o.numero}</Link>
                  <span className="min-w-0 flex-1 text-slate-800">{article(o.articleId)?.nom} · {article(c.articleId)?.nom}</span>
                  <Badge ton={TON_OF[o.statut]}>{o.statut}</Badge>
                  <span className="font-mono text-xs text-slate-500">{o.lot ? `lot produit ${o.lot}` : "pas encore produit"}</span>
                </li>
              );
            })}
          </ul>
        </Carte>
      )}
    </div>
  );
}
