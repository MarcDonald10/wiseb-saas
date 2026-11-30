"use client";

import { useState } from "react";
import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { encaisser } from "@/lib/actions";
import { totalLigne, totaux } from "@/lib/calculs";
import { date, enLettres, majuscule, nombre, taux } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { Client, Facture, Ligne, MoyenPaiement } from "@/lib/types";
import { Bouton, CLASSE_CHAMP, ChampLibre, Modale, cn } from "./ui";

/* ---------- Document imprimable : devis ou facture ---------- */

export function DocumentVente({ type, numero, dateDoc, echeance, echeanceLibelle, agenceId, client, lignes, commercial, notes, paye, lienPaiement }: {
  type: "Devis" | "Facture"; numero: string; dateDoc: string; echeance: string; echeanceLibelle: string;
  agenceId: string; client: Client; lignes: Ligne[]; commercial: string; notes?: string; paye?: number; lienPaiement?: string;
}) {
  const { data } = useApp();
  const agence = data.agences.find((a) => a.id === agenceId);
  const societe = data.filiales.find((f) => f.id === agence?.filialeId) ?? data.filiales[0];
  const tauxTva = lignes.find((l) => l.tva > 0)?.tva ?? societe.tva;
  const t = totaux(lignes);
  const reste = paye !== undefined ? t.ttc - paye : undefined;

  return (
    <article className="mx-auto w-full max-w-[210mm] rounded-2xl bg-white p-6 shadow-card ring-1 ring-slate-200/80 sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none print:ring-0">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 text-center text-[9px] font-medium uppercase leading-tight tracking-wider text-slate-400">
            Votre<br />logo
          </div>
          <div className="text-sm">
            <p className="font-display text-xl font-semibold text-slate-900">{societe.nom}</p>
            <p className="text-slate-600">Matériel et installations solaires · {societe.pays}</p>
            <p className="mt-1 text-xs text-slate-500">Agence de {agence?.ville} · {agence?.adresse}</p>
            <p className="text-xs text-slate-500">{agence?.telephone} · {societe.email}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-700">{type}</p>
          <p className="mt-1 font-mono text-lg font-semibold text-slate-900">{numero}</p>
          <p className="mt-2 text-sm text-slate-600">Date : {date(dateDoc)}</p>
          <p className="text-sm text-slate-600">{echeanceLibelle} : {date(echeance)}</p>
        </div>
      </header>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4 text-sm print:bg-transparent print:p-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{type === "Devis" ? "Proposition pour" : "Facturé à"}</p>
          <p className="mt-1.5 font-semibold text-slate-900">{client.nom}</p>
          <p className="text-slate-600">{client.adresse}</p>
          <p className="text-slate-600">À l&apos;attention de {client.contact}</p>
        </div>
        <div className="text-sm sm:text-right">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Votre interlocuteur</p>
          <p className="mt-1.5 font-semibold text-slate-900">{commercial}</p>
          <p className="text-slate-600">{agence?.nom}</p>
        </div>
      </section>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b-2 border-slate-900 text-left text-[10px] uppercase tracking-[0.12em] text-slate-500">
              <th className="py-2 pr-3 font-semibold">Désignation</th>
              <th className="py-2 pr-3 text-right font-semibold">Qté</th>
              <th className="py-2 pr-3 text-right font-semibold">Prix unitaire HT</th>
              <th className="py-2 pr-3 text-right font-semibold">Remise</th>
              <th className="py-2 text-right font-semibold">Total HT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {lignes.map((l) => {
              const a = l.articleId ? data.articles.find((x) => x.id === l.articleId) : null;
              return (
                <tr key={l.id} className="align-top">
                  <td className="py-2.5 pr-3">
                    <span className="text-slate-900">{l.designation}</span>
                    {a && <span className="block font-mono text-[11px] text-slate-400">{a.ref}</span>}
                  </td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{nombre(l.quantite)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{nombre(l.prixUnitaire)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{l.remise ? taux(l.remise) : "—"}</td>
                  <td className="py-2.5 text-right tabular-nums text-slate-900">{nombre(totalLigne(l).ht)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="mt-6 flex flex-wrap items-start justify-between gap-6">
        <div className="max-w-sm text-xs text-slate-600">
          <p>
            <span className="font-semibold text-slate-800">Arrêté{type === "Facture" ? "e" : ""} {type === "Facture" ? "la présente facture" : "le présent devis"} à la somme de :</span>{" "}
            {majuscule(enLettres(t.ttc))} francs CFA toutes taxes comprises.
          </p>
          {notes && <p className="mt-3 whitespace-pre-line">{notes}</p>}
        </div>
        <dl className="w-full max-w-xs text-sm">
          {t.remise > 0 && (
            <>
              <div className="flex justify-between py-1 text-slate-600"><dt>Total brut HT</dt><dd className="tabular-nums">{nombre(t.brut)}</dd></div>
              <div className="flex justify-between py-1 text-slate-600"><dt>Remises</dt><dd className="tabular-nums">−{nombre(t.remise)}</dd></div>
            </>
          )}
          <div className="flex justify-between py-1 text-slate-600"><dt>Total HT</dt><dd className="tabular-nums">{nombre(t.ht)}</dd></div>
          <div className="flex justify-between py-1 text-slate-600"><dt>TVA {taux(tauxTva)}</dt><dd className="tabular-nums">{nombre(t.tva)}</dd></div>
          <div className="mt-1 flex items-baseline justify-between border-t-2 border-slate-900 pt-2">
            <dt className="font-semibold text-slate-900">Total TTC</dt>
            <dd className="font-display text-2xl font-semibold tabular-nums text-slate-900">{nombre(t.ttc)} <span className="text-sm font-sans font-medium">FCFA</span></dd>
          </div>
          {paye !== undefined && paye > 0 && (
            <>
              <div className="flex justify-between py-1 text-slate-600"><dt>Déjà réglé</dt><dd className="tabular-nums">−{nombre(paye)}</dd></div>
              <div className="flex justify-between py-1 font-semibold text-slate-900"><dt>Reste à payer</dt><dd className="tabular-nums">{nombre(reste!)} FCFA</dd></div>
            </>
          )}
        </dl>
      </section>

      {type === "Facture" && (
        <section className="mt-8 grid gap-4 rounded-xl border border-slate-200 p-4 text-xs text-slate-600 sm:grid-cols-3">
          <div>
            <p className="font-semibold text-slate-800">Virement bancaire</p>
            <p>{societe.banque}</p>
            <p className="font-mono">{societe.rib}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-800">Mobile Money et carte</p>
            <p>Paiement en ligne sécurisé :</p>
            <p className="font-mono text-brand-700">{lienPaiement ?? "—"}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-800">Conditions</p>
            <p>Paiement à 30 jours. Rappelez le numéro {numero} dans votre règlement.</p>
          </div>
        </section>
      )}

      <footer className="mt-8 border-t border-slate-200 pt-3 text-center text-[10px] text-slate-500">
        {societe.nom} · RCCM {societe.rccm} · {societe.idFiscalLibelle} {societe.idFiscal} · {societe.adresse} · {societe.telephone}
        <br />{societe.mentionTva}
      </footer>
    </article>
  );
}

/* ---------- Encaissement (côté agence) ---------- */

export const MOYENS: { id: MoyenPaiement; libelle: string; icone: typeof Banknote }[] = [
  { id: "Mobile Money", libelle: "Mobile Money", icone: Smartphone },
  { id: "Virement", libelle: "Virement", icone: Banknote },
  { id: "Carte", libelle: "Carte", icone: CreditCard },
  { id: "Espèces", libelle: "Espèces", icone: Banknote },
];

export function ModaleEncaissement({ facture, onFermer }: { facture: Facture | null; onFermer: () => void }) {
  return (
    <Modale titre="Enregistrer un paiement" ouverte={!!facture} onFermer={onFermer}>
      {facture && <FormEncaissement facture={facture} onFermer={onFermer} />}
    </Modale>
  );
}

function FormEncaissement({ facture, onFermer }: { facture: Facture; onFermer: () => void }) {
  const { maj, toast } = useApp();
  const reste = facture.montant - facture.paye;
  const [montant, setMontant] = useState(String(reste));
  const [moyen, setMoyen] = useState<MoyenPaiement>("Mobile Money");
  const [reference, setReference] = useState("");
  const [soumis, setSoumis] = useState(false);
  const valeur = Number(montant.replace(/\s/g, ""));
  const erreur = !(valeur > 0) ? "Saisissez un montant." : valeur > reste ? `Le reste dû est de ${nombre(reste)} FCFA.` : null;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setSoumis(true);
        if (erreur) return;
        maj((d) => encaisser(d, facture.id, valeur, moyen, reference.trim() || "—"));
        toast(valeur === reste ? `Facture ${facture.numero} soldée.` : `Paiement partiel de ${nombre(valeur)} FCFA enregistré.`);
        onFermer();
      }}
      className="space-y-4"
    >
      <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
        Facture <span className="font-mono font-semibold text-slate-900">{facture.numero}</span> · reste dû{" "}
        <strong className="text-slate-900">{nombre(reste)} FCFA</strong>
      </p>
      <fieldset>
        <legend className="text-sm font-medium text-slate-800">Moyen de paiement</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {MOYENS.map((m) => (
            <label key={m.id} className={cn("flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-500", moyen === m.id ? "border-brand-600 bg-brand-50 font-medium text-brand-800" : "border-slate-300")}>
              <input type="radio" name="moyen" className="sr-only" checked={moyen === m.id} onChange={() => setMoyen(m.id)} />
              <m.icone className="h-4 w-4" aria-hidden /> {m.libelle}
            </label>
          ))}
        </div>
      </fieldset>
      <ChampLibre libelle="Montant reçu (FCFA)" erreur={soumis ? erreur : null} aide="Un montant inférieur au reste dû enregistre un paiement partiel.">
        <input inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300 tabular-nums")} />
      </ChampLibre>
      <ChampLibre libelle="Référence de la transaction (facultatif)">
        <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Ex. MOMO-482913" className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onFermer}>Annuler</Bouton>
        <Bouton type="submit">Enregistrer le paiement</Bouton>
      </div>
    </form>
  );
}
