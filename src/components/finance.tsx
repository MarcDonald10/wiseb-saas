"use client";

import { createContext, useContext, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, Eye, FileSpreadsheet, Printer, type LucideIcon } from "lucide-react";
import { nombre } from "@/lib/format";
import { auditer, exerciceCourant, intitule } from "@/lib/compta/moteur";
import { siegeDe } from "@/lib/compta/operations";
import type { Compta, Exercice, Immo } from "@/lib/compta/types";
import { exporterCsv, exporterExcel, type Cellule, type Feuille } from "@/lib/exports";
import type { Donnees } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { Agence, Droit, Filiale } from "@/lib/types";
import { Bouton, Carte, EtatVide, FormulaireModale, cn, type Champ } from "./ui";

/* ---------- Société et exercice affichés ---------- */

export type ResultatAction = { c?: Compta; d?: Donnees; erreurs?: string[]; erreur?: string };
type Finance = {
  c: Compta; immo: Immo; data: Donnees; societe: Filiale; soc: string; societes: Filiale[]; choisirSociete: (id: string) => void;
  exo: Exercice; exercices: Exercice[]; choisirExo: (id: string) => void; agences: Agence[]; siege: string; par: string; devise: string;
  droit: (...d: Droit[]) => boolean; lecture: boolean;
  /** comptes hors du périmètre de l'utilisateur : la comptable clients et fournisseurs ne voit ni la paie ni les capitaux */ masque: (compte: string) => boolean;
  /** Exécute une opération. Renvoie les erreurs, ou une liste vide si elle est enregistrée. */
  agir: (f: (d: Donnees) => ResultatAction, message?: string) => string[];
};
/** Profil limité aux tiers : pas d'accès à la paie, aux capitaux ni aux états de synthèse. */
export const profilRestreint = (droits: Droit[]) => droits.includes("compta.tiers") && !droits.includes("compta.saisir") && !droits.includes("compta.valider");
const Ctx = createContext<Finance | null>(null);
export function useFinance() {
  const x = useContext(Ctx);
  if (!x) throw new Error("useFinance doit être utilisé dans <CadreFinance>");
  return x;
}
// Le choix suit l'utilisateur d'un écran à l'autre (Comptabilité ↔ Immobilisations).
let choixSociete = "", choixExo = "";

export type LienModule = { href: string; libelle: string; visible?: boolean };
const SELECT = "h-9 max-w-full rounded-full border border-slate-300 bg-paper px-3.5 text-sm font-medium text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";

