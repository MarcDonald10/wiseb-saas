"use client";

import { useState } from "react";
import { Moon, Plus, Trash2 } from "lucide-react";
import { calculHeures, majorations } from "@/lib/calculs";
import { JOURS_COURTS, addDays, dateCourte, decimal, fcfa, taux } from "@/lib/format";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { Employe, FeuilleTemps, LigneTemps } from "@/lib/types";
import { Bouton, cn } from "./ui";

const CELLULE = "h-9 w-full rounded-lg border border-slate-200 bg-paper px-1 text-center text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:border-transparent disabled:bg-transparent";

const nombreOuZero = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.min(24, Math.round(n * 2) / 2) : 0;
};

/** Grille d'une feuille de temps : lignes par projet × jours, heures de nuit, totaux et majorations. */
export function GrilleTemps({ feuille, employe, editable, onChange }: {
  feuille: Pick<FeuilleTemps, "lignes" | "nuit" | "semaine">;
  employe: Employe;
  editable: boolean;
  onChange?: (lignes: LigneTemps[], nuit: number[]) => void;
}) {
  const { data } = useApp();
  const [jourMobile, setJourMobile] = useState(0);
  const regles = data.reglesTemps;
  const calcul = calculHeures(feuille, regles);
  const projets = data.projets.filter((p) => p.agenceId === employe.agenceId && p.statut !== "Terminé");
  const jours = Array.from({ length: 7 }, (_, j) => addDays(feuille.semaine, j));
  const nomProjet = (id: string | null) => (id ? (data.projets.find((p) => p.id === id)?.nom ?? "—") : "Hors projet (interne)");

  const majLigne = (id: string, patch: Partial<LigneTemps>) =>
    onChange?.(feuille.lignes.map((l) => (l.id === id ? { ...l, ...patch } : l)), feuille.nuit);
  const majHeure = (l: LigneTemps, j: number, v: string) => {
    const heures = [...l.heures];
    heures[j] = nombreOuZero(v);
    majLigne(l.id, { heures });
  };
  const majNuit = (j: number, v: string) => {
    const nuit = [...feuille.nuit];
    nuit[j] = Math.min(nombreOuZero(v), calcul.parJour[j]);
    onChange?.(feuille.lignes, nuit);
  };
  const ajouter = () =>
    onChange?.([...feuille.lignes, { id: nouvelId("lt"), projetId: projets[0]?.id ?? null, activite: "", heures: [0, 0, 0, 0, 0, 0, 0] }], feuille.nuit);
  const retirer = (id: string) => onChange?.(feuille.lignes.filter((l) => l.id !== id), feuille.nuit);

  const choixProjet = (l: LigneTemps) =>
    editable ? (
      <select
        aria-label="Projet"
        value={l.projetId ?? ""}
        onChange={(e) => majLigne(l.id, { projetId: e.target.value || null })}
        className="h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-paper px-2 text-sm focus:border-brand-500 focus:outline-none"
      >
        {projets.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.nom}</option>)}
        <option value="">Hors projet (interne)</option>
      </select>
    ) : (
      <span className="block truncate text-sm font-medium text-slate-900">{nomProjet(l.projetId)}</span>
    );
  const choixActivite = (l: LigneTemps) =>
    editable ? (
      <input
        aria-label="Activité"
        value={l.activite}
        onChange={(e) => majLigne(l.id, { activite: e.target.value })}
        placeholder="Activité (ex. câblage)"
        className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-paper px-2 text-xs placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
      />
    ) : (
      <span className="block truncate text-xs text-slate-500">{l.activite || "—"}</span>
    );

  return (
    <div className="space-y-5">
      {/* Ordinateur : grille complète */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.1em] text-slate-500">
              <th scope="col" className="w-[30%] pb-2 text-left font-semibold">Projet et activité</th>
              {jours.map((d, j) => (
                <th key={d} scope="col" className={cn("pb-2 font-semibold", j >= 5 && "text-slate-400")}>
                  {JOURS_COURTS[j]}
                  <span className="block font-normal normal-case tracking-normal">{dateCourte(d)}</span>
                </th>
              ))}
              <th scope="col" className="pb-2 text-right font-semibold">Total</th>
              {editable && <th className="w-8" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {feuille.lignes.map((l) => (
              <tr key={l.id}>
                <td className="py-2 pr-3">{choixProjet(l)}{choixActivite(l)}</td>
                {l.heures.map((h, j) => (
                  <td key={j} className={cn("px-0.5 py-2", j >= 5 && "bg-slate-50/70")}>
                    <input
                      aria-label={`${nomProjet(l.projetId)}, ${JOURS_COURTS[j]}`}
                      inputMode="decimal"
                      disabled={!editable}
                      value={h ? decimal(h) : ""}
                      placeholder={editable ? "0" : "—"}
                      onChange={(e) => majHeure(l, j, e.target.value)}
                      className={CELLULE}
                    />
                  </td>
                ))}
                <td className="py-2 pl-2 text-right font-semibold tabular-nums text-slate-900">{decimal(l.heures.reduce((s, h) => s + h, 0))} h</td>
                {editable && (
                  <td className="py-2 pl-1">
                    <Bouton variante="discret" taille="sm" icone={Trash2} aria-label="Retirer la ligne" onClick={() => retirer(l.id)} />
                  </td>
                )}
              </tr>
            ))}
            <tr className="text-slate-600">
              <td className="py-2 pr-3 text-sm"><span className="inline-flex items-center gap-1.5"><Moon className="h-3.5 w-3.5 text-accent-500" aria-hidden />dont heures de nuit</span>
                <span className="block text-xs text-slate-400">{regles.nuitDebut} – {regles.nuitFin}</span></td>
              {feuille.nuit.map((h, j) => (
                <td key={j} className={cn("px-0.5 py-2", j >= 5 && "bg-slate-50/70")}>
                  <input aria-label={`Heures de nuit, ${JOURS_COURTS[j]}`} inputMode="decimal" disabled={!editable} value={h ? decimal(h) : ""} placeholder={editable ? "0" : "—"} onChange={(e) => majNuit(j, e.target.value)} className={CELLULE} />
                </td>
              ))}
              <td className="py-2 pl-2 text-right tabular-nums">{decimal(calcul.nuit)} h</td>
              {editable && <td />}
            </tr>
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
              <th scope="row" className="py-2.5 text-left">Total du jour</th>
              {calcul.parJour.map((h, j) => (
                <td key={j} className={cn("py-2.5 text-center tabular-nums", h > 10 && "text-rose-700")}>{h ? decimal(h) : "—"}</td>
              ))}
              <td className="py-2.5 pl-2 text-right font-display text-lg tabular-nums">{decimal(calcul.total)} h</td>
              {editable && <td />}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Téléphone : un jour à la fois */}
      <div className="md:hidden">
        <div role="tablist" aria-label="Jour" className="grid grid-cols-7 gap-1">
          {jours.map((d, j) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={jourMobile === j}
              onClick={() => setJourMobile(j)}
              className={cn("rounded-xl py-1.5 text-center", jourMobile === j ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-600")}
            >
              <span className="block text-[10px] uppercase">{JOURS_COURTS[j].slice(0, 3)}</span>
              <span className="block text-sm font-semibold">{d.slice(8)}</span>
              <span className={cn("block text-[10px] tabular-nums", jourMobile === j ? "text-accent-300" : "text-slate-400")}>{calcul.parJour[j] ? `${decimal(calcul.parJour[j])} h` : "·"}</span>
            </button>
          ))}
        </div>
        <ul className="mt-3 space-y-2">
          {feuille.lignes.map((l) => (
            <li key={l.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">{choixProjet(l)}{choixActivite(l)}</div>
                <label className="w-20 shrink-0">
                  <span className="sr-only">Heures</span>
                  <input inputMode="decimal" disabled={!editable} value={l.heures[jourMobile] ? decimal(l.heures[jourMobile]) : ""} placeholder="0" onChange={(e) => majHeure(l, jourMobile, e.target.value)} className={cn(CELLULE, "h-11 text-base")} />
                </label>
              </div>
              {editable && <button type="button" onClick={() => retirer(l.id)} className="mt-2 text-xs font-medium text-rose-700">Retirer la ligne</button>}
            </li>
          ))}
          <li className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
            <Moon className="h-4 w-4 text-accent-500" aria-hidden />
            <span className="flex-1">dont heures de nuit</span>
            <input aria-label="Heures de nuit" inputMode="decimal" disabled={!editable} value={feuille.nuit[jourMobile] ? decimal(feuille.nuit[jourMobile]) : ""} placeholder="0" onChange={(e) => majNuit(jourMobile, e.target.value)} className={cn(CELLULE, "h-10 w-20")} />
          </li>
        </ul>
      </div>

      {editable && (
        <Bouton variante="secondaire" taille="sm" icone={Plus} onClick={ajouter}>Ajouter une ligne</Bouton>
      )}

      <ResumeHeures calcul={calcul} tauxHoraire={employe.tauxHoraire} employeId={employe.id} />
    </div>
  );
}

function ResumeHeures({ calcul, tauxHoraire, employeId }: { calcul: ReturnType<typeof calculHeures>; tauxHoraire: number; employeId: string }) {
  const { data, droit, user } = useApp();
  const regles = data.reglesTemps;
  // Le montant n'est visible que du salarié lui-même ou des rôles autorisés à voir les taux.
  const voirMontant = droit("rh.taux") || user?.employeId === employeId;
  return (
    <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200/70 sm:grid-cols-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Heures normales</p>
        <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{decimal(calcul.normales)} <span className="text-sm font-sans font-medium text-slate-500">/ {regles.dureeLegale} h</span></p>
      </div>
      <div className="sm:col-span-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Heures supplémentaires</p>
        <p className="mt-1 font-display text-2xl font-semibold text-accent-700">{decimal(calcul.sup)} h</p>
        <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
          {calcul.tranches.map((t) => (
            <li key={t.libelle} className={cn("flex justify-between gap-2", t.heures === 0 && "text-slate-400")}>
              <span>{t.libelle} · majoration {taux(t.taux)}</span>
              <span className="tabular-nums">{decimal(t.heures)} h</span>
            </li>
          ))}
          <li className={cn("flex justify-between gap-2", calcul.nuit === 0 && "text-slate-400")}>
            <span>Heures de nuit · majoration {taux(regles.majorationNuit)}</span>
            <span className="tabular-nums">{decimal(calcul.nuit)} h</span>
          </li>
        </ul>
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Majorations estimées</p>
        <p className="mt-1 font-display text-2xl font-semibold text-slate-900">{voirMontant ? fcfa(majorations(calcul, regles, tauxHoraire)) : "—"}</p>
        <p className="mt-0.5 text-xs text-slate-500">Règles par défaut, à confirmer avec vous.</p>
      </div>
    </div>
  );
}
