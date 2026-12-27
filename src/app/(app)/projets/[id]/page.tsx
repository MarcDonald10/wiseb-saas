"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AlertTriangle, Diamond, Pencil, Plus, SearchX, ZoomIn, ZoomOut } from "lucide-react";
import { FicheProjet as ModaleProjet } from "@/components/fiches";
import { rentabilite } from "@/lib/calculs";
import { TODAY, addDays, date, dateCourte, diffDays, fcfa, fcfaCourt, maxDate, pct } from "@/lib/format";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { StatutTache, Tache } from "@/lib/types";
import { Kanban } from "@/components/kanban";
import { Avatar, Badge, Barres, Bouton, CLASSE_CHAMP, Carte, ChampLibre, Definition, EtatVide, Modale, Onglets, Progression, Retour, TitreCarte, cn } from "@/components/ui";

const COLONNES: StatutTache[] = ["À faire", "En cours", "En revue", "Terminé"];
type Onglet = "kanban" | "gantt" | "rentabilite";

/** Décale les successeurs qui commenceraient avant la fin de leurs prédécesseurs (liens fin → début). */
function propager(taches: Tache[], depart: string): Tache[] {
  const parId = new Map(taches.map((t) => [t.id, { ...t }]));
  const file = [depart];
  while (file.length) {
    const id = file.shift()!;
    const t = parId.get(id)!;
    for (const s of parId.values()) {
      if (!s.dependances.includes(id)) continue;
      if (s.debut < t.fin) {
        const duree = diffDays(s.debut, s.fin);
        s.debut = t.fin;
        s.fin = addDays(t.fin, duree);
        file.push(s.id);
      }
    }
  }
  return taches.map((t) => parId.get(t.id)!);
}

/** Tâches sans marge : tout retard sur elles retarde la fin du projet. */
function cheminCritique(taches: Tache[]) {
  const fin = taches.reduce((m, t) => maxDate(m, t.fin), taches[0]?.fin ?? TODAY);
  const lf = new Map<string, string>();
  const finAuPlusTard = (t: Tache): string => {
    if (lf.has(t.id)) return lf.get(t.id)!;
    const succ = taches.filter((s) => s.dependances.includes(t.id));
    const v = succ.length ? succ.map((s) => addDays(finAuPlusTard(s), -diffDays(s.debut, s.fin))).sort()[0] : fin;
    lf.set(t.id, v);
    return v;
  };
  return new Set(taches.filter((t) => finAuPlusTard(t) <= t.fin).map((t) => t.id));
}