export function CadreFinance({ liens, children, sansExercice }: { liens: LienModule[]; children: React.ReactNode; sansExercice?: boolean }) {
  const app = useApp();
  const { data, user, agencesVisibles, agencesAffichees, maj, toast } = app;
  const chemin = usePathname();
  const [choix, setChoix] = useState({ s: choixSociete, e: choixExo });

  const valeur = useMemo<Finance | null>(() => {
    const societes = data.filiales.filter((f) => agencesVisibles.some((a) => a.filialeId === f.id));
    if (!societes.length || !user) return null;
    const affichees = societes.filter((f) => agencesAffichees.some((a) => a.filialeId === f.id));
    const societe = affichees.find((f) => f.id === choix.s) ?? affichees[0] ?? societes[0];
    const exercices = data.compta.exercices.filter((e) => e.societeId === societe.id).sort((a, b) => b.debut.localeCompare(a.debut));
    const droit = (...d: Droit[]) => d.some((x) => user.droits.includes(x));
    return {
      c: data.compta, immo: data.immo, data, societe, soc: societe.id, societes: affichees, devise: "FCFA", exercices,
      exo: exercices.find((e) => e.id === choix.e) ?? exerciceCourant(data.compta, societe.id),
      choisirSociete: (id) => { choixSociete = id; choixExo = ""; setChoix({ s: id, e: "" }); },
      choisirExo: (id) => { choixExo = id; setChoix((x) => ({ ...x, e: id })); },
      agences: agencesVisibles.filter((a) => a.filialeId === societe.id), siege: siegeDe(data, societe.id), par: user.nom, droit,
      masque: profilRestreint(user.droits) ? (n) => /^(1|42|43|447|66)/.test(n) : () => false,
      lecture: !user.droits.some((x) => x.startsWith("compta.") || x.startsWith("immo.")),
      agir: (f, message) => {
        const r = f(data);
        const erreurs = [...(r.erreurs ?? []), ...(r.erreur ? [r.erreur] : [])];
        if (erreurs.length) {
          // Une tentative sur une période clôturée laisse une trace dans le journal d'audit.
          const refus = erreurs.find((e) => /clôtur/i.test(e));
          if (refus) maj((d) => ({ ...d, compta: auditer(d.compta, user.nom, "Opération refusée", societe.id.toUpperCase(), refus) }));
          return erreurs;
        }
        maj((d) => r.d ?? (r.c ? { ...d, compta: r.c } : d));
        if (message) toast(message);
        return [];
      },
    };
  }, [data, user, agencesVisibles, agencesAffichees, choix, maj, toast]);

  if (!valeur) return <Carte><EtatVide titre="Aucune société" texte="Votre périmètre ne contient aucune société." /></Carte>;
  const visibles = liens.filter((l) => l.visible !== false);
  const actif = [...visibles].sort((a, b) => b.href.length - a.href.length).find((l) => chemin === l.href || chemin.startsWith(`${l.href}/`));
  return (
    <Ctx.Provider value={valeur}>
      <div className="mb-7 border-b border-slate-200 print:hidden">
        <div className="flex flex-wrap items-center gap-2 pb-3">
          <label><span className="sr-only">Société</span>
            <select className={SELECT} value={valeur.soc} onChange={(e) => valeur.choisirSociete(e.target.value)}>
              {valeur.societes.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
            </select>
          </label>
          {!sansExercice && (
            <label><span className="sr-only">Exercice</span>
              <select className={SELECT} value={valeur.exo.id} onChange={(e) => valeur.choisirExo(e.target.value)}>
                {valeur.exercices.map((e) => <option key={e.id} value={e.id}>Exercice {e.debut.slice(0, 4)}{e.statut === "Clôturé définitivement" ? " · clôturé" : ""}</option>)}
              </select>
            </label>
          )}
          <span className="text-sm text-slate-500">Montants en francs CFA ({valeur.societe.devise})</span>
          {valeur.lecture && <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800 ring-1 ring-inset ring-sky-100"><Eye className="h-3.5 w-3.5" aria-hidden /> Lecture seule</span>}
        </div>
        <nav aria-label="Rubriques du module" className="sans-barre -mb-px flex gap-6 overflow-x-auto">
          {visibles.map((l) => (
            <Link key={l.href} href={l.href} aria-current={actif === l ? "page" : undefined} className={cn("whitespace-nowrap border-b-2 pb-2.5 pt-1 text-sm font-medium transition-colors", actif === l ? "border-accent-500 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900")}>{l.libelle}</Link>
          ))}
        </nav>
      </div>
      {children}
    </Ctx.Provider>
  );
}

/* ---------- Titre de page ---------- */

export function TitreFinance({ titre, description, action }: { titre: string; description?: string; action?: React.ReactNode }) {
  const f = useFinance();
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="hidden text-sm text-slate-600 print:block">{f.societe.nom} · {f.societe.idFiscalLibelle} {f.societe.idFiscal} · Exercice {f.exo.debut.slice(0, 4)}</p>
        <h1 className="font-display text-3xl font-semibold text-slate-900">{titre}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-slate-500">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2 print:hidden">{action}</div>}
    </div>
  );
}

/* ---------- Registre : le tableau comptable ---------- */

