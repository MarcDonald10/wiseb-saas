"use client";

import { useState } from "react";
import { FileUp, PenLine } from "lucide-react";
import { date, nombre } from "@/lib/format";
import { auditer } from "@/lib/compta/moteur";
import { FORMATS_REPRISE, integrerReprise, lireReprise, type TypeReprise } from "@/lib/compta/operations";
import { CHAMP_COMPACT, Erreurs, Mt, Registre, useFinance } from "./finance";
import { Badge, Bouton, Carte, ChampLibre, TitreCarte, cn } from "./ui";

/** Reprise ou import de données : contrôle ligne par ligne avant d'intégrer quoi que ce soit. */
export function ImportComptable({ types }: { types: TypeReprise[] }) {
  const { c, soc, siege, exo, par, agir, droit } = useFinance();
  const [type, setType] = useState<TypeReprise>(types[0]);
  const [texte, setTexte] = useState("");
  const [jour, setJour] = useState(exo.debut);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const f = FORMATS_REPRISE[type];
  const lu = texte.trim() ? lireReprise(c, type, texte) : null;
  const ko = lu?.lignes.filter((l) => l.erreurs.length).length ?? 0;
  const rapports = c.reprises.filter((r) => r.societeId === soc);
  return (
    <div className="space-y-6">
      <Carte className="pb-6">
        <TitreCarte titre={types.length > 1 ? "Reprendre des données" : "Importer des écritures"} aide={f.aide} />
        <div className="mt-5 grid gap-4 px-6 lg:grid-cols-[16rem_1fr]">
          <div className="space-y-4">
            {types.length > 1 && <ChampLibre libelle="Données à reprendre"><select className={CHAMP_COMPACT} value={type} onChange={(e) => { setType(e.target.value as TypeReprise); setTexte(""); setErreurs([]); }}>{types.map((t) => <option key={t}>{t}</option>)}</select></ChampLibre>}
            {(type === "Balance d'ouverture" || type === "Soldes des tiers") && <ChampLibre libelle="Date de reprise"><input type="date" className={CHAMP_COMPACT} value={jour} onChange={(e) => setJour(e.target.value)} /></ChampLibre>}
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600 hover:border-brand-500 hover:bg-brand-50/40">
              <FileUp className="h-5 w-5 text-brand-700" aria-hidden /> Choisir un fichier CSV
              <input type="file" accept=".csv,.txt" className="sr-only" onChange={async (e) => { const x = e.target.files?.[0]; if (x) setTexte(await x.text()); e.target.value = ""; }} />
            </label>
            <Bouton variante="discret" taille="sm" onClick={() => setTexte(f.exemple)}>Charger un exemple</Bouton>
          </div>
          <ChampLibre libelle="Contenu du fichier" aide={`Colonnes attendues : ${f.colonnes.join(", ")}.`}><textarea rows={9} value={texte} onChange={(e) => { setTexte(e.target.value); setErreurs([]); }} className={cn(CHAMP_COMPACT, "h-auto py-2 font-mono text-xs")} placeholder={f.exemple} /></ChampLibre>
        </div>
        {lu?.erreur && <div className="px-6 pt-4"><Erreurs liste={[lu.erreur]} /></div>}
        {lu && !lu.erreur && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-3 px-6 pb-3 text-sm">
              <span className="font-medium text-slate-900">{lu.lignes.length} lignes lues</span>
              <Badge ton={ko ? "rouge" : "vert"}>{ko ? `${ko} en erreur` : "Toutes valides"}</Badge>
              {type !== "Plan comptable" && <span className="text-slate-600">Débit {nombre(lu.debit)} · crédit {nombre(lu.credit)} · écart {nombre(lu.debit - lu.credit)}</span>}
              <Bouton className="ml-auto" disabled={!lu.lignes.length || ko > 0} onClick={() => { const r = agir((d) => integrerReprise(d.compta, type, soc, siege, lu.lignes, jour, par), "Données intégrées, rapport disponible."); setErreurs(r); if (!r.length) setTexte(""); }}>Intégrer</Bouton>
            </div>
            <div className="px-6"><Erreurs liste={erreurs} /></div>
            <Registre dense entetes={["Ligne", "Compte", "Contenu", { t: "Débit", d: true }, { t: "Crédit", d: true }, "Contrôle"]}>
              {lu.lignes.slice(0, 50).map((l) => (
                <tr key={l.n}><td className="text-slate-500">{l.n}</td><td className="font-mono text-[13px]">{l.compte}{l.valeurs.compte !== l.compte && <span className="text-slate-400"> ← {l.valeurs.compte}</span>}</td><td className="text-slate-600">{l.valeurs.libelle ?? l.valeurs.intitule ?? l.valeurs.reference}</td><Mt v={l.debit} /><Mt v={l.credit} /><td className={l.erreurs.length ? "text-rose-700" : "text-brand-700"}>{l.erreurs.join(", ") || "Valide"}</td></tr>
              ))}
            </Registre>
          </div>
        )}
      </Carte>
      {rapports.length > 0 && (
        <Carte className="overflow-hidden pb-2">
          <TitreCarte titre="Rapports de reprise" aide="Chaque rapport est signé par le chef comptable après contrôle." />
          <div className="mt-3"><Registre entetes={["Données", "Date", { t: "Lignes", d: true }, { t: "Débit", d: true }, { t: "Crédit", d: true }, { t: "Écart", d: true }, "Signature"]}>
            {rapports.map((r) => (
              <tr key={r.id}><td className="font-medium text-slate-900">{r.type}</td><td>{date(r.date)}, {r.par}</td><Mt v={r.lignes} /><Mt v={r.debit} /><Mt v={r.credit} /><Mt v={r.ecart} zero />
                <td>{r.signePar ? `Signé par ${r.signePar}` : droit("compta.valider") ? <Bouton variante="secondaire" taille="sm" icone={PenLine} onClick={() => agir((d) => ({ c: auditer({ ...d.compta, reprises: d.compta.reprises.map((x) => (x.id === r.id ? { ...x, signePar: par } : x)) }, par, "Rapport de reprise signé", r.type) }), "Rapport signé.")}>Signer</Bouton> : "À signer"}</td></tr>
            ))}
          </Registre></div>
        </Carte>
      )}
    </div>
  );
}
