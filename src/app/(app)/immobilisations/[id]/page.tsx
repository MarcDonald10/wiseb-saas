"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Check, Printer } from "lucide-react";
import { TODAY, date, nombre } from "@/lib/format";
import { planAmortissement, valeursBien } from "@/lib/compta/amortissement";
import { mettreEnService, reviser, sortir, type SaisieSortie } from "@/lib/compta/immobilisations";
import { Erreurs, FormulaireAction, Mt, Registre, TitreFinance, useFinance } from "@/components/finance";
import { Badge, Bouton, Carte, EtatVide, Retour, TitreCarte } from "@/components/ui";

export default function FicheImmobilisation() {
  const { id } = useParams<{ id: string }>();
  const f = useFinance();
  const { c, immo, soc, par, droit, agir } = f;
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [service, setService] = useState(false);
  const [sortie, setSortie] = useState(false);
  const [revision, setRevision] = useState(false);
  const bien = immo.biens.find((b) => b.id === id);
  if (!bien || bien.societeId !== soc) return <><Retour href="/immobilisations">Immobilisations</Retour><Carte><EtatVide titre="Immobilisation introuvable" /></Carte></>;
  const famille = immo.familles.find((f) => f.id === bien.familleId)!;
  const valeurs = valeursBien(bien, immo.biens);
  const plan = planAmortissement(bien, f.exercices);
  const gerer = droit("immo.gerer", "compta.saisir", "compta.parametrer");

  return (
    <>
      <div className="print:hidden"><Retour href="/immobilisations">Immobilisations</Retour></div>
      <TitreFinance
        titre={bien.designation}
        description={`${bien.numero} · ${famille.nom} · ${bien.mode}`}
        action={
          <div className="flex gap-2 print:hidden">
            <Bouton variante="secondaire" icone={Printer} onClick={() => window.print()}>Imprimer</Bouton>
            {gerer && bien.statut === "En cours" && <Bouton icone={Check} onClick={() => setService(true)}>Mettre en service</Bouton>}
            {gerer && bien.statut === "En service" && <Bouton variante="secondaire" onClick={() => setRevision(true)}>Réviser</Bouton>}
            {gerer && (bien.statut === "En service" || bien.statut === "En cours") && <Bouton variante="danger" onClick={() => setSortie(true)}>Sortir</Bouton>}
          </div>
        }
      />
      <Erreurs liste={erreurs} />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Carte className="p-6">
          <h2 className="font-display text-lg font-semibold">Identification</h2>
          <dl className="mt-5 grid gap-5 text-sm sm:grid-cols-2">
            {[["Numéro", bien.numero], ["Famille", famille.nom], ["N° de série", bien.serie || "—"], ["Facture", bien.facture || "—"], ["Acquisition", date(bien.acquisition)], ["Mise en service", bien.service ? date(bien.service) : "En cours"], ["Statut", bien.statut], ["Site", f.agences.find((a) => a.id === bien.agenceId)?.ville ?? bien.agenceId]].map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="mt-1 font-medium text-slate-900">{v}</dd></div>)}
          </dl>
        </Carte>
        <Carte className="p-6">
          <h2 className="font-display text-lg font-semibold">Valeur comptable</h2>
          <dl className="mt-5 grid grid-cols-2 gap-5 text-sm"><div><dt className="text-slate-500">Valeur brute</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{nombre(valeurs.valeur)}</dd></div><div><dt className="text-slate-500">Amortissements</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{nombre(valeurs.amortissements)}</dd></div><div><dt className="text-slate-500">Dépréciations</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{nombre(valeurs.depreciation)}</dd></div><div><dt className="text-slate-500">VNC</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-brand-700">{nombre(valeurs.vnc)}</dd></div></dl>
        </Carte>
      </div>

      <Carte className="mt-6 overflow-hidden pb-2">
        <TitreCarte titre="Plan d'amortissement" />
        {plan.length === 0 ? <EtatVide titre="Aucun plan" texte="Le bien est en cours, non amortissable ou décomposé." /> : <div className="mt-2"><Registre entetes={["Exercice", "Base", { t: "Taux", d: true }, { t: "Dotation", d: true }, { t: "Cumul", d: true }, { t: "VNC", d: true }, "État"]}>
          {plan.map((x, i) => <tr key={i}><td>{x.libelle}</td><Mt v={x.base} /><td className="text-right tabular-nums">{x.taux ? `${(x.taux * 100).toFixed(2)} %` : "—"}</td><Mt v={x.dotation} /><Mt v={x.cumul} /><Mt v={x.vnc} /><td><Badge ton={x.comptabilise ? "vert" : "ambre"}>{x.comptabilise ? "Comptabilisé" : "Prévision"}</Badge></td></tr>)}
        </Registre></div>}
      </Carte>

      <Carte className="mt-6 overflow-hidden pb-2">
        <TitreCarte titre="Historique des mouvements" />
        {bien.mouvements.length === 0 ? <EtatVide titre="Aucun mouvement" /> : <div className="mt-2"><Registre entetes={["Date", "Type", "Montant", "Détail", "Utilisateur"]}>
          {bien.mouvements.slice().reverse().map((m) => <tr key={m.id}><td>{date(m.date)}</td><td><Badge>{m.type}</Badge></td><Mt v={m.montant} /><td>{m.detail}</td><td>{m.par}</td></tr>)}
        </Registre></div>}
      </Carte>

      <FormulaireAction titre="Mettre en service" ouverte={service} onFermer={() => setService(false)} libelleValider="Mettre en service" champs={[{ nom: "date", libelle: "Date", type: "date", defaut: TODAY }]} onValider={(v) => agir((d) => mettreEnService(d, bien.id, v.date, par), "Bien mis en service.")} />
      <FormulaireAction titre="Réviser les estimations" ouverte={revision} onFermer={() => setRevision(false)} libelleValider="Reviser" champs={[{ nom: "date", libelle: "Date", type: "date", defaut: TODAY }, { nom: "duree", libelle: "Durée restante (mois)", type: "nombre" }, { nom: "residuelle", libelle: "Valeur résiduelle", type: "nombre", zero: true }, { nom: "methode", libelle: "Méthode", type: "choix", options: ["Linéaire", "Dégressif", "Unités d'œuvre", "Non amortissable"].map((x) => ({ valeur: x, libelle: x })) }, { nom: "motif", libelle: "Motif", type: "zone" }]} onValider={(v) => agir((d) => reviser(d, bien.id, { date: v.date, duree: Number(v.duree), residuelle: Number(v.residuelle), methode: v.methode as typeof bien.segments[number]["methode"] }, v.motif, par), "Estimation révisée.")} />
      <FormulaireAction titre="Sortir l'immobilisation" ouverte={sortie} onFermer={() => setSortie(false)} libelleValider="Sortir" champs={[{ nom: "date", libelle: "Date", type: "date", defaut: TODAY }, { nom: "motif", libelle: "Motif", type: "choix", options: ["Cession", "Rebut", "Destruction", "Vol", "Perte"].map((x) => ({ valeur: x, libelle: x })) }, { nom: "prix", libelle: "Prix de cession", type: "nombre", zero: true, defaut: "0" }, { nom: "tiersId", libelle: "Acquéreur", type: "choix", requis: false, options: c.tiers.filter((t) => t.societeId === soc).map((t) => ({ valeur: t.id, libelle: t.nom })) }, { nom: "facture", libelle: "Référence", requis: false }, { nom: "constat", libelle: "Constat", type: "zone" }]} onValider={(v) => agir((d) => sortir(d, bien.id, { date: v.date, motif: v.motif as SaisieSortie["motif"], prix: Number(v.prix), tva: 0, tiersId: v.tiersId || undefined, facture: v.facture, quotite: 1, constat: v.constat }, par), "Immobilisation sortie.")} />
    </>
  );
}
