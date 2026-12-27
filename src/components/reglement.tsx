"use client";

import { useState } from "react";
import { TODAY, date as dateFr, nombre } from "@/lib/format";
import { facturesOuvertes, postesOuverts, somme, tauxDe, tiersDe, tresoreriesDe } from "@/lib/compta/moteur";
import { imputer, regler, retenueSur, siegeDe } from "@/lib/compta/operations";
import type { ModeReglement } from "@/lib/compta/types";
import { CHAMP_COMPACT, Erreurs, Mt, Registre, useFinance } from "./finance";
import { Bouton, ChampLibre, Modale, cn, lireNombre } from "./ui";

export const MODES: ModeReglement[] = ["Virement", "Chèque", "Espèces", "Effet de commerce", "Mobile Money", "Carte"];
export type DepartReglement = { societeId: string; tiersId: string; sens: "client" | "fournisseur"; ligneId?: string };
const n = (v: string) => Math.round(lireNombre(v) || 0);

/** Encaissement d'un client ou paiement d'un fournisseur, imputé facture par facture. */
export function SaisieReglement({ depart, onFermer }: { depart: DepartReglement | null; onFermer: () => void }) {
  return (
    <Modale titre={depart?.sens === "fournisseur" ? "Payer un fournisseur" : "Encaisser un client"} ouverte={!!depart} onFermer={onFermer} tresLarge>
      {depart && <Formulaire key={depart.tiersId + (depart.ligneId ?? "")} depart={depart} onFermer={onFermer} />}
    </Modale>
  );
}

