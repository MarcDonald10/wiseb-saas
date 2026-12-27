"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, Copy, FileText, Pencil, Printer, Undo2 } from "lucide-react";
import { TODAY, date, nombre } from "@/lib/format";
import { contrePasser, delettrer, somme, statutPeriode, tiersDe, validerPiece } from "@/lib/compta/moteur";
import type { Donnees } from "@/lib/mock";
import type { Piece } from "@/lib/compta/types";
import { Compte, Erreurs, LienPiece, Mt, Registre, useFinance } from "@/components/finance";
import { SaisiePiece, enDepart, type Depart } from "@/components/saisie-piece";
import { Badge, Bouton, Carte, Definition, EtatVide, FormulaireModale, Retour } from "@/components/ui";

/** Document métier à l'origine d'une écriture automatique. */
function documentOrigine(d: Donnees, p: Piece): { libelle: string; href: string } | null {
  const [type, ...reste] = (p.origine ?? "").split(":");
  const id = reste.join(":");
  if (p.doc && d.factures.some((f) => f.id === p.doc)) return { libelle: `Facture ${d.factures.find((f) => f.id === p.doc)!.numero}`, href: `/ventes/factures/${p.doc}` };
  if (type === "sortie") { const f = d.factures.find((x) => x.id === id); return f ? { libelle: `Facture ${f.numero}`, href: `/ventes/factures/${id}` } : null; }
  if (type === "livraison") return { libelle: `Bon de livraison ${p.reference}`, href: `/ventes/livraisons/${id}` };
  if (type === "reception") { const r = d.receptions.find((x) => x.id === id); return r ? { libelle: `Réception ${r.numero}`, href: `/achats/commandes/${r.commandeId}` } : null; }
  if (type === "achat") { const f = d.facturesFournisseurs.find((x) => x.id === id); return f ? { libelle: `Facture fournisseur ${f.numero}`, href: `/achats/commandes/${f.commandeId}` } : null; }
  if (type === "ofc" || type === "off") return { libelle: `Ordre de fabrication ${p.reference}`, href: `/production/ordres/${id}` };
  const bien = d.immo.biens.find((b) => b.mouvements.some((m) => m.pieceId === p.id));
  if (bien) return { libelle: `Immobilisation ${bien.numero}`, href: `/immobilisations/${bien.id}` };
  return null;
}

