"use client";

import { useState } from "react";
import { Pencil, Plus, Save, X } from "lucide-react";
import { nombre } from "@/lib/format";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { ParametresProduction, Poste } from "@/lib/types";
import { Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, CLASSE_CHAMP, Carte, EnTete, FormulaireModale, Interrupteur, Onglets, Retour, TitreCarte, cn } from "@/components/ui";

type Onglet = "postes" | "parametres";

export default function PostesEtParametres() {
  const app = useApp();
  const { data, maj, toast } = app;
  const [onglet, setOnglet] = useState<Onglet>("postes");
  const [edition, setEdition] = useState<Poste | null>(null);
  const postes = data.postes.filter((p) => app.dansPerimetre(p.agenceId));
  const gerer = app.droit("production.lancer");

  const colonnes: Colonne<Poste>[] = [
    { id: "nom", titre: "Poste", valeur: (p) => p.nom, cellule: (p) => (<><span className="block font-medium text-slate-900">{p.nom}</span><span className="text-xs text-slate-500">{p.atelier}</span></>) },
    { id: "agence", titre: "Agence", cellule: (p) => app.nomAgence(p.agenceId), valeur: (p) => app.nomAgence(p.agenceId), secondaire: true },
    { id: "type", titre: "Type", cellule: (p) => <Badge ton={p.type === "Machine" ? "bleu" : "neutre"}>{p.type}</Badge>, valeur: (p) => p.type },
    { id: "capacite", titre: "Capacité", cellule: (p) => `${p.capacite} h/jour`, valeur: (p) => p.capacite, droite: true },
    { id: "cout", titre: "Coût horaire", cellule: (p) => app.argent(p.coutHoraire, p.agenceId), valeur: (p) => p.coutHoraire, droite: true },
    { id: "utilise", titre: "Utilisé par", cellule: (p) => `${data.fichesProduit.filter((f) => f.operations.some((o) => o.posteId === p.id)).length} produit(s)`, valeur: (p) => data.fichesProduit.filter((f) => f.operations.some((o) => o.posteId === p.id)).length, secondaire: true },
    {
      id: "actions", titre: "", droite: true,
      cellule: (p) => (
        <span className="flex items-center justify-end gap-2">
          <Interrupteur actif={p.actif} libelle={`Poste ${p.nom} actif`} disabled={!gerer} onChange={() => { maj((d) => ({ ...d, postes: d.postes.map((x) => (x.id === p.id ? { ...x, actif: !x.actif } : x)) })); toast(p.actif ? "Poste désactivé : il n'apparaît plus dans le planning." : "Poste réactivé."); }} />
          {gerer && <Bouton variante="discret" taille="sm" icone={Pencil} aria-label={`Modifier ${p.nom}`} onClick={() => setEdition(p)} />}
        </span>
      ),
    },
  ];

  return (
    <>
      <Retour href="/production">Production</Retour>
      <EnTete
        titre="Postes et paramètres"
        description="Les postes de travail de vos ateliers, et les règles de la production : motifs de rebut et d'arrêt, calcul du coût de revient."
        action={onglet === "postes" && gerer ? <Bouton icone={Plus} onClick={() => setEdition({ id: "", nom: "", agenceId: app.agenceParDefaut, atelier: data.postes.find((p) => p.agenceId === app.agenceParDefaut)?.atelier ?? "", type: "Manuel", capacite: 8, coutHoraire: 3500, actif: true })}>Nouveau poste</Bouton> : undefined}
      />
      <Onglets valeur={onglet} onChange={setOnglet} onglets={[{ id: "postes", libelle: "Postes de travail", compte: postes.length }, { id: "parametres", libelle: "Paramètres de production" }]} />

      {onglet === "postes" && (
        <Tableau lignes={postes} colonnes={colonnes} cle={(p) => p.id} texte={(p) => `${p.nom} ${p.atelier}`} rechercher="Rechercher un poste…" exportNom="postes"
          vide={{ titre: "Aucun poste dans ce périmètre", texte: "Ajoutez les postes et machines de vos ateliers." }} />
      )}
      {onglet === "parametres" && <Parametres modifiable={gerer} />}

      <FormulaireModale
        titre={edition?.id ? `Modifier ${edition.nom}` : "Nouveau poste"} ouverte={!!edition} onFermer={() => setEdition(null)} libelleValider="Enregistrer"
        champs={edition ? [
          { nom: "nom", libelle: "Nom du poste ou de la machine", defaut: edition.nom, placeholder: "Ex. Presse plieuse" },
          { nom: "atelier", libelle: "Atelier", defaut: edition.atelier, placeholder: "Ex. Atelier d'assemblage" },
          { nom: "agenceId", libelle: "Agence", type: "choix", defaut: edition.agenceId, options: app.agencesVisibles.map((a) => ({ valeur: a.id, libelle: a.nom })) },
          { nom: "type", libelle: "Type", type: "choix", defaut: edition.type, options: [{ valeur: "Manuel", libelle: "Manuel (main-d'œuvre)" }, { valeur: "Machine", libelle: "Machine" }] },
          { nom: "capacite", libelle: "Capacité (heures par jour)", type: "nombre", defaut: String(edition.capacite), aide: "Pour deux équipes de 8 h, indiquez 16." },
          { nom: "coutHoraire", libelle: "Coût horaire (devise du pays)", type: "nombre", defaut: String(edition.coutHoraire) },
        ] : []}
        onValider={(v) => {
          const poste: Poste = { id: edition!.id || nouvelId("p"), nom: v.nom, atelier: v.atelier, agenceId: v.agenceId, type: v.type as Poste["type"], capacite: Number(v.capacite), coutHoraire: Number(v.coutHoraire), actif: edition!.actif };
          maj((d) => ({ ...d, postes: edition!.id ? d.postes.map((p) => (p.id === poste.id ? poste : p)) : [...d.postes, poste] }));
          toast(edition!.id ? "Poste mis à jour. Les coûts standard sont recalculés." : `Poste « ${poste.nom} » ajouté.`);
          setEdition(null);
        }}
      />
    </>
  );
}

