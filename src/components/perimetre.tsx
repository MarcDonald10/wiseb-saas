"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Check, ChevronDown, Globe2, Layers, Lock, MapPinned } from "lucide-react";
import { useApp } from "@/lib/store";
import { cn } from "./ui";

const ICONES = { groupe: Layers, region: Globe2, filiale: MapPinned, agence: Building2 };

/** Sélecteur du périmètre affiché : groupe, sous-région, filiale ou agence, et devise d'affichage. */
export function SelecteurPerimetre() {
  const app = useApp();
  const [ouvert, setOuvert] = useState(false);
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const fermer = (e: MouseEvent) => { if (!zone.current?.contains(e.target as Node)) setOuvert(false); };
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false); };
    document.addEventListener("mousedown", fermer);
    document.addEventListener("keydown", touche);
    return () => { document.removeEventListener("mousedown", fermer); document.removeEventListener("keydown", touche); };
  }, [ouvert]);

  const actuel = app.noeuds.find((n) => n.cle === app.selection);
  const Icone = ICONES[actuel?.niveau ?? "agence"];

  if (!app.peutConsolider) {
    const a = app.agencesVisibles[0];
    return (
      <p className="flex min-w-0 items-center gap-2 rounded-full bg-slate-200/50 py-1.5 pl-2 pr-4 text-sm font-medium text-slate-800 ring-1 ring-inset ring-slate-200">
        <span className="rounded-md bg-brand-700 px-1.5 py-px font-mono text-[10px] font-semibold tracking-wider text-accent-300">{a?.code}</span>
        <span className="truncate">{a?.nom}</span>
        <span className="hidden text-slate-500 sm:inline">· {app.filiale(a?.id ?? "")?.pays}</span>
        <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-label="Accès limité à votre agence" />
      </p>
    );
  }

  return (
    <div ref={zone} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        onClick={() => setOuvert(!ouvert)}
        className="flex min-w-0 max-w-full items-center gap-2.5 rounded-full bg-slate-200/50 py-1.5 pl-1.5 pr-3.5 text-left ring-1 ring-inset ring-slate-200 transition-colors hover:bg-slate-200/80"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-accent-300"><Icone className="h-4 w-4" aria-hidden /></span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold leading-tight text-slate-900">{actuel?.libelle}</span>
          <span className="block truncate text-[11px] leading-tight text-slate-500">{actuel?.detail}</span>
        </span>
        <span className="ml-1 hidden rounded-md bg-paper px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 sm:inline">{app.deviseVue}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-500 transition-transform", ouvert && "rotate-180")} aria-hidden />
      </button>

      {ouvert && (
        <div role="dialog" aria-label="Choisir le périmètre affiché" className="monte absolute left-0 top-12 z-50 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-paper shadow-2xl">
          <p className="border-b border-slate-100 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Périmètre affiché</p>
          <ul className="sans-barre max-h-[min(26rem,60vh)] overflow-y-auto py-1.5">
            {app.noeuds.map((n) => {
              const I = ICONES[n.niveau];
              const actif = n.cle === app.selection;
              return (
                <li key={n.cle}>
                  <button
                    type="button"
                    onClick={() => { app.choisirAgence(n.cle); setOuvert(false); }}
                    className={cn("flex w-full items-center gap-2.5 py-2 pr-4 text-left text-sm transition-colors hover:bg-slate-50", actif && "bg-brand-50")}
                    style={{ paddingLeft: 14 + n.profondeur * 18 }}
                  >
                    <I className={cn("h-4 w-4 shrink-0", n.niveau === "groupe" || n.niveau === "region" ? "text-accent-500" : "text-slate-400")} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate", n.niveau === "agence" ? "text-slate-700" : "font-semibold text-slate-900")}>{n.libelle}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-500">{n.detail}</span>
                    {actif && <Check className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Devise d&apos;affichage des totaux</p>
            <div role="radiogroup" aria-label="Devise d'affichage" className="mt-2 flex flex-wrap gap-1.5">
              {app.data.devises.map((d) => (
                <button key={d.code} type="button" role="radio" aria-checked={app.deviseVue === d.code} onClick={() => app.choisirDevise(d.code)} title={d.nom}
                  className={cn("rounded-full px-3 py-1 font-mono text-xs font-semibold ring-1 ring-inset", app.deviseVue === d.code ? "bg-brand-700 text-white ring-brand-700" : "bg-paper text-slate-700 ring-slate-300 hover:ring-slate-400")}>
                  {d.code}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Chaque document reste dans la devise de son pays.</p>
          </div>
        </div>
      )}
    </div>
  );
}