function Formulaire({ depart, onFermer }: { depart: DepartReglement; onFermer: () => void }) {
  const { c, data, par, agir } = useFinance();
  const { societeId, sens } = depart;
  const t = tiersDe(c, depart.tiersId)!;
  const client = sens === "client";
  const postes = facturesOuvertes(postesOuverts(c, societeId, t.id), sens);
  const initiaux = depart.ligneId ? postes.filter((p) => p.ligne.id === depart.ligneId) : postes.slice(0, 1);
  const [mode, setMode] = useState<ModeReglement>(t.mode);
  const tresos = tresoreriesDe(c, societeId);
  const adaptes = (m: ModeReglement) => { const type = m === "Espèces" ? "Caisse" : m === "Mobile Money" ? "Mobile Money" : "Banque"; const l = tresos.filter((x) => x.type === type); return l.length ? l : tresos; };
  const [tresorerieId, setTreso] = useState(adaptes(t.mode)[0].id);
  const [date, setDate] = useState(TODAY);
  const [reference, setReference] = useState("");
  const [montant, setMontant] = useState(String(somme(initiaux, (p) => Math.abs(p.reste)) || ""));
  const [imp, setImp] = useState<Record<string, string>>(() => Object.fromEntries(initiaux.map((p) => [p.ligne.id, String(Math.abs(p.reste))])));
  const [escompte, setEscompte] = useState("");
  const devise = postes.find((p) => p.ligne.devise)?.ligne.devise;
  const [cours, setCours] = useState(devise ? String(tauxDe(c, devise, TODAY)) : "");
  const [erreurs, setErreurs] = useState<string[]>([]);

  const impute = somme(postes, (p) => n(imp[p.ligne.id] ?? ""));
  const avance = n(montant) + n(escompte) - impute;
  const retenue = client ? 0 : somme(postes, (p) => retenueSur(t, p, n(imp[p.ligne.id] ?? "")));
  const repartir = (m: number) => setImp(Object.fromEntries(imputer(postes, m).map((x) => [x.ligneId, String(x.montant)])));
  function valider() {
    const r = agir((d) => regler(d, {
      societeId, agenceId: postes[0]?.piece.agenceId ?? siegeDe(data, societeId), tiersId: t.id, sens, mode, tresorerieId, date, reference, montant: n(montant), escompte: n(escompte),
      imputations: postes.map((p) => ({ ligneId: p.ligne.id, montant: n(imp[p.ligne.id] ?? "") })), devise, taux: devise ? lireNombre(cours) : undefined,
    }, par), client ? "Encaissement enregistré." : "Paiement enregistré.");
    setErreurs(r);
    if (!r.length) onFermer();
  }
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600"><span className="font-medium text-slate-900">{t.nom}</span>{!client && (t.coordonnees.compte ? ` · ${t.coordonnees.banque} ${t.coordonnees.compte}` : " · aucune coordonnée bancaire validée")}{t.demande && <span className="text-accent-700"> · un changement de coordonnées attend une deuxième validation</span>}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <ChampLibre libelle="Montant réglé"><input inputMode="numeric" className={cn(CHAMP_COMPACT, "text-right font-semibold tabular-nums")} value={montant} onChange={(e) => { setMontant(e.target.value); repartir(n(e.target.value) + n(escompte)); }} /></ChampLibre>
        <ChampLibre libelle="Mode"><select className={CHAMP_COMPACT} value={mode} onChange={(e) => { const m = e.target.value as ModeReglement; setMode(m); setTreso(adaptes(m)[0].id); }}>{MODES.map((m) => <option key={m}>{m}</option>)}</select></ChampLibre>
        <ChampLibre libelle="Compte de trésorerie" aide={client && (mode === "Chèque" || mode === "Effet de commerce") ? "En portefeuille jusqu'à la remise en banque." : undefined}><select className={CHAMP_COMPACT} value={tresorerieId} onChange={(e) => setTreso(e.target.value)}>{adaptes(mode).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></ChampLibre>
        <ChampLibre libelle="Date"><input type="date" className={CHAMP_COMPACT} value={date} onChange={(e) => setDate(e.target.value)} /></ChampLibre>
        <ChampLibre libelle="Référence"><input className={CHAMP_COMPACT} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° de chèque, virement…" /></ChampLibre>
        <ChampLibre libelle={client ? "Escompte accordé" : "Escompte obtenu"}><input inputMode="numeric" className={cn(CHAMP_COMPACT, "text-right")} value={escompte} placeholder="0" onChange={(e) => setEscompte(e.target.value)} /></ChampLibre>
        {devise && <ChampLibre libelle={`Cours du ${devise}`} aide="L'écart avec le cours de la facture passe en gain ou perte de change."><input inputMode="decimal" className={cn(CHAMP_COMPACT, "text-right")} value={cours} onChange={(e) => setCours(e.target.value)} /></ChampLibre>}
      </div>
      {postes.length > 0 ? (
        <div className="rounded-xl border border-slate-200"><Registre dense legende="Factures à régler" entetes={["Facture", "Échéance", { t: "Reste dû", d: true }, { t: "Imputé", d: true, l: "10rem" }]}>
          {postes.map((p) => (
            <tr key={p.ligne.id}>
              <td className="font-mono text-[13px]">{p.piece.reference}{p.ligne.litige && <span className="ml-2 font-sans text-xs text-accent-700">en litige</span>}</td>
              <td className={cn((p.ligne.echeance ?? p.piece.date) < TODAY && "text-rose-700")}>{dateFr(p.ligne.echeance ?? p.piece.date)}</td><Mt v={Math.abs(p.reste)} />
              <td><input inputMode="numeric" aria-label={`Montant imputé sur ${p.piece.reference}`} className={cn(CHAMP_COMPACT, "text-right tabular-nums")} value={imp[p.ligne.id] ?? ""} onChange={(e) => setImp((x) => ({ ...x, [p.ligne.id]: e.target.value }))} /></td>
            </tr>
          ))}
        </Registre></div>
      ) : <p className="text-sm text-slate-500">Aucune facture ouverte : le montant sera enregistré en avance.</p>}
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm text-slate-600">
        <div>Imputé : <span className="font-medium tabular-nums text-slate-900">{nombre(impute)}</span></div>
        <div className={cn(avance < 0 && "text-rose-700")}>{avance < 0 ? "Dépassement" : "Avance"} : <span className="font-medium tabular-nums">{nombre(Math.abs(avance))}</span></div>
        {retenue > 0 && <div>Retenue à la source ({nombre(t.retenue * 100)} %) : <span className="font-medium tabular-nums text-slate-900">{nombre(retenue)}</span>, net versé {nombre(n(montant) - retenue)}</div>}
      </dl>
      <Erreurs liste={erreurs} />
      <div className="flex justify-end gap-2"><Bouton variante="secondaire" onClick={onFermer}>Annuler</Bouton><Bouton onClick={valider} disabled={n(montant) <= 0 || avance < 0}>{client ? "Enregistrer l'encaissement" : "Enregistrer le paiement"}</Bouton></div>
    </div>
  );
}