export default function FicheProjet() {
  const { id } = useParams<{ id: string }>();
  const app = useApp();
  const { data, maj, toast } = app;
  const [onglet, setOnglet] = useState<Onglet>("gantt");
  const [edition, setEdition] = useState<Tache | null>(null);
  const [editionProjet, setEditionProjet] = useState(false);

  const p = data.projets.find((x) => x.id === id);
  if (!p || !app.agencesVisibles.some((a) => a.id === p.agenceId)) {
    return (
      <>
        <Retour href="/projets">Projets</Retour>
        <Carte><EtatVide icone={SearchX} titre="Projet introuvable" texte="Ce projet n'existe pas ou n'appartient pas à vos agences." /></Carte>
      </>
    );
  }

  const r = rentabilite(p);
  const taches = data.taches.filter((t) => t.projetId === p.id);
  const finPlanifiee = taches.reduce((m, t) => maxDate(m, t.fin), p.debut);
  const glissement = diffDays(p.fin, finPlanifiee);
  const equipe = [...new Set(data.employes.filter((e) => e.agenceId === p.agenceId).map((e) => e.nom))];
  const achatsImputes = data.commandesFournisseurs.flatMap((c) => c.lignes.filter((l) => l.projetId === p.id).map((l) => ({ c, l })));

  function enregistrerTaches(nouvelles: Tache[], message?: string) {
    maj((d) => ({ ...d, taches: [...d.taches.filter((t) => t.projetId !== p!.id), ...nouvelles] }));
    if (message) toast(message);
  }

  return (
    <>
      <Retour href="/projets">Projets</Retour>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">{p.code} · {app.nomAgence(p.agenceId)}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-slate-900 sm:text-4xl">{p.nom}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge>{p.statut}</Badge>
          <Bouton variante="secondaire" taille="sm" icone={Pencil} onClick={() => setEditionProjet(true)}>Modifier</Bouton>
        </div>
      </div>
      <ModaleProjet projet={editionProjet ? p : null} onFermer={() => setEditionProjet(false)} />

      <Carte className="mb-6 p-6">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Definition libelle="Client">{data.clients.find((c) => c.id === p.clientId)?.nom}</Definition>
          <Definition libelle="Chef de projet">{p.chef}</Definition>
          <Definition libelle="Fin contractuelle">{date(p.fin)}</Definition>
          <Definition libelle="Fin planifiée">
            <span className={cn(glissement > 0 && "font-semibold text-rose-700")}>{date(finPlanifiee)}{glissement > 0 && ` (+${glissement} j)`}</span>
          </Definition>
          <Definition libelle="Coût réel / budget">{fcfaCourt(r.coutReel)} / {fcfaCourt(p.budget)}</Definition>
          <Definition libelle="Marge à terminaison"><span className={cn("font-semibold", r.depassement ? "text-rose-700" : "text-brand-700")}>{pct(r.taux)}</span></Definition>
        </dl>
        <div className="mt-5">
          <div className="mb-1.5 flex justify-between text-xs text-slate-500"><span>Avancement</span><span className="tabular-nums">{Math.round(p.avancement * 100)} %</span></div>
          <Progression valeur={p.avancement} alerte={p.statut === "En retard"} />
        </div>
      </Carte>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Onglets
          valeur={onglet}
          onChange={setOnglet}
          onglets={[
            { id: "gantt", libelle: "Gantt" },
            { id: "kanban", libelle: "Kanban", compte: taches.filter((t) => !t.jalon).length },
            { id: "rentabilite", libelle: "Rentabilité" },
          ]}
        />
        {onglet !== "rentabilite" && (
          <Bouton variante="secondaire" taille="sm" icone={Plus} className="mb-5" onClick={() => setEdition({
            id: "", projetId: p.id, titre: "", responsable: p.chef, statut: "À faire", debut: maxDate(TODAY, p.debut), fin: addDays(maxDate(TODAY, p.debut), 5), dependances: [], jalon: false,
          })}>Ajouter une tâche</Bouton>
        )}
      </div>

      {onglet === "kanban" && (
        <Kanban<Tache, StatutTache>
          large
          colonnes={COLONNES.map((c) => ({ id: c, libelle: c }))}
          elements={taches.filter((t) => !t.jalon)}
          cle={(t) => t.id}
          colonne={(t) => t.statut}
          libelle={(t) => t.titre}
          onDeplacer={(t, statut) => enregistrerTaches(taches.map((x) => (x.id === t.id ? { ...x, statut } : x)), `« ${t.titre} » : ${statut.toLowerCase()}.`)}
          carte={(t) => {
            const enRetard = t.statut !== "Terminé" && t.fin < TODAY;
            return (
              <button type="button" onClick={() => setEdition(t)} className="block w-full pr-4 text-left">
                <p className="text-sm font-medium text-slate-900">{t.titre}</p>
                <p className={cn("mt-1 text-xs", enRetard ? "font-medium text-rose-700" : "text-slate-500")}>{dateCourte(t.debut)} → {dateCourte(t.fin)}{enRetard && " · en retard"}</p>
                <p className="mt-2 flex items-center gap-2 text-xs text-slate-600"><Avatar nom={t.responsable} taille="sm" />{t.responsable}</p>
              </button>
            );
          }}
        />
      )}

      {onglet === "gantt" && (
        <Gantt
          taches={taches}
          debutProjet={p.debut}
          finContrat={p.fin}
          onOuvrir={setEdition}
          onChange={(nouvelles, message) => enregistrerTaches(nouvelles, message)}
        />
      )}

      {onglet === "rentabilite" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Carte>
            <TitreCarte titre="Budget contre réel" aide="Coûts imputés au code projet" />
            <div className="p-6">
              <Barres lignes={[
                { libelle: "Budget de coûts", valeur: p.budget, affichage: fcfa(p.budget) },
                { libelle: "Coût réel à ce jour", valeur: r.coutReel, affichage: fcfa(r.coutReel) },
                { libelle: "Projection à terminaison", valeur: r.aTerminaison, affichage: fcfa(r.aTerminaison) },
              ]} />
              {r.depassement && <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">Dépassement prévu de {fcfa(r.aTerminaison - p.budget)} par rapport au budget.</p>}
            </div>
          </Carte>
          <Carte>
            <TitreCarte titre="Composition du coût réel" />
            <div className="p-6">
              <Barres lignes={[
                { libelle: "Achats imputés", valeur: p.coutAchats, affichage: fcfa(p.coutAchats) },
                { libelle: "Temps passé (taux interne)", valeur: p.coutTemps, affichage: fcfa(p.coutTemps) },
              ]} />
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                <Definition libelle="Marge à terminaison">{fcfa(r.marge)}</Definition>
                <Definition libelle="Taux de marge">{pct(r.taux)}</Definition>
              </dl>
              <p className="mt-4 text-xs text-slate-500">Le temps passé est valorisé au taux horaire interne de chaque salarié, en attendant le module Paie.</p>
            </div>
          </Carte>
          {achatsImputes.length > 0 && (
            <Carte className="lg:col-span-2">
              <TitreCarte titre="Lignes d'achat imputées au projet" />
              <ul className="mt-3 divide-y divide-slate-100 pb-2">
                {achatsImputes.map(({ c, l }) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-3 px-6 py-3 text-sm">
                    <span className="font-mono text-xs text-slate-500">{c.numero}</span>
                    <span className="min-w-0 flex-1 text-slate-800">{l.quantite} × {data.articles.find((a) => a.id === l.articleId)?.nom}</span>
                    <Badge>{c.statut}</Badge>
                    <span className="w-32 text-right tabular-nums">{fcfa(l.quantite * l.prixUnitaire)}</span>
                  </li>
                ))}
              </ul>
            </Carte>
          )}
        </div>
      )}

      <Modale titre={edition?.id ? "Modifier la tâche" : "Nouvelle tâche"} ouverte={!!edition} onFermer={() => setEdition(null)}>
        {edition && (
          <FormTache
            tache={edition}
            autres={taches.filter((t) => t.id !== edition.id)}
            equipe={equipe}
            onAnnuler={() => setEdition(null)}
            onSupprimer={edition.id ? () => {
              enregistrerTaches(taches.filter((t) => t.id !== edition.id).map((t) => ({ ...t, dependances: t.dependances.filter((d) => d !== edition.id) })), "Tâche supprimée.");
              setEdition(null);
            } : undefined}
            onValider={(t) => {
              const id = t.id || nouvelId(`${p.id}-t`);
              const liste = t.id ? taches.map((x) => (x.id === t.id ? t : x)) : [...taches, { ...t, id }];
              enregistrerTaches(propager(liste, id), t.id ? "Tâche mise à jour ; les tâches suivantes sont replanifiées." : "Tâche ajoutée au planning.");
              setEdition(null);
            }}
          />
        )}
      </Modale>
    </>
  );
}

