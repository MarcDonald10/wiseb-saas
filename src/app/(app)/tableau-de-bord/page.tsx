"use client";

import Link from "next/link";
import {
  AlertTriangle, ArrowRight, ArrowUpRight, Banknote, CalendarClock, CalendarX2, ClipboardCheck, Factory, Info, Package, ShieldCheck, Truck, Users, Wallet,
} from "lucide-react";
import { calculerBesoins, peutDeciderConge, peutValiderCommande } from "@/lib/actions";
import { agencesDeFiliale, agencesDeRegion, alertesStock, enRetardOF, indicateurs, rentabilite } from "@/lib/calculs";
import { moisCourt, nombre, pct } from "@/lib/format";
import { useApp } from "@/lib/store";
import { Badge, Carte, Indicateur, Perimetre, Progression, TitreCarte, cn } from "@/components/ui";

const MOIS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
const EN_COURS = "2026-11";

export default function TableauDeBord() {
  const app = useApp();
  const { data, dansPerimetre, peut, deviseVue } = app;
  const k = indicateurs(data, dansPerimetre, deviseVue);
  const [caValeur, ...caUnite] = app.totalCourt(k.ca).split(" ");

  const clientsInternes = new Set(data.clients.filter((c) => c.interneFilialeId && app.agencesAffichees.some((a) => a.filialeId === c.interneFilialeId)).map((c) => c.id));
  const factures = app.filtrer(data.factures).filter((f) => !clientsInternes.has(f.clientId));
  const parMois = MOIS.map((m) => ({ mois: m, total: factures.filter((f) => f.date.startsWith(m)).reduce((s, f) => s + app.versVue(f.montant, f.agenceId), 0) }));
  const maxMois = Math.max(1, ...parMois.map((m) => m.total));
  const meilleur = parMois.reduce((a, b) => (b.total > a.total ? b : a));
  const aVenir = k.reste - k.retardMontant;
  const part = (n: number) => (k.ca ? (n / k.ca) * 100 : 0);

  // Niveau de comparaison : pays si plusieurs filiales sont affichées, sinon agences.
  const filialesAffichees = data.filiales.filter((f) => app.agencesAffichees.some((a) => a.filialeId === f.id));
  const parPays = filialesAffichees.length > 1;
  const regionsAffichees = data.regions.filter((r) => filialesAffichees.some((f) => f.regionId === r.id));
  const lignes = (parPays
    ? filialesAffichees.map((f) => {
      const ids = agencesDeFiliale(data, f.id).filter(dansPerimetre);
      return { id: f.id, nom: f.pays, sous: `${f.devise} · ${ids.length} agence${ids.length > 1 ? "s" : ""} · ${data.regions.find((r) => r.id === f.regionId)?.nom}`, cle: app.noeuds.some((n) => n.cle === `f:${f.id}`) ? `f:${f.id}` : ids[0], k: indicateurs(data, (id) => ids.includes(id), deviseVue), regionId: f.regionId };
    })
    : app.agencesAffichees.map((a) => ({ id: a.id, nom: a.nom, sous: a.code, cle: a.id, k: indicateurs(data, (id) => id === a.id, deviseVue), regionId: "" }))
  ).sort((a, b) => b.k.ca - a.k.ca);
  const maxLigne = Math.max(1, ...lignes.map((x) => x.k.ca));
  const regions = regionsAffichees.length > 1 ? regionsAffichees.map((r) => ({ r, k: indicateurs(data, (id) => dansPerimetre(id) && agencesDeRegion(data, r.id).includes(id), deviseVue) })) : [];

  const projets = app.filtrer(data.projets).filter((p) => p.statut === "En cours" || p.statut === "En retard");
  const stock = alertesStock(data, dansPerimetre);
  const besoins = peut("production") ? calculerBesoins(data, dansPerimetre) : { fabriquer: [], acheter: [] };

  const alertes = [
    { href: "/ventes", module: "ventes" as const, n: k.retardNb, texte: "factures en retard de paiement", detail: app.totalCourt(k.retardMontant), icone: AlertTriangle, rouge: true },
    { href: "/achats", module: "achats" as const, n: app.filtrer(data.commandesFournisseurs).filter((c) => peutValiderCommande(c, app.user!, app.dansScope)).length, texte: "commandes fournisseurs à valider", icone: ShieldCheck },
    { href: "/production", module: "production" as const, n: app.filtrer(data.ordresFabrication).filter(enRetardOF).length, texte: "ordres de fabrication en retard", icone: Factory, rouge: true },
    { href: "/production", module: "production" as const, n: besoins.acheter.length, texte: "composants manquants pour la production", icone: Package },
    { href: "/rh", module: "rh" as const, n: app.filtrer(data.conges).filter((c) => peutDeciderConge(c, app.user!, app.dansScope)).length, texte: "congés à votre étape de validation", icone: CalendarClock },
    { href: "/rh", module: "rh" as const, n: app.droit("temps.valider") ? app.filtrer(data.feuillesTemps).filter((f) => f.statut === "Soumise").length : 0, texte: "feuilles de temps à valider", icone: ClipboardCheck },
    { href: "/stocks", module: "stocks" as const, n: stock.expires.length + stock.bientot.length, texte: "lots expirés ou proches de la péremption", icone: CalendarX2, rouge: stock.expires.length > 0 },
    { href: "/stocks", module: "stocks" as const, n: k.sousSeuil, texte: "lignes de stock sous le seuil", icone: Package },
    { href: "/stocks", module: "stocks" as const, n: data.transferts.filter((t) => t.statut !== "Reçu" && (dansPerimetre(t.deAgenceId) || dansPerimetre(t.versAgenceId))).length, texte: "transferts entre agences en cours", icone: Truck },
  ].filter((a) => a.n > 0 && peut(a.module));

  return (
    <>
      <section className="motif monte relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <Perimetre clair />
            <h1 className="mt-3 font-display text-3xl font-medium sm:text-4xl">
              Bonjour {app.user!.nom.split(" ")[0]}<span className="text-accent-400">.</span>
            </h1>

            <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-200/80">Chiffre d&apos;affaires facturé depuis juin</p>
            <p className="mt-2 flex items-baseline gap-2.5">
              <span className="font-display text-6xl font-medium leading-none sm:text-7xl">{caValeur}</span>
              <span className="text-lg font-medium text-brand-200">{caUnite.join(" ")}</span>
            </p>
            {k.internes > 0 && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-brand-100 ring-1 ring-inset ring-white/15">
                <Info className="h-3.5 w-3.5 text-accent-300" aria-hidden />
                {app.totalCourt(k.internes)} de ventes entre filiales neutralisées
              </p>
            )}

            <div className="mt-7 flex h-2.5 gap-[2px]" role="img" aria-label={`Encaissé ${Math.round(part(k.encaisse))} %, à venir ${Math.round(part(aVenir))} %, en retard ${Math.round(part(k.retardMontant))} %`}>
              <span className="rounded-l-full bg-brand-300" style={{ width: `${part(k.encaisse)}%` }} />
              <span className="bg-white/35" style={{ width: `${part(aVenir)}%` }} />
              <span className="rounded-r-full bg-accent-400" style={{ width: `${part(k.retardMontant)}%` }} />
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-4 text-sm">
              {[
                { libelle: "Encaissé", valeur: k.encaisse, point: "bg-brand-300" },
                { libelle: "À venir", valeur: aVenir, point: "bg-white/50" },
                { libelle: "En retard", valeur: k.retardMontant, point: "bg-accent-400" },
              ].map((s) => (
                <div key={s.libelle}>
                  <dt className="flex items-center gap-1.5 text-brand-100/80"><span className={cn("h-2 w-2 rounded-[3px]", s.point)} aria-hidden />{s.libelle}</dt>
                  <dd className="mt-1 font-medium tabular-nums text-white">
                    {app.totalCourt(s.valeur)}
                    <span className="block whitespace-nowrap text-brand-200/70">{Math.round(part(s.valeur))} %</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex flex-col">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-200/80">Facturation mensuelle · millions {deviseVue}</h2>
              <p className="flex items-center gap-1.5 text-xs text-brand-200/80"><span className="hachures h-2.5 w-2.5 rounded-[3px] text-accent-300" aria-hidden /> mois en cours</p>
            </div>
            <div className="mt-4 flex min-h-48 flex-1 items-end gap-2 border-b border-white/15 sm:gap-3">
              {parMois.map((m) => {
                const enCours = m.mois === EN_COURS;
                const etiquette = enCours || m.mois === meilleur.mois;
                const valeur = deviseVue === "EUR" || deviseVue === "USD" ? (m.total / 1e6).toFixed(2).replace(".", ",") : (m.total / 1e6).toFixed(0);
                return (
                  <div key={m.mois} tabIndex={0} aria-label={`${moisCourt(m.mois)} : ${app.totalCourt(m.total)}`} className="group relative flex h-full flex-1 flex-col items-center justify-end outline-offset-4">
                    <span className={cn("mb-1.5 text-xs font-medium tabular-nums text-white transition-opacity", !etiquette && "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100")}>{valeur}</span>
                    <div className={cn("w-full max-w-12 rounded-t-[4px] transition-colors", enCours ? "hachures text-accent-300" : "bg-brand-300 group-hover:bg-brand-200")} style={{ height: `${Math.max(2, (m.total / maxMois) * 82)}%` }} />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2 sm:gap-3">
              {parMois.map((m) => <span key={m.mois} className="flex-1 text-center text-xs text-brand-200/80">{moisCourt(m.mois)}</span>)}
            </div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur libelle="Reste à encaisser" valeur={app.totalCourt(k.reste).split(" ")[0]} unite={app.totalCourt(k.reste).split(" ").slice(1).join(" ")} detail={`${k.retardNb} factures en retard`} icone={Wallet} alerte={k.retardNb > 0} />
        <Indicateur libelle="Valeur du stock" valeur={app.totalCourt(k.valeurStock).split(" ")[0]} unite={app.totalCourt(k.valeurStock).split(" ").slice(1).join(" ")} detail={`${k.sousSeuil} lignes sous le seuil`} icone={Package} />
        <Indicateur libelle="Marge des projets" valeur={pct(k.tauxMarge).replace(" %", "")} unite="%" detail={`${k.projetsActifs} projets en cours`} icone={Banknote} />
        <Indicateur libelle="Présence aujourd'hui" valeur={`${k.presents}`} unite={`/ ${k.effectif} salariés`} jauge={k.effectif ? k.presents / k.effectif : 0} icone={Users} />
      </div>

      {regions.length > 0 && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {regions.map(({ r, k: kr }) => (
            <button key={r.id} type="button" onClick={() => app.choisirAgence(`r:${r.id}`)} disabled={!app.noeuds.some((n) => n.cle === `r:${r.id}`)}
              className="group rounded-2xl border border-slate-200/80 bg-paper p-5 text-left shadow-card transition-all hover:-translate-y-0.5 hover:border-brand-300 disabled:pointer-events-none">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">Sous-région</p>
                  <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{r.nom}</p>
                  <p className="text-sm text-slate-500">DG : {r.dirigeant} · {data.filiales.filter((f) => f.regionId === r.id).map((f) => f.pays).join(", ")}</p>
                </div>
                <ArrowUpRight className="h-5 w-5 text-slate-300 group-hover:text-brand-700" aria-hidden />
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-xs text-slate-500">Facturé</dt><dd className="font-display text-xl font-semibold text-slate-900">{app.totalCourt(kr.ca)}</dd></div>
                <div><dt className="text-xs text-slate-500">À encaisser</dt><dd className="font-display text-xl font-semibold text-slate-900">{app.totalCourt(kr.reste)}</dd></div>
                <div><dt className="text-xs text-slate-500">Part du groupe</dt><dd className="font-display text-xl font-semibold text-slate-900">{k.ca ? Math.round((kr.ca / k.ca) * 100) : 0} %</dd></div>
              </dl>
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {app.consolide ? (
          <Carte className="xl:col-span-2">
            <TitreCarte
              titre={parPays ? "Classement des pays" : "Classement des agences"}
              aide={`Chiffre d'affaires facturé, converti en ${deviseVue}${k.internes > 0 ? ", hors ventes internes" : ""}. Cliquez pour descendre d'un niveau.`}
            />
            <ol className="mt-4 divide-y divide-slate-100">
              {lignes.map((l, i) => (
                <li key={l.id}>
                  <button type="button" onClick={() => app.choisirAgence(l.cle)} className="group grid w-full grid-cols-[2.5rem_1fr_auto] items-center gap-x-4 px-6 py-4 text-left transition-colors hover:bg-slate-50/80">
                    <span className="font-display text-2xl font-medium text-accent-500">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate font-semibold text-slate-900">{l.nom} <span className="text-xs font-normal text-slate-500">{l.sous}</span></span>
                        <span className="shrink-0 text-sm font-medium tabular-nums text-slate-900">{app.totalCourt(l.k.ca)} <span className="font-normal text-slate-500">· {pct(k.ca ? l.k.ca / k.ca : 0)}</span></span>
                      </span>
                      <span className="mt-2 block h-1.5 rounded-full bg-slate-100"><span className="block h-1.5 rounded-full bg-brand-500" style={{ width: `${(l.k.ca / maxLigne) * 100}%` }} /></span>
                      <span className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums text-slate-500">
                        <span>À encaisser <strong className="font-medium text-slate-700">{app.totalCourt(l.k.reste)}</strong></span>
                        <span>Stock <strong className="font-medium text-slate-700">{app.totalCourt(l.k.valeurStock)}</strong></span>
                        <span>Marge projets <strong className="font-medium text-slate-700">{l.k.projetsActifs ? pct(l.k.tauxMarge) : "—"}</strong></span>
                        <span>Effectif <strong className="font-medium text-slate-700">{nombre(l.k.effectif)}</strong></span>
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-slate-300 transition-colors group-hover:text-brand-700" aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
          </Carte>
        ) : (
          <Carte className="xl:col-span-2">
            <TitreCarte titre="Projets en cours" aide="Avancement et marge prévue à terminaison"
              action={peut("projets") ? <Link href="/projets" className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Tout voir</Link> : undefined} />
            {projets.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-slate-500">Aucun projet en cours dans cette agence.</p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {projets.map((p) => (
                  <li key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 px-6 py-4">
                    <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{p.nom}</p><p className="text-xs text-slate-500">{p.code} · {p.chef}</p></div>
                    <Badge>{p.statut}</Badge>
                    <Progression valeur={p.avancement} alerte={p.statut === "En retard"} />
                    <p className="text-right text-sm tabular-nums text-slate-700">{Math.round(p.avancement * 100)} % · marge {pct(rentabilite(p).taux)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Carte>
        )}

        <Carte>
          <TitreCarte titre="À traiter" aide="Dans le périmètre affiché" />
          {alertes.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">Rien à traiter pour le moment.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 pb-2">
              {alertes.map((a) => (
                <li key={a.texte}>
                  <Link href={a.href} className="group flex items-center gap-3.5 px-6 py-3.5 transition-colors hover:bg-slate-50/80">
                    <span className={cn("rounded-full p-2.5", a.rouge ? "bg-rose-50 text-rose-700" : "bg-accent-50 text-accent-700")}><a.icone className="h-4 w-4" aria-hidden /></span>
                    <span className="min-w-0 flex-1 text-sm text-slate-600">
                      <strong className="font-display text-lg font-semibold text-slate-900">{a.n}</strong> {a.texte}
                      {a.detail && <span className="block text-xs text-slate-500">{a.detail}</span>}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-brand-700" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Carte>
      </div>
    </>
  );
}
