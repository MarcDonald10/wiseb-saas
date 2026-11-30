"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { useApp } from "@/lib/store";
import { Avatar, Bouton, Marque, cn } from "@/components/ui";

export default function Connexion() {
  const { pret, user, connecter, data } = useApp();
  const router = useRouter();
  const [choix, setChoix] = useState("u0");

  useEffect(() => {
    if (pret && user) router.replace(user.externe ? "/fournisseur" : user.modules.includes("tableau-de-bord") ? "/tableau-de-bord" : user.modules.includes("atelier") ? "/atelier" : "/moi");
  }, [pret, user, router]);

  const comptes = data.utilisateurs.filter((u) => u.actif);
  const role = (id: string) => data.roles.find((r) => r.id === id);
  const description = (u: (typeof comptes)[number]) => {
    const r = role(u.roleId);
    if (u.fournisseurId) return `Portail fournisseur · ${data.fournisseurs.find((f) => f.id === u.fournisseurId)?.nom}`;
    const p = u.perimetre;
    const perimetre = p.niveau === "groupe" ? "tout le groupe"
      : p.niveau === "region" ? p.ids.map((id) => data.regions.find((x) => x.id === id)?.nom).join(", ")
        : p.niveau === "filiale" ? p.ids.map((id) => data.filiales.find((x) => x.id === id)?.pays).join(", ")
          : p.ids.map((id) => data.agences.find((a) => a.id === id)?.ville).join(", ");
    return `${r?.nom} · ${perimetre}`;
  };
  const DIRECTION = ["r-pdg", "r-dgr", "r-dgf"];
  const direction = comptes.filter((u) => DIRECTION.includes(u.roleId));
  const internes = comptes.filter((u) => !role(u.roleId)?.externe && !DIRECTION.includes(u.roleId));
  const externes = comptes.filter((u) => role(u.roleId)?.externe);

  const carte = (u: (typeof comptes)[number]) => {
    const actif = choix === u.id;
    return (
      <label
        key={u.id}
        className={cn(
          "flex cursor-pointer items-center gap-3 rounded-2xl border bg-paper px-3.5 py-3 transition-all has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500",
          actif ? "border-brand-600 shadow-card ring-4 ring-brand-100" : "border-slate-200 hover:border-slate-300",
        )}
      >
        <input type="radio" name="profil" value={u.id} checked={actif} onChange={() => setChoix(u.id)} className="sr-only" />
        <Avatar nom={u.nom} ton={actif ? "fonce" : "clair"} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">{u.nom}</span>
          <span className="block truncate text-xs text-slate-500">{description(u)}</span>
        </span>
        <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", actif ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300")}>
          {actif && <Check className="h-3 w-3" aria-hidden />}
        </span>
      </label>
    );
  };

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="motif relative hidden flex-col justify-between overflow-hidden p-14 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <Marque clair />
        <div className="monte">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-300">ERP multi-pays et multi-agences</p>
          <h1 className="mt-5 font-display text-[3.4rem] font-medium leading-[1.05]">
            Tous vos pays.
            <br />
            <span className="italic text-accent-300">Une seule</span> vérité.
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-brand-100/80">
            Ventes, achats, stocks, production et équipes : pilotez une agence, un pays, une sous-région ou tout le groupe, sur les mêmes chiffres.
          </p>
          <ul className="mt-10 flex flex-wrap gap-2">
            {data.agences.map((a) => (
              <li key={a.id} className="flex items-center gap-2 rounded-full bg-white/[0.07] py-1.5 pl-2 pr-3.5 text-sm text-brand-100 ring-1 ring-inset ring-white/10">
                <span className="rounded-md bg-white/10 px-1.5 py-px font-mono text-[10px] font-semibold tracking-wider text-accent-300">{a.code}</span>
                {a.ville}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-brand-200/70">Version de démonstration du MVP · données de démonstration</p>
      </div>

      <div className="flex items-start justify-center p-6 sm:p-10 lg:py-14">
        <form
          className="monte w-full max-w-md"
          onSubmit={(e) => {
            e.preventDefault();
            connecter(choix);
          }}
        >
          <div className="mb-10 lg:hidden"><Marque /></div>
          <h2 className="font-display text-4xl font-semibold text-slate-900">Bon retour.</h2>
          <p className="mt-2 text-sm text-slate-500">Choisissez un compte de démonstration. Chacun a son rôle, ses agences et ses modules.</p>

          {pret ? (
            <>
              <fieldset className="mt-7 space-y-2">
                <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Direction du groupe</legend>
                {direction.map(carte)}
              </fieldset>
              <fieldset className="mt-5 space-y-2">
                <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Équipes</legend>
                {internes.map(carte)}
              </fieldset>
              {externes.length > 0 && (
                <fieldset className="mt-5 space-y-2">
                  <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Partenaires</legend>
                  {externes.map(carte)}
                </fieldset>
              )}
            </>
          ) : (
            <div className="mt-7 h-96 animate-pulse rounded-2xl bg-slate-200/50" />
          )}

          <Bouton type="submit" className="mt-7 h-12 w-full text-base" disabled={!pret}>
            Se connecter <ArrowRight className="h-4 w-4" aria-hidden />
          </Bouton>
        </form>
      </div>
    </main>
  );
}