export type Entete = string | { t: string; d?: boolean; l?: string };
/** Tableau comptable : filets fins, chiffres alignés, total souligné d'un double trait. */
export function Registre({ entetes, children, pied, legende, dense }: { entetes: Entete[]; children: React.ReactNode; pied?: React.ReactNode; legende?: string; dense?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full text-left text-sm", dense ? "[&_td]:py-1.5" : "[&_td]:py-2.5", "[&_td]:px-3 [&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th]:px-3 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6")}>
        {legende && <caption className="sr-only">{legende}</caption>}
        <thead><tr className="border-b-2 border-slate-800 text-[11px] uppercase tracking-[0.08em] text-slate-500">
          {entetes.map((e, i) => { const x = typeof e === "string" ? { t: e } : e; return <th key={i} scope="col" style={x.l ? { width: x.l } : undefined} className={cn("whitespace-nowrap py-2.5 font-semibold", x.d && "text-right")}>{x.t}</th>; })}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
        {pied && <tfoot className="border-t border-slate-800 font-semibold text-slate-900 [&_tr:last-child_td]:border-b-4 [&_tr:last-child_td]:border-double [&_tr:last-child_td]:border-slate-800">{pied}</tfoot>}
      </table>
    </div>
  );
}
/** Cellule de montant ; zéro s'efface pour laisser lire les colonnes. */
export function Mt({ v, fort, zero, signe }: { v: number; fort?: boolean; zero?: boolean; signe?: boolean }) {
  return <td className={cn("whitespace-nowrap text-right tabular-nums", fort && "font-semibold text-slate-900", v < 0 && "text-rose-700")}>{!v && !zero ? <span className="text-slate-300">–</span> : `${signe && v > 0 ? "+" : ""}${nombre(v)}`}</td>;
}
export function Compte({ n, href }: { n: string; href?: boolean }) {
  const { c, soc } = useFinance();
  const t = <><span className="font-mono text-[13px] text-slate-900">{n}</span> <span className="text-slate-500">{intitule(c, n)}</span></>;
  return href === false ? <span>{t}</span> : <Link href={`/comptabilite/etats?vue=grand-livre&compte=${n}&societe=${soc}`} className="hover:underline">{t}</Link>;
}
export const LienPiece = ({ id, children }: { id: string; children: React.ReactNode }) => <Link href={`/comptabilite/ecritures/${id}`} className="font-mono text-[13px] font-medium text-brand-700 underline-offset-2 hover:underline">{children}</Link>;

/* ---------- Saisie ---------- */

export function Erreurs({ liste }: { liste: string[] }) {
  if (!liste.length) return null;
  return <ul role="alert" className="space-y-1 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-inset ring-rose-100">{liste.map((e) => <li key={e}>{e}</li>)}</ul>;
}
export const CHAMP_COMPACT = "h-9 w-full rounded-lg border border-slate-300 bg-paper px-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";
/** Liste des comptes utilisables, partagée par tous les champs « compte » de la page. */
export function ListeComptes({ id = "comptes", filtre }: { id?: string; filtre?: (n: string) => boolean }) {
  const { c } = useFinance();
  return <datalist id={id}>{c.plan.filter((p) => p.actif && p.numero.length >= 3 && (!filtre || filtre(p.numero))).map((p) => <option key={p.numero} value={p.numero}>{p.intitule}</option>)}</datalist>;
}
/** Panneau de saisie simple avec un bouton et ses erreurs. */
export function Action({ children, onClick, disabled, icone, variante }: { children: string; onClick: () => string[]; disabled?: boolean; icone?: LucideIcon; variante?: "primaire" | "secondaire" | "danger" }) {
  const [erreurs, setErreurs] = useState<string[]>([]);
  return <span className="inline-flex flex-col items-end gap-2"><Bouton variante={variante} icone={icone} disabled={disabled} onClick={() => setErreurs(onClick())}>{children}</Bouton><Erreurs liste={erreurs} /></span>;
}

