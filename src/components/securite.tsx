"use client";

import { Check, Circle, TimerReset } from "lucide-react";
import { reglesMotDePasse } from "@/lib/securite";
import { useApp } from "@/lib/store";
import { Bouton, cn } from "./ui";

/** Liste des règles du mot de passe, cochées au fil de la saisie. */
export function ReglesMotDePasse({ motDePasse, longueurMin, interdits }: { motDePasse: string; longueurMin: number; interdits: string[] }) {
  return (
    <ul className="grid gap-1.5 text-sm sm:grid-cols-2" aria-label="Règles du mot de passe">
      {reglesMotDePasse(motDePasse, { longueurMin }, interdits).map((r) => (
        <li key={r.libelle} className={cn("flex items-center gap-2", r.ok ? "text-brand-700" : "text-slate-500")}>
          {r.ok ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <Circle className="h-3.5 w-3.5 shrink-0" aria-hidden />}
          {r.libelle}
          <span className="sr-only">{r.ok ? " : respecté" : " : pas encore respecté"}</span>
        </li>
      ))}
    </ul>
  );
}

/** Avertissement affiché pendant la dernière minute avant la fin de session pour inactivité. */
export function AlerteSession() {
  const { user, finSessionDans, prolongerSession, deconnecter } = useApp();
  if (!user || finSessionDans === null) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-4 sm:items-center print:hidden">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-[2px]" aria-hidden />
      <div role="alertdialog" aria-modal="true" aria-labelledby="titre-session" aria-describedby="texte-session" className="monte relative w-full max-w-sm rounded-3xl bg-paper p-6 shadow-2xl">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-100"><TimerReset className="h-5 w-5" aria-hidden /></span>
        <h2 id="titre-session" className="mt-4 font-display text-xl font-semibold text-slate-900">Toujours là ?</h2>
        <p id="texte-session" className="mt-1.5 text-sm text-slate-600">
          Sans activité, votre session se ferme dans <strong className="tabular-nums text-slate-900">{finSessionDans} s</strong> pour protéger vos données.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Bouton variante="secondaire" onClick={() => deconnecter()}>Se déconnecter</Bouton>
          <Bouton onClick={prolongerSession} autoFocus>Rester connecté</Bouton>
        </div>
      </div>
    </div>
  );
}