/* ---------- Gantt interactif ---------- */

const LIGNE = 44;
type Glisse = { id: string; mode: "deplacer" | "etirer"; x0: number; delta: number };

function Gantt({ taches, debutProjet, finContrat, onOuvrir, onChange }: {
  taches: Tache[]; debutProjet: string; finContrat: string;
  onOuvrir: (t: Tache) => void; onChange: (t: Tache[], message?: string) => void;
}) {
  const { toast } = useApp();
  const [px, setPx] = useState(12);
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const bouge = useRef(false);

  const ordonnees = useMemo(() => [...taches].sort((a, b) => a.debut.localeCompare(b.debut) || Number(a.jalon) - Number(b.jalon)), [taches]);
  const critiques = useMemo(() => cheminCritique(taches), [taches]);
  const fin = taches.reduce((m, t) => maxDate(m, t.fin), finContrat);
  const origine = addDays(debutProjet, -3);
  const jours = diffDays(origine, fin) + 8;
  const largeur = jours * px;
  const x = (iso: string) => diffDays(origine, iso) * px;

  // À l'ouverture et à chaque zoom, la frise se place sur aujourd'hui.
  const zone = useRef<HTMLDivElement>(null);
  const positionAujourdhui = Math.max(0, diffDays(origine, TODAY) * px - 160);
  useEffect(() => {
    if (zone.current) zone.current.scrollLeft = positionAujourdhui;
  }, [positionAujourdhui]);

  // Dates affichées pendant un glissement.
  const apercu = (t: Tache) => {
    if (!glisse || glisse.id !== t.id) return t;
    if (glisse.mode === "deplacer") return { ...t, debut: addDays(t.debut, glisse.delta), fin: addDays(t.fin, glisse.delta) };
    return { ...t, fin: maxDate(addDays(t.debut, 1), addDays(t.fin, glisse.delta)) };
  };

  function terminer(t: Tache) {
    if (!glisse) return;
    const delta = glisse.delta;
    setGlisse(null);
    if (!bouge.current || delta === 0) {
      if (!bouge.current) onOuvrir(t);
      return;
    }
    let maj = apercu(t);
    // Une tâche ne peut pas commencer avant la fin de ses prédécesseurs.
    const preds = taches.filter((p) => t.dependances.includes(p.id));
    const auPlusTot = preds.reduce((m, p) => maxDate(m, p.fin), "0000-01-01");
    if (maj.debut < auPlusTot) {
      const recul = diffDays(maj.debut, auPlusTot);
      maj = { ...maj, debut: auPlusTot, fin: addDays(maj.fin, recul) };
      toast(`« ${t.titre} » ne peut pas commencer avant la fin de « ${preds.find((p) => p.fin === auPlusTot)?.titre} ».`, "info");
    }
    const liste = propager(taches.map((x) => (x.id === t.id ? maj : x)), t.id);
    const decales = liste.filter((n) => taches.find((o) => o.id === n.id)!.debut !== n.debut && n.id !== t.id).length;
    onChange(liste, decales ? `${decales} tâche${decales > 1 ? "s" : ""} suivante${decales > 1 ? "s" : ""} replanifiée${decales > 1 ? "s" : ""} automatiquement.` : `« ${t.titre} » replanifiée.`);
  }

  const evenements = (t: Tache, mode: Glisse["mode"]) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      bouge.current = false;
      setGlisse({ id: t.id, mode, x0: e.clientX, delta: 0 });
    },
    onPointerMove: (e: React.PointerEvent) => {
      e.stopPropagation();
      if (!glisse || glisse.id !== t.id || glisse.mode !== mode) return;
      const dx = e.clientX - glisse.x0;
      if (Math.abs(dx) > 3) bouge.current = true;
      const delta = Math.round(dx / px);
      if (delta !== glisse.delta) setGlisse({ ...glisse, delta });
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.stopPropagation();
      if (glisse?.mode === mode) terminer(t);
    },
    onPointerCancel: () => setGlisse(null),
  });

  const mois: { iso: string; x: number }[] = [];
  const semaines: number[] = [];
  for (let i = 0; i < jours; i++) {
    const d = addDays(origine, i);
    if (d.endsWith("-01") || (i === 0 && Number(d.slice(8)) < 22)) mois.push({ iso: d, x: i * px });
    if (new Date(`${d}T00:00:00Z`).getUTCDay() === 1) semaines.push(i * px);
  }
  const lignes = ordonnees.map(apercu);
  const index = new Map(lignes.map((t, i) => [t.id, i]));

  return (
    <Carte className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3">
        <p className="text-sm text-slate-500">Glissez une barre pour la déplacer, son bord droit pour changer sa durée. Cliquez pour modifier.</p>
        <div className="flex items-center gap-1">
          <Bouton variante="discret" taille="sm" icone={ZoomOut} aria-label="Dézoomer" disabled={px <= 6} onClick={() => setPx(Math.max(6, px - 4))} />
          <Bouton variante="discret" taille="sm" icone={ZoomIn} aria-label="Zoomer" disabled={px >= 28} onClick={() => setPx(Math.min(28, px + 4))} />
        </div>
      </div>
      <div className="flex">
        {/* Noms des tâches */}
        <div className="w-44 shrink-0 border-r border-slate-200/80 bg-paper sm:w-60">
          <div className="h-12 border-b border-slate-200/80" />
          {lignes.map((t) => (
            <button key={t.id} type="button" onClick={() => onOuvrir(taches.find((x) => x.id === t.id)!)} style={{ height: LIGNE }}
              className="flex w-full items-center gap-2 border-b border-slate-100 px-4 text-left text-sm hover:bg-slate-50">
              {t.jalon ? <Diamond className="h-3.5 w-3.5 shrink-0 fill-accent-400 text-accent-500" aria-hidden /> : <span className={cn("h-2 w-2 shrink-0 rounded-full", t.statut === "Terminé" ? "bg-brand-500" : t.statut === "À faire" ? "bg-slate-300" : "bg-accent-400")} aria-hidden />}
              <span className={cn("truncate", critiques.has(t.id) && t.statut !== "Terminé" ? "font-semibold text-slate-900" : "text-slate-700")}>{t.titre}</span>
            </button>
          ))}
        </div>

        {/* Frise */}
        <div ref={zone} className="min-w-0 flex-1 overflow-x-auto">
          <div className="relative select-none" style={{ width: largeur, height: 48 + lignes.length * LIGNE }}>
            <div className="sticky top-0 h-12 border-b border-slate-200/80 bg-slate-50/80">
              {mois.map((m) => (
                <span key={m.iso} className="absolute top-1.5 border-l border-slate-300 pl-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" style={{ left: m.x }}>
                  {new Date(`${m.iso}T00:00:00Z`).toLocaleDateString("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" })}
                </span>
              ))}
              {semaines.map((s) => <span key={s} className="absolute bottom-1 text-[10px] tabular-nums text-slate-400" style={{ left: s + 2 }}>{dateCourte(addDays(origine, s / px)).split(" ")[0]}</span>)}
            </div>
            {semaines.map((s) => <span key={s} aria-hidden className="absolute bottom-0 top-12 w-px bg-slate-100" style={{ left: s }} />)}
            {/* Fin contractuelle et aujourd'hui */}
            <span aria-hidden className="absolute bottom-0 top-12 border-l-2 border-dashed border-slate-400" style={{ left: x(finContrat) }} />
            <span className="absolute top-12 -translate-x-1/2 rounded bg-slate-500 px-1 text-[9px] font-semibold uppercase text-white" style={{ left: x(finContrat) }}>Fin contrat</span>
            {TODAY >= origine && <span aria-hidden className="absolute bottom-0 top-12 w-0.5 bg-rose-500" style={{ left: x(TODAY) }} />}

            {/* Dépendances */}
            <svg className="pointer-events-none absolute left-0 top-12" width={largeur} height={lignes.length * LIGNE} aria-hidden>
              <defs>
                <marker id="fleche" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" fill="#a59e8d" /></marker>
              </defs>
              {lignes.flatMap((t) => t.dependances.map((d) => {
                const p = lignes.find((x) => x.id === d);
                if (!p) return null;
                const x1 = x(p.fin), y1 = index.get(p.id)! * LIGNE + LIGNE / 2;
                const x2 = x(t.debut) - (t.jalon ? 7 : 1), y2 = index.get(t.id)! * LIGNE + LIGNE / 2;
                const coude = Math.max(x1 + 6, Math.min(x2 - 6, x1 + 10));
                return <path key={`${d}-${t.id}`} d={`M${x1} ${y1} H${coude} V${y2} H${x2}`} fill="none" stroke="#a59e8d" strokeWidth={1.25} markerEnd="url(#fleche)" />;
              }))}
            </svg>

            {/* Barres */}
            {lignes.map((t, i) => {
              const original = taches.find((o) => o.id === t.id)!;
              const critique = critiques.has(t.id) && t.statut !== "Terminé";
              const enCours = glisse?.id === t.id;
              const top = 48 + i * LIGNE;
              if (t.jalon) {
                return (
                  <button key={t.id} type="button" aria-label={`Jalon ${t.titre}, ${date(t.debut)}`} {...evenements(original, "deplacer")}
                    className="absolute flex h-5 w-5 -translate-x-1/2 rotate-45 cursor-grab touch-none items-center justify-center rounded-[3px] bg-accent-400 shadow ring-2 ring-paper active:cursor-grabbing"
                    style={{ left: x(t.debut), top: top + LIGNE / 2 - 10 }}>
                    {enCours && <span className="absolute -top-7 -rotate-45 whitespace-nowrap rounded bg-ink px-1.5 py-0.5 text-[10px] text-white">{dateCourte(t.debut)}</span>}
                  </button>
                );
              }
              const gauche = x(t.debut);
              const l = Math.max(px, x(t.fin) - gauche);
              return (
                <div
                  key={t.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${t.titre} : ${date(t.debut)} au ${date(t.fin)}, ${t.statut}`}
                  onKeyDown={(e) => { if (e.key === "Enter") onOuvrir(original); }}
                  {...evenements(original, "deplacer")}
                  className={cn(
                    "group absolute flex cursor-grab touch-none items-center overflow-hidden rounded-md text-[11px] font-medium shadow-xs active:cursor-grabbing",
                    t.statut === "Terminé" ? "bg-brand-500 text-white" : t.statut === "À faire" ? "bg-slate-300 text-slate-700" : "bg-accent-400 text-ink",
                    critique && "ring-2 ring-rose-500 ring-offset-1 ring-offset-paper",
                    enCours && "opacity-90 shadow-lg",
                  )}
                  style={{ left: gauche, width: l, top: top + 9, height: LIGNE - 18 }}
                >
                  <span className="truncate px-2">{l > 60 ? t.responsable.split(" ")[0] : ""}</span>
                  <span
                    aria-hidden
                    {...evenements(original, "etirer")}
                    className="absolute inset-y-0 right-0 w-2.5 cursor-ew-resize bg-black/10 opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </div>
              );
            })}
            {glisse && (() => {
              const t = lignes.find((x) => x.id === glisse.id)!;
              return (
                <span className="pointer-events-none absolute z-10 whitespace-nowrap rounded bg-ink px-2 py-1 text-[11px] text-white shadow" style={{ left: x(t.debut), top: 48 + index.get(t.id)! * LIGNE - 18 }}>
                  {dateCourte(t.debut)} → {dateCourte(t.fin)} · {diffDays(t.debut, t.fin)} j
                </span>
              );
            })()}
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-slate-200/80 px-5 py-3 text-xs text-slate-600">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-brand-500" /> Terminé</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-accent-400" /> En cours ou en revue</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-slate-300" /> À faire</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] ring-2 ring-rose-500" /> Chemin critique</li>
        <li className="flex items-center gap-1.5"><Diamond className="h-3 w-3 fill-accent-400 text-accent-500" aria-hidden /> Jalon</li>
        <li className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-rose-500" /> Aujourd&apos;hui</li>
        {fin > finContrat && <li className="flex items-center gap-1.5 font-medium text-rose-700"><AlertTriangle className="h-3.5 w-3.5" aria-hidden />Le planning dépasse la fin contractuelle de {diffDays(finContrat, fin)} jours</li>}
      </ul>
    </Carte>
  );
}

function FormTache({ tache, autres, equipe, onValider, onAnnuler, onSupprimer }: {
  tache: Tache; autres: Tache[]; equipe: string[];
  onValider: (t: Tache) => void; onAnnuler: () => void; onSupprimer?: () => void;
}) {
  const [t, setT] = useState(tache);
  const [soumis, setSoumis] = useState(false);
  const preds = autres.filter((a) => t.dependances.includes(a.id));
  const auPlusTot = preds.reduce((m, p) => maxDate(m, p.fin), "0000-01-01");
  const erreur = !t.titre.trim() ? "Donnez un titre à la tâche." : !t.jalon && t.fin < t.debut ? "La fin doit suivre le début." : null;
  // Une tâche ne peut dépendre de ses propres successeurs (pas de boucle).
  const successeurs = new Set<string>();
  const pile = [tache.id];
  while (pile.length) {
    const id = pile.pop()!;
    for (const a of autres) if (a.dependances.includes(id) && !successeurs.has(a.id)) { successeurs.add(a.id); pile.push(a.id); }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setSoumis(true);
        if (erreur) return;
        const debut = maxDate(t.debut, auPlusTot === "0000-01-01" ? t.debut : auPlusTot);
        const decal = diffDays(t.debut, debut);
        onValider({ ...t, titre: t.titre.trim(), debut, fin: t.jalon ? debut : addDays(t.fin, decal) });
      }}
      className="space-y-4"
    >
      <ChampLibre libelle="Titre" erreur={soumis && !t.titre.trim() ? erreur : null}>
        <input value={t.titre} onChange={(e) => setT({ ...t, titre: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>
      <label className="flex items-center gap-2.5 text-sm text-slate-800">
        <input type="checkbox" checked={t.jalon} onChange={(e) => setT({ ...t, jalon: e.target.checked, fin: e.target.checked ? t.debut : addDays(t.debut, 5) })} className="h-4 w-4 accent-[var(--color-brand-700)]" />
        Jalon (événement sans durée : livraison, réception, paiement…)
      </label>
      <div className="grid grid-cols-2 gap-3">
        <ChampLibre libelle={t.jalon ? "Date" : "Début"}>
          <input type="date" value={t.debut} onChange={(e) => setT({ ...t, debut: e.target.value, fin: t.jalon ? e.target.value : t.fin })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        {!t.jalon && (
          <ChampLibre libelle="Fin" erreur={soumis && t.fin < t.debut ? erreur : null}>
            <input type="date" value={t.fin} min={t.debut} onChange={(e) => setT({ ...t, fin: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
          </ChampLibre>
        )}
      </div>
      {!t.jalon && (
        <div className="grid grid-cols-2 gap-3">
          <ChampLibre libelle="Responsable">
            <select value={t.responsable} onChange={(e) => setT({ ...t, responsable: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
              {[...new Set([t.responsable, ...equipe])].map((n) => <option key={n}>{n}</option>)}
            </select>
          </ChampLibre>
          <ChampLibre libelle="Statut">
            <select value={t.statut} onChange={(e) => setT({ ...t, statut: e.target.value as StatutTache })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
              {COLONNES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </ChampLibre>
        </div>
      )}
      <fieldset>
        <legend className="text-sm font-medium text-slate-800">Commence après la fin de</legend>
        <div className="mt-1.5 max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3">
          {autres.filter((a) => !successeurs.has(a.id)).map((a) => (
            <label key={a.id} className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={t.dependances.includes(a.id)} onChange={(e) => setT({ ...t, dependances: e.target.checked ? [...t.dependances, a.id] : t.dependances.filter((d) => d !== a.id) })} className="h-4 w-4 accent-[var(--color-brand-700)]" />
              <span className="min-w-0 flex-1 truncate text-slate-800">{a.titre}</span>
              <span className="text-xs text-slate-500">fin {dateCourte(a.fin)}</span>
            </label>
          ))}
        </div>
        {auPlusTot > t.debut && <p className="mt-1.5 text-xs text-accent-700">La tâche sera décalée au {date(auPlusTot)}, fin de ses prédécesseurs.</p>}
      </fieldset>
      <div className="flex flex-wrap justify-between gap-2 pt-2">
        {onSupprimer ? <Bouton variante="danger" onClick={() => { if (window.confirm("Supprimer cette tâche ?")) onSupprimer(); }}>Supprimer</Bouton> : <span />}
        <div className="flex gap-2">
          <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
          <Bouton type="submit">Enregistrer</Bouton>
        </div>
      </div>
    </form>
  );
}
