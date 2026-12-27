"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Check, FileUp, Link2, Plus, Wand2, X } from "lucide-react";
import { TODAY, addDays, date, dateCourte, nombre } from "@/lib/format";
import { previsionTresorerie } from "@/lib/compta/etats";
import { auditer, exerciceDe, facturesOuvertes, idc, moisSuivant, piecesDe, postesOuverts, soldes, somme, tiersDe, tresoreriesDe } from "@/lib/compta/moteur";
import { comptabiliserLigneReleve, creerLot, deciderLot, depointer, etatRapprochement, lireReleve, pointer, pointerAutomatiquement, remettreEnBanque, valeursEnPortefeuille, virementInterne } from "@/lib/compta/operations";
import { estCollectif } from "@/lib/compta/plan";
import type { Releve } from "@/lib/compta/types";
import { BoutonsExport, CHAMP_COMPACT, Erreurs, FormulaireAction, LienPiece, ListeComptes, Mt, Registre, TitreFinance, moisFr, parametre, useFinance } from "@/components/finance";
import { SaisieReglement, type DepartReglement } from "@/components/reglement";
import { Badge, Bouton, Carte, EtatVide, Onglets, TitreCarte, cn } from "@/components/ui";

type Onglet = "comptes" | "reglements" | "lots" | "remises" | "rapprochement" | "prevision";