function ListeEditable({ titre, aide, valeurs, onChange, modifiable }: { titre: string; aide: string; valeurs: string[]; onChange: (v: string[]) => void; modifiable: boolean }) {
  const [saisie, setSaisie] = useState("");
  const ajouter = () => {
    const v = saisie.trim();
    if (!v || valeurs.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    onChange([...valeurs, v]);
    setSaisie("");
  };
  return (
    <Carte className="p-6">
      <h2 className="font-display text-lg font-semibold text-slate-900">{titre}</h2>
      <p className="mt-0.5 text-sm text-slate-500">{aide}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {valeurs.map((v) => (
          <li key={v} className="flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-sm text-slate-800">
            {v}
            {modifiable && <button type="button" aria-label={`Retirer ${v}`} onClick={() => onChange(valeurs.filter((x) => x !== v))} className="rounded-full p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"><X className="h-3.5 w-3.5" aria-hidden /></button>}
          </li>
        ))}
      </ul>
      {modifiable && (
        <form onSubmit={(e) => { e.preventDefault(); ajouter(); }} className="mt-4 flex gap-2">
          <label className="flex-1"><span className="sr-only">Nouveau motif</span>
            <input value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder="Ajouter un motif" className={cn(CLASSE_CHAMP, "border-slate-300")} />
          </label>
          <Bouton type="submit" variante="secondaire" icone={Plus} className="h-11">Ajouter</Bouton>
        </form>
      )}
    </Carte>
  );
}

function Parametres({ modifiable }: { modifiable: boolean }) {
  const { data, maj, toast } = useApp();
  const [p, setP] = useState<ParametresProduction>(data.parametresProduction);
  const modifie = JSON.stringify(p) !== JSON.stringify(data.parametresProduction);
  return (
    <div className="space-y-6">
      {modifiable && (
        <div className="flex items-center justify-end gap-3">
          {modifie && <span className="text-sm text-accent-700">Modifications non enregistrées</span>}
          <Bouton icone={Save} disabled={!modifie} onClick={() => { maj((d) => ({ ...d, parametresProduction: p })); toast("Paramètres enregistrés. Les coûts standard et l'écran atelier en tiennent compte."); }}>Enregistrer</Bouton>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <ListeEditable titre="Motifs de rebut" aide="Proposés à l'opérateur quand il déclare une pièce ratée." valeurs={p.motifsRebut} onChange={(v) => setP({ ...p, motifsRebut: v })} modifiable={modifiable} />
        <ListeEditable titre="Motifs d'arrêt" aide="Proposés quand un poste s'arrête : panne, manque de matière…" valeurs={p.motifsArret} onChange={(v) => setP({ ...p, motifsArret: v })} modifiable={modifiable} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Carte>
          <TitreCarte titre="Calcul du coût de revient" aide="Appliqué au coût standard des fiches produits et au coût réel des ordres" />
          <div className="space-y-4 p-6">
            {([["mainOeuvre", "Inclure la main-d'œuvre", "Temps des postes manuels × leur coût horaire"], ["machine", "Inclure le coût des machines", "Temps des postes machines × leur coût horaire"]] as const).map(([cle, l, a]) => (
              <div key={cle} className="flex items-start justify-between gap-4">
                <div><p className="text-sm font-medium text-slate-900">{l}</p><p className="text-xs text-slate-500">{a}</p></div>
                <Interrupteur actif={p.cout[cle]} libelle={l} disabled={!modifiable} onChange={() => setP({ ...p, cout: { ...p.cout, [cle]: !p.cout[cle] } })} />
              </div>
            ))}
            <label className="flex items-center justify-between gap-4 text-sm">
              <span><span className="block font-medium text-slate-900">Frais généraux</span><span className="text-xs text-slate-500">En % des coûts directs (énergie, loyer de l&apos;atelier, encadrement)</span></span>
              <span className="flex items-center gap-2">
                <input inputMode="decimal" disabled={!modifiable} value={String(p.cout.fraisGeneraux).replace(".", ",")} onChange={(e) => setP({ ...p, cout: { ...p.cout, fraisGeneraux: Math.min(100, Number(e.target.value.replace(",", ".")) || 0) } })}
                  className="h-10 w-20 rounded-lg border border-slate-300 bg-paper px-2.5 text-right tabular-nums focus:border-brand-500 focus:outline-none" />
                <span className="text-slate-500">%</span>
              </span>
            </label>
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Coût = matière (composants × (1 + perte)){p.cout.mainOeuvre ? " + main-d'œuvre" : ""}{p.cout.machine ? " + machine" : ""} + {nombre(p.cout.fraisGeneraux)} % de frais généraux.
            </p>
          </div>
        </Carte>
        <Carte>
          <TitreCarte titre="Sortie des composants" aide="À quel moment les composants quittent le stock" />
          <div role="radiogroup" className="space-y-2 p-6">
            {([["Au démarrage", "Au démarrage de la première opération", "Le stock reflète immédiatement ce qui est sur les établis."], ["À la fin", "À la fin de la fabrication", "Les composants restent réservés jusqu'à la fin, puis sortent en une fois."]] as const).map(([v, l, a]) => (
              <button key={v} type="button" role="radio" aria-checked={p.consommation === v} disabled={!modifiable} onClick={() => setP({ ...p, consommation: v })}
                className={cn("flex w-full items-start gap-3 rounded-2xl border p-4 text-left", p.consommation === v ? "border-brand-600 bg-brand-50 ring-2 ring-brand-100" : "border-slate-200")}>
                <span className={cn("mt-0.5 h-4 w-4 shrink-0 rounded-full border-2", p.consommation === v ? "border-brand-700 bg-brand-700 ring-2 ring-inset ring-white" : "border-slate-300")} />
                <span><span className="block text-sm font-medium text-slate-900">{l}</span><span className="text-xs text-slate-500">{a}</span></span>
              </button>
            ))}
            <p className="pt-2 text-xs text-slate-500">Qui peut lancer un ordre de fabrication se règle dans Utilisateurs et rôles (droit « Lancer les ordres de fabrication »).</p>
          </div>
        </Carte>
      </div>
    </div>
  );
}
