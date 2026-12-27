"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { auditer } from "@/lib/compta/moteur";
import type { ParametresSociete, SystemeComptable } from "@/lib/compta/types";
import { Erreurs, TitreFinance, useFinance } from "@/components/finance";
import { Badge, Bouton, Carte, EtatVide, Onglets, TitreCarte } from "@/components/ui";
import { CHAMP_COMPACT } from "@/components/finance";

type Onglet = "general" | "plan" | "taxes" | "audit";

export default function ParametresComptables() {
  const f = useFinance();
  const { c, soc, par, droit, agir } = f;
  const p0 = c.parametres.find((p) => p.societeId === soc)!;
  const [onglet, setOnglet] = useState<Onglet>("general");
  const [p, setP] = useState<ParametresSociete>(p0);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const modifiable = droit("compta.parametrer");
  const modifie = JSON.stringify(p) !== JSON.stringify(p0);
  const majP = <K extends keyof ParametresSociete>(k: K, v: ParametresSociete[K]) => setP((x) => ({ ...x, [k]: v }));

  const enregistrer = () => setErreurs(agir((d) => ({
    c: auditer({ ...d.compta, parametres: d.compta.parametres.map((x) => x.societeId === soc ? p : x) }, par, "Paramètres comptables modifiés", soc.toUpperCase()),
  }), "Paramètres comptables enregistrés."));

  return (
    <>
      <TitreFinance titre="Paramètres comptables" description="Paramétrage fiscal, seuils, plan de comptes et piste d'audit." action={modifiable && modifie && <Bouton icone={Save} onClick={enregistrer}>Enregistrer</Bouton>} />
      <Onglets<Onglet> valeur={onglet} onChange={setOnglet} onglets={[{ id: "general", libelle: "Général" }, { id: "plan", libelle: "Plan de comptes" }, { id: "taxes", libelle: "Taxes" }, { id: "audit", libelle: "Piste d'audit" }]} />
      <div className="mt-6 space-y-6">
        <Erreurs liste={erreurs} />
        {onglet === "general" && (
          <Carte className="grid gap-5 p-6 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-800">Système comptable
              <select className={`${CHAMP_COMPACT} mt-1.5`} disabled={!modifiable} value={p.systeme} onChange={(e) => majP("systeme", e.target.value as SystemeComptable)}>
                <option>Normal</option><option>Allégé</option><option>Minimal de trésorerie</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-800">Exigibilité de la TVA
              <select className={`${CHAMP_COMPACT} mt-1.5`} disabled={!modifiable} value={p.exigibilite} onChange={(e) => majP("exigibilite", e.target.value as ParametresSociete["exigibilite"])}>
                <option>Facturation</option><option>Encaissement</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-800">Formulaire fiscal
              <input className={`${CHAMP_COMPACT} mt-1.5`} disabled={!modifiable} value={p.formulaireTva} onChange={(e) => majP("formulaireTva", e.target.value)} />
            </label>
            <label className="text-sm font-medium text-slate-800">Durée de conservation (années)
              <input type="number" min="1" className={`${CHAMP_COMPACT} mt-1.5`} disabled={!modifiable} value={p.conservation} onChange={(e) => majP("conservation", Number(e.target.value))} />
            </label>
            <label className="text-sm font-medium text-slate-800">Seuil de capitalisation
              <input type="number" min="0" className={`${CHAMP_COMPACT} mt-1.5`} disabled={!modifiable} value={p.seuilCapitalisation} onChange={(e) => majP("seuilCapitalisation", Number(e.target.value))} />
            </label>
            <label className="text-sm font-medium text-slate-800">Tranches ancienneté
              <input className={`${CHAMP_COMPACT} mt-1.5`} disabled={!modifiable} value={p.tranchesAgees.join(", ")} onChange={(e) => majP("tranchesAgees", e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => x > 0))} />
              <span className="mt-1 block text-xs font-normal text-slate-500">Jours, séparés par des virgules.</span>
            </label>
            <label className="flex items-center gap-3 text-sm font-medium text-slate-800 sm:col-span-2">
              <input type="checkbox" className="h-4 w-4 accent-brand-600" disabled={!modifiable} checked={p.blocagePlafond} onChange={(e) => majP("blocagePlafond", e.target.checked)} />
              Bloquer les factures qui dépassent le plafond client
            </label>
            <label className="flex items-center gap-3 text-sm font-medium text-slate-800 sm:col-span-2">
              <input type="checkbox" className="h-4 w-4 accent-brand-600" disabled={!modifiable} checked={p.fiscalParallele} onChange={(e) => majP("fiscalParallele", e.target.checked)} />
              Tenir un suivi fiscal parallèle
            </label>
          </Carte>
        )}
        {onglet === "plan" && (
          <Carte className="overflow-hidden pb-2">
            <TitreCarte titre={`${c.versionPlan} · ${c.plan.length} comptes`} aide="Les comptes officiels peuvent être désactivés ou complétés, sans modifier leurs numéros." />
            <div className="mt-3 max-h-[36rem] overflow-y-auto">
              <table className="w-full text-left text-sm [&_td]:border-t [&_td]:px-6 [&_td]:py-2 [&_th]:px-6 [&_th]:py-2">
                <thead><tr className="text-xs uppercase text-slate-500"><th>Numéro</th><th>Intitulé</th><th>Nature</th><th>État</th></tr></thead>
                <tbody>{c.plan.filter((x) => x.officiel).slice(0, 500).map((x) => <tr key={x.numero}><td className="font-mono text-xs">{x.numero}</td><td>{x.intitule}</td><td>{x.nature}</td><td><Badge ton={x.actif ? "vert" : "neutre"}>{x.actif ? "Actif" : "Inactif"}</Badge></td></tr>)}</tbody>
              </table>
            </div>
          </Carte>
        )}
        {onglet === "taxes" && (
          <div className="grid gap-4 md:grid-cols-2">
            {c.taxes.filter((x) => x.societeId === soc).map((taxe) => <Carte key={taxe.id} className="p-5"><div className="flex items-start justify-between"><div><h2 className="font-display text-lg font-semibold">{taxe.libelle}</h2><p className="text-sm text-slate-500">Collectée {taxe.collectee} · Déductible {taxe.deductible}</p></div><Badge ton={taxe.actif ? "vert" : "neutre"}>{taxe.actif ? "Actif" : "Inactif"}</Badge></div><p className="mt-4 text-2xl font-semibold tabular-nums text-slate-900">{(taxe.taux * 100).toLocaleString("fr-FR")} %</p></Carte>)}
            {c.taxes.filter((x) => x.societeId === soc).length === 0 && <Carte><EtatVide titre="Aucune taxe" /></Carte>}
          </div>
        )}
        {onglet === "audit" && (
          <Carte className="overflow-hidden pb-2">
            <TitreCarte titre="Dernières opérations" aide="Traçabilité des validations, clôtures et modifications." />
            {c.audit.length === 0 ? <EtatVide titre="Aucune trace" /> : <div className="mt-3 max-h-[36rem] overflow-y-auto"><table className="w-full text-left text-sm [&_td]:border-t [&_td]:px-6 [&_td]:py-2.5"><thead><tr className="text-xs uppercase text-slate-500"><th>Date</th><th>Utilisateur</th><th>Action</th><th>Objet</th><th>Empreinte</th></tr></thead><tbody>{c.audit.slice().reverse().slice(0, 200).map((x) => <tr key={x.id}><td className="whitespace-nowrap">{x.date}</td><td>{x.par}</td><td className="font-medium">{x.action}</td><td>{x.objet}{x.detail ? ` · ${x.detail}` : ""}</td><td className="font-mono text-xs">{x.empreinte}</td></tr>)}</tbody></table></div>}
          </Carte>
        )}
      </div>
    </>
  );
}
