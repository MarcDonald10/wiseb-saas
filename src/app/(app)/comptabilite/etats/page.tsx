"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { date } from "@/lib/format";
import { detailNote, etatsFinanciers, NOTES, soldesAnormaux } from "@/lib/compta/etats";
import { intitule, piecesDe, soldes, somme } from "@/lib/compta/moteur";
import { BoutonsExport, Compte, Mt, Registre, TitreFinance, parametre, useFinance } from "@/components/finance";
import { Badge, Carte, EtatVide, Onglets, TitreCarte } from "@/components/ui";

type Vue = "bilan" | "resultat" | "grand-livre" | "balance" | "journal" | "flux" | "notes";

export default function EtatsComptables() {
  const f = useFinance();
  const { c, soc, exo } = f;
  const [vue, setVue] = useState<Vue>(() => (parametre("vue") as Vue) || "bilan");
  const [compte, setCompte] = useState(() => parametre("compte"));
  const e = etatsFinanciers(c, soc, exo.id);
  const s = soldes(c, soc, { exerciceId: exo.id });
  const comptes = [...s.values()].filter((x) => !compte || x.compte.startsWith(compte)).sort((a, b) => a.compte.localeCompare(b.compte));
  const balance = [...s.values()].sort((a, b) => a.compte.localeCompare(b.compte)).filter((x) => x.solde);
  const debit = somme(balance, (x) => x.debit), credit = somme(balance, (x) => x.credit);
  const journal = useMemo(() => piecesDe(c, soc).filter((p) => p.exerciceId === exo.id && p.etat === "Validée").sort((a, b) => a.date.localeCompare(b.date) || a.numero.localeCompare(b.numero)), [c, soc, exo.id]);
  const anormaux = soldesAnormaux(c, s, ["58", "486"]);

  const exportFeuille = (nom: string, lignes: (string | number)[][]) => [{ nom, lignes }];

  return (
    <>
      <TitreFinance titre="États comptables" description={`${f.societe.nom}, exercice du ${date(exo.debut)} au ${date(exo.fin)}. Brouillards et contre-passations non actives exclus.`} />
      <Onglets<Vue> valeur={vue} onChange={setVue} onglets={[
        { id: "bilan", libelle: "Bilan" }, { id: "resultat", libelle: "Compte de résultat" },
        { id: "grand-livre", libelle: "Grand livre" }, { id: "balance", libelle: "Balance" },
        { id: "journal", libelle: "Journal général" }, { id: "flux", libelle: "Tableau des flux" }, { id: "notes", libelle: "Notes annexes" },
      ]} />

      <div className="space-y-6">
        {vue === "bilan" && (
          <div className="grid gap-6 xl:grid-cols-2">
            {[{ titre: "Actif", lignes: e.bilan.actif, total: e.bilan.totalActif }, { titre: "Passif", lignes: e.bilan.passif, total: e.bilan.totalPassif }].map((g) => (
              <Carte key={g.titre} className="overflow-hidden pb-2">
                <div className="flex items-end justify-between gap-3 pr-6"><TitreCarte titre={g.titre} /><BoutonsExport nom={`bilan-${g.titre.toLowerCase()}-${soc}`} feuilles={() => exportFeuille(g.titre, [["Réf.", "Rubrique", "Exercice", "N-1"], ...g.lignes.map((l) => [l.ref, l.libelle, l.net, l.n1])])} /></div>
                <div className="mt-3"><Registre legende={`Bilan ${g.titre}`} entetes={["Réf.", "Rubrique", { t: "Exercice", d: true }, { t: "N-1", d: true }]}>
                  {g.lignes.map((l) => <tr key={l.ref} className={l.niveau === "total" ? "border-t border-slate-300 font-semibold text-slate-900" : l.niveau === "titre" ? "bg-slate-50 font-medium text-slate-800" : ""}>
                    <td className="font-mono text-xs">{l.ref}</td>
                    <td>{l.comptes?.[0] ? <Link href={`/comptabilite/etats?vue=grand-livre&compte=${l.comptes[0]}&societe=${soc}`} className="hover:underline">{l.libelle}</Link> : l.libelle}</td>
                    <Mt v={l.net} fort={l.niveau === "total"} /><Mt v={l.n1} />
                  </tr>)}
                </Registre></div>
                {g.titre === "Actif" && e.bilan.nonAffectes.length > 0 && <p className="px-6 py-3 text-xs text-amber-700">Comptes non affectés : {e.bilan.nonAffectes.map((x) => x.compte).join(", ")}</p>}
              </Carte>
            ))}
          </div>
        )}

        {vue === "resultat" && (
          <Carte className="overflow-hidden pb-2">
            <div className="flex items-end justify-between gap-3 pr-6"><TitreCarte titre="Compte de résultat" aide="Charges négatives, produits positifs." /><BoutonsExport nom={`resultat-${soc}-${exo.id}`} feuilles={() => exportFeuille("Compte de résultat", [["Réf.", "Rubrique", "Exercice", "N-1"], ...e.resultat.map((l) => [l.ref, l.libelle, l.net, l.n1])])} /></div>
            <div className="mt-3"><Registre legende="Compte de résultat" entetes={["Réf.", "Rubrique", { t: "Exercice", d: true }, { t: "N-1", d: true }]}>
              {e.resultat.map((l) => <tr key={l.ref} className={l.niveau === "total" ? "border-t border-slate-300 font-semibold text-slate-900" : ""}><td className="font-mono text-xs">{l.ref}</td><td>{l.libelle}</td><Mt v={l.net} fort={l.niveau === "total"} /><Mt v={l.n1} /></tr>)}
            </Registre></div>
          </Carte>
        )}

        {vue === "grand-livre" && (
          <Carte className="overflow-hidden pb-2">
            <div className="flex flex-wrap items-end justify-between gap-3 pr-6"><TitreCarte titre="Grand livre" aide="Filtrez par numéro de compte." /><label className="text-sm text-slate-700">Compte
              <input value={compte} onChange={(e) => setCompte(e.target.value)} list="comptes-etats" placeholder="Ex. 4111" className="ml-2 h-9 rounded-lg border border-slate-300 px-3" />
              <datalist id="comptes-etats">{c.plan.filter((p) => p.actif).map((p) => <option key={p.numero} value={p.numero}>{p.intitule}</option>)}</datalist>
            </label></div>
            {comptes.length === 0 ? <EtatVide titre="Aucun compte" texte="Saisissez un préfixe ou un numéro complet." /> : <div className="mt-3"><Registre entetes={["Compte", "Intitulé", { t: "Débit", d: true }, { t: "Crédit", d: true }, { t: "Solde", d: true }]}>
              {comptes.map((x) => <tr key={x.compte}><td><Compte n={x.compte} href={false} /></td><td>{intitule(c, x.compte)}</td><Mt v={x.debit} /><Mt v={x.credit} /><Mt v={x.solde} fort /></tr>)}
            </Registre></div>}
          </Carte>
        )}

        {vue === "balance" && (
          <Carte className="overflow-hidden pb-2">
            <div className="flex items-end justify-between gap-3 pr-6"><TitreCarte titre="Balance générale" aide={`Contrôle : débit ${debit.toLocaleString("fr-FR")} / crédit ${credit.toLocaleString("fr-FR")}.`} /><BoutonsExport nom={`balance-${soc}-${exo.id}`} feuilles={() => exportFeuille("Balance", [["Compte", "Intitulé", "Débit", "Crédit", "Solde débiteur", "Solde créditeur"], ...balance.map((x) => [x.compte, intitule(c, x.compte), x.debit, x.credit, x.solde > 0 ? x.solde : 0, x.solde < 0 ? -x.solde : 0])])} /></div>
            {balance.length === 0 ? <EtatVide titre="Balance vide" /> : <div className="mt-3"><Registre entetes={["Compte", "Intitulé", { t: "Débit", d: true }, { t: "Crédit", d: true }, { t: "Solde D", d: true }, { t: "Solde C", d: true }]} pied={<tr><td colSpan={2}>Total</td><Mt v={debit} /><Mt v={credit} /><Mt v={somme(balance, (x) => Math.max(0, x.solde))} /><Mt v={somme(balance, (x) => Math.max(0, -x.solde))} /></tr>}>
              {balance.map((x) => <tr key={x.compte}><td><Compte n={x.compte} /></td><td>{intitule(c, x.compte)}</td><Mt v={x.debit} /><Mt v={x.credit} /><Mt v={Math.max(0, x.solde)} /><Mt v={Math.max(0, -x.solde)} /></tr>)}
            </Registre></div>}
            {anormaux.length > 0 && <p className="px-6 py-3 text-xs text-amber-700">Soldes contraires au sens normal : {anormaux.map((x) => x.compte).join(", ")}</p>}
          </Carte>
        )}

        {vue === "journal" && (
          <Carte className="overflow-hidden pb-2">
            <div className="flex items-end justify-between gap-3 pr-6"><TitreCarte titre="Journal général" /><BoutonsExport nom={`journal-${soc}-${exo.id}`} feuilles={() => exportFeuille("Journal", [["Date", "Pièce", "Journal", "Compte", "Libellé", "Débit", "Crédit"], ...journal.flatMap((p) => p.lignes.map((l) => [p.date, p.numero, p.journal, l.compte, l.libelle, l.debit, l.credit]))])} /></div>
            {journal.length === 0 ? <EtatVide titre="Aucune écriture validée" /> : <div className="mt-3"><Registre entetes={["Date", "Écriture", "Journal", "Compte", "Libellé", { t: "Débit", d: true }, { t: "Crédit", d: true }]}>
              {journal.flatMap((p) => p.lignes.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{date(p.date)}</td><td><Link href={`/comptabilite/ecritures/${p.id}`} className="font-mono text-xs font-medium text-brand-700 hover:underline">{p.numero}</Link></td><td>{p.journal}</td><td><Compte n={l.compte} /></td><td>{l.libelle}</td><Mt v={l.debit} /><Mt v={l.credit} /></tr>))}
            </Registre></div>}
          </Carte>
        )}

        {vue === "flux" && (
          <Carte className="overflow-hidden pb-2">
            <TitreCarte titre="Tableau des flux de trésorerie" aide="Méthode indirecte, avec rapprochement de la trésorerie nette." />
            {e.flux ? <div className="mt-3"><Registre entetes={["Réf.", "Rubrique", { t: "Montant", d: true }]}>
              {e.flux.lignes.map((l) => <tr key={l.ref} className={l.niveau === "total" ? "border-t border-slate-300 font-semibold" : ""}><td className="font-mono text-xs">{l.ref}</td><td>{l.libelle}</td><Mt v={l.net} fort={l.niveau === "total"} /></tr>)}
            </Registre></div> : <EtatVide titre="Exercice repris" texte="Le tableau des flux n'est pas disponible pour une balance reprise de l'ancien logiciel." />}
            {e.flux && Math.abs(e.flux.ecart) > 1 && <p className="px-6 py-3 text-xs text-amber-700">Écart de rapprochement : {e.flux.ecart} FCFA.</p>}
          </Carte>
        )}

        {vue === "notes" && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {NOTES.map((note) => {
              const d = detailNote(c, note, e.s, e.s1);
              return <Carte key={note.n} className="p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="font-display text-lg font-semibold text-slate-900">Note {note.n}</h2><p className="text-sm font-medium">{note.titre}</p></div><Badge>{`${d.lignes.length} comptes`}</Badge></div>
                <p className="mt-2 text-xs text-slate-500">{note.aide}</p>
                {d.lignes.length ? <ul className="mt-4 space-y-2">{d.lignes.map((l) => <li key={l.compte} className="flex items-center justify-between gap-3 text-sm"><span className="font-mono text-xs">{l.compte}</span><span className="tabular-nums font-medium">{l.n.toLocaleString("fr-FR")}</span></li>)}</ul> : <p className="mt-4 text-sm text-slate-400">Aucun montant.</p>}
                <div className="mt-4 flex justify-between border-t border-slate-200 pt-3 text-sm font-semibold"><span>Total</span><span>{d.total.toLocaleString("fr-FR")}</span></div>
              </Carte>;
            })}
          </div>
        )}
      </div>
    </>
  );
}