export default function Tresorerie() {
  const f = useFinance();
  const { c, soc, siege, par, droit, agir } = f;
  const [onglet, setOnglet] = useState<Onglet>(() => (parametre("onglet") as Onglet) || "comptes");
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [virement, setVirement] = useState(false);
  const [reglement, setReglement] = useState<DepartReglement | null>(null);
  const [choix, setChoix] = useState<string[]>([]);
  const [banque, setBanque] = useState("");
  const [compteVu, setCompteVu] = useState("");
  const gere = droit("compta.tresorerie"), regle = droit("compta.tresorerie", "compta.tiers");
  const tresos = tresoreriesDe(c, soc);
  const s = soldes(c, soc, { exerciceId: exerciceDe(c, soc, TODAY)?.id });
  const solde = (n: string) => s.get(n)?.solde ?? 0;
  const banques = tresos.filter((t) => t.type === "Banque");
  const tb = banque && banques.some((b) => b.id === banque) ? banque : banques[0]?.id;
  const vu = tresos.find((t) => t.id === compteVu) ?? tresos[0];
  const ouverts = postesOuverts(c, soc);
  const lots = c.lots.filter((l) => l.societeId === soc);
  const enLot = new Set(lots.filter((l) => l.statut === "À valider").flatMap((l) => l.lignes.map((x) => x.ligneId)));
  const dettes = facturesOuvertes(ouverts, "fournisseur");
  const creances = facturesOuvertes(ouverts, "client");
  const valeurs = valeursEnPortefeuille(c, soc);
  const basculer = (id: string) => setChoix((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const changer = (o: Onglet) => { setOnglet(o); setChoix([]); setErreurs([]); };
  const mouvements = vu ? piecesDe(c, soc).filter((p) => p.etat === "Validée" && p.journal !== "AN").flatMap((p) => p.lignes.filter((l) => l.compte === vu.compte).map((l) => ({ p, l }))).sort((a, b) => b.p.date.localeCompare(a.p.date)).slice(0, 12) : [];
  const prevision = previsionTresorerie(c, soc, 12);

  return (
    <>
      <TitreFinance titre="Trésorerie" description="Banques, caisses et comptes Mobile Money : règlements, remises, rapprochements et prévision."
        action={gere && <Bouton variante="secondaire" icone={ArrowLeftRight} onClick={() => setVirement(true)}>Virement interne</Bouton>} />
      <Onglets<Onglet> valeur={onglet} onChange={changer} onglets={[{ id: "comptes", libelle: "Comptes" }, { id: "reglements", libelle: "À encaisser et à payer" }, { id: "lots", libelle: "Lots de paiement", compte: lots.filter((l) => l.statut === "À valider").length }, { id: "remises", libelle: "Remises en banque", compte: valeurs.length }, { id: "rapprochement", libelle: "Rapprochement" }, { id: "prevision", libelle: "Prévision" }]} />
      <div className="space-y-6">
        <Erreurs liste={erreurs} />
        {onglet === "comptes" && (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {tresos.map((t) => (
                <li key={t.id}><button type="button" aria-pressed={vu?.id === t.id} onClick={() => setCompteVu(t.id)} className={cn("w-full rounded-2xl border bg-paper p-5 text-left shadow-card transition-colors", vu?.id === t.id ? "border-brand-500 ring-4 ring-brand-100" : "border-slate-200/80 hover:border-slate-300")}>
                  <span className="text-sm font-medium text-slate-900">{t.nom}</span><span className="block text-xs text-slate-500">{t.type} · {t.compte} · {t.identifiant}</span>
                  <span className={cn("mt-4 block font-display text-2xl font-semibold tabular-nums", solde(t.compte) < 0 ? "text-rose-700" : "text-slate-900")}>{nombre(solde(t.compte))}</span>
                </button></li>
              ))}
            </ul>
            {vu && <Carte className="overflow-hidden pb-2"><TitreCarte titre={`Derniers mouvements, ${vu.nom}`} action={<Link href={`/comptabilite/etats?vue=grand-livre&compte=${vu.compte}`} className="text-sm font-medium text-brand-700 hover:underline">Grand livre</Link>} />
              {mouvements.length === 0 ? <EtatVide titre="Aucun mouvement" /> : <div className="mt-3"><Registre entetes={["Date", "Écriture", "Libellé", { t: "Entrée", d: true }, { t: "Sortie", d: true }]}>{mouvements.map(({ p, l }) => <tr key={l.id}><td className="whitespace-nowrap">{date(p.date)}</td><td><LienPiece id={p.id}>{p.numero}</LienPiece></td><td>{p.libelle}</td><Mt v={l.debit} /><Mt v={l.credit} /></tr>)}</Registre></div>}
            </Carte>}
          </>
        )}
        {onglet === "reglements" && (
          <div className="grid gap-6 xl:grid-cols-2">
            {[{ titre: "À encaisser", l: creances, sens: "client" as const, b: "Encaisser" }, { titre: "À payer", l: dettes, sens: "fournisseur" as const, b: "Payer" }].map((g) => (
              <Carte key={g.titre} className="overflow-hidden pb-2"><TitreCarte titre={g.titre} aide={`${g.l.length} factures, ${nombre(somme(g.l, (p) => Math.abs(p.reste)))} FCFA.`} />
                {g.l.length === 0 ? <EtatVide titre="Rien en attente" /> : <div className="mt-3 max-h-[36rem] overflow-y-auto"><Registre dense entetes={["Tiers", "Échéance", { t: "Reste dû", d: true }, ""]}>
                  {g.l.map((p) => <tr key={p.ligne.id}><td><Link href={`/comptabilite/tiers/${p.ligne.tiersId}`} className="font-medium text-slate-900 hover:underline">{tiersDe(c, p.ligne.tiersId)?.nom}</Link><span className="block font-mono text-xs text-slate-500">{p.piece.reference}</span></td><td className={cn("whitespace-nowrap", (p.ligne.echeance ?? p.piece.date) < TODAY && "text-rose-700")}>{dateCourte(p.ligne.echeance ?? p.piece.date)}</td><Mt v={Math.abs(p.reste)} fort /><td className="text-right">{regle && <Bouton variante="secondaire" taille="sm" onClick={() => setReglement({ societeId: soc, tiersId: p.ligne.tiersId!, sens: g.sens, ligneId: p.ligne.id })}>{g.b}</Bouton>}</td></tr>)}
                </Registre></div>}
              </Carte>
            ))}
          </div>
        )}
        {onglet === "lots" && (
          <>
            {lots.map((l) => (
              <Carte key={l.id} className="overflow-hidden pb-2">
                <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5"><div><h2 className="flex items-center gap-2 font-display text-lg font-semibold">{l.numero} <Badge ton={l.statut === "Payé" ? "vert" : l.statut === "Refusé" ? "rouge" : "ambre"}>{l.statut}</Badge></h2><p className="text-sm text-slate-500">Préparé par {l.par} le {date(l.date)}, {c.tresoreries.find((t) => t.id === l.tresorerieId)?.nom}{l.decidePar && `. Décision de ${l.decidePar}`}</p></div>
                  {l.statut === "À valider" && droit("compta.valider", "compta.tresorerie") && <span className="flex gap-2"><Bouton variante="secondaire" taille="sm" icone={X} onClick={() => setErreurs(agir((d) => deciderLot(d, l.id, false, par), "Lot refusé."))}>Refuser</Bouton><Bouton taille="sm" icone={Check} onClick={() => setErreurs(agir((d) => deciderLot(d, l.id, true, par), "Lot payé et comptabilisé."))}>Valider et payer</Bouton></span>}</div>
                <div className="mt-3"><Registre dense entetes={["Fournisseur", "Facture", "Compte bancaire", { t: "Montant", d: true }]} pied={<tr><td colSpan={3}>Total</td><Mt v={somme(l.lignes, (x) => x.montant)} /></tr>}>{l.lignes.map((x) => <tr key={x.ligneId}><td className="font-medium text-slate-900">{tiersDe(c, x.tiersId)?.nom}</td><td className="font-mono text-[13px]">{x.reference}</td><td className="font-mono text-xs text-slate-500">{tiersDe(c, x.tiersId)?.coordonnees.compte || "Non renseigné"}</td><Mt v={x.montant} /></tr>)}</Registre></div>
              </Carte>
            ))}
            {gere && <Carte className="overflow-hidden pb-2">
              <div className="flex flex-wrap items-end justify-between gap-3 pr-6"><TitreCarte titre="Préparer un lot" aide="Choisissez les factures à payer ensemble. Une autre personne validera le lot avant l'envoi à la banque." />
                <span className="flex items-center gap-2"><select aria-label="Banque émettrice" className={cn(CHAMP_COMPACT, "w-52")} value={tb} onChange={(e) => setBanque(e.target.value)}>{banques.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}</select>
                  <Bouton disabled={!choix.length} onClick={() => { agir((d) => ({ c: creerLot(d.compta, soc, tb, dettes.filter((p) => choix.includes(p.ligne.id)), TODAY, par) }), "Lot préparé, en attente de validation."); setChoix([]); }}>{choix.length ? `Préparer (${nombre(somme(dettes.filter((p) => choix.includes(p.ligne.id)), (p) => -p.reste))})` : "Préparer"}</Bouton></span></div>
              <div className="mt-3"><Registre dense entetes={["", "Fournisseur", "Facture", "Échéance", { t: "Reste dû", d: true }]}>{dettes.filter((p) => !enLot.has(p.ligne.id)).map((p) => <tr key={p.ligne.id}><td><input type="checkbox" className="h-4 w-4 accent-brand-600" aria-label={`Payer ${p.piece.reference}`} checked={choix.includes(p.ligne.id)} onChange={() => basculer(p.ligne.id)} /></td><td className="font-medium text-slate-900">{tiersDe(c, p.ligne.tiersId)?.nom}</td><td className="font-mono text-[13px]">{p.piece.reference}</td><td className={cn((p.ligne.echeance ?? "") < TODAY && "text-rose-700")}>{date(p.ligne.echeance ?? p.piece.date)}</td><Mt v={-p.reste} /></tr>)}</Registre></div>
            </Carte>}
          </>
        )}
        {onglet === "remises" && (
          <Carte className="overflow-hidden pb-2">
            <div className="flex flex-wrap items-end justify-between gap-3 pr-6"><TitreCarte titre="Chèques et effets en portefeuille" aide="Reçus des clients, pas encore déposés à la banque." />
              {gere && valeurs.length > 0 && <span className="flex items-center gap-2"><select aria-label="Banque de dépôt" className={cn(CHAMP_COMPACT, "w-52")} value={tb} onChange={(e) => setBanque(e.target.value)}>{banques.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}</select><Bouton disabled={!choix.length} onClick={() => { const r = agir((d) => remettreEnBanque(d.compta, soc, siege, choix, tb, TODAY, par), "Remise en banque comptabilisée."); setErreurs(r); if (!r.length) setChoix([]); }}>Remettre en banque</Bouton></span>}</div>
            {valeurs.length === 0 ? <EtatVide titre="Portefeuille vide" texte="Les chèques et effets encaissés apparaissent ici jusqu'à leur dépôt." /> : <div className="mt-3"><Registre entetes={["", "Reçu le", "Valeur", "Client", { t: "Montant", d: true }]}>{valeurs.map(({ piece, ligne }) => <tr key={ligne.id}><td><input type="checkbox" className="h-4 w-4 accent-brand-600" aria-label={`Remettre ${piece.reference}`} disabled={!gere} checked={choix.includes(ligne.id)} onChange={() => basculer(ligne.id)} /></td><td>{date(piece.date)}</td><td>{ligne.libelle}</td><td className="font-medium text-slate-900">{tiersDe(c, piece.lignes.find((l) => l.tiersId)?.tiersId)?.nom}</td><Mt v={ligne.debit} /></tr>)}</Registre></div>}
          </Carte>
        )}
        {onglet === "rapprochement" && tb && <Rapprochement key={tb} tresorerieId={tb} banques={banques} choisir={setBanque} />}
        {onglet === "prevision" && (
          <Carte className="overflow-hidden pb-2">
            <div className="flex flex-wrap items-end justify-between gap-3 pr-6"><TitreCarte titre="Prévision sur douze semaines" aide={`Départ : ${nombre(prevision.initial)} FCFA. Les créances en retard sont attendues sous 14 jours.`} /><BoutonsExport nom={`prevision-${soc}`} feuilles={() => [{ nom: "Prévision", lignes: [["Semaine du", "Entrées", "Sorties", "Solde"], ...prevision.lignes.map((l) => [l.debut, l.entrees, l.sorties, l.solde])] }]} /></div>
            <div className="mt-3"><Registre entetes={["Semaine", { t: "Entrées", d: true }, { t: "Sorties", d: true }, { t: "Solde prévu", d: true }, "Détail"]}>{prevision.lignes.map((l) => <tr key={l.debut}><td className="whitespace-nowrap font-medium text-slate-900">{dateCourte(l.debut)} au {dateCourte(addDays(l.debut, 6))}</td><Mt v={l.entrees} /><Mt v={-l.sorties} /><Mt v={l.solde} fort zero /><td className="text-slate-500">{l.detail.map((d) => `${d.libelle} ${nombre(d.montant)}`).join(" ; ")}</td></tr>)}</Registre></div>
          </Carte>
        )}
      </div>
      <SaisieReglement depart={reglement} onFermer={() => setReglement(null)} />
      <FormulaireAction titre="Virement interne" ouverte={virement} onFermer={() => setVirement(false)} libelleValider="Virer" introduction="Le mouvement passe par le compte 585 : deux écritures, une par journal."
        champs={[{ nom: "de", libelle: "Du compte", type: "choix", options: tresos.map((t) => ({ valeur: t.id, libelle: `${t.nom} (${nombre(solde(t.compte))})` })) }, { nom: "vers", libelle: "Vers le compte", type: "choix", defaut: tresos[1]?.id, options: tresos.map((t) => ({ valeur: t.id, libelle: t.nom })) }, { nom: "montant", libelle: "Montant", type: "nombre" }, { nom: "date", libelle: "Date", type: "date", defaut: TODAY }, { nom: "reference", libelle: "Référence", requis: false }]}
        onValider={(v) => agir((d) => virementInterne(d.compta, { societeId: soc, agenceId: siege, de: v.de, vers: v.vers, montant: Number(v.montant), date: v.date, reference: v.reference }, par), "Virement comptabilisé.")} />
    </>
  );
}

/* ---------- Rapprochement bancaire ---------- */

function Rapprochement({ tresorerieId, banques, choisir }: { tresorerieId: string; banques: { id: string; nom: string }[]; choisir: (id: string) => void }) {
  const f = useFinance();
  const { c, soc, siege, par, droit, agir } = f;
  const releves = c.releves.filter((r) => r.tresorerieId === tresorerieId).sort((a, b) => b.mois.localeCompare(a.mois));
  const [id, setId] = useState((releves.find((r) => !r.valide) ?? releves[0])?.id ?? "");
  const [livre, setLivre] = useState("");
  const [banqueL, setBanqueL] = useState("");
  const [compta, setCompta] = useState<Releve["lignes"][number] | null>(null);
  const [importer, setImporter] = useState(false);
  const [texte, setTexte] = useState("");
  const [erreurs, setErreurs] = useState<string[]>([]);
  const r = releves.find((x) => x.id === id) ?? releves[0];
  const gere = droit("compta.tresorerie");
  const e = r && etatRapprochement(c, r);
  const faire = (g: Parameters<typeof agir>[0], m?: string) => { const x = agir(g, m); setErreurs(x); if (!x.length) { setLivre(""); setBanqueL(""); } return x; };
  const suivant = releves[0] ? moisSuivant(releves[0].mois) : TODAY.slice(0, 7);
  const lu = texte.trim() ? lireReleve(texte) : null;
  const pointees = r && e ? r.lignes.filter((l) => !e.releve.includes(l)) : [];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <select aria-label="Banque" className={cn(CHAMP_COMPACT, "w-56")} value={tresorerieId} onChange={(x) => choisir(x.target.value)}>{banques.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}</select>
        {releves.length > 0 && <select aria-label="Relevé" className={cn(CHAMP_COMPACT, "w-48")} value={r?.id} onChange={(x) => { setId(x.target.value); setLivre(""); setBanqueL(""); }}>{releves.map((x) => <option key={x.id} value={x.id}>{moisFr(x.mois)}{x.valide ? " · validé" : ""}</option>)}</select>}
        {gere && <Bouton variante="secondaire" taille="sm" icone={FileUp} onClick={() => setImporter(true)}>Importer un relevé</Bouton>}
        {gere && r && !r.valide && <Bouton variante="secondaire" taille="sm" icone={Wand2} onClick={() => { const n = pointerAutomatiquement(c, r).nombre; faire((d) => (n ? { c: pointerAutomatiquement(d.compta, r).c } : { erreurs: ["Aucune nouvelle correspondance trouvée."] }), `${n} ligne${n > 1 ? "s pointées" : " pointée"}.`); }}>Pointage automatique</Bouton>}
        {r && e && <span className="ml-auto"><BoutonsExport nom={`rapprochement-${r.mois}`} feuilles={() => [{ nom: "Rapprochement", lignes: [["Solde comptable", e.comptable], ["Solde du relevé", r.final], [], ["Vues par la banque seule"], ...e.releve.map((l) => [l.date, l.libelle, l.reference, l.montant]), [], ["Vues par l'entreprise seule"], ...e.livres.map((l) => [l.piece.date, l.piece.libelle, l.piece.reference, l.montant]), [], ["Écart", e.ecart]] }]} /></span>}
      </div>
      <Erreurs liste={erreurs} />
      {!r || !e ? <Carte><EtatVide titre="Aucun relevé" texte="Importez le relevé du mois pour commencer." /></Carte> : (
        <>
          <Carte className="overflow-hidden">
            <div className="grid divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
              {[{ t: "Dans nos livres", a: "Solde comptable", v: e.comptable, b: "+ opérations vues par la banque seule", w: somme(e.releve, (l) => l.montant), x: e.gauche }, { t: "À la banque", a: "Solde du relevé", v: r.final, b: "+ opérations vues par nous seuls", w: somme(e.livres, (l) => l.montant), x: e.droite }].map((k) => (
                <dl key={k.t} className="space-y-2 p-6 text-sm"><dt className="font-display text-lg font-semibold text-slate-900">{k.t}</dt>
                  <dd className="flex justify-between"><span className="text-slate-500">{k.a}</span><span className="tabular-nums">{nombre(k.v)}</span></dd><dd className="flex justify-between"><span className="text-slate-500">{k.b}</span><span className="tabular-nums">{nombre(k.w)}</span></dd><dd className="flex justify-between border-t border-slate-800 pt-2 font-semibold"><span>Solde rapproché</span><span className="tabular-nums">{nombre(k.x)}</span></dd></dl>
              ))}
            </div>
            <div className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4 text-sm", e.ecart ? "bg-rose-50 text-rose-800" : "bg-brand-50 text-brand-800")}>
              <span className="font-medium">{e.ecart ? `Écart de ${nombre(e.ecart)} : vérifiez les soldes du relevé.` : r.valide ? `Rapprochement validé par ${r.valide.par} le ${date(r.valide.date)}.` : e.releve.length ? `Soldes concordants. ${e.releve.length} opération(s) de la banque restent à comptabiliser.` : "Soldes concordants, toutes les opérations de la banque sont comptabilisées."}</span>
              {gere && !r.valide && <Bouton taille="sm" icone={Check} disabled={!!e.ecart || e.releve.length > 0} onClick={() => faire((d) => ({ c: auditer({ ...d.compta, releves: d.compta.releves.map((x) => (x.id === r.id ? { ...x, valide: { par, date: TODAY } } : x)) }, par, "Rapprochement validé", `${e.tr.nom} ${r.mois}`) }), "Rapprochement validé.")}>Valider le rapprochement</Bouton>}
            </div>
          </Carte>
          <div className="grid gap-6 xl:grid-cols-2">
            <Carte className="overflow-hidden pb-2"><TitreCarte titre="Vues par la banque seule" aide="Frais, intérêts, virements reçus : à comptabiliser ou à pointer." />
              {e.releve.length === 0 ? <EtatVide titre="Tout est pointé" /> : <div className="mt-3"><Registre dense entetes={["", "Date", "Libellé", { t: "Montant", d: true }, ""]}>{e.releve.map((l) => <tr key={l.id}><td><input type="radio" name="banque" className="h-4 w-4 accent-brand-600" aria-label={`Ligne de relevé ${l.libelle}`} disabled={!gere || !!r.valide} checked={banqueL === l.id} onChange={() => setBanqueL(l.id)} /></td><td className="whitespace-nowrap">{dateCourte(l.date)}</td><td>{l.libelle}<span className="block font-mono text-xs text-slate-500">{l.reference}</span></td><Mt v={l.montant} /><td className="text-right">{gere && !r.valide && <Bouton variante="discret" taille="sm" icone={Plus} onClick={() => setCompta(l)}>Comptabiliser</Bouton>}</td></tr>)}</Registre></div>}
            </Carte>
            <Carte className="overflow-hidden pb-2"><TitreCarte titre="Vues par nous seuls" aide="Chèques non débités, remises en cours : elles apparaîtront sur un prochain relevé." />
              {e.livres.length === 0 ? <EtatVide titre="Tout est pointé" /> : <div className="mt-3"><Registre dense entetes={["", "Date", "Écriture", { t: "Montant", d: true }]}>{e.livres.map((l) => <tr key={l.ligne.id}><td><input type="radio" name="livre" className="h-4 w-4 accent-brand-600" aria-label={`Écriture ${l.piece.reference}`} disabled={!gere || !!r.valide} checked={livre === l.ligne.id} onChange={() => setLivre(l.ligne.id)} /></td><td className="whitespace-nowrap">{dateCourte(l.piece.date)}</td><td><LienPiece id={l.piece.id}>{l.piece.reference || l.piece.numero}</LienPiece><span className="block text-xs text-slate-500">{l.piece.libelle}</span></td><Mt v={l.montant} /></tr>)}</Registre></div>}
            </Carte>
          </div>
          {livre && banqueL && <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink px-5 py-3 text-sm text-white shadow-lg">
            <span>Relevé {nombre(e.releve.find((l) => l.id === banqueL)?.montant ?? 0)} · écriture {nombre(e.livres.find((l) => l.ligne.id === livre)?.montant ?? 0)}</span>
            <Bouton taille="sm" icone={Link2} onClick={() => faire((d) => (e.releve.find((l) => l.id === banqueL)?.montant === e.livres.find((l) => l.ligne.id === livre)?.montant ? { c: pointer(d.compta, livre, banqueL) } : { erreurs: ["Les deux montants sont différents : le pointage est impossible."] }), "Ligne pointée.")}>Pointer ensemble</Bouton>
          </div>}
          {pointees.length > 0 && <details className="rounded-2xl border border-slate-200/80 bg-paper shadow-card"><summary className="cursor-pointer px-6 py-4 text-sm font-medium text-slate-900">{pointees.length} lignes pointées</summary><Registre dense entetes={["Date", "Libellé", "Référence", { t: "Montant", d: true }, ""]}>{pointees.map((l) => <tr key={l.id}><td>{dateCourte(l.date)}</td><td>{l.libelle}</td><td className="font-mono text-xs">{l.reference}</td><Mt v={l.montant} /><td className="text-right">{gere && !r.valide && <Bouton variante="discret" taille="sm" onClick={() => faire((d) => ({ c: depointer(d.compta, l.id) }), "Pointage retiré.")}>Dépointer</Bouton>}</td></tr>)}</Registre></details>}
        </>
      )}
      <ListeComptes />
      <FormulaireAction titre="Comptabiliser la ligne" ouverte={!!compta} onFermer={() => setCompta(null)} libelleValider="Comptabiliser et pointer" introduction={compta && <>{compta.libelle}, {nombre(compta.montant)}, le {date(compta.date)}.</>}
        champs={[{ nom: "compte", libelle: "Compte de contrepartie", type: "choix", options: [["6318", "Frais bancaires"], ["6712", "Intérêts d'emprunts"], ["771", "Intérêts reçus"], ["4111", "Client"], ["4011", "Fournisseur"], ["4711", "Compte d'attente"]].filter(([n]) => c.plan.some((p) => p.numero === n)).map(([valeur, l]) => ({ valeur, libelle: `${valeur} · ${l}` })) }, { nom: "tiers", libelle: "Tiers (comptes 40 et 41)", type: "choix", requis: false, options: [{ valeur: "", libelle: "Aucun" }, ...c.tiers.filter((t) => !t.societeId || t.societeId === soc).map((t) => ({ valeur: t.id, libelle: t.nom }))] }]}
        onValider={(v) => (estCollectif(v.compte) && !v.tiers ? ["Choisissez le tiers concerné."] : agir((d) => comptabiliserLigneReleve(d.compta, r, compta!.id, v.compte, estCollectif(v.compte) ? v.tiers : undefined, siege, par), "Ligne comptabilisée et pointée."))} />
      <FormulaireAction titre="Importer un relevé" ouverte={importer} onFermer={() => { setImporter(false); setTexte(""); }} libelleValider="Importer"
        introduction={<div className="space-y-3"><p>Colonnes attendues : date ; libellé ; référence ; montant. Une colonne débit et une colonne crédit sont aussi acceptées.</p>
          <input type="file" accept=".csv,.txt" aria-label="Fichier du relevé" className="block w-full text-sm" onChange={async (x) => { const y = x.target.files?.[0]; if (y) setTexte(await y.text()); }} />
          <textarea aria-label="Contenu du relevé" rows={5} className={cn(CHAMP_COMPACT, "h-auto py-2 font-mono text-xs")} value={texte} onChange={(x) => setTexte(x.target.value)} placeholder={`${suivant}-05;AGIOS;AG11;-12500`} />
          {lu && <p className={lu.erreurs.length ? "text-rose-700" : "text-brand-700"}>{lu.lignes.length} lignes lues, total {nombre(somme(lu.lignes, (l) => l.montant))}. {lu.erreurs.join(" ")}</p>}</div>}
        champs={[{ nom: "mois", libelle: "Mois (AAAA-MM)", defaut: suivant }]}
        onValider={(v) => {
          if (!/^\d{4}-\d{2}$/.test(v.mois)) return ["Le mois s'écrit AAAA-MM."];
          if (!lu?.lignes.length || lu.erreurs.length) return ["Le fichier ne contient aucune ligne valide."];
          if (releves.some((x) => x.mois === v.mois)) return ["Un relevé existe déjà pour ce mois."];
          if (lu.lignes.some((l) => !l.date.startsWith(v.mois))) return ["Certaines lignes ne sont pas datées de ce mois."];
          const initial = releves[0]?.final ?? 0, nouveau = idc("rv");
          const x = agir((d) => ({ c: auditer({ ...d.compta, releves: [...d.compta.releves, { id: nouveau, societeId: soc, tresorerieId, mois: v.mois, initial, final: initial + somme(lu.lignes, (l) => l.montant), lignes: lu.lignes }] }, par, "Relevé importé", `${banques.find((b) => b.id === tresorerieId)?.nom} ${v.mois}`, `${lu.lignes.length} lignes`) }), "Relevé importé.");
          if (!x.length) { setId(nouveau); setTexte(""); }
          return x;
        }} />
    </div>
  );
}
