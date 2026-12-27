"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Paperclip, Pencil, Plus, Repeat } from "lucide-react";
import { TODAY, date, nombre } from "@/lib/format";
import { auditer, idc, intitule, piecesDe, premiereDateOuverte, somme, tiersDe, validerPiece } from "@/lib/compta/moteur";
import { genererRecurrentes, traiterAnomalie } from "@/lib/compta/operations";
import type { Anomalie, Modele, Piece } from "@/lib/compta/types";
import { Erreurs, TitreFinance, parametre, useFinance } from "@/components/finance";
import { ImportComptable } from "@/components/import-comptable";
import { SaisiePiece, enDepart, type Depart } from "@/components/saisie-piece";
import { Filtre, Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, Carte, EtatVide, FormulaireModale, Onglets } from "@/components/ui";

type Onglet = "journal" | "brouillards" | "anomalies" | "modeles" | "import";
const total = (p: { lignes: { debit: number }[] }) => somme(p.lignes, (l) => l.debit);

export default function Ecritures() {
  const f = useFinance();
  const { c, soc, siege, exo, par, droit, agir } = f;
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>(() => (parametre("onglet") as Onglet) || "journal");
  const [saisie, setSaisie] = useState<Depart | null>(() => (parametre("saisie") ? {} : null));
  const [journal, setJournal] = useState("");
  const [mois, setMois] = useState("");
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [anomalie, setAnomalie] = useState<Anomalie | null>(null);
  const [modele, setModele] = useState(false);
  const peutSaisir = droit("compta.saisir"), peutValider = droit("compta.valider");

  const pieces = piecesDe(c, soc).filter((p) => p.exerciceId === exo.id && !p.lignes.some((l) => f.masque(l.compte)));
  const validees = pieces.filter((p) => p.etat === "Validée" && (!journal || p.journal === journal) && (!mois || p.date.startsWith(mois))).sort((a, b) => b.date.localeCompare(a.date) || b.numero.localeCompare(a.numero));
  const brouillards = pieces.filter((p) => p.etat === "Brouillard");
  const anomalies = c.anomalies.filter((a) => a.piece.societeId === soc);
  const modeles = c.modeles.filter((m) => m.societeId === soc);

  const colonnes: Colonne<Piece>[] = [
    { id: "numero", titre: "Écriture", valeur: (p) => p.numero, cellule: (p) => <span><span className="block whitespace-nowrap font-mono text-[13px] font-medium text-slate-900">{p.numero}</span><span className="text-xs text-slate-500">{date(p.date)}</span></span> },
    { id: "libelle", titre: "Libellé", valeur: (p) => p.libelle, cellule: (p) => <span className="flex items-center gap-2">{p.jointes && <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Pièce jointe" />}<span className="line-clamp-2">{p.libelle}</span></span> },
    { id: "reference", titre: "Référence", valeur: (p) => p.reference, cellule: (p) => <span className="font-mono text-[13px]">{p.reference}</span> },
    { id: "comptes", titre: "Comptes", secondaire: true, valeur: (p) => p.lignes.map((l) => l.compte).join(" "), cellule: (p) => <span className="font-mono text-xs text-slate-500">{[...new Set(p.lignes.map((l) => l.compte))].slice(0, 4).join(" · ")}</span> },
    { id: "montant", titre: "Montant", droite: true, valeur: total, cellule: (p) => <span className="font-medium text-slate-900">{nombre(total(p))}</span> },
    { id: "etat", titre: "État", valeur: (p) => (p.contrePasseePar ? "Contre-passée" : p.origine ? "Automatique" : "Saisie"), cellule: (p) => <Badge ton={p.contrePasseePar ? "neutre" : p.etat === "Brouillard" ? "ambre" : "vert"}>{p.contrePasseePar ? "Contre-passée" : p.etat}</Badge> },
  ];
  const valider = (ids: string[]) => setErreurs(agir((d) => {
    let x = d.compta;
    for (const id of ids) { const r = validerPiece(x, id, par); if (r.erreurs.length) return { erreurs: r.erreurs.map((e) => `${d.compta.pieces.find((p) => p.id === id)!.reference} : ${e}`) }; x = r.c; }
    return { c: x };
  }, ids.length > 1 ? `${ids.length} écritures validées.` : "Écriture validée."));

  return (
    <>
      <TitreFinance titre="Écritures" description="Une écriture validée est numérotée et ne se modifie plus : elle se contre-passe."
        action={peutSaisir && <Bouton icone={Plus} onClick={() => setSaisie({})}>Nouvelle écriture</Bouton>} />
      <Onglets<Onglet> valeur={onglet} onChange={(o) => { setOnglet(o); setErreurs([]); }} onglets={[
        { id: "journal", libelle: "Validées" }, { id: "brouillards", libelle: "Brouillards", compte: brouillards.length }, { id: "anomalies", libelle: "Anomalies", compte: anomalies.length },
        { id: "modeles", libelle: "Modèles et récurrentes" }, ...(peutSaisir ? [{ id: "import" as const, libelle: "Import" }] : []),
      ]} />
      <div className="space-y-4">
        <Erreurs liste={erreurs} />
        {onglet === "journal" && (
          <Tableau lignes={validees} colonnes={colonnes} cle={(p) => p.id} parPage={15} exportNom={`ecritures-${soc}-${exo.id}`} onLigne={(p) => router.push(`/comptabilite/ecritures/${p.id}`)}
            texte={(p) => `${p.numero} ${p.reference} ${p.libelle} ${total(p)} ${p.lignes.map((l) => `${l.compte} ${l.libelle}`).join(" ")}`} rechercher="Numéro, libellé, compte, montant"
            vide={{ titre: "Aucune écriture", texte: exo.soldes ? "Cet exercice vient de l'ancien logiciel : seule sa balance a été reprise." : "Aucune écriture ne correspond à ces filtres." }}
            filtres={<><Filtre libelle="Journal" valeur={journal} onChange={setJournal} options={c.journaux.map((j) => j.code)} /><Filtre libelle="Mois" valeur={mois} onChange={setMois} options={exo.periodes.map((p) => p.mois)} /></>} />
        )}
        {onglet === "brouillards" && (
          <Tableau lignes={brouillards} cle={(p) => p.id} colonnes={[...colonnes, { id: "actions", titre: "Actions", droite: true, cellule: (p: Piece) => (
            <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
              {peutSaisir && <Bouton variante="discret" taille="sm" icone={Pencil} aria-label={`Modifier ${p.reference}`} onClick={() => setSaisie(enDepart(p, false))} />}
              {peutValider && <Bouton variante="secondaire" taille="sm" icone={Check} onClick={() => valider([p.id])}>Valider</Bouton>}
            </span>) }]}
            filtres={peutValider && brouillards.length > 1 ? <Bouton taille="sm" onClick={() => valider(brouillards.filter((p) => p.journal !== "AN").map((p) => p.id))}>Tout valider</Bouton> : undefined}
            vide={{ titre: "Aucun brouillard", texte: "Les écritures en cours de préparation apparaissent ici." }} />
        )}
        {onglet === "anomalies" && (
          <Tableau lignes={anomalies} cle={(a) => a.id} vide={{ titre: "Aucune anomalie", texte: "Toutes les écritures automatiques ont été acceptées." }} colonnes={[
            { id: "ref", titre: "Document", cellule: (a) => <span><span className="block font-mono text-[13px] font-medium text-slate-900">{a.piece.reference}</span><span className="text-xs text-slate-500">{a.piece.libelle}, {date(a.piece.date)}</span></span> },
            { id: "motif", titre: "Motif du rejet", cellule: (a) => <span className="text-rose-700">{a.motifs.join(" ")}</span> },
            { id: "montant", titre: "Montant", droite: true, cellule: (a) => nombre(total(a.piece)) },
            { id: "actions", titre: "Actions", droite: true, cellule: (a) => peutSaisir && <Bouton variante="secondaire" taille="sm" onClick={() => setAnomalie(a)}>Traiter</Bouton> },
          ]} />
        )}
        {onglet === "modeles" && (
          <>
            {peutSaisir && <div className="flex flex-wrap gap-2">
              <Bouton variante="secondaire" icone={Plus} onClick={() => setModele(true)}>Nouveau modèle</Bouton>
              <Bouton variante="secondaire" icone={Repeat} onClick={() => setErreurs(agir((d) => { const r = genererRecurrentes(d.compta, soc, siege, TODAY.slice(0, 7), par); return { c: r.c, erreurs: r.nombre || r.erreurs.length ? r.erreurs : ["Les écritures récurrentes du mois sont déjà générées."] }; }, "Écritures récurrentes créées en brouillard."))}>Générer les récurrentes du mois</Bouton>
            </div>}
            {modeles.length === 0 ? <Carte><EtatVide titre="Aucun modèle" texte="Enregistrez les écritures que vous répétez souvent." /></Carte> : (
              <ul className="grid gap-4 md:grid-cols-2">
                {modeles.map((m: Modele) => (
                  <li key={m.id}><Carte className="h-full p-5">
                    <div className="flex items-start justify-between gap-3"><div><h2 className="font-display text-lg font-semibold text-slate-900">{m.nom}</h2><p className="text-sm text-slate-500">{m.recurrence === "Mensuelle" ? `Chaque mois${m.dernier ? `, dernier mois généré : ${m.dernier.split("-").reverse().join("/")}` : ""}` : "À la demande"} · journal {m.journal}</p></div>
                      {peutSaisir && <Bouton variante="secondaire" taille="sm" onClick={() => setSaisie({ piece: { journal: m.journal, libelle: m.libelle, lignes: m.lignes } })}>Utiliser</Bouton>}</div>
                    <ul className="mt-4 space-y-1.5 text-sm">{m.lignes.map((l, i) => <li key={i} className="flex justify-between gap-3"><span className={l.credit ? "pl-6 text-slate-600" : "text-slate-900"}><span className="font-mono text-xs">{l.compte}</span> {intitule(c, l.compte)}</span><span className="tabular-nums">{nombre(l.debit || l.credit)}</span></li>)}</ul>
                  </Carte></li>
                ))}
              </ul>
            )}
          </>
        )}
        {onglet === "import" && <ImportComptable types={["Écritures"]} />}
      </div>
      <SaisiePiece depart={saisie} onFermer={() => setSaisie(null)} />
      <FormulaireModale titre="Traiter l'anomalie" ouverte={!!anomalie} onFermer={() => setAnomalie(null)} libelleValider="Comptabiliser"
        introduction={anomalie && <p>{anomalie.piece.libelle} ({nombre(total(anomalie.piece))}{tiersDe(c, anomalie.piece.lignes.find((l) => l.tiersId)?.tiersId) ? `, ${tiersDe(c, anomalie.piece.lignes.find((l) => l.tiersId)!.tiersId)!.nom}` : ""}). Corrigez la cause du rejet ou passez l&apos;écriture sur une période ouverte.</p>}
        champs={[{ nom: "date", libelle: "Date comptable", type: "date", defaut: anomalie ? (premiereDateOuverte(c, soc, anomalie.piece.date) ?? TODAY) : TODAY }]}
        verifier={(v) => agir((d) => traiterAnomalie(d.compta, anomalie!.id, v.date, par), "Écriture comptabilisée, anomalie levée.").join(" ") || null}
        onValider={() => setAnomalie(null)} />
      <FormulaireModale titre="Nouveau modèle" ouverte={modele} onFermer={() => setModele(false)} libelleValider="Créer le modèle" introduction="Le modèle reprend les lignes d'une écriture existante."
        champs={[{ nom: "nom", libelle: "Nom du modèle" }, { nom: "piece", libelle: "Écriture de départ", type: "choix", options: [...brouillards, ...validees.filter((p) => !p.origine)].slice(0, 60).map((p) => ({ valeur: p.id, libelle: `${p.numero} · ${p.libelle}` })) }, { nom: "recurrence", libelle: "Fréquence", type: "choix", options: [{ valeur: "Aucune", libelle: "À la demande" }, { valeur: "Mensuelle", libelle: "Chaque mois" }] }]}
        onValider={(v) => {
          const p = c.pieces.find((x) => x.id === v.piece)!;
          agir((d) => ({ c: auditer({ ...d.compta, modeles: [...d.compta.modeles, { id: idc("mo"), nom: v.nom, societeId: soc, journal: p.journal, libelle: p.libelle, recurrence: v.recurrence as Modele["recurrence"], lignes: p.lignes.map((l) => ({ compte: l.compte, libelle: l.libelle, debit: l.debit, credit: l.credit, tiersId: l.tiersId, an: l.an })) }] }, par, "Modèle créé", v.nom) }), "Modèle enregistré.");
          setModele(false);
        }} />
    </>
  );
}
