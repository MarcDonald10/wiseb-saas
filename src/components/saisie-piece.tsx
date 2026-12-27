"use client";

import { useState } from "react";
import { Paperclip, Plus, Scale, Trash2 } from "lucide-react";
import { TODAY, nombre } from "@/lib/format";
import { compte, enregistrerBrouillard, intitule, poster, soldeCompte, somme, statutPeriode, supprimerBrouillard, tauxDe, tiersDe, validerPiece } from "@/lib/compta/moteur";
import { estCollectif } from "@/lib/compta/plan";
import type { NouvelleLigne, NouvellePiece, Piece, PieceJointe } from "@/lib/compta/types";
import { CHAMP_COMPACT, Erreurs, ListeComptes, useFinance } from "./finance";
import { Bouton, ChampLibre, Modale, cn, lireNombre } from "./ui";

type Rang = { compte: string; libelle: string; tiersId: string; echeance: string; debit: string; credit: string; section: string; devise: string; montantDevise: string };
const VIDE: Rang = { compte: "", libelle: "", tiersId: "", echeance: "", debit: "", credit: "", section: "", devise: "", montantDevise: "" };
const enRang = (l: NouvelleLigne): Rang => {
  const [axe, sec] = Object.entries(l.an ?? {})[0] ?? [];
  return { compte: l.compte, libelle: l.libelle, tiersId: l.tiersId ?? "", echeance: l.echeance ?? "", debit: l.debit ? String(l.debit) : "", credit: l.credit ? String(l.credit) : "", section: axe ? `${axe}:${sec}` : "", devise: l.devise ?? "", montantDevise: l.montantDevise ? String(l.montantDevise) : "" };
};
const n = (v: string) => Math.round(lireNombre(v) || 0);

/** Écriture à ouvrir dans la saisie : un brouillard à modifier, une copie ou un modèle. */
export type Depart = { id?: string; piece?: Partial<NouvellePiece> };

export function SaisiePiece({ depart, onFermer }: { depart: Depart | null; onFermer: () => void }) {
  return (
    <Modale titre={depart?.id ? "Modifier le brouillard" : "Nouvelle écriture"} ouverte={!!depart} onFermer={onFermer} tresLarge>
      {depart && <Formulaire key={depart.id ?? "neuf"} depart={depart} onFermer={onFermer} />}
    </Modale>
  );
}

