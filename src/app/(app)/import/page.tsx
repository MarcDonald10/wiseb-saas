"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Package, RotateCcw, Truck, Upload, UserRound, Users, XCircle } from "lucide-react";
import { MODELES, analyser, importer, lireCsv, modeleCsv, type Analyse, type TypeImport } from "@/lib/import";
import { useApp } from "@/lib/store";
import { Badge, Bouton, Carte, EnTete, TitreCarte, cn } from "@/components/ui";

const ICONES: Record<TypeImport, typeof Package> = { articles: Package, clients: Users, fournisseurs: Truck, salaries: UserRound };

function telecharger(nom: string, contenu: string) {
  const url = URL.createObjectURL(new Blob(["﻿" + contenu], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Import() {
  const { data, maj, toast } = useApp();
  const [type, setType] = useState<TypeImport>("articles");
  const [fichier, setFichier] = useState<string | null>(null);
  const [analyse, setAnalyse] = useState<Analyse | null>(null);
  const [survol, setSurvol] = useState(false);
  const [resultat, setResultat] = useState<number | null>(null);
  const [filtre, setFiltre] = useState<"toutes" | "erreurs">("erreurs");
  const champ = useRef<HTMLInputElement>(null);
  const m = MODELES[type];

  const charger = async (f: File) => {
    const texte = await f.text();
    setFichier(f.name);
    setResultat(null);
    setAnalyse(analyser(type, lireCsv(texte), data));
  };
  const recommencer = () => { setFichier(null); setAnalyse(null); setResultat(null); };

  const valides = analyse?.lignes.filter((l) => l.erreurs.length === 0 && !l.doublon) ?? [];
  const enErreur = analyse?.lignes.filter((l) => l.erreurs.length > 0) ?? [];
  const doublons = analyse?.lignes.filter((l) => l.erreurs.length === 0 && l.doublon) ?? [];
  const affichees = (analyse?.lignes ?? []).filter((l) => filtre === "toutes" || l.erreurs.length > 0 || l.doublon);

  return (
    <>
      <EnTete titre="Import de données" description="Reprenez vos articles, clients, fournisseurs et salariés depuis Excel. Chaque ligne est contrôlée avant l'import." />

      <ol className="mb-6 grid gap-3 sm:grid-cols-3">
        {["Choisir le type de données", "Déposer le fichier CSV", "Vérifier le rapport et importer"].map((e, i) => {
          const etape = resultat !== null ? 3 : analyse ? 2 : 0;
          return (
            <li key={e} className={cn("flex items-center gap-3 rounded-2xl px-4 py-3 text-sm ring-1 ring-inset", i <= etape ? "bg-paper text-slate-900 ring-slate-200" : "bg-transparent text-slate-500 ring-slate-200/60")}>
              <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i < etape || resultat !== null ? "bg-brand-600 text-white" : i === etape ? "bg-accent-400 text-ink" : "bg-slate-200 text-slate-500")}>{i < etape || resultat !== null ? "✓" : i + 1}</span>
              {e}
            </li>
          );
        })}
      </ol>

      <div role="radiogroup" aria-label="Type de données" className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(MODELES) as TypeImport[]).map((t) => {
          const Icone = ICONES[t];
          const actif = type === t;
          return (
            <button key={t} type="button" role="radio" aria-checked={actif} onClick={() => { setType(t); recommencer(); }}
              className={cn("flex items-start gap-3 rounded-2xl border bg-paper p-4 text-left transition-all", actif ? "border-brand-600 shadow-card ring-4 ring-brand-100" : "border-slate-200 hover:border-slate-300")}>
              <span className={cn("rounded-xl p-2.5", actif ? "bg-brand-700 text-accent-300" : "bg-brand-50 text-brand-700")}><Icone className="h-5 w-5" aria-hidden /></span>
              <span>
                <span className="block font-display text-lg font-semibold text-slate-900">{MODELES[t].titre}</span>
                <span className="block text-xs text-slate-500">{MODELES[t].description}</span>
              </span>
            </button>
          );
        })}
      </div>

      {resultat !== null ? (
        <Carte className="p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-brand-600" aria-hidden />
          <p className="mt-3 font-display text-3xl font-semibold text-slate-900">{resultat} {m.titre.toLowerCase()} importé{resultat > 1 ? "s" : ""}</p>
          <p className="mt-1 text-sm text-slate-500">{enErreur.length} ligne{enErreur.length > 1 ? "s" : ""} en erreur et {doublons.length} déjà présente{doublons.length > 1 ? "s" : ""} n&apos;ont pas été importées. Corrigez-les dans votre fichier puis importez-le de nouveau : les lignes déjà importées seront ignorées.</p>
          <Bouton className="mt-5" variante="secondaire" icone={RotateCcw} onClick={recommencer}>Importer un autre fichier</Bouton>
        </Carte>
      ) : !analyse ? (
        <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
          <div
            onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
            onDragLeave={() => setSurvol(false)}
            onDrop={(e) => { e.preventDefault(); setSurvol(false); const f = e.dataTransfer.files[0]; if (f) charger(f); }}
            className={cn("flex min-h-72 flex-col items-center justify-center rounded-3xl border-2 border-dashed p-8 text-center transition-colors", survol ? "border-accent-400 bg-accent-50" : "border-slate-300 bg-paper")}
          >
            <span className="rounded-2xl bg-brand-50 p-4 text-brand-700"><FileSpreadsheet className="h-8 w-8" aria-hidden /></span>
            <p className="mt-4 font-display text-xl font-semibold text-slate-900">Déposez votre fichier de {m.titre.toLowerCase()}</p>
            <p className="mt-1 max-w-md text-sm text-slate-500">Format CSV (enregistré depuis Excel : « CSV UTF-8 »). Séparateur point-virgule ou virgule.</p>
            <input ref={champ} type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) charger(f); e.target.value = ""; }} />
            <Bouton className="mt-5" icone={Upload} onClick={() => champ.current?.click()}>Choisir un fichier</Bouton>
          </div>
          <Carte>
            <TitreCarte titre="Colonnes attendues" aide="Les noms de colonnes peuvent être en minuscules ou en libellé." />
            <ul className="mt-3 divide-y divide-slate-100 px-6">
              {m.colonnes.map((c) => (
                <li key={c.cle} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                  <span>
                    <span className="font-mono text-xs text-slate-900">{c.cle}</span>
                    {c.aide && <span className="block text-xs text-slate-500">{c.aide}</span>}
                  </span>
                  {c.requis ? <Badge ton="ambre">Obligatoire</Badge> : <span className="text-xs text-slate-400">facultatif</span>}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 p-6">
              <Bouton variante="secondaire" taille="sm" icone={Download} onClick={() => telecharger(`modele-${type}.csv`, modeleCsv(type))}>Modèle vierge</Bouton>
              <Bouton variante="secondaire" taille="sm" icone={Download} onClick={() => telecharger(`exemple-${type}-avec-erreurs.csv`, modeleCsv(type, true))}>Exemple avec erreurs</Bouton>
            </div>
          </Carte>
        </div>
      ) : (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-4">
            {[
              { l: "Lignes lues", v: analyse.lignes.length, ton: "text-slate-900" },
              { l: "Prêtes à importer", v: valides.length, ton: "text-brand-700" },
              { l: "En erreur", v: enErreur.length, ton: enErreur.length ? "text-rose-700" : "text-slate-900" },
              { l: "Déjà présentes", v: doublons.length, ton: "text-accent-700" },
            ].map((k) => (
              <Carte key={k.l} className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{k.l}</p>
                <p className={cn("mt-2 font-display text-4xl font-semibold", k.ton)}>{k.v}</p>
              </Carte>
            ))}
          </div>

          {analyse.colonnesManquantes.length > 0 && (
            <p role="alert" className="mb-5 flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-inset ring-rose-100">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Colonnes obligatoires absentes du fichier : {analyse.colonnesManquantes.join(", ")}. Vérifiez la première ligne.
            </p>
          )}
          {analyse.colonnesIgnorees.length > 0 && (
            <p className="mb-5 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-600">Colonnes ignorées : {analyse.colonnesIgnorees.join(", ")}.</p>
          )}

          <Carte className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-200/80 px-6 py-4">
              <p className="min-w-0 flex-1 truncate text-sm text-slate-600"><FileSpreadsheet className="mr-1.5 inline h-4 w-4 text-brand-700" aria-hidden /><strong className="text-slate-900">{fichier}</strong></p>
              <div className="inline-flex rounded-full bg-slate-200/60 p-1 text-sm">
                {(["erreurs", "toutes"] as const).map((f) => (
                  <button key={f} type="button" aria-pressed={filtre === f} onClick={() => setFiltre(f)} className={cn("rounded-full px-3 py-1", filtre === f ? "bg-paper font-medium text-slate-900 shadow-xs" : "text-slate-600")}>{f === "erreurs" ? "À corriger" : "Toutes les lignes"}</button>
                ))}
              </div>
              <Bouton variante="secondaire" taille="sm" icone={RotateCcw} onClick={recommencer}>Autre fichier</Bouton>
              <Bouton taille="sm" icone={Upload} disabled={valides.length === 0} onClick={() => {
                const r = importer(type, analyse.lignes, data);
                maj(() => r.donnees);
                setResultat(r.ajouts);
                toast(`${r.ajouts} ${m.titre.toLowerCase()} importé${r.ajouts > 1 ? "s" : ""}.`);
              }}>Importer {valides.length} ligne{valides.length > 1 ? "s" : ""}</Bouton>
            </div>
            {affichees.length === 0 ? (
              <p className="flex items-center justify-center gap-2 px-6 py-10 text-sm text-brand-700"><CheckCircle2 className="h-4 w-4" aria-hidden />Aucune ligne à corriger.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                      <th scope="col" className="px-6 py-2.5 text-left font-semibold">Ligne</th>
                      {m.colonnes.slice(0, 4).map((c) => <th key={c.cle} scope="col" className="px-3 py-2.5 text-left font-semibold">{c.libelle}</th>)}
                      <th scope="col" className="px-6 py-2.5 text-left font-semibold">Contrôle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {affichees.map((l) => (
                      <tr key={l.numero} className={cn(l.erreurs.length ? "bg-rose-50/40" : l.doublon ? "bg-accent-50/40" : "")}>
                        <td className="px-6 py-3 font-mono text-xs text-slate-500">{l.numero}</td>
                        {m.colonnes.slice(0, 4).map((c) => (
                          <td key={c.cle} className={cn("max-w-48 truncate px-3 py-3", l.erreurs.some((e) => e.colonne === c.libelle) ? "font-medium text-rose-700" : "text-slate-800")}>{l.valeurs[c.cle] || <span className="text-slate-400">vide</span>}</td>
                        ))}
                        <td className="px-6 py-3">
                          {l.erreurs.length ? (
                            <ul className="space-y-0.5 text-xs text-rose-800">
                              {l.erreurs.map((e, i) => <li key={i} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /><span><strong>{e.colonne}</strong> : {e.message}</span></li>)}
                            </ul>
                          ) : l.doublon ? <Badge ton="ambre">Déjà présent : ignoré</Badge> : <Badge ton="vert">Prête</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Carte>
        </>
      )}
    </>
  );
}
