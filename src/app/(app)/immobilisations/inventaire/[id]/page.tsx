"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ScanLine } from "lucide-react";
import { date } from "@/lib/format";
import { pointerBien, scannerBien, terminerCampagne, traiterEcart } from "@/lib/compta/immobilisations";
import { Erreurs, TitreFinance, useFinance } from "@/components/finance";
import { Badge, Bouton, Carte, EtatVide, Retour } from "@/components/ui";

export default function CampagneInventaire() {
  const { id } = useParams<{ id: string }>();
  const f = useFinance();
  const { immo, par, droit, agir } = f;
  const [code, setCode] = useState("");
  const [erreurs, setErreurs] = useState<string[]>([]);
  const campagne = immo.campagnes.find((c) => c.id === id);
  if (!campagne) return <><Retour href="/immobilisations">Immobilisations</Retour><Carte><EtatVide titre="Campagne introuvable" /></Carte></>;
  const gerer = droit("immo.inventaire", "immo.gerer");

  const pointer = (bienId: string, etat: "Présent" | "Détérioré" | "Mal localisé" | "Absent") => {
    agir((d) => ({ d: pointerBien(d, campagne.id, bienId, etat, "", par), erreurs: [] }), "Résultat d'inventaire enregistré.");
  };

  return (
    <>
      <Retour href="/immobilisations">Immobilisations</Retour>
      <TitreFinance titre={campagne.nom} description={`${campagne.numero} · ${date(campagne.date)} · ${campagne.statut}`} />
      <Erreurs liste={erreurs} />
      {campagne.statut === "En cours" && gerer && (
        <div className="mb-6 flex flex-wrap gap-2">
          <label className="flex-1 sm:max-w-md"><span className="sr-only">Code du bien</span><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code ou numéro de série" className="h-11 w-full rounded-xl border border-slate-300 px-3.5" /></label>
          <Bouton icone={ScanLine} onClick={() => {
            if (!code.trim()) { setErreurs(["Saisissez un code de bien."]); return; }
            setErreurs(agir((d) => {
              const r = scannerBien(d, campagne.id, code, par);
              return { d: r.d };
            }, "Code inventorié."));
            setCode("");
          }}>Scanner</Bouton>
          <Bouton variante="secondaire" onClick={() => {
            if (!window.confirm("Clôturer cette campagne ? Les biens non contrôlés seront marqués absents.")) return;
            agir((d) => ({ d: terminerCampagne(d, campagne.id, par, par), erreurs: [] }), "Campagne terminée.");
          }}>Clôturer</Bouton>
        </div>
      )}
      <Carte className="overflow-hidden pb-2">
        {campagne.lignes.length === 0 ? <EtatVide titre="Aucune ligne" /> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm [&_td]:border-t [&_td]:px-6 [&_td]:py-3 [&_th]:px-6 [&_th]:py-3">
            <thead><tr className="text-xs uppercase text-slate-500"><th>Bien</th><th>État</th><th>Pointage</th><th className="text-right">Action</th></tr></thead>
            <tbody>{campagne.lignes.map((l) => {
              const b = immo.biens.find((x) => x.id === l.bienId);
              return <tr key={l.bienId}><td><span className="font-mono text-xs text-slate-500">{b?.numero}</span><span className="block font-medium">{b?.designation}</span></td><td><Badge ton={l.etat === "Présent" ? "vert" : l.etat === "À contrôler" ? "ambre" : "rouge"}>{l.etat}</Badge></td><td>{l.par ? `${l.par}${l.note ? ` · ${l.note}` : ""}` : "—"}</td><td className="text-right">{gerer && campagne.statut === "En cours" && <div className="flex justify-end gap-1"><Bouton taille="sm" variante="secondaire" onClick={() => pointer(l.bienId, "Présent")}>Présent</Bouton><Bouton taille="sm" variante="secondaire" onClick={() => pointer(l.bienId, "Détérioré")}>Détérioré</Bouton><Bouton taille="sm" variante="secondaire" onClick={() => pointer(l.bienId, "Mal localisé")}>Mal localisé</Bouton><Bouton taille="sm" variante="discret" onClick={() => pointer(l.bienId, "Absent")}>Absent</Bouton></div>}</td></tr>;
            })}</tbody>
          </table></div>
        )}
      </Carte>
      {campagne.lignes.some((l) => l.etat === "Absent" || l.etat === "Mal localisé" || l.etat === "Détérioré") && gerer && (
        <Carte className="mt-6 p-6">
          <h2 className="font-display text-lg font-semibold">Écarts à traiter</h2>
          <div className="mt-3 space-y-2">{campagne.lignes.filter((l) => l.etat !== "Présent" && l.etat !== "À contrôler").map((l) => <div key={l.bienId} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm"><span>{immo.biens.find((b) => b.id === l.bienId)?.designation} · {l.etat}</span>{l.traite ? <Badge ton="vert">{l.traite}</Badge> : <Bouton taille="sm" variante="secondaire" onClick={() => setErreurs(agir((d) => traiterEcart(d, campagne.id, l.bienId, par), "Écart transmis pour demande de mouvement."))}>Créer une demande</Bouton>}</div>)}</div>
        </Carte>
      )}
    </>
  );
}
