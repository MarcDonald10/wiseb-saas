"use client";

import { useState } from "react";
import { GripVertical } from "lucide-react";
import { cn } from "./ui";

type Props<T, C extends string> = {
  colonnes: { id: C; libelle: string; total?: string }[];
  elements: T[];
  cle: (e: T) => string;
  colonne: (e: T) => C;
  carte: (e: T) => React.ReactNode;
  onDeplacer: (e: T, vers: C) => void;
  /** libellé lisible d'un élément, pour l'accessibilité */
  libelle: (e: T) => string;
  large?: boolean;
};

/**
 * Tableau Kanban : glisser-déposer à la souris, et sélecteur d'étape sur chaque carte
 * pour le clavier et les écrans tactiles.
 */
export function Kanban<T, C extends string>({ colonnes, elements, cle, colonne, carte, onDeplacer, libelle, large }: Props<T, C>) {
  const [glisse, setGlisse] = useState<string | null>(null);
  const [survol, setSurvol] = useState<C | null>(null);

  const deposer = (vers: C) => {
    const e = elements.find((x) => cle(x) === glisse);
    if (e && colonne(e) !== vers) onDeplacer(e, vers);
    setGlisse(null);
    setSurvol(null);
  };

  return (
    <div className="sans-barre -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
      {colonnes.map((col) => {
        const cartes = elements.filter((e) => colonne(e) === col.id);
        const cible = survol === col.id && glisse !== null;
        return (
          <section
            key={col.id}
            aria-label={col.libelle}
            onDragOver={(ev) => {
              ev.preventDefault();
              ev.dataTransfer.dropEffect = "move";
              if (survol !== col.id) setSurvol(col.id);
            }}
            onDragLeave={(ev) => {
              if (!ev.currentTarget.contains(ev.relatedTarget as Node)) setSurvol(null);
            }}
            onDrop={(ev) => {
              ev.preventDefault();
              deposer(col.id);
            }}
            className={cn(
              "shrink-0 rounded-2xl p-3 ring-1 ring-inset transition-colors",
              large ? "w-72 lg:w-auto lg:flex-1" : "w-72",
              cible ? "bg-accent-50 ring-accent-300" : "bg-slate-200/45 ring-slate-200/70",
            )}
          >
            <header className="mb-3 flex items-baseline justify-between gap-2 px-1">
              <h2 className="text-sm font-semibold text-slate-800">
                {col.libelle} <span className="font-normal text-slate-500">({cartes.length})</span>
              </h2>
              {col.total && <span className="text-xs tabular-nums text-slate-500">{col.total}</span>}
            </header>
            <ul className="min-h-16 space-y-2">
              {cartes.map((e) => {
                const id = cle(e);
                return (
                  <li
                    key={id}
                    draggable
                    onDragStart={(ev) => {
                      ev.dataTransfer.effectAllowed = "move";
                      ev.dataTransfer.setData("text/plain", id);
                      setGlisse(id);
                    }}
                    onDragEnd={() => {
                      setGlisse(null);
                      setSurvol(null);
                    }}
                    className={cn(
                      "group relative cursor-grab rounded-xl border border-slate-200/80 bg-paper p-3.5 shadow-xs transition-all active:cursor-grabbing",
                      glisse === id ? "rotate-1 opacity-50" : "hover:border-slate-300 hover:shadow-card",
                    )}
                  >
                    <GripVertical className="absolute right-2 top-3 h-4 w-4 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                    {carte(e)}
                    <label className="mt-2.5 block">
                      <span className="sr-only">Colonne de {libelle(e)}</span>
                      <select
                        value={colonne(e)}
                        onChange={(ev) => onDeplacer(e, ev.target.value as C)}
                        className="h-8 w-full rounded-full border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-600 focus:border-brand-500 focus:outline-none"
                      >
                        {colonnes.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
                      </select>
                    </label>
                  </li>
                );
              })}
              {cartes.length === 0 && (
                <li className={cn("rounded-xl border border-dashed p-4 text-center text-xs", cible ? "border-accent-400 text-accent-700" : "border-slate-300 text-slate-500")}>
                  {cible ? "Déposer ici" : "Aucun élément"}
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