/** Formulaire en modale relié à une opération : reste ouvert tant que l'opération est refusée. */
export function FormulaireAction({ onValider, ...p }: { titre: string; ouverte: boolean; onFermer: () => void; champs: Champ[]; onValider: (v: Record<string, string>) => string[]; libelleValider?: string; large?: boolean; introduction?: React.ReactNode }) {
  return <FormulaireModale {...p} verifier={(v) => onValider(v).join(" ") || null} onValider={p.onFermer} />;
}

export function BoutonsExport({ nom, feuilles }: { nom: string; feuilles: () => Feuille[] }) {
  return (
    <span className="flex gap-2 print:hidden">
      <Bouton variante="secondaire" taille="sm" icone={FileSpreadsheet} onClick={() => exporterExcel(nom, feuilles())}>Excel</Bouton>
      <Bouton variante="secondaire" taille="sm" icone={Download} onClick={() => { const f = feuilles(); exporterCsv(nom, f.flatMap((x, i): Cellule[][] => [...(i ? [[]] : []), ...(f.length > 1 ? [[x.nom]] : []), ...x.lignes])); }}>CSV</Bouton>
      <Bouton variante="secondaire" taille="sm" icone={Printer} onClick={() => window.print()}>PDF</Bouton>
    </span>
  );
}
/** Imprime un courrier ou un document simple dans une fenêtre à part. */
export function imprimerTexte(titre: string, texte: string) {
  const w = window.open("", "_blank", "width=800,height=900");
  if (!w) return;
  w.document.title = titre;
  const p = w.document.createElement("pre");
  p.style.cssText = "white-space:pre-wrap;font:15px/1.6 Georgia,serif;margin:60px auto;max-width:640px";
  p.textContent = texte;
  w.document.body.append(p);
  w.print();
}
/** Lit un paramètre d'adresse au premier affichage. */
export const parametre = (nom: string) => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get(nom) ?? "");
export const moisFr = (m: string) => m.split("-").reverse().join("/");

/* ---------- Histogramme mensuel (une seule série) ---------- */

export function Histogramme({ donnees, libelle }: { donnees: { cle: string; libelle: string; valeur: number }[]; libelle: string }) {
  const [survol, setSurvol] = useState<number | null>(null);
  const max = Math.max(0, ...donnees.map((d) => d.valeur)), min = Math.min(0, ...donnees.map((d) => d.valeur));
  const etendue = max - min || 1;
  const H = 150;
  const zero = (max / etendue) * H;
  const vu = survol ?? donnees.length - 1;
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-3 text-sm"><span className="font-medium text-slate-700">{libelle}</span><span className="tabular-nums text-slate-900"><span className="text-slate-500">{donnees[vu]?.libelle} · </span>{nombre(donnees[vu]?.valeur ?? 0)}</span></figcaption>
      <div className="relative mt-4 flex gap-1.5" style={{ height: H }} onMouseLeave={() => setSurvol(null)}>
        <div className="absolute inset-x-0 h-px bg-slate-300" style={{ top: zero }} aria-hidden />
        {donnees.map((d, i) => {
          const h = Math.max(2, (Math.abs(d.valeur) / etendue) * H);
          return (
            <button key={d.cle} type="button" onMouseEnter={() => setSurvol(i)} onFocus={() => setSurvol(i)} onBlur={() => setSurvol(null)} aria-label={`${d.libelle} : ${nombre(d.valeur)}`} className="relative h-full flex-1">
              <span className={cn("absolute left-1/2 w-full max-w-6 -translate-x-1/2 transition-opacity", d.valeur >= 0 ? "rounded-t" : "rounded-b", d.valeur >= 0 ? "bg-brand-500" : "bg-rose-500", survol !== null && survol !== i && "opacity-45")} style={{ height: h, top: d.valeur >= 0 ? zero - h : zero }} />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5 text-center text-[11px] text-slate-500">{donnees.map((d) => <span key={d.cle} className="flex-1 truncate">{d.libelle}</span>)}</div>
    </figure>
  );
}
