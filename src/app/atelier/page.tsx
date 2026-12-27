"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertOctagon, CheckCircle2, Clock, Factory, Lock, LogOut, Minus, Play, Plus, Send, Timer } from "lucide-react";
import { declarerProduction, demarrerOperation, signalerArret, terminerOperation } from "@/lib/actions";
import { decimal, heure, maintenant } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { OrdreFabrication } from "@/lib/types";
import { Avatar, Badge, Bouton, EtatVide, Logo, Modale, Progression, cn } from "@/components/ui";

type Tache = { of: OrdreFabrication; index: number; disponible: boolean; attente: string | null };

export default function EcranAtelier() {
  const app = useApp();
  const { pret, user, data } = app;
  const router = useRouter();
  const postes = data.postes.filter((p) => p.actif && app.dansScope(p.agenceId));
  const [posteId, setPosteId] = useState("");
  const poste = postes.find((p) => p.id === posteId) ?? postes[0];
  const [choix, setChoix] = useState<string | null>(null);

  useEffect(() => {
    if (pret && !user) router.replace("/login");
  }, [pret, user, router]);

  if (!pret || !user) return <div className="min-h-dvh bg-ink" />;
  if (!app.peut("atelier") || !poste) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-ivory p-6">
        <div className="max-w-sm rounded-3xl bg-paper shadow-card">
          <EtatVide icone={Lock} titre={!app.peut("atelier") ? "Accès refusé" : "Aucun poste"} texte={!app.peut("atelier") ? "Votre profil n'a pas accès à l'écran atelier." : "Aucun poste de travail actif dans votre périmètre."}
            action={<Link href="/login" className="text-sm font-medium text-brand-700 underline">Changer de compte</Link>} />
        </div>
      </main>
    );
  }

  // Opérations à réaliser sur ce poste, dans l'ordre de priorité puis de date.
  const taches: Tache[] = data.ordresFabrication
    .filter((o) => (o.statut === "Lancé" || o.statut === "En cours") && app.dansScope(o.agenceId))
    .sort((a, b) => (a.priorite === "Urgente" ? -1 : 0) - (b.priorite === "Urgente" ? -1 : 0) || a.debut.localeCompare(b.debut))
    .flatMap((o) => o.operations.map((op, index) => ({ o, op, index })).filter(({ op }) => op.posteId === poste.id && op.statut !== "Terminée").map(({ o, op, index }) => {
      const avant = o.operations.slice(0, index).find((x) => x.statut !== "Terminée" && x.qteBonne === 0);
      return { of: o, index, disponible: op.statut === "En cours" || !avant, attente: avant ? avant.nom : null };
    }));
  const selection = taches.find((t) => `${t.of.id}|${t.index}` === choix) ?? taches.find((t) => t.of.operations[t.index].statut === "En cours") ?? taches.find((t) => t.disponible) ?? null;
  const article = (id: string) => data.articles.find((a) => a.id === id);

  return (
    <div className="flex min-h-dvh flex-col bg-ivory">
      <header className="motif flex flex-wrap items-center gap-3 px-4 py-3 text-white sm:px-6">
        <Logo taille={30} />
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent-300">Écran atelier</p>
          <label className="block">
            <span className="sr-only">Poste de travail</span>
            <select value={poste.id} onChange={(e) => { setPosteId(e.target.value); setChoix(null); }} className="-ml-1 max-w-[70vw] truncate rounded-md bg-transparent px-1 font-display text-lg font-semibold text-white focus:bg-white/10 focus:outline-none [&>option]:text-ink">
              {postes.map((p) => <option key={p.id} value={p.id}>{p.nom} · {p.atelier}</option>)}
            </select>
          </label>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Avatar nom={user.nom} ton="fonce" />
          <span className="hidden text-sm sm:inline">{user.nom}</span>
          {app.peut("production") && <Link href="/production" className="rounded-full px-3 py-1 text-xs text-brand-100 ring-1 ring-inset ring-white/20 hover:bg-white/10">Production</Link>}
          <button type="button" onClick={() => app.deconnecter()} aria-label="Se déconnecter" className="rounded-full p-2 text-brand-100 hover:bg-white/10"><LogOut className="h-4 w-4" aria-hidden /></button>
        </div>
      </header>

      <div className="grid flex-1 gap-4 p-4 sm:p-6 lg:grid-cols-[22rem_1fr]">
        <section aria-label="Opérations à réaliser" className="min-w-0">
          <h1 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">À réaliser sur ce poste · {taches.length}</h1>
          {taches.length === 0 ? (
            <div className="rounded-2xl bg-paper ring-1 ring-slate-200/80"><EtatVide icone={CheckCircle2} titre="Rien en attente" texte="Aucune opération lancée pour ce poste." /></div>
          ) : (
            <ul className="space-y-2">
              {taches.map((t) => {
                const op = t.of.operations[t.index];
                const actif = selection && selection.of.id === t.of.id && selection.index === t.index;
                return (
                  <li key={`${t.of.id}|${t.index}`}>
                    <button type="button" onClick={() => setChoix(`${t.of.id}|${t.index}`)} aria-current={actif ? "true" : undefined}
                      className={cn("w-full rounded-2xl p-4 text-left ring-1 transition-colors", actif ? "bg-brand-700 text-white ring-brand-700" : "bg-paper ring-slate-200/80 hover:ring-slate-300", !t.disponible && !actif && "opacity-60")}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("font-mono text-xs", actif ? "text-accent-300" : "text-slate-500")}>{t.of.numero}</span>
                        {t.of.priorite === "Urgente" && <Badge ton="rouge">Urgent</Badge>}
                        {op.statut === "En cours" && <Badge ton="ambre">En cours</Badge>}
                      </div>
                      <p className="mt-1 font-semibold">{op.nom}</p>
                      <p className={cn("text-sm", actif ? "text-brand-100" : "text-slate-600")}>{t.of.quantite} × {article(t.of.articleId)?.nom}</p>
                      {!t.disponible && <p className={cn("mt-1 text-xs", actif ? "text-accent-300" : "text-accent-700")}>Après : {t.attente}</p>}
                      <div className="mt-2"><Progression valeur={op.qteBonne / Math.max(1, t.of.quantite)} /></div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="Opération sélectionnée" className="min-w-0">
          {selection ? <Panneau key={`${selection.of.id}|${selection.index}`} tache={selection} /> : (
            <div className="flex h-full min-h-72 items-center justify-center rounded-3xl bg-paper ring-1 ring-slate-200/80">
              <EtatVide icone={Factory} titre="Choisissez une opération" texte="Sélectionnez une opération dans la liste pour la démarrer ou déclarer votre production." />
            </div>
          )}
        </section>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {app.toasts.map((t) => <div key={t.id} className="toast-in rounded-full bg-ink px-5 py-3 text-sm text-white shadow-xl">{t.message}</div>)}
      </div>
    </div>
  );
}

function Compteur({ libelle, valeur, onChange, max, ton }: { libelle: string; valeur: number; onChange: (v: number) => void; max: number; ton: "vert" | "rouge" }) {
  return (
    <div className={cn("rounded-2xl p-4 ring-1", ton === "vert" ? "bg-brand-50 ring-brand-100" : "bg-rose-50 ring-rose-100")}>
      <p className={cn("text-[11px] font-semibold uppercase tracking-[0.12em]", ton === "vert" ? "text-brand-800" : "text-rose-800")}>{libelle}</p>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" aria-label={`Moins de ${libelle.toLowerCase()}`} onClick={() => onChange(Math.max(0, valeur - 1))} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-paper text-slate-700 ring-1 ring-slate-200 active:scale-95"><Minus className="h-6 w-6" aria-hidden /></button>
        <input aria-label={libelle} inputMode="numeric" value={valeur} onChange={(e) => onChange(Math.min(max, Number(e.target.value.replace(/\D/g, "")) || 0))} className="h-14 w-full min-w-0 rounded-2xl border border-slate-200 bg-paper text-center font-display text-3xl font-semibold tabular-nums focus:border-brand-500 focus:outline-none" />
        <button type="button" aria-label={`Plus de ${libelle.toLowerCase()}`} onClick={() => onChange(Math.min(max, valeur + 1))} className={cn("flex h-14 w-14 items-center justify-center rounded-2xl text-white active:scale-95", ton === "vert" ? "bg-brand-700" : "bg-rose-600")}><Plus className="h-6 w-6" aria-hidden /></button>
      </div>
    </div>
  );
}

function Panneau({ tache }: { tache: Tache }) {
  const app = useApp();
  const { data, maj, toast, user } = app;
  const of = data.ordresFabrication.find((o) => o.id === tache.of.id)!;
  const op = of.operations[tache.index];
  const fiche = data.fichesProduit.find((f) => f.articleId === of.articleId);
  const consigne = fiche?.operations.find((o) => o.id === op.operationId)?.consignes;
  const produit = data.articles.find((a) => a.id === of.articleId)!;
  const precedente = tache.index > 0 ? of.operations[tache.index - 1] : null;
  const plafond = Math.max(0, (precedente ? precedente.qteBonne : of.quantite) - op.qteBonne - op.qteRebut);
  const [bonnes, setBonnes] = useState(0);
  const [rebuts, setRebuts] = useState(0);
  const [motif, setMotif] = useState(data.parametresProduction.motifsRebut[0] ?? "");
  const [arret, setArret] = useState(false);
  const [fin, setFin] = useState(false);
  const arrets = of.journal.filter((j) => j.type === "Arrêt" && j.posteId === op.posteId);

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-paper p-6 shadow-card ring-1 ring-slate-200/80">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-slate-500">{of.numero} · opération {tache.index + 1} sur {of.operations.length}</p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-slate-900">{op.nom}</h2>
            <p className="text-slate-600">{of.quantite} × {produit.nom}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-4xl font-semibold tabular-nums text-slate-900">{op.qteBonne}<span className="text-xl text-slate-400"> / {of.quantite}</span></p>
            <p className="text-sm text-slate-500">pièces bonnes{op.qteRebut > 0 && <span className="text-rose-700"> · {op.qteRebut} rebut{op.qteRebut > 1 ? "s" : ""}</span>}</p>
          </div>
        </div>
        <div className="mt-4"><Progression valeur={op.qteBonne / Math.max(1, of.quantite)} /></div>
        {consigne && <p className="mt-4 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-700 ring-1 ring-inset ring-accent-100"><strong>Consigne :</strong> {consigne}</p>}
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
          <span className="inline-flex items-center gap-1.5"><Timer className="h-4 w-4" aria-hidden />{op.prevu} min prévues</span>
          {op.debut && <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" aria-hidden />démarrée à {heure(op.debut)}{op.operateur && ` par ${op.operateur}`}</span>}
          {precedente && <span>{precedente.qteBonne} pièce(s) disponibles de l&apos;étape précédente</span>}
        </p>
      </div>

      {op.statut === "À faire" ? (
        <div className="rounded-3xl bg-paper p-6 shadow-card ring-1 ring-slate-200/80">
          {tache.disponible ? (
            <>
              {tache.index === 0 && (
                <div className="mb-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Composants à préparer</p>
                  <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {of.consommations.map((c) => (
                      <li key={c.articleId} className="flex justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                        <span className="truncate text-slate-800">{data.articles.find((a) => a.id === c.articleId)?.nom}</span>
                        <span className="shrink-0 font-semibold tabular-nums">{decimal(c.prevue, 2)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <button type="button" onClick={() => { maj((d) => demarrerOperation(d, of.id, op.operationId, user!.nom, maintenant())); toast(tache.index === 0 && of.statut === "Lancé" && data.parametresProduction.consommation === "Au démarrage" ? "Opération démarrée. Les composants sont sortis du stock." : "Opération démarrée."); }}
                className="flex h-20 w-full items-center justify-center gap-3 rounded-3xl bg-brand-700 font-display text-2xl font-semibold text-white shadow-lg active:scale-[0.99]">
                <Play className="h-8 w-8 fill-current" aria-hidden /> Démarrer
              </button>
            </>
          ) : (
            <p className="text-center text-slate-600">Cette opération démarrera quand « {tache.attente} » aura produit ses premières pièces.</p>
          )}
        </div>
      ) : (
        <>
          <div className="rounded-3xl bg-paper p-6 shadow-card ring-1 ring-slate-200/80">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Déclarer ma production</p>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <Compteur libelle="Pièces bonnes" valeur={bonnes} onChange={(v) => setBonnes(Math.min(v, plafond - rebuts))} max={plafond} ton="vert" />
              <Compteur libelle="Rebuts" valeur={rebuts} onChange={(v) => setRebuts(Math.min(v, plafond - bonnes))} max={plafond} ton="rouge" />
            </div>
            {rebuts > 0 && (
              <div className="mt-3">
                <p className="mb-2 text-sm font-medium text-slate-800">Motif du rebut</p>
                <div className="flex flex-wrap gap-2">
                  {data.parametresProduction.motifsRebut.map((m) => (
                    <button key={m} type="button" aria-pressed={motif === m} onClick={() => setMotif(m)} className={cn("rounded-full px-4 py-2 text-sm font-medium ring-1", motif === m ? "bg-rose-600 text-white ring-rose-600" : "bg-paper text-slate-700 ring-slate-300")}>{m}</button>
                  ))}
                </div>
              </div>
            )}
            <p className="mt-3 text-xs text-slate-500">Encore {plafond} pièce(s) à traiter sur cette opération.</p>
            <Bouton className="mt-4 h-14 w-full text-base" icone={Send} disabled={bonnes + rebuts === 0} onClick={() => {
              maj((d) => declarerProduction(d, of.id, op.operationId, bonnes, rebuts, rebuts ? motif : null, user!.nom, maintenant()));
              toast(`Déclaré : ${bonnes} bonne(s)${rebuts ? `, ${rebuts} rebut(s)` : ""}.`);
              setBonnes(0); setRebuts(0);
            }}>Déclarer</Bouton>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => setArret(true)} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-paper text-base font-semibold text-rose-700 ring-1 ring-rose-200 active:scale-[0.99]">
              <AlertOctagon className="h-5 w-5" aria-hidden /> Signaler un arrêt
            </button>
            <button type="button" onClick={() => setFin(true)} disabled={op.qteBonne === 0} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-ink text-base font-semibold text-white active:scale-[0.99] disabled:opacity-40">
              <CheckCircle2 className="h-5 w-5" aria-hidden /> Terminer l&apos;opération
            </button>
          </div>
          {arrets.length > 0 && (
            <p className="text-sm text-slate-500">Arrêts sur ce poste : {arrets.map((a) => `${a.motif} (${a.duree} min)`).join(" · ")}</p>
          )}
        </>
      )}

      <Modale titre="Signaler un arrêt" ouverte={arret} onFermer={() => setArret(false)}>
        {arret && <FormArret onAnnuler={() => setArret(false)} onValider={(m, duree) => {
          maj((d) => signalerArret(d, of.id, op.posteId, m, duree, user!.nom, maintenant()));
          toast(`Arrêt enregistré : ${m}, ${duree} min.`);
          setArret(false);
        }} />}
      </Modale>
      <Modale titre="Terminer l'opération" ouverte={fin} onFermer={() => setFin(false)}>
        {fin && <FormFin prevu={op.prevu} derniere={tache.index === of.operations.length - 1} pieces={op.qteBonne} quantite={of.quantite} onAnnuler={() => setFin(false)} onValider={(minutes) => {
          const derniere = tache.index === of.operations.length - 1;
          maj((d) => terminerOperation(d, of.id, op.operationId, minutes, user!.nom, maintenant()));
          toast(derniere ? `Fabrication terminée : ${op.qteBonne} ${produit.unite}(s) entrés en stock.` : "Opération terminée. L'étape suivante peut continuer.");
          setFin(false);
        }} />}
      </Modale>
    </div>
  );
}

function FormArret({ onValider, onAnnuler }: { onValider: (motif: string, duree: number) => void; onAnnuler: () => void }) {
  const { data } = useApp();
  const [motif, setMotif] = useState(data.parametresProduction.motifsArret[0] ?? "");
  const [duree, setDuree] = useState(15);
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium text-slate-800">Motif</p>
        <div className="grid grid-cols-2 gap-2">
          {data.parametresProduction.motifsArret.map((m) => (
            <button key={m} type="button" aria-pressed={motif === m} onClick={() => setMotif(m)} className={cn("rounded-2xl px-3 py-4 text-sm font-semibold ring-1", motif === m ? "bg-rose-600 text-white ring-rose-600" : "bg-paper text-slate-700 ring-slate-300")}>{m}</button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-slate-800">Durée de l&apos;arrêt</p>
        <div className="flex flex-wrap gap-2">
          {[5, 15, 30, 60, 120].map((m) => (
            <button key={m} type="button" aria-pressed={duree === m} onClick={() => setDuree(m)} className={cn("rounded-full px-4 py-2 text-sm font-medium ring-1", duree === m ? "bg-ink text-white ring-ink" : "bg-paper text-slate-700 ring-slate-300")}>{m < 60 ? `${m} min` : `${m / 60} h`}</button>
          ))}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton onClick={() => onValider(motif, duree)}>Enregistrer l&apos;arrêt</Bouton>
      </div>
    </div>
  );
}

function FormFin({ prevu, derniere, pieces, quantite, onValider, onAnnuler }: { prevu: number; derniere: boolean; pieces: number; quantite: number; onValider: (minutes: number) => void; onAnnuler: () => void }) {
  const [minutes, setMinutes] = useState(String(prevu));
  const m = Number(minutes);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (m > 0) onValider(m); }} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-slate-800">Temps passé sur l&apos;opération (minutes)</span>
        <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} className="mt-1.5 h-14 w-full rounded-2xl border border-slate-300 bg-paper px-4 text-center font-display text-3xl font-semibold tabular-nums focus:border-brand-500 focus:outline-none" />
        <span className="mt-1.5 block text-xs text-slate-500">Prévu : {prevu} min. Ce temps sert au calcul du coût réel.</span>
      </label>
      {pieces < quantite && <p className="rounded-xl bg-accent-50 px-3 py-2 text-sm text-accent-700">{pieces} pièce(s) bonne(s) sur {quantite} prévues : l&apos;écart sera visible dans l&apos;ordre.</p>}
      {derniere && <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">C&apos;est la dernière opération : les {pieces} produits finis entreront en stock avec un numéro de lot.</p>}
      <div className="flex justify-end gap-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit" disabled={!(m > 0)}>Terminer</Bouton>
      </div>
    </form>
  );
}