function Formulaire({ depart, onFermer }: { depart: Depart; onFermer: () => void }) {
  const { c, soc, siege, agences, par, droit, agir, societe } = useFinance();
  const p = depart.piece;
  const [journal, setJournal] = useState(p?.journal ?? "OD");
  const [date, setDate] = useState(p?.date ?? TODAY);
  const [valeur, setValeur] = useState(p?.dateValeur ?? "");
  const [reference, setReference] = useState(p?.reference ?? "");
  const [libelle, setLibelle] = useState(p?.libelle ?? "");
  const [agenceId, setAgenceId] = useState(p?.agenceId ?? siege);
  const [rangs, setRangs] = useState<Rang[]>(() => (p?.lignes?.length ? p.lignes.map(enRang) : [VIDE, VIDE]));
  const [jointes, setJointes] = useState<PieceJointe[]>(p?.jointes ?? []);
  const [erreurs, setErreurs] = useState<string[]>([]);

  const maj = (i: number, x: Partial<Rang>) => setRangs((l) => l.map((r, k) => (k === i ? { ...r, ...x } : r)));
  const debit = somme(rangs, (r) => n(r.debit)), credit = somme(rangs, (r) => n(r.credit)), ecart = debit - credit;
  const statut = statutPeriode(c, soc, date);
  const tiers = c.tiers.filter((t) => !t.societeId || t.societeId === soc);
  const devises = [...new Set(c.tauxChange.map((t) => t.devise))];

  const piece = (): NouvellePiece => ({
    societeId: soc, agenceId, journal, date, dateValeur: valeur || undefined, reference: reference.trim(), libelle: libelle.trim(), jointes: jointes.length ? jointes : undefined,
    lignes: rangs.filter((r) => r.compte || r.debit || r.credit).map((r) => ({
      compte: r.compte.trim(), libelle: r.libelle.trim() || libelle.trim(), debit: n(r.debit), credit: n(r.credit), tiersId: r.tiersId || undefined, echeance: r.echeance || undefined,
      an: r.section ? { [r.section.split(":")[0]]: r.section.split(":")[1] } : undefined, devise: r.devise || undefined, montantDevise: r.devise ? lireNombre(r.montantDevise) || undefined : undefined,
    })),
  });
  const controler = () => [...(libelle.trim() ? [] : ["Le libellé de l'écriture est obligatoire."]), ...rangs.filter((r) => n(r.debit) < 0 || n(r.credit) < 0).slice(0, 1).map(() => "Les montants sont positifs : utilisez l'autre colonne.")];
  function enregistrer(valider: boolean) {
    const e = controler();
    if (e.length) return setErreurs(e);
    const r = agir((d) => {
      if (!valider) { const x = enregistrerBrouillard(d.compta, piece(), par, depart.id); return { c: x.c, erreurs: x.erreurs }; }
      if (!depart.id) { const x = poster(d.compta, piece(), { par }); return { c: x.c, erreurs: x.erreurs }; }
      const b = enregistrerBrouillard(d.compta, piece(), par, depart.id);
      if (b.erreurs.length) return { erreurs: b.erreurs };
      const v = validerPiece(b.c, depart.id, par);
      return { c: v.c, erreurs: v.erreurs };
    }, valider ? "Écriture validée et numérotée." : "Brouillard enregistré.");
    setErreurs(r);
    if (!r.length) onFermer();
  }
  function equilibrer() {
    const i = rangs.findIndex((r) => !r.debit && !r.credit);
    const x = ecart > 0 ? { credit: String(ecart) } : { debit: String(-ecart) };
    if (i >= 0) maj(i, x); else setRangs((l) => [...l, { ...VIDE, ...x }]);
  }

  return (
    <div className="space-y-5">
      <ListeComptes />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ChampLibre libelle="Journal"><select className={CHAMP_COMPACT} value={journal} onChange={(e) => setJournal(e.target.value)}>{c.journaux.filter((j) => !["AN", "CL"].includes(j.code)).map((j) => <option key={j.code} value={j.code}>{j.code} · {j.nom}</option>)}</select></ChampLibre>
        <ChampLibre libelle="Date comptable" erreur={statut === "Ouvert" ? null : statut ? `Période ${statut.toLowerCase().replace("clôturé", "clôturée")}` : "Aucun exercice à cette date"}><input type="date" className={CHAMP_COMPACT} value={date} onChange={(e) => setDate(e.target.value)} /></ChampLibre>
        <ChampLibre libelle="Référence de la pièce"><input className={CHAMP_COMPACT} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° de facture, chèque…" /></ChampLibre>
        <ChampLibre libelle="Date de valeur (facultatif)"><input type="date" className={CHAMP_COMPACT} value={valeur} onChange={(e) => setValeur(e.target.value)} /></ChampLibre>
        <ChampLibre libelle="Libellé de l'écriture" className="sm:col-span-2 lg:col-span-3"><input className={CHAMP_COMPACT} value={libelle} onChange={(e) => setLibelle(e.target.value)} /></ChampLibre>
        <ChampLibre libelle="Site"><select className={CHAMP_COMPACT} value={agenceId} onChange={(e) => setAgenceId(e.target.value)}>{agences.map((a) => <option key={a.id} value={a.id}>{a.nom}</option>)}</select></ChampLibre>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[60rem] text-sm">
          <thead><tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase tracking-[0.08em] text-slate-500 [&_th]:px-2 [&_th]:py-2 [&_th]:font-semibold">
            <th className="w-36">Compte</th><th>Libellé</th><th className="w-44">Tiers et échéance</th><th className="w-44">Section</th><th className="w-32 text-right">Débit</th><th className="w-32 text-right">Crédit</th><th className="w-10"><span className="sr-only">Supprimer</span></th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 [&_td]:px-2 [&_td]:py-2 [&_td]:align-top">
            {rangs.map((r, i) => {
              const def = compte(c, r.compte);
              const collectif = !!def && estCollectif(r.compte);
              const solde = def ? soldeCompte(c, soc, r.compte, date, true) : 0;
              return (
                <tr key={i}>
                  <td><input list="comptes" aria-label={`Compte ligne ${i + 1}`} className={cn(CHAMP_COMPACT, "font-mono", r.compte && !def && "border-rose-400")} value={r.compte} onChange={(e) => maj(i, { compte: e.target.value.trim() })} /></td>
                  <td>
                    <input aria-label={`Libellé ligne ${i + 1}`} className={CHAMP_COMPACT} value={r.libelle} placeholder={libelle} onChange={(e) => maj(i, { libelle: e.target.value })} />
                    {def && <p className="mt-1 text-xs text-slate-500">{intitule(c, r.compte)} · solde {nombre(solde)}</p>}
                  </td>
                  <td className="space-y-1.5">
                    {collectif && <>
                      <select aria-label={`Tiers ligne ${i + 1}`} className={CHAMP_COMPACT} value={r.tiersId} onChange={(e) => maj(i, { tiersId: e.target.value })}><option value="">Choisir…</option>{tiers.filter((t) => (/^(41|485)/.test(r.compte) ? t.roles.includes("Client") || r.compte.startsWith("485") : t.roles.includes("Fournisseur"))).map((t) => <option key={t.id} value={t.id}>{t.code} · {t.nom}</option>)}</select>
                      <input type="date" aria-label={`Échéance ligne ${i + 1}`} className={CHAMP_COMPACT} value={r.echeance} onChange={(e) => maj(i, { echeance: e.target.value })} />
                      <span className="flex gap-1.5">
                        <select aria-label={`Devise ligne ${i + 1}`} className={CHAMP_COMPACT} value={r.devise} onChange={(e) => maj(i, { devise: e.target.value, montantDevise: "" })}><option value="">{societe.devise}</option>{devises.map((d) => <option key={d}>{d}</option>)}</select>
                        {r.devise && <input inputMode="decimal" aria-label={`Montant en devise ligne ${i + 1}`} className={cn(CHAMP_COMPACT, "text-right")} placeholder="Montant" value={r.montantDevise} onChange={(e) => {
                          const v = String(Math.round((lireNombre(e.target.value) || 0) * tauxDe(c, r.devise, date)));
                          maj(i, { montantDevise: e.target.value, ...(/^(41|409|485)/.test(r.compte) ? { debit: v, credit: "" } : { credit: v, debit: "" }) });
                        }} />}
                      </span>
                      {r.devise && <span className="block text-xs text-slate-500">Cours : {nombre(tauxDe(c, r.devise, date))}</span>}
                    </>}
                  </td>
                  <td>{/^[67]/.test(r.compte) && <select aria-label={`Section ligne ${i + 1}`} className={CHAMP_COMPACT} value={r.section} onChange={(e) => maj(i, { section: e.target.value })}><option value="">Aucune</option>{c.axes.map((a) => <optgroup key={a.id} label={a.nom}>{a.sections.filter((s) => a.id !== "centre" || agences.some((x) => `cc-${x.id}` === s.id)).map((s) => <option key={s.id} value={`${a.id}:${s.id}`}>{s.nom}</option>)}</optgroup>)}</select>}</td>
                  <td><input inputMode="numeric" aria-label={`Débit ligne ${i + 1}`} className={cn(CHAMP_COMPACT, "text-right tabular-nums")} value={r.debit} onChange={(e) => maj(i, { debit: e.target.value, ...(e.target.value ? { credit: "" } : {}) })} /></td>
                  <td><input inputMode="numeric" aria-label={`Crédit ligne ${i + 1}`} className={cn(CHAMP_COMPACT, "text-right tabular-nums")} value={r.credit} onChange={(e) => maj(i, { credit: e.target.value, ...(e.target.value ? { debit: "" } : {}) })} /></td>
                  <td><button type="button" aria-label={`Supprimer la ligne ${i + 1}`} disabled={rangs.length <= 2} onClick={() => setRangs((l) => l.filter((_, k) => k !== i))} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-700 disabled:opacity-30"><Trash2 className="h-4 w-4" aria-hidden /></button></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr className="border-t-4 border-double border-slate-700 font-semibold tabular-nums [&_td]:px-4 [&_td]:py-3">
            <td colSpan={4} className={cn("font-medium", ecart ? "text-rose-700" : debit ? "text-brand-700" : "text-slate-500")}>{ecart ? `Écart de ${nombre(Math.abs(ecart))} ${ecart > 0 ? "à créditer" : "à débiter"}` : debit ? "Écriture équilibrée" : "Saisissez les montants"}</td>
            <td className="text-right">{nombre(debit)}</td><td className="text-right">{nombre(credit)}</td><td />
          </tr></tfoot>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Bouton variante="secondaire" taille="sm" icone={Plus} onClick={() => setRangs((l) => [...l, VIDE])}>Ajouter une ligne</Bouton>
        <Bouton variante="secondaire" taille="sm" icone={Scale} disabled={!ecart} onClick={equilibrer}>Équilibrer</Bouton>
        <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border border-slate-300 px-3.5 text-[13px] font-medium text-slate-800 hover:bg-slate-50">
          <Paperclip className="h-4 w-4" aria-hidden /> Joindre une pièce
          <input type="file" multiple accept=".pdf,image/*" className="sr-only" onChange={(e) => setJointes((l) => [...l, ...[...(e.target.files ?? [])].map((x) => ({ nom: x.name, taille: x.size }))])} />
        </label>
        {jointes.map((j, i) => <button key={i} type="button" title="Retirer" onClick={() => setJointes((l) => l.filter((_, k) => k !== i))} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 hover:bg-rose-50 hover:text-rose-700">{j.nom} ✕</button>)}
      </div>
      <Erreurs liste={erreurs} />
      <div className="flex flex-wrap justify-end gap-2">
        {depart.id && <Bouton variante="danger" className="mr-auto" onClick={() => { agir((d) => ({ c: supprimerBrouillard(d.compta, depart.id!, par) }), "Brouillard supprimé."); onFermer(); }}>Supprimer</Bouton>}
        <Bouton variante="secondaire" onClick={onFermer}>Annuler</Bouton>
        <Bouton variante={droit("compta.valider") ? "secondaire" : "primaire"} onClick={() => enregistrer(false)}>Enregistrer en brouillard</Bouton>
        {droit("compta.valider") && <Bouton disabled={!!ecart || !debit} onClick={() => enregistrer(true)}>Valider l&apos;écriture</Bouton>}
      </div>
      {tiersDe(c, rangs[0]?.tiersId)?.douteux && <p className="text-sm text-accent-700">Ce client est classé douteux.</p>}
    </div>
  );
}
export const enDepart = (p: Piece, copie: boolean): Depart => ({ id: copie ? undefined : p.id, piece: { journal: ["AN", "CL"].includes(p.journal) ? "OD" : p.journal, date: copie ? TODAY : p.date, dateValeur: copie ? undefined : p.dateValeur, reference: copie ? "" : p.reference, libelle: p.libelle, agenceId: p.agenceId, jointes: copie ? undefined : p.jointes, lignes: p.lignes.map((l) => ({ compte: l.compte, libelle: l.libelle, debit: l.debit, credit: l.credit, tiersId: l.tiersId, echeance: copie ? undefined : l.echeance, an: l.an, devise: l.devise, montantDevise: l.montantDevise })) } });