export default function DetailEcriture() {
  const { id } = useParams<{ id: string }>();
  const f = useFinance();
  const { c, data, par, droit, agir, societes } = f;
  const [saisie, setSaisie] = useState<Depart | null>(null);
  const [cp, setCp] = useState(false);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const p = c.pieces.find((x) => x.id === id);
  if (!p || !societes.some((s) => s.id === p.societeId) || p.lignes.some((l) => f.masque(l.compte))) return <><Retour href="/comptabilite/ecritures">Écritures</Retour><Carte><EtatVide titre="Écriture introuvable" texte="Elle n'existe pas ou n'appartient pas à vos sociétés." /></Carte></>;
  const total = somme(p.lignes, (l) => l.debit);
  const origine = documentOrigine(data, p);
  const inverse = c.pieces.find((x) => x.id === (p.contrePasseePar ?? p.contrePasse));
  const sections = (an?: Record<string, string>) => Object.entries(an ?? {}).map(([a, s]) => c.axes.find((x) => x.id === a)?.sections.find((x) => x.id === s)?.nom).filter(Boolean).join(", ");
  const brouillard = p.etat === "Brouillard";
  return (
    <>
      <div className="print:hidden"><Retour href="/comptabilite/ecritures">Écritures</Retour></div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-slate-500"><span className="font-mono">{p.numero}</span><Badge ton={p.contrePasseePar ? "neutre" : brouillard ? "ambre" : "vert"}>{p.contrePasseePar ? "Contre-passée" : p.etat}</Badge></p>
          <h1 className="mt-1.5 max-w-3xl font-display text-3xl font-semibold text-slate-900">{p.libelle}</h1>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Bouton variante="secondaire" icone={Printer} onClick={() => window.print()}>Imprimer</Bouton>
          {droit("compta.saisir") && <Bouton variante="secondaire" icone={Copy} onClick={() => setSaisie(enDepart(p, true))}>Dupliquer</Bouton>}
          {brouillard && droit("compta.saisir") && <Bouton variante="secondaire" icone={Pencil} onClick={() => setSaisie(enDepart(p, false))}>Modifier</Bouton>}
          {brouillard && droit("compta.valider") && <Bouton icone={Check} onClick={() => setErreurs(agir((d) => validerPiece(d.compta, p.id, par), "Écriture validée."))}>Valider</Bouton>}
          {!brouillard && !p.contrePasseePar && !p.contrePasse && droit("compta.saisir") && <Bouton variante="danger" icone={Undo2} onClick={() => setCp(true)}>Contre-passer</Bouton>}
        </div>
      </div>
      <div className="space-y-6">
        <Erreurs liste={erreurs} />
        <Carte className="overflow-hidden">
          <dl className="grid gap-5 border-b border-slate-200 p-6 sm:grid-cols-3 lg:grid-cols-5">
            <Definition libelle="Journal">{p.journal} · {c.journaux.find((j) => j.code === p.journal)?.nom}</Definition>
            <Definition libelle="Date comptable">{date(p.date)}{p.dateValeur && <span className="block text-xs text-slate-500">valeur {date(p.dateValeur)}</span>}</Definition>
            <Definition libelle="Référence">{p.reference || "Aucune"}</Definition>
            <Definition libelle="Période">{statutPeriode(c, p.societeId, p.date)}</Definition>
            <Definition libelle="Document d'origine">{origine ? <Link href={origine.href} className="text-brand-700 underline-offset-2 hover:underline">{origine.libelle}</Link> : "Saisie comptable"}</Definition>
          </dl>
          <Registre legende="Lignes de l'écriture" entetes={["Compte", "Libellé", "Tiers", "Section", "Lettrage", { t: "Débit", d: true }, { t: "Crédit", d: true }]}
            pied={<tr><td colSpan={5}>Total</td><Mt v={total} zero /><Mt v={somme(p.lignes, (l) => l.credit)} zero /></tr>}>
            {p.lignes.map((l) => {
              const t = tiersDe(c, l.tiersId);
              return (
                <tr key={l.id}>
                  <td><Compte n={l.compte} /></td>
                  <td>{l.libelle}{l.devise && <span className="block text-xs text-slate-500">{nombre(l.montantDevise ?? 0)} {l.devise}</span>}</td>
                  <td>{t ? <Link href={`/comptabilite/tiers/${t.id}`} className="hover:underline">{t.nom}</Link> : null}{l.echeance && <span className="block text-xs text-slate-500">échéance {date(l.echeance)}</span>}</td>
                  <td className="text-slate-500">{sections(l.an)}</td>
                  <td>{l.lettre && (droit("compta.saisir", "compta.tiers") ? <button type="button" title="Délettrer" onClick={() => setErreurs(agir((d) => delettrer(d.compta, l.lettre!, par), "Lettrage retiré."))} className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs hover:bg-rose-50 hover:text-rose-700">{l.lettre}</button> : <span className="font-mono text-xs">{l.lettre}</span>)}{l.pointe && <span className="ml-1 text-xs text-brand-700">pointée</span>}</td>
                  <Mt v={l.debit} /><Mt v={l.credit} />
                </tr>
              );
            })}
          </Registre>
          <div className="flex flex-wrap gap-x-8 gap-y-2 p-6 text-sm text-slate-500">
            <span>Saisie par {p.creePar} le {date(p.creeLe)}</span>
            {p.valideePar && <span>Validée par {p.valideePar}</span>}
            {inverse && <span>{p.contrePasseePar ? "Annulée par" : "Annule"} <LienPiece id={inverse.id}>{inverse.numero}</LienPiece></span>}
            {p.jointes?.map((j) => <span key={j.nom} className="inline-flex items-center gap-1.5 text-slate-700"><FileText className="h-4 w-4" aria-hidden />{j.nom} ({Math.max(1, Math.round(j.taille / 1024))} Ko)</span>)}
          </div>
        </Carte>
      </div>
      <SaisiePiece depart={saisie} onFermer={() => setSaisie(null)} />
      <FormulaireModale titre={`Contre-passer ${p.numero}`} ouverte={cp} onFermer={() => setCp(false)} libelleValider="Contre-passer" introduction="L'écriture d'origine reste intacte. Une écriture inverse l'annule, et les deux restent liées."
        champs={[{ nom: "date", libelle: "Date de la contre-passation", type: "date", defaut: statutPeriode(c, p.societeId, p.date) === "Ouvert" ? p.date : TODAY }, { nom: "motif", libelle: "Motif", type: "zone" }]}
        verifier={(v) => agir((d) => contrePasser(d.compta, p.id, v.date, v.motif, par), "Écriture contre-passée.").join(" ") || null} onValider={() => setCp(false)} />
    </>
  );
}
