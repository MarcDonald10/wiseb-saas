"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarPlus, CheckCircle2, Lock, OctagonX, Plus, RotateCcw, Unlock } from "lucide-react";
import { TODAY, date, nombre } from "@/lib/format";
import { controleRegistre } from "@/lib/compta/immobilisations";
import { auditer, exerciceDe, poster, somme } from "@/lib/compta/moteur";
import { ajusterDepreciation, ajusterEncours, calculerConversion, calculerCreances, calculerStocks, changerPeriode, cloturerExercice, comptabiliserConversion, controlesCloture, ecriturePaie, encoursProduction, extourner, ouvrirExercice, proposerRegularisations, regulariser } from "@/lib/compta/operations";
import type { TypeRegul } from "@/lib/compta/types";
import { Erreurs, FormulaireAction, LienPiece, ListeComptes, Mt, Registre, TitreFinance, moisFr, useFinance } from "@/components/finance";
import { Badge, Bouton, Carte, EtatVide, Onglets, TitreCarte, cn } from "@/components/ui";

type Onglet = "controles" | "periodes" | "inventaire" | "exercice";
const TYPES: TypeRegul[] = ["Charge constatée d'avance", "Produit constaté d'avance", "Charge à payer", "Produit à recevoir"];

export default function Cloture() {
  const f = useFinance();
  const { c, data, soc, siege, exo, par, droit, agir } = f;
  const [onglet, setOnglet] = useState<Onglet>("controles");
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [rouvrir, setRouvrir] = useState("");
  const [regul, setRegul] = useState(false);
  const [provision, setProvision] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const cloture = droit("compta.cloturer"), passe = droit("compta.saisir", "compta.valider");
  const faire = (...a: Parameters<typeof agir>) => { const r = agir(...a); setErreurs(r); return r; };
  const repris = !!exo.soldes;
  const registre = controleRegistre(data, soc, exo.id);
  const ecartImmo = somme(registre, (x) => Math.abs(x.ecart));
  const controles = repris ? [] : controlesCloture(data, soc, exo, ecartImmo);
  const bloquants = controles.filter((x) => x.etat === "bloquant"), alertes = controles.filter((x) => x.etat === "alerte");
  const dateInv = exo.fin < TODAY ? exo.fin : TODAY;
  const propositions = proposerRegularisations(data, soc);
  const creances = calculerCreances(c, soc), stocks = calculerStocks(data, soc), encours = encoursProduction(data, soc), conversion = calculerConversion(c, soc, dateInv);
  const reguls = c.regularisations.filter((r) => r.societeId === soc);
  const suivant = exerciceDe(c, soc, `${Number(exo.fin.slice(0, 4)) + 1}-01-01`);
  const moisPaie = exo.periodes.filter((p) => p.mois <= TODAY.slice(0, 7) && !c.pieces.some((x) => !x.contrePasseePar && x.origine === `paie:${soc}:${p.mois}`)).map((p) => p.mois);

  return (
    <>
      <TitreFinance titre="Clôture" description={`Exercice du ${date(exo.debut)} au ${date(exo.fin)}, ${exo.statut.toLowerCase()}.`} />
      <Onglets<Onglet> valeur={onglet} onChange={(o) => { setOnglet(o); setErreurs([]); }} onglets={[{ id: "controles", libelle: "Contrôles", compte: bloquants.length + alertes.length }, { id: "inventaire", libelle: "Travaux d'inventaire" }, { id: "periodes", libelle: "Périodes" }, { id: "exercice", libelle: "Exercice" }]} />
      <div className="space-y-6">
        <Erreurs liste={erreurs} />
        {repris && onglet !== "exercice" && <Carte><EtatVide titre="Exercice repris et clôturé" texte="Cet exercice a été clôturé dans l'ancien logiciel. Choisissez l'exercice en cours en haut de la page." /></Carte>}
        {!repris && onglet === "controles" && (
          <Carte className="overflow-hidden">
            <div className={cn("flex items-center gap-4 px-6 py-5", bloquants.length ? "bg-rose-50 text-rose-900" : alertes.length ? "bg-accent-50 text-accent-700" : "bg-brand-50 text-brand-800")}>
              {bloquants.length ? <OctagonX className="h-7 w-7" aria-hidden /> : alertes.length ? <AlertTriangle className="h-7 w-7" aria-hidden /> : <CheckCircle2 className="h-7 w-7" aria-hidden />}
              <p className="font-display text-xl font-semibold">{bloquants.length ? `${bloquants.length} point${bloquants.length > 1 ? "s bloquent" : " bloque"} la clôture` : alertes.length ? `Clôture possible, ${alertes.length} point${alertes.length > 1 ? "s" : ""} à vérifier` : "Tout est prêt pour la clôture"}</p>
            </div>
            <ul className="divide-y divide-slate-100">{[...bloquants, ...alertes, ...controles.filter((x) => x.etat === "ok")].map((x) => (
              <li key={x.id} className="flex items-center gap-4 px-6 py-3.5">
                {x.etat === "ok" ? <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600" aria-label="Conforme" /> : x.etat === "alerte" ? <AlertTriangle className="h-5 w-5 shrink-0 text-accent-500" aria-label="À vérifier" /> : <OctagonX className="h-5 w-5 shrink-0 text-rose-600" aria-label="Bloquant" />}
                <span className="min-w-0 flex-1 text-sm"><span className="block font-medium text-slate-900">{x.libelle}</span><span className="text-slate-500">{x.detail}</span></span>
                {x.href && x.etat !== "ok" && <Link href={x.href} className="text-sm font-medium text-brand-700 hover:underline">Ouvrir</Link>}
              </li>))}</ul>
          </Carte>
        )}
        {!repris && onglet === "inventaire" && (
          <>
            <Carte className="overflow-hidden pb-2">
              <div className="flex flex-wrap items-end justify-between gap-3 pr-6"><TitreCarte titre="Réceptions et livraisons non facturées" aide="Déduites des bons de réception et de livraison : charges à payer et produits à recevoir." />
                {passe && propositions.length > 0 && <Bouton onClick={() => faire((d) => { let x = d.compta; for (const p of propositions) { const r = regulariser(x, { societeId: soc, agenceId: p.agenceId, type: p.type, compte: p.compte, montant: p.montant, tva: p.tva, libelle: p.libelle, date: dateInv, tiersId: p.tiersId }, par); if (r.erreurs.length) return { erreurs: r.erreurs }; x = r.c; } return { c: x }; }, "Régularisations comptabilisées.")}>Tout comptabiliser</Bouton>}</div>
              {propositions.length === 0 ? <EtatVide titre="Rien à régulariser" /> : <div className="mt-3"><Registre dense entetes={["Nature", "Document", { t: "Hors taxe", d: true }, { t: "TVA", d: true }]}>{propositions.map((p) => <tr key={p.cle}><td>{p.type}</td><td className="font-medium text-slate-900">{p.libelle}</td><Mt v={p.montant} /><Mt v={p.tva} /></tr>)}</Registre></div>}
            </Carte>
            <div className="grid gap-6 lg:grid-cols-3">
              {[
                { t: "Créances douteuses", a: `${creances.lignes.length} créance(s) à déprécier selon leur retard`, x: creances, f: () => faire((d) => ajusterDepreciation(d.compta, soc, siege, "créances", creances.variation, dateInv, par), "Dépréciation des créances ajustée.") },
                { t: "Stocks", a: `${stocks.lignes.length} lot(s) périmés ou proches de la péremption`, x: stocks, f: () => faire((d) => ajusterDepreciation(d.compta, soc, siege, "stocks", stocks.variation, dateInv, par), "Dépréciation des stocks ajustée.") },
                { t: "En-cours de production", a: `${encours.lignes.length} ordre(s) non terminé(s)`, x: encours, f: () => faire((d) => ajusterEncours(d.compta, soc, siege, encours.variation, dateInv, par), "En-cours ajustés.") },
              ].map((k) => (
                <Carte key={k.t} className="flex flex-col p-6"><h2 className="font-display text-lg font-semibold">{k.t}</h2><p className="text-sm text-slate-500">{k.a}</p>
                  <dl className="mt-4 flex-1 space-y-2 text-sm"><div className="flex justify-between"><dt className="text-slate-500">Calculé</dt><dd className="tabular-nums">{nombre(k.x.cible)}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Comptabilisé</dt><dd className="tabular-nums">{nombre(k.x.actuel)}</dd></div><div className="flex justify-between border-t border-slate-800 pt-2 font-semibold"><dt>À ajuster</dt><dd className="tabular-nums">{nombre(k.x.variation)}</dd></div></dl>
                  {passe && <Bouton className="mt-5 w-full" variante="secondaire" disabled={!k.x.variation} onClick={k.f}>{k.x.variation ? "Comptabiliser l'ajustement" : "À jour"}</Bouton>}</Carte>
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Carte className="p-6"><h2 className="font-display text-lg font-semibold">Écarts de conversion</h2><p className="text-sm text-slate-500">Créances et dettes en devises, au cours du {date(dateInv)}.</p>
                {conversion.length === 0 ? <p className="mt-4 text-sm text-slate-600">Aucun poste ouvert en devise.</p> : <ul className="mt-4 space-y-2 text-sm">{conversion.map((x) => <li key={x.poste.ligne.id} className="flex justify-between gap-3"><span>{x.tiers.nom}, {x.poste.piece.reference}</span><span className={cn("tabular-nums", x.ecart < 0 ? "text-rose-700" : "text-brand-700")}>{x.ecart > 0 ? "+" : ""}{nombre(x.ecart)}</span></li>)}</ul>}
                {passe && conversion.some((x) => x.ecart) && <Bouton className="mt-5" variante="secondaire" onClick={() => faire((d) => comptabiliserConversion(d.compta, soc, siege, dateInv, par), "Écarts de conversion comptabilisés.")}>Comptabiliser</Bouton>}</Carte>
              <Carte className="p-6"><h2 className="font-display text-lg font-semibold">Paie</h2><p className="text-sm text-slate-500">Écriture mensuelle par centre de coût, avec les taux moyens de démonstration.</p>
                {moisPaie.length === 0 ? <p className="mt-4 text-sm text-slate-600">Tous les mois échus sont comptabilisés.</p> : <div className="mt-4 flex flex-wrap gap-2">{moisPaie.map((m) => <Bouton key={m} variante="secondaire" disabled={!passe} onClick={() => faire((d) => { const r = poster(d.compta, ecriturePaie(d, soc, m), { par }); return { c: r.c, erreurs: r.erreurs }; }, `Paie ${moisFr(m)} comptabilisée.`)}>Comptabiliser {moisFr(m)}</Bouton>)}</div>}</Carte>
            </div>
            <Carte className="overflow-hidden pb-2">
              <div className="flex flex-wrap items-end justify-between gap-3 pr-6"><TitreCarte titre="Régularisations" aide="Chaque régularisation est inversée au premier jour de l'exercice suivant." />
                {passe && <span className="flex flex-wrap gap-2"><Bouton variante="secondaire" icone={Plus} onClick={() => setProvision(true)}>Provision</Bouton><Bouton variante="secondaire" icone={Plus} onClick={() => setRegul(true)}>Régularisation</Bouton><Bouton variante="secondaire" icone={RotateCcw} disabled={!suivant || !reguls.some((r) => !r.extourne && r.date < suivant.debut)} onClick={() => faire((d) => { const r = extourner(d.compta, soc, suivant!.debut, par); return { c: r.c, erreurs: r.erreurs }; }, "Régularisations extournées à l'ouverture.")}>Extourner à l&apos;ouverture</Bouton></span>}</div>
              {reguls.length === 0 ? <EtatVide titre="Aucune régularisation" /> : <div className="mt-3"><Registre dense entetes={["Date", "Nature", "Libellé", "Compte", { t: "Montant", d: true }, "Extourne"]}>{reguls.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{date(r.date)}</td><td>{r.type}</td><td><LienPiece id={r.pieceId}>{r.libelle}</LienPiece></td><td className="font-mono text-xs">{r.compte}</td><Mt v={r.montant} /><td>{r.extourne ? <LienPiece id={r.extourne}>Faite</LienPiece> : <Badge ton="ambre">À faire</Badge>}</td></tr>)}</Registre></div>}
            </Carte>
          </>
        )}
        {!repris && onglet === "periodes" && (
          <Carte className="overflow-hidden pb-2"><TitreCarte titre="Périodes mensuelles" aide="Une période clôturée refuse toute écriture. Seul le chef comptable peut la rouvrir, avec un motif conservé dans la piste d'audit." />
            <ul className="mt-4 grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-3">{exo.periodes.map((p) => { const n = c.pieces.filter((x) => x.exerciceId === exo.id && x.date.startsWith(p.mois)).length; const ouverte = p.statut === "Ouvert"; return (
              <li key={p.mois} className="flex items-center justify-between gap-3 bg-paper px-6 py-4"><span className="flex items-center gap-3">{ouverte ? <Unlock className="h-4 w-4 text-brand-600" aria-hidden /> : <Lock className="h-4 w-4 text-slate-400" aria-hidden />}<span><span className="block font-medium text-slate-900">{moisFr(p.mois)}</span><span className="text-xs text-slate-500">{ouverte ? "Ouverte" : p.statut.replace("Clôturé", "Clôturée")}, {n} écritures</span></span></span>
                {cloture && exo.statut !== "Clôturé définitivement" && (ouverte ? <Bouton variante="secondaire" taille="sm" onClick={() => faire((d) => changerPeriode(d.compta, exo.id, p.mois, "Clôturé provisoirement", "", par), `Période ${moisFr(p.mois)} clôturée.`)}>Clôturer</Bouton> : <Bouton variante="discret" taille="sm" onClick={() => setRouvrir(p.mois)}>Rouvrir</Bouton>)}</li>); })}</ul></Carte>
        )}
        {onglet === "exercice" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Carte className="p-6"><h2 className="font-display text-lg font-semibold">Exercices</h2><ul className="mt-4 divide-y divide-slate-100">{f.exercices.map((e) => <li key={e.id} className="flex items-center justify-between gap-3 py-3 text-sm"><span><span className="font-medium text-slate-900">{date(e.debut)} au {date(e.fin)}</span>{e.archive && <span className="block text-xs text-slate-500">Clôturé le {date(e.archive.date)} par {e.archive.par}, résultat {nombre(e.archive.resultat)}, empreinte {e.archive.empreinte}</span>}</span><Badge ton={e.statut === "Ouvert" ? "vert" : "neutre"}>{e.statut}</Badge></li>)}</ul>
              {cloture && !suivant && !repris && <Bouton className="mt-4" variante="secondaire" icone={CalendarPlus} onClick={() => faire((d) => ouvrirExercice(d.compta, exo.id, siege, par), "Nouvel exercice ouvert, à-nouveaux provisoires en brouillard.")}>Ouvrir l&apos;exercice {Number(exo.fin.slice(0, 4)) + 1}</Bouton>}</Carte>
            {!repris && <Carte className="p-6"><h2 className="font-display text-lg font-semibold">Clôture définitive {exo.debut.slice(0, 4)}</h2>
              {exo.statut === "Clôturé définitivement" ? <p className="mt-3 text-sm text-slate-600">Cet exercice est clôturé. Ses écritures ne peuvent plus changer.</p> : <>
                <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600"><li>Les comptes de charges et de produits sont soldés par le résultat net.</li><li>Les soldes du bilan sont reportés à l&apos;ouverture de l&apos;exercice suivant, facture par facture pour les tiers.</li><li>Les états sont archivés avec une empreinte de contrôle.</li></ol>
                <p className="mt-3 text-sm font-medium text-rose-700">Cette opération est irréversible.</p>
                {exo.fin >= TODAY && <p className="mt-2 text-sm text-slate-500">L&apos;exercice se termine le {date(exo.fin)}. Une clôture anticipée bloque toute nouvelle écriture de l&apos;année.</p>}
                {cloture ? <Bouton className="mt-5" variante="danger" icone={Lock} disabled={bloquants.length > 0} onClick={() => setConfirmer(true)}>{bloquants.length ? `${bloquants.length} contrôle(s) bloquant(s)` : "Clôturer l'exercice"}</Bouton> : <p className="mt-4 text-sm text-slate-500">Réservée au chef comptable.</p>}</>}
            </Carte>}
          </div>
        )}
      </div>
      <ListeComptes />
      <FormulaireAction titre={`Rouvrir ${moisFr(rouvrir)}`} ouverte={!!rouvrir} onFermer={() => setRouvrir("")} libelleValider="Rouvrir la période" champs={[{ nom: "motif", libelle: "Motif", type: "zone" }]} onValider={(v) => agir((d) => changerPeriode(d.compta, exo.id, rouvrir, "Ouvert", v.motif, par), "Période rouverte.")} />
      <FormulaireAction titre="Nouvelle régularisation" ouverte={regul} onFermer={() => setRegul(false)} libelleValider="Comptabiliser"
        champs={[{ nom: "type", libelle: "Nature", type: "choix", options: TYPES.map((x) => ({ valeur: x, libelle: x })) }, { nom: "compte", libelle: "Compte de charge ou de produit", placeholder: "6222" }, { nom: "libelle", libelle: "Libellé" }, { nom: "montant", libelle: "Montant hors taxe", type: "nombre" }, { nom: "date", libelle: "Date", type: "date", defaut: dateInv }]}
        onValider={(v) => agir((d) => regulariser(d.compta, { societeId: soc, agenceId: siege, type: v.type as TypeRegul, compte: v.compte, montant: Number(v.montant), libelle: v.libelle, date: v.date }, par), "Régularisation comptabilisée.")} />
      <FormulaireAction titre="Nouvelle provision" ouverte={provision} onFermer={() => setProvision(false)} libelleValider="Comptabiliser" introduction="Provision pour risques et charges : dotation au débit, provision au crédit. Une reprise passe l'écriture inverse."
        champs={[{ nom: "sens", libelle: "Opération", type: "choix", options: [{ valeur: "dotation", libelle: "Dotation" }, { valeur: "reprise", libelle: "Reprise" }] }, { nom: "nature", libelle: "Risque", type: "choix", options: [{ valeur: "191", libelle: "Litiges" }, { valeur: "192", libelle: "Garanties données aux clients" }, { valeur: "195", libelle: "Impôts" }, { valeur: "198", libelle: "Autres risques et charges" }].filter((x) => c.plan.some((p) => p.numero.startsWith(x.valeur))) }, { nom: "libelle", libelle: "Libellé" }, { nom: "montant", libelle: "Montant", type: "nombre" }, { nom: "date", libelle: "Date", type: "date", defaut: dateInv }]}
        onValider={(v) => agir((d) => {
          const bilan = d.compta.plan.find((p) => p.numero === v.nature)?.numero ?? d.compta.plan.find((p) => p.numero.startsWith(v.nature))!.numero;
          const m = Number(v.montant), dot = v.sens === "dotation";
          const gestion = dot ? "6911" : "7911";
          const l = (compte: string, debit: boolean) => ({ compte, libelle: v.libelle, debit: debit ? m : 0, credit: debit ? 0 : m });
          const r = poster(d.compta, { societeId: soc, agenceId: siege, journal: "OD", date: v.date, reference: "PROVISION", libelle: `${dot ? "Dotation" : "Reprise"} : ${v.libelle}`, lignes: dot ? [l(gestion, true), l(bilan, false)] : [l(bilan, true), l(gestion, false)] }, { par });
          return { c: r.c, erreurs: r.erreurs };
        }, "Provision comptabilisée.")} />
      <FormulaireAction titre={`Clôturer définitivement ${exo.debut.slice(0, 4)}`} ouverte={confirmer} onFermer={() => setConfirmer(false)} libelleValider="Clôturer définitivement" introduction={<>Aucune écriture de l&apos;exercice ne pourra plus être ajoutée ni modifiée.{alertes.length > 0 && ` ${alertes.length} point(s) restent à vérifier : ${alertes.map((a) => a.libelle.toLowerCase()).join(", ")}.`}</>}
        champs={[{ nom: "mot", libelle: `Tapez ${exo.debut.slice(0, 4)} pour confirmer` }]}
        onValider={(v) => (v.mot !== exo.debut.slice(0, 4) ? ["L'année saisie ne correspond pas."] : agir((d) => { const r = cloturerExercice(d, exo.id, siege, controles, par); return { c: r.erreurs.length ? undefined : auditer(r.c, par, "États archivés", exo.id), erreurs: r.erreurs }; }, "Exercice clôturé et archivé."))} />
    </>
  );
}
