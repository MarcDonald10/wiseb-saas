"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, ScanLine, Calculator } from "lucide-react";
import { TODAY, nombre } from "@/lib/format";
import { valeursBien } from "@/lib/compta/amortissement";
import { comptabiliserDotations, controleRegistre, creerBiens, creerCampagne, deciderDemande, enregistrerEnCharge, indicateursImmo, simulerDotations, variations as variationsImmobilisations, sortiesExercice, type SaisieBien } from "@/lib/compta/immobilisations";
import type { Bien, ModeAcquisition } from "@/lib/compta/types";
import { Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, Carte, EtatVide, Onglets, TitreCarte } from "@/components/ui";
import { CHAMP_COMPACT, Erreurs, FormulaireAction, Mt, Registre, TitreFinance, useFinance } from "@/components/finance";

type Onglet = "registre" | "dotations" | "inventaire" | "demandes" | "annexes";

export default function ImmobilisationsPage() {
  const f = useFinance();
  const { c, immo, data, soc, exo, par, droit, agir } = f;
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>("registre");
  const [statut, setStatut] = useState("");
  const [famille, setFamille] = useState("");
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [creer, setCreer] = useState(false);
  const [campagne, setCampagne] = useState(false);
  const [moisDotations, setMoisDotations] = useState(TODAY.slice(0, 7));

  const gerer = droit("immo.gerer", "compta.saisir", "compta.parametrer");
  const valider = droit("immo.valider", "compta.cloturer");
  const biens = immo.biens.filter((b) => b.societeId === soc && !b.parentId);
  const visibles = biens.filter((b) => (!statut || b.statut === statut) && (!famille || b.familleId === famille));
  const indicateurs = indicateursImmo(immo, soc, exo);
  const controle = controleRegistre(data, soc, exo.id);
  const ecarts = controle.filter((x) => x.ecart);
  const dotations = simulerDotations(immo, { societeId: soc, jusqua: moisDotations });
  const totalDotations = dotations.reduce((t, x) => t + x.total, 0);
  const campagnes = immo.campagnes.filter((x) => x.societeId === soc);
  const demandes = immo.demandes.filter((d) => biens.some((b) => b.id === d.bienId));
  const variations = useMemo(() => variationsImmo(), [immo, soc, exo.id]);
  const sorties = sortiesExercice(immo, soc, exo);

  function variationsImmo() {
    return variationsImmobilisations(immo, soc, exo);
  }

  const colonnes: Colonne<Bien>[] = [
    { id: "numero", titre: "Immobilisation", valeur: (b) => b.numero, cellule: (b) => <span><span className="block font-mono text-xs font-medium text-slate-900">{b.numero}</span><span className="font-medium">{b.designation}</span></span> },
    { id: "famille", titre: "Famille", valeur: (b) => immo.familles.find((f) => f.id === b.familleId)?.nom ?? "", cellule: (b) => immo.familles.find((f) => f.id === b.familleId)?.nom },
    { id: "valeur", titre: "Valeur brute", droite: true, valeur: (b) => valeursBien(b, immo.biens).valeur, cellule: (b) => nombre(valeursBien(b, immo.biens).valeur) },
    { id: "vnc", titre: "VNC", droite: true, valeur: (b) => valeursBien(b, immo.biens).vnc, cellule: (b) => nombre(valeursBien(b, immo.biens).vnc) },
    { id: "statut", titre: "Statut", valeur: (b) => b.statut, cellule: (b) => <Badge ton={b.statut === "En service" ? "vert" : b.statut === "En cours" ? "ambre" : b.statut === "Sorti" ? "neutre" : "rouge"}>{b.statut}</Badge> },
  ];

  return (
    <>
      <TitreFinance
        titre="Immobilisations"
        description="Registre, amortissements, sorties, inventaire physique et rapprochement comptable."
        action={gerer && <Bouton icone={Plus} onClick={() => setCreer(true)}>Nouvelle immobilisation</Bouton>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Carte className="p-5"><p className="text-sm text-slate-500">Valeur brute</p><p className="mt-2 text-2xl font-semibold tabular-nums">{nombre(indicateurs.valeur)}</p></Carte>
        <Carte className="p-5"><p className="text-sm text-slate-500">Amortissements cumulés</p><p className="mt-2 text-2xl font-semibold tabular-nums">{nombre(indicateurs.amortissements)}</p></Carte>
        <Carte className="p-5"><p className="text-sm text-slate-500">Valeur nette comptable</p><p className="mt-2 text-2xl font-semibold tabular-nums">{nombre(indicateurs.vnc)}</p></Carte>
        <Carte className="p-5"><p className="text-sm text-slate-500">Investissements de l&apos;exercice</p><p className="mt-2 text-2xl font-semibold tabular-nums">{nombre(indicateurs.investissements)}</p></Carte>
      </div>

      <Onglets<Onglet> valeur={onglet} onChange={(x) => { setOnglet(x); setErreurs([]); }} onglets={[
        { id: "registre", libelle: "Registre", compte: biens.length },
        { id: "dotations", libelle: "Dotations", compte: dotations.length },
        { id: "inventaire", libelle: "Inventaire", compte: campagnes.filter((x) => x.statut === "En cours").length },
        { id: "demandes", libelle: "Demandes", compte: demandes.filter((x) => x.statut === "Demandée" || x.statut === "Avis donné").length },
        { id: "annexes", libelle: "Notes et contrôles" },
      ]} />

      <div className="mt-6 space-y-6">
        <Erreurs liste={erreurs} />

        {onglet === "registre" && (
          <Tableau<Bien>
            lignes={visibles}
            colonnes={colonnes}
            cle={(b) => b.id}
            texte={(b) => `${b.numero} ${b.code} ${b.designation} ${b.serie}`}
            rechercher="Numéro, désignation ou numéro de série"
            exportNom={`immobilisations-${soc}-${exo.debut.slice(0, 4)}`}
            onLigne={(b) => router.push(`/immobilisations/${b.id}`)}
            filtres={
              <>
                <select aria-label="Statut" className={CHAMP_COMPACT} value={statut} onChange={(e) => setStatut(e.target.value)}>
                  <option value="">Tous les statuts</option><option>En cours</option><option>En service</option><option>Sorti</option><option>Annulé</option>
                </select>
                <select aria-label="Famille" className={CHAMP_COMPACT} value={famille} onChange={(e) => setFamille(e.target.value)}>
                  <option value="">Toutes les familles</option>{immo.familles.map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
                </select>
              </>
            }
            vide={{ titre: "Aucune immobilisation", texte: "Créez une première fiche ou modifiez les filtres." }}
          />
        )}

        {onglet === "dotations" && (
          <>
            <Carte className="overflow-hidden pb-2">
              <div className="flex flex-wrap items-end justify-between gap-3 pr-6">
                <TitreCarte titre="Dotations aux amortissements" aide="Simulation jusqu'au mois sélectionné. Les dotations déjà comptabilisées sont exclues." />
                <div className="flex items-end gap-2">
                  <label className="text-xs font-medium text-slate-600">Jusqu&apos;au mois
                    <input type="month" className={`${CHAMP_COMPACT} mt-1 block`} value={moisDotations} onChange={(e) => setMoisDotations(e.target.value)} />
                  </label>
                  {gerer && <Bouton icone={Calculator} disabled={!dotations.length} onClick={() => setErreurs(agir((d) => {
                    const r = comptabiliserDotations(d, { societeId: soc, jusqua: moisDotations }, par);
                    return r.erreurs.length ? { erreurs: r.erreurs } : { d: r.d, c: r.d.compta };
                  }, `${nombre(totalDotations)} FCFA comptabilisés en dotations.`))}>Comptabiliser</Bouton>}
                </div>
              </div>
              {dotations.length === 0 ? <EtatVide titre="Aucune dotation à passer" texte="Les dotations sont déjà comptabilisées jusqu'à cette période." /> : (
                <div className="mt-3"><Registre entetes={["Bien", "Famille", "Périodes", { t: "Montant", d: true }]}>
                  {dotations.map((x) => <tr key={x.bien.id}><td className="font-medium text-slate-900">{x.bien.numero} · {x.bien.designation}</td><td>{immo.familles.find((f) => f.id === x.bien.familleId)?.nom}</td><td className="text-slate-500">{x.mois.map((m) => m.mois).join(", ")}</td><Mt v={x.total} fort /></tr>)}
                </Registre></div>
              )}
            </Carte>
          </>
        )}

        {onglet === "inventaire" && (
          <Carte className="overflow-hidden pb-2">
            <div className="flex flex-wrap items-end justify-between gap-3 pr-6">
              <TitreCarte titre="Campagnes d'inventaire" aide="Sélectionnez les biens corporels, pointez-les puis clôturez le procès-verbal." />
              {droit("immo.inventaire", "immo.gerer") && <Bouton icone={ScanLine} onClick={() => setCampagne(true)}>Nouvelle campagne</Bouton>}
            </div>
            {campagnes.length === 0 ? <EtatVide titre="Aucune campagne" /> : <div className="mt-3"><Registre entetes={["Campagne", "Site", "Famille", "Contrôlés", "Statut", ""]}>
              {campagnes.map((c) => {
                const controles = c.lignes.filter((l) => l.etat !== "À contrôler").length;
                return <tr key={c.id}><td className="font-mono text-xs">{c.numero}</td><td>{data.agences.find((a) => a.id === c.agenceId)?.ville ?? "Tous les sites"}</td><td>{immo.familles.find((f) => f.id === c.familleId)?.nom ?? "Toutes"}</td><td>{controles}/{c.lignes.length}</td><td><Badge ton={c.statut === "Terminée" ? "vert" : "ambre"}>{c.statut}</Badge></td><td className="text-right"><Bouton variante="secondaire" taille="sm" onClick={() => router.push(`/immobilisations/inventaire/${c.id}`)}>Ouvrir</Bouton></td></tr>;
              })}
            </Registre></div>}
          </Carte>
        )}

        {onglet === "demandes" && (
          <Carte className="overflow-hidden pb-2">
            <TitreCarte titre="Demandes de mouvement" aide="Les cessions, pertes, transferts et changements d'estimation passent par une validation séparée." />
            {demandes.length === 0 ? <EtatVide titre="Aucune demande" /> : <div className="mt-3"><Registre entetes={["Demande", "Bien", "Type", "Auteur", "Statut", ""]}>
              {demandes.map((d) => {
                const b = immo.biens.find((x) => x.id === d.bienId);
                return <tr key={d.id}><td className="font-mono text-xs">{d.numero}</td><td className="font-medium">{b?.numero} · {b?.designation}</td><td>{d.type}</td><td>{d.par}</td><td><Badge ton={d.statut === "Approuvée" ? "vert" : d.statut === "Refusée" ? "rouge" : "ambre"}>{d.statut}</Badge></td><td className="text-right">{valider && d.statut === "Demandée" && <div className="flex justify-end gap-2"><Bouton variante="secondaire" taille="sm" onClick={() => setErreurs(agir((x) => deciderDemande(x, d.id, false, par), "Demande refusée."))}>Refuser</Bouton><Bouton taille="sm" onClick={() => setErreurs(agir((x) => deciderDemande(x, d.id, true, par), "Demande approuvée et mouvement comptabilisé."))}>Approuver</Bouton></div>}</td></tr>;
              })}
            </Registre></div>}
          </Carte>
        )}

        {onglet === "annexes" && (
          <div className="grid gap-6 xl:grid-cols-2">
            <Carte className="overflow-hidden pb-2">
              <TitreCarte titre="Rapprochement du registre" aide="Valeurs du registre comparées aux comptes de la classe 2." />
              {ecarts.length === 0 ? <p className="px-6 py-5 text-sm text-brand-700">Le registre est parfaitement rapproché.</p> : <div className="mt-3"><Registre entetes={["Compte", { t: "Registre", d: true }, { t: "Compta", d: true }, { t: "Écart", d: true }]}>{ecarts.map((x) => <tr key={x.compte}><td className="font-mono text-xs">{x.compte}</td><Mt v={x.registre} /><Mt v={x.comptabilite} /><Mt v={x.ecart} fort /></tr>)}</Registre></div>}
            </Carte>
            <Carte className="overflow-hidden pb-2">
              <TitreCarte titre="Sorties de l'exercice" aide="Cessions, mises au rebut et plus ou moins-values." />
              {sorties.length === 0 ? <EtatVide titre="Aucune sortie" /> : <div className="mt-3"><Registre entetes={["Bien", { t: "Prix", d: true }, { t: "VNC", d: true }, { t: "Résultat", d: true }]}>{sorties.map((x) => <tr key={x.bien.id}><td>{x.bien.numero} · {x.bien.designation}</td><Mt v={x.prix} /><Mt v={x.vnc} /><Mt v={x.resultat} fort /></tr>)}</Registre></div>}
            </Carte>
            <Carte className="overflow-hidden pb-2 xl:col-span-2">
              <TitreCarte titre="Tableau des mouvements bruts" aide="Variation des immobilisations par famille." />
              <div className="mt-3"><Registre entetes={["Famille", { t: "Ouverture", d: true }, { t: "Acquisitions", d: true }, { t: "Virements", d: true }, { t: "Sorties", d: true }, { t: "Clôture", d: true }]}>
                {variations.bruts.map((x) => <tr key={x.cle}><td>{x.libelle}</td><Mt v={x.ouverture} /><Mt v={x.plus} /><Mt v={x.virement} /><Mt v={x.moins} /><Mt v={x.cloture} /></tr>)}
              </Registre></div>
            </Carte>
          </div>
        )}
      </div>

      <FormulaireAction
        titre="Nouvelle immobilisation"
        ouverte={creer}
        onFermer={() => setCreer(false)}
        large
        libelleValider="Créer la fiche"
        champs={[
          { nom: "designation", libelle: "Désignation", large: true },
          { nom: "familleId", libelle: "Famille", type: "choix", options: immo.familles.map((f) => ({ valeur: f.id, libelle: f.nom })) },
          { nom: "agenceId", libelle: "Site", type: "choix", options: f.agences.map((a) => ({ valeur: a.id, libelle: a.ville })) },
          { nom: "mode", libelle: "Mode d'acquisition", type: "choix", options: ["Achat", "Production par l'entreprise", "Apport", "Don", "Échange", "Location-acquisition"].map((x) => ({ valeur: x, libelle: x })) },
          { nom: "acquisition", libelle: "Date d'acquisition", type: "date", defaut: TODAY },
          { nom: "service", libelle: "Mise en service", type: "date", requis: false, defaut: "" },
          { nom: "prix", libelle: "Prix hors coûts", type: "nombre", zero: true },
          { nom: "droits", libelle: "Droits et taxes", type: "nombre", zero: true, defaut: "0" },
          { nom: "transport", libelle: "Transport", type: "nombre", zero: true, defaut: "0" },
          { nom: "installation", libelle: "Installation", type: "nombre", zero: true, defaut: "0" },
          { nom: "tva", libelle: "TVA récupérable", type: "nombre", zero: true, defaut: "0" },
          { nom: "residuelle", libelle: "Valeur résiduelle", type: "nombre", zero: true, defaut: "0" },
          { nom: "duree", libelle: "Durée utile (mois)", type: "nombre" },
          { nom: "methode", libelle: "Amortissement", type: "choix", options: ["Linéaire", "Dégressif", "Unités d'œuvre", "Non amortissable"].map((x) => ({ valeur: x, libelle: x })) },
          { nom: "tiersId", libelle: "Fournisseur", type: "choix", requis: false, options: c.tiers.filter((t) => t.societeId === soc && t.roles.includes("Fournisseur")).map((t) => ({ valeur: t.id, libelle: t.nom })) },
          { nom: "serie", libelle: "Numéro de série", requis: false },
          { nom: "facture", libelle: "Référence facture", requis: false },
          { nom: "quantite", libelle: "Quantité", type: "nombre", defaut: "1" },
          { nom: "affectation", libelle: "Service affecté", defaut: "Administration" },
          { nom: "responsable", libelle: "Responsable", requis: false },
        ]}
        onValider={(v) => agir((d) => {
          const param = c.parametres.find((p) => p.societeId === soc)!;
          const prix = Number(v.prix);
          const saisie: SaisieBien = {
            designation: v.designation, familleId: v.familleId, societeId: soc, agenceId: v.agenceId, serie: v.serie, tiersId: v.tiersId || undefined,
            facture: v.facture, mode: v.mode as ModeAcquisition, acquisition: v.acquisition, service: v.service || null,
            detail: { prix, droits: Number(v.droits), transport: Number(v.transport), installation: Number(v.installation) }, tva: Number(v.tva),
            residuelle: Number(v.residuelle), duree: Number(v.duree), methode: v.methode as Bien["segments"][number]["methode"],
            affectation: { service: v.affectation, responsable: v.responsable, centre: `cc-${v.agenceId}` }, quantite: Number(v.quantite), jointes: [],
          };
          if (prix > 0 && prix < param.seuilCapitalisation) {
            return enregistrerEnCharge(d, saisie, par);
          }
          return creerBiens(d, saisie, par);
        }, "Immobilisation enregistrée.")}
      />

      <FormulaireAction
        titre="Nouvelle campagne d'inventaire"
        ouverte={campagne}
        onFermer={() => setCampagne(false)}
        libelleValider="Créer la campagne"
        champs={[
          { nom: "nom", libelle: "Nom de la campagne" },
          { nom: "agenceId", libelle: "Site", type: "choix", options: [{ valeur: "", libelle: "Tous les sites" }, ...f.agences.map((a) => ({ valeur: a.id, libelle: a.ville }))] },
          { nom: "familleId", libelle: "Famille", type: "choix", options: [{ valeur: "", libelle: "Toutes les familles" }, ...immo.familles.map((f) => ({ valeur: f.id, libelle: f.nom }))] },
          { nom: "date", libelle: "Date", type: "date", defaut: TODAY },
        ]}
        onValider={(v) => agir((d) => creerCampagne(d, { nom: v.nom, societeId: soc, agenceId: v.agenceId, familleId: v.familleId, date: v.date }, par), "Campagne d'inventaire créée.")}
      />
    </>
  );
}
