"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Hourglass, Plus, TrendingUp, Users, Wallet } from "lucide-react";
import { TODAY, dateCourte, montantCourt, moisCourt, nombre, pct } from "@/lib/format";
import { balanceAgee, etatsFinanciers, evolution, previsionTresorerie, ratios } from "@/lib/compta/etats";
import { compte, moisSuivant, piecesDe, postesOuverts, somme, tresoreriesDe } from "@/lib/compta/moteur";
import { Histogramme, Mt, Registre, TitreFinance, moisFr, useFinance } from "@/components/finance";
import { Bouton, Carte, Definition, Indicateur, TitreCarte, cn } from "@/components/ui";
import { diffDays } from "@/lib/format";

export default function VueEnsemble() {
  const f = useFinance();
  const { c, soc, exo } = f;
  const e = etatsFinanciers(c, soc, exo.id);
  const fin = exo.fin < TODAY ? exo.fin : TODAY;
  const r = ratios(e.bilan, e.resultat, e.s, diffDays(exo.debut, fin) + 1);
  const mois = exo.soldes ? [] : evolution(c, soc, exo);
  const ligne = (ref: string) => e.resultat.find((x) => x.ref === ref)!;
  const pieces = piecesDe(c, soc);
  const brouillards = pieces.filter((p) => p.etat === "Brouillard" && p.journal !== "AN").length;
  const anomalies = c.anomalies.filter((a) => a.piece.societeId === soc).length;
  const lots = c.lots.filter((l) => l.societeId === soc && l.statut === "À valider").length;
  const ribs = c.tiers.filter((t) => t.demande && (!t.societeId || t.societeId === soc)).length;
  const precedent = moisSuivant(TODAY.slice(0, 7), -1);
  const tva = !c.declarations.some((d) => d.societeId === soc && d.mois === precedent);
  const banques = tresoreriesDe(c, soc);
  const aRapprocher = c.releves.filter((x) => x.societeId === soc && !x.valide);
  const clients = balanceAgee(c, soc, "client").total;
  const echus = somme(clients.tranches, (x) => x);
  const plafonds = c.tiers.filter((t) => t.societeId === soc && t.plafond > 0 && somme(postesOuverts(c, soc, t.id).filter((p) => p.ligne.compte.startsWith("41")), (p) => p.reste) > t.plafond).length;
  const prevision = previsionTresorerie(c, soc);
  const points = [
    anomalies && { t: `${anomalies} écriture automatique rejetée`, d: "À corriger avant la clôture", h: "/comptabilite/ecritures?onglet=anomalies", u: true },
    brouillards && { t: `${brouillards} brouillard${brouillards > 1 ? "s" : ""} à valider`, d: "Sans numéro définitif, hors des états", h: "/comptabilite/ecritures?onglet=brouillards" },
    tva && { t: `TVA ${moisFr(precedent)} à déclarer`, d: "Échéance le 15 du mois", h: "/comptabilite/tva", u: true },
    ...aRapprocher.map((x) => ({ t: `Rapprochement ${moisFr(x.mois)} à terminer`, d: banques.find((b) => b.id === x.tresorerieId)!.nom, h: "/comptabilite/tresorerie?onglet=rapprochement", u: false })),
    lots && { t: `${lots} lot de paiement à valider`, d: "Validation par une deuxième personne", h: "/comptabilite/tresorerie?onglet=lots" },
    ribs && { t: `${ribs} changement de coordonnées bancaires`, d: "Deuxième validation attendue", h: "/comptabilite/tiers?onglet=controles" },
    plafonds && { t: `${plafonds} client${plafonds > 1 ? "s" : ""} au-dessus du plafond`, d: "Encours supérieur à la limite fixée", h: "/comptabilite/tiers?onglet=controles" },
  ].filter((x): x is { t: string; d: string; h: string; u?: boolean } => !!x);

  return (
    <>
      <TitreFinance titre="Comptabilité" description={`${f.societe.nom}, système ${e.systeme.toLowerCase()}, plan ${c.versionPlan}.`}
        action={f.droit("compta.saisir") && <Link href="/comptabilite/ecritures?saisie=1"><Bouton icone={Plus}>Nouvelle écriture</Bouton></Link>} />

      <section className="motif relative overflow-hidden rounded-3xl p-6 text-white sm:p-8">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-sm text-brand-100/80">Trésorerie nette{exo.soldes ? " à la clôture" : " ce jour"}</p>
            <p className="mt-2 font-display text-5xl font-semibold tabular-nums sm:text-6xl">{nombre(r.tresorerie)}</p>
            <p className="mt-1 text-sm text-brand-100/70">francs CFA</p>
            {/* Équation du bilan : fonds de roulement − besoin = trésorerie */}
            <dl className="mt-7 flex flex-wrap items-end gap-x-5 gap-y-3 text-sm">
              <div><dt className="text-brand-100/70">Fonds de roulement</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{nombre(r.fondsRoulement)}</dd></div>
              <span className="pb-0.5 text-lg text-accent-300" aria-hidden>−</span>
              <div><dt className="text-brand-100/70">Besoin d&apos;exploitation</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{nombre(r.besoin)}</dd></div>
              <span className="pb-0.5 text-lg text-accent-300" aria-hidden>=</span>
              <div><dt className="text-brand-100/70">Trésorerie</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums text-accent-300">{montantCourt(r.tresorerie, "XAF", false)}</dd></div>
            </dl>
          </div>
          {!exo.soldes && (
            <ul className="divide-y divide-white/10 self-center rounded-2xl bg-white/[0.06] px-5 ring-1 ring-inset ring-white/10">
              {banques.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-4 py-3.5 text-sm">
                  <span className="min-w-0"><span className="block truncate font-medium">{b.nom}</span><span className="text-xs text-brand-100/60">{b.type} · compte {b.compte}</span></span>
                  <span className="shrink-0 font-semibold tabular-nums">{nombre(e.s.get(b.compte)?.solde ?? 0)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur libelle="Chiffre d'affaires" valeur={montantCourt(ligne("XB").net, "XAF", false).replace(" FCFA", "")} detail={`${exo.debut.slice(0, 4)}, ventes validées`} icone={TrendingUp} />
        <Indicateur libelle="Résultat net" valeur={montantCourt(ligne("XI").net, "XAF", false).replace(" FCFA", "")} detail={`${pct(r.marge)} du chiffre d'affaires`} icone={Wallet} alerte={ligne("XI").net < 0} />
        <Indicateur libelle="Créances échues" valeur={montantCourt(echus, "XAF", false).replace(" FCFA", "")} detail={`sur ${montantCourt(clients.total, "XAF", false)} dus par les clients`} icone={Users} alerte={echus > clients.total * 0.3} jauge={clients.total ? echus / clients.total : 0} />
        <Indicateur libelle="Délai de paiement" valeur={`${Math.round(r.delaiClients)} j`} detail={`clients ; ${Math.round(r.delaiFournisseurs)} j pour les fournisseurs`} icone={Hourglass} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {mois.length > 0 && (
            <Carte className="grid gap-8 p-6 md:grid-cols-2">
              <Histogramme libelle="Chiffre d'affaires par mois" donnees={mois.map((m) => ({ cle: m.mois, libelle: moisCourt(m.mois), valeur: m.ca }))} />
              <Histogramme libelle="Trésorerie en fin de mois" donnees={mois.map((m) => ({ cle: m.mois, libelle: moisCourt(m.mois), valeur: m.tresorerie }))} />
            </Carte>
          )}
          {!exo.soldes && (
            <Carte className="overflow-hidden pb-2">
              <TitreCarte titre="Trésorerie des huit prochaines semaines" aide="Échéances clients et fournisseurs, salaires, impôts. Les créances en retard sont attendues sous 14 jours." />
              <div className="mt-4"><Registre legende="Prévision de trésorerie" entetes={["Semaine du", { t: "Entrées", d: true }, { t: "Sorties", d: true }, { t: "Solde prévu", d: true }, "Principales lignes"]}>
                {prevision.lignes.map((l) => (
                  <tr key={l.debut}>
                    <td className="whitespace-nowrap font-medium text-slate-900">{dateCourte(l.debut)}</td><Mt v={l.entrees} /><Mt v={-l.sorties} /><Mt v={l.solde} fort zero />
                    <td className="text-slate-500">{l.detail.map((d) => d.libelle).join(", ") || "Aucune échéance"}</td>
                  </tr>
                ))}
              </Registre></div>
            </Carte>
          )}
        </div>
        <div className="space-y-6">
          <Carte>
            <TitreCarte titre="À traiter" />
            {points.length === 0 ? <p className="flex items-center gap-2 px-6 py-6 text-sm text-slate-600"><CheckCircle2 className="h-4 w-4 text-brand-600" aria-hidden /> Tout est à jour.</p> : (
              <ul className="mt-3 divide-y divide-slate-100 pb-2">
                {points.map((p) => (
                  <li key={p.t}><Link href={p.h} className="group flex items-center gap-3 px-6 py-3 hover:bg-slate-50">
                    <AlertTriangle className={cn("h-4 w-4 shrink-0", p.u ? "text-rose-600" : "text-accent-500")} aria-hidden />
                    <span className="min-w-0 flex-1 text-sm"><span className="block font-medium text-slate-900">{p.t}</span><span className="text-xs text-slate-500">{p.d}</span></span>
                    <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-slate-700" aria-hidden />
                  </Link></li>
                ))}
              </ul>
            )}
          </Carte>
          <Carte className="p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">Équilibres</h2>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              <Definition libelle="Autonomie financière">{pct(r.autonomie)}</Definition>
              <Definition libelle="Valeur ajoutée">{montantCourt(ligne("XC").net, "XAF", false)}</Definition>
              <Definition libelle="Excédent brut">{montantCourt(ligne("XD").net, "XAF", false)}</Definition>
              <Definition libelle="Total du bilan">{montantCourt(e.bilan.totalActif, "XAF", false)}</Definition>
            </dl>
            <p className="mt-4 text-xs text-slate-500">Compte principal : {compte(c, "5211")?.intitule}. Brouillards exclus.</p>
          </Carte>
        </div>
      </div>
    </>
  );
}
