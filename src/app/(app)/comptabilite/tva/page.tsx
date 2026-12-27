"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { TODAY, date, nombre } from "@/lib/format";
import { finDeMois, listeMois, moisSuivant, parametresDe, piecesDe, somme, tiersDe, tresoreriesDe } from "@/lib/compta/moteur";
import { calculerTva, declarerTva, payerTva } from "@/lib/compta/operations";
import { BoutonsExport, CHAMP_COMPACT, Compte, Erreurs, FormulaireAction, LienPiece, Mt, Registre, TitreFinance, moisFr, useFinance } from "@/components/finance";
import { Badge, Bouton, Carte, EtatVide, Onglets, TitreCarte, cn } from "@/components/ui";

type Onglet = "declaration" | "retenues" | "listings" | "liasse";

export default function Tva() {
  const f = useFinance();
  const { c, data, soc, societe, siege, exo, par, droit, agir } = f;
  const [onglet, setOnglet] = useState<Onglet>("declaration");
  const declarations = c.declarations.filter((d) => d.societeId === soc && d.mois >= exo.debut.slice(0, 7) && d.mois <= exo.fin.slice(0, 7)).sort((a, b) => b.mois.localeCompare(a.mois));
  const limite = exo.fin < TODAY ? exo.fin.slice(0, 7) : TODAY.slice(0, 7);
  const mois = listeMois(exo.debut.slice(0, 7), limite).reverse();
  const aFaire = declarations[0] ? moisSuivant(declarations[0].mois) : exo.debut.slice(0, 7);
  const [choisi, setChoisi] = useState("");
  const m = mois.includes(choisi) ? choisi : mois.includes(aFaire) ? aFaire : mois[0];
  const [payer, setPayer] = useState("");
  const [erreurs, setErreurs] = useState<string[]>([]);
  const p = parametresDe(c, soc);
  const decl = declarations.find((d) => d.mois === m);
  const t = !decl && !exo.soldes ? calculerTva(data, soc, m) : null;
  const gere = droit("compta.saisir", "compta.valider");
  const pieces = piecesDe(c, soc).filter((x) => x.exerciceId === exo.id && x.etat === "Validée" && x.journal !== "AN");

  // Retenues à la source : crédit du compte 4478, tiers lu sur la même écriture.
  const retenues = pieces.flatMap((x) => x.lignes.filter((l) => /^447[28]/.test(l.compte) && l.credit > 0).map((l) => ({ x, l, tiers: tiersDe(c, x.lignes.find((y) => y.tiersId)?.tiersId) }))).sort((a, b) => b.x.date.localeCompare(a.x.date));
  const listing = (sens: "client" | "fournisseur") => {
    const r = new Map<string, { nom: string; idFiscal: string; ht: number; tva: number }>();
    for (const x of pieces) {
      if (!(sens === "client" ? x.journal === "VT" : x.journal === "AC")) continue;
      const tiers = tiersDe(c, x.lignes.find((l) => l.tiersId)?.tiersId);
      if (!tiers) continue;
      const e = r.get(tiers.id) ?? { nom: tiers.nom, idFiscal: tiers.idFiscal, ht: 0, tva: 0 };
      const s = sens === "client" ? -1 : 1;
      e.ht += somme(x.lignes.filter((l) => (sens === "client" ? /^7/ : /^[26]/).test(l.compte)), (l) => (l.debit - l.credit) * s);
      e.tva += somme(x.lignes.filter((l) => (sens === "client" ? /^443/ : /^445/).test(l.compte)), (l) => (l.debit - l.credit) * s);
      r.set(tiers.id, e);
    }
    return [...r.values()].filter((x) => x.ht || x.tva).sort((a, b) => b.ht - a.ht);
  };
  const ventes = listing("client"), achats = listing("fournisseur");
  const impots = [...new Set(pieces.flatMap((x) => x.lignes.filter((l) => /^(64|89|441|442|443|444|445|447)/.test(l.compte)).map((l) => l.compte)))].sort().map((n) => ({ n, d: somme(pieces.flatMap((x) => x.lignes.filter((l) => l.compte === n)), (l) => l.debit), cr: somme(pieces.flatMap((x) => x.lignes.filter((l) => l.compte === n)), (l) => l.credit) }));

  return (
    <>
      <TitreFinance titre="TVA et retenues" description={`${societe.nom} : ${p.formulaireTva}. TVA exigible ${p.exigibilite === "Facturation" ? "à la facturation" : "à l'encaissement"}.`} />
      <Onglets<Onglet> valeur={onglet} onChange={setOnglet} onglets={[{ id: "declaration", libelle: "Déclaration" }, { id: "retenues", libelle: "Retenues à la source" }, { id: "listings", libelle: "Listings clients et fournisseurs" }, { id: "liasse", libelle: "Impôts de l'exercice" }]} />
      <div className="space-y-6">
        <Erreurs liste={erreurs} />
        {onglet === "declaration" && (exo.soldes ? <Carte><EtatVide titre="Exercice repris" texte="Les déclarations de cet exercice sont restées dans l'ancien logiciel." /></Carte> : (
          <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
            <Carte className="overflow-hidden">
              <div className="flex flex-wrap items-end justify-between gap-3 px-6 pt-5"><label className="text-sm font-medium text-slate-800">Période<select className={cn(CHAMP_COMPACT, "mt-1.5 w-44")} value={m} onChange={(e) => setChoisi(e.target.value)}>{mois.map((x) => <option key={x} value={x}>{moisFr(x)}{declarations.some((d) => d.mois === x) ? " · déclarée" : ""}</option>)}</select></label>
                <BoutonsExport nom={`tva-${soc}-${m}`} feuilles={() => [{ nom: "TVA", lignes: decl ? [["Période", moisFr(m)], ["TVA collectée", decl.collectee], ["TVA déductible", decl.deductible], ["Crédit antérieur", decl.report], ["À payer", decl.aPayer], ["Crédit à reporter", decl.credit]] : [["Période", moisFr(m)], ...t!.collectee.map((x) => [x.compte, x.montant]), ["TVA non encore exigible", -t!.differee], ...t!.deductible.map((x) => [x.compte, x.montant]), ["Crédit antérieur", t!.report], ["À payer", t!.aPayer], ["Crédit", t!.credit]] }]} /></div>
              <div className="mt-4"><Registre entetes={["Rubrique", { t: "Montant", d: true }]}
                pied={<tr><td>{(decl ?? t!).aPayer ? "TVA à payer" : "Crédit de TVA à reporter"}</td><Mt v={(decl ?? t!).aPayer || (decl ?? t!).credit} zero /></tr>}>
                {t ? <>
                  {t.collectee.map((x) => <tr key={x.compte}><td><Compte n={x.compte} /></td><Mt v={x.montant} /></tr>)}
                  {t.differee > 0 && <tr><td className="text-slate-500">Part non encore encaissée, exigible plus tard</td><Mt v={-t.differee} /></tr>}
                  <tr className="font-semibold"><td>TVA collectée exigible</td><Mt v={t.totalCollectee} zero /></tr>
                  {t.deductible.map((x) => <tr key={x.compte}><td><Compte n={x.compte} /></td><Mt v={-x.montant} /></tr>)}
                  <tr className="font-semibold"><td>TVA déductible</td><Mt v={-t.totalDeductible} zero /></tr>
                  {t.report > 0 && <tr><td>Crédit du mois précédent</td><Mt v={-t.report} /></tr>}
                </> : <><tr><td>TVA collectée</td><Mt v={decl!.collectee} zero /></tr><tr><td>TVA déductible</td><Mt v={-decl!.deductible} zero /></tr><tr><td>Crédit antérieur</td><Mt v={-decl!.report} /></tr></>}
              </Registre></div>
              <div className="flex flex-wrap items-center justify-between gap-3 p-6 text-sm text-slate-600">
                {decl ? <><span>Déclarée par {decl.par} le {date(decl.date)}. <LienPiece id={decl.pieceId}>Voir l&apos;écriture</LienPiece></span>{decl.aPayer > 0 && (decl.payee ? <Badge ton="vert">{`Payée le ${date(decl.payee)}`}</Badge> : droit("compta.tresorerie") && <Bouton onClick={() => setPayer(decl.id)}>Payer {nombre(decl.aPayer)}</Bouton>)}</>
                  : <><span>{m >= TODAY.slice(0, 7) ? "Mois en cours : estimation, la déclaration s'ouvre à la fin du mois." : `À déposer avant le ${date(`${moisSuivant(m)}-15`)}. La validation solde les comptes 443 et 445.`}</span>{gere && m < TODAY.slice(0, 7) && <Bouton icone={Check} onClick={() => setErreurs(m !== aFaire ? [`Déclarez d'abord ${moisFr(aFaire)}.`] : agir((d) => declarerTva(d, soc, siege, m, par), `TVA ${moisFr(m)} déclarée.`))}>Valider la déclaration</Bouton>}</>}
              </div>
            </Carte>
            <Carte className="h-fit overflow-hidden pb-2"><TitreCarte titre={`Déclarations ${exo.debut.slice(0, 4)}`} />
              {declarations.length === 0 ? <EtatVide titre="Aucune déclaration" /> : <div className="mt-3"><Registre dense entetes={["Période", { t: "À payer", d: true }, { t: "Crédit", d: true }, "État"]} pied={<tr><td>Total payé ou dû</td><Mt v={somme(declarations, (d) => d.aPayer)} /><td /><td /></tr>}>{declarations.map((d) => <tr key={d.id}><td><button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setChoisi(d.mois)}>{moisFr(d.mois)}</button></td><Mt v={d.aPayer} /><Mt v={d.credit} /><td>{d.aPayer ? <Badge ton={d.payee ? "vert" : "ambre"}>{d.payee ? "Payée" : "À payer"}</Badge> : <Badge ton="bleu">Crédit</Badge>}</td></tr>)}</Registre></div>}
            </Carte>
          </div>
        ))}
        {onglet === "retenues" && <Carte className="overflow-hidden pb-2"><div className="flex flex-wrap items-end justify-between gap-3 pr-6"><TitreCarte titre="Retenues à reverser" aide="Retenues sur les fournisseurs (4478) et sur les salaires (4472)." /><BoutonsExport nom={`retenues-${soc}`} feuilles={() => [{ nom: "Retenues", lignes: [["Date", "Écriture", "Bénéficiaire", "Compte", "Montant"], ...retenues.map((r) => [r.x.date, r.x.numero, r.tiers?.nom ?? "Salariés", r.l.compte, r.l.credit])] }]} /></div>
          {retenues.length === 0 ? <EtatVide titre="Aucune retenue" /> : <div className="mt-3"><Registre dense entetes={["Date", "Écriture", "Bénéficiaire", "Compte", { t: "Montant", d: true }]} pied={<tr><td colSpan={4}>Total retenu</td><Mt v={somme(retenues, (r) => r.l.credit)} /></tr>}>{retenues.map((r) => <tr key={r.l.id}><td className="whitespace-nowrap">{date(r.x.date)}</td><td><LienPiece id={r.x.id}>{r.x.numero}</LienPiece></td><td className="font-medium text-slate-900">{r.tiers?.nom ?? "Salariés"}</td><td><Compte n={r.l.compte} /></td><Mt v={r.l.credit} /></tr>)}</Registre></div>}</Carte>}
        {onglet === "listings" && <><div className="flex justify-end"><BoutonsExport nom={`listings-${soc}-${exo.debut.slice(0, 4)}`} feuilles={() => [{ nom: "Clients", l: ventes }, { nom: "Fournisseurs", l: achats }].map((x) => ({ nom: x.nom, lignes: [["Tiers", societe.idFiscalLibelle, "Hors taxe", "TVA"], ...x.l.map((y) => [y.nom, y.idFiscal, y.ht, y.tva])] }))} /></div>
          <div className="grid gap-6 xl:grid-cols-2">{[{ t: "Clients", l: ventes }, { t: "Fournisseurs", l: achats }].map((g) => <Carte key={g.t} className="overflow-hidden pb-2"><TitreCarte titre={g.t} aide="Opérations de l'exercice, pour le listing annuel." />{g.l.length === 0 ? <EtatVide titre="Aucune opération" /> : <div className="mt-3"><Registre dense entetes={["Tiers", { t: "Hors taxe", d: true }, { t: "TVA", d: true }]} pied={<tr><td>Total</td><Mt v={somme(g.l, (x) => x.ht)} /><Mt v={somme(g.l, (x) => x.tva)} /></tr>}>{g.l.map((x) => <tr key={x.nom}><td><span className="font-medium text-slate-900">{x.nom}</span><span className={cn("block text-xs", x.idFiscal ? "text-slate-500" : "text-accent-700")}>{x.idFiscal || `${societe.idFiscalLibelle} manquant`}</span></td><Mt v={x.ht} /><Mt v={x.tva} /></tr>)}</Registre></div>}</Carte>)}</div></>}
        {onglet === "liasse" && <Carte className="overflow-hidden pb-2"><div className="flex flex-wrap items-end justify-between gap-3 pr-6"><TitreCarte titre="Comptes d'impôts" aide={`Base de préparation de la liasse fiscale, au ${date(finDeMois(limite))}. À compléter avec votre conseil fiscal.`} /><BoutonsExport nom={`impots-${soc}`} feuilles={() => [{ nom: "Impôts", lignes: [["Compte", "Débit", "Crédit", "Solde"], ...impots.map((x) => [x.n, x.d, x.cr, x.d - x.cr])] }]} /></div>
          {impots.length === 0 ? <EtatVide titre="Aucun mouvement" /> : <div className="mt-3"><Registre entetes={["Compte", { t: "Débit", d: true }, { t: "Crédit", d: true }, { t: "Mouvement net", d: true }]}>{impots.map((x) => <tr key={x.n}><td><Compte n={x.n} /></td><Mt v={x.d} /><Mt v={x.cr} /><Mt v={x.d - x.cr} zero /></tr>)}</Registre></div>}</Carte>}
      </div>
      <FormulaireAction titre="Payer la TVA" ouverte={!!payer} onFermer={() => setPayer("")} libelleValider="Payer" champs={[{ nom: "treso", libelle: "Compte", type: "choix", options: tresoreriesDe(c, soc).filter((x) => x.type === "Banque").map((x) => ({ valeur: x.id, libelle: x.nom })) }, { nom: "date", libelle: "Date", type: "date", defaut: TODAY }]}
        onValider={(v) => agir((d) => payerTva(d.compta, payer, v.treso, v.date, siege, par), "Paiement de la TVA comptabilisé.")} />
    </>
  );
}
