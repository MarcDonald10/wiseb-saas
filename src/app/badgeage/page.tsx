"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn, LogOut, UserRound } from "lucide-react";
import { badger } from "@/lib/actions";
import { TODAY, addDays, dateCourte, dateLongue, decimal, lundiDe, majuscule } from "@/lib/format";
import { memoriser } from "@/lib/hors-ligne";
import { useApp } from "@/lib/store";
import { BandeauReseau, EnregistrementSW, FileAttente, Installation, SimulationCoupure } from "@/components/hors-ligne";
import { EtatVide, Logo, cn } from "@/components/ui";

const p2 = (x: number) => String(x).padStart(2, "0");

export default function Badgeage() {
  const app = useApp();
  const { pret, user, data, maj, toast, employe: e } = app;
  const router = useRouter();
  const [horloge, setHorloge] = useState<Date | null>(null);

  useEffect(() => {
    if (pret && !user) router.replace("/login?retour=/badgeage");
  }, [pret, user, router]);
  useEffect(() => {
    const t = window.setInterval(() => setHorloge(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  if (!pret || !user) return <div className="min-h-dvh bg-brand-700" />;

  const pointage = e ? data.pointages.find((p) => p.employeId === e.id && p.date === TODAY) : null;
  const lundi = lundiDe(TODAY);
  const semaine = Array.from({ length: 5 }, (_, i) => addDays(lundi, i)).map((j) => ({ jour: j, p: e ? data.pointages.find((x) => x.employeId === e.id && x.date === j) : null }));
  const totalSemaine = semaine.reduce((s, x) => s + (x.p?.heures ?? 0), 0);
  const enPoste = pointage && !pointage.sortie && horloge
    ? (() => { const [h, m] = pointage.entree.split(":").map(Number); const min = horloge.getHours() * 60 + horloge.getMinutes() - (h * 60 + m); return min > 0 ? `${Math.floor(min / 60)} h ${p2(min % 60)}` : null; })()
    : null;

  function badgerMaintenant() {
    if (!e) return;
    const d = new Date();
    const h = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
    const entree = !pointage;
    maj((x) => badger(x, e.id, h));
    const enAttente = memoriser(`${entree ? "Entrée" : "Sortie"} de ${e.nom} à ${h}`, "badgeage");
    try { navigator.vibrate?.(60); } catch { /* sans effet */ }
    toast(`${entree ? "Entrée" : "Sortie"} enregistrée à ${h}${enAttente ? " · envoi au retour du réseau" : ""}.`);
  }

  return (
    <div className="min-h-dvh bg-slate-200/60 lg:py-6">
      <EnregistrementSW />
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col bg-ivory shadow-2xl lg:min-h-[calc(100dvh-3rem)] lg:overflow-hidden lg:rounded-[2.5rem] lg:ring-8 lg:ring-ink">
        <header className="motif px-5 pb-8 pt-[max(1rem,env(safe-area-inset-top))] text-white lg:pt-6">
          <div className="flex items-center gap-2.5">
            <Logo taille={28} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent-300">Badgeage</p>
              <p className="truncate font-display text-lg font-semibold">{e?.nom ?? user.nom}</p>
            </div>
            {app.peut("moi") && <Link href="/moi" className="rounded-full px-2.5 py-1 text-xs text-brand-100 ring-1 ring-inset ring-white/20 hover:bg-white/10">Mon espace</Link>}
            <button type="button" onClick={() => app.deconnecter()} aria-label="Se déconnecter" className="rounded-full p-2 text-brand-100 hover:bg-white/10"><LogOut className="h-4 w-4" aria-hidden /></button>
          </div>
          <p className="mt-8 text-center text-sm text-brand-100/80">{majuscule(dateLongue(TODAY))}</p>
          <p className="mt-1 text-center font-display text-6xl font-medium tabular-nums" aria-live="off" suppressHydrationWarning>
            {horloge ? `${p2(horloge.getHours())}:${p2(horloge.getMinutes())}` : "--:--"}
            <span className="text-2xl text-brand-200/70">{horloge ? `:${p2(horloge.getSeconds())}` : ""}</span>
          </p>
          {e && <p className="mt-2 text-center text-sm text-brand-100/80">{e.poste} · {app.nomAgence(e.agenceId)}</p>}
        </header>

        <BandeauReseau />

        <main className="flex-1 space-y-5 px-5 pb-10 pt-6">
          {!e ? (
            <div className="rounded-3xl bg-paper shadow-card">
              <EtatVide icone={UserRound} titre="Aucune fiche salarié" texte="Votre compte n'est rattaché à aucune fiche salarié. Demandez aux ressources humaines de faire le lien." />
            </div>
          ) : (
            <>
              <section className="rounded-3xl bg-paper p-5 text-center shadow-card ring-1 ring-slate-200/80">
                <p className="text-sm text-slate-600" aria-live="polite">
                  {!pointage ? "Vous n'avez pas encore badgé aujourd'hui."
                    : pointage.sortie ? `Journée terminée : ${pointage.entree} → ${pointage.sortie}, ${decimal(pointage.heures)} h.`
                      : `Entrée à ${pointage.entree}${enPoste ? ` · en poste depuis ${enPoste}` : ""}.`}
                </p>
                {(!pointage || !pointage.sortie) && (
                  <button
                    type="button"
                    onClick={badgerMaintenant}
                    className={cn(
                      "mx-auto mt-5 flex h-40 w-40 flex-col items-center justify-center gap-2 rounded-full text-lg font-semibold shadow-xl ring-8 transition-transform active:scale-95",
                      !pointage ? "bg-brand-700 text-white ring-brand-100" : "bg-accent-400 text-ink ring-accent-100",
                    )}
                  >
                    {!pointage ? <LogIn className="h-8 w-8" aria-hidden /> : <LogOut className="h-8 w-8" aria-hidden />}
                    {!pointage ? "Entrée" : "Sortie"}
                    <span className="sr-only"> : badger maintenant</span>
                  </button>
                )}
                <p className="mt-4 text-xs text-slate-500">L&apos;heure enregistrée est celle du badgeage, même si l&apos;envoi se fait plus tard.</p>
              </section>

              <FileAttente />

              <section className="rounded-3xl bg-paper p-5 shadow-card ring-1 ring-slate-200/80">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-display text-lg font-semibold text-slate-900">Ma semaine</h2>
                  <p className="text-sm text-slate-500"><strong className="font-semibold tabular-nums text-slate-900">{decimal(totalSemaine)} h</strong> sur {data.reglesTemps.dureeLegale} h</p>
                </div>
                <ul className="mt-3 divide-y divide-slate-100">
                  {semaine.map(({ jour, p }) => (
                    <li key={jour} className={cn("flex items-center gap-3 py-2.5 text-sm", jour === TODAY && "font-medium")}>
                      <span className="w-20 text-slate-700">{jour === TODAY ? "Aujourd'hui" : dateCourte(jour)}</span>
                      <span className="flex-1 tabular-nums text-slate-500">{p ? `${p.entree} → ${p.sortie ?? "…"}` : jour > TODAY ? "" : "—"}</span>
                      <span className="tabular-nums text-slate-900">{p?.heures ? `${decimal(p.heures)} h` : ""}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          <Installation nom="le badgeage" />
          <SimulationCoupure />
        </main>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 mx-auto flex max-w-md flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {app.toasts.map((t) => <div key={t.id} className="toast-in rounded-full bg-ink px-4 py-2.5 text-sm text-white shadow-xl">{t.message}</div>)}
      </div>
    </div>
  );
}
