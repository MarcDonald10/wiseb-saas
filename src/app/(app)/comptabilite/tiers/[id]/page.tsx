"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, CreditCard, Link2, Pencil, Wand2 } from "lucide-react";
import { TODAY, date, diffDays, nombre } from "@/lib/format";
import { auditer, delettrer, lettrageAutomatique, lettrer, modifierLignes, piecesDe, postesOuverts, somme, tiersDe, type Poste } from "@/lib/compta/moteur";
import { classerDouteux, creerAvoir, demanderCoordonnees, doublonTiers, imputerAvance, modifierTiers } from "@/lib/compta/operations";
import type { ModeReglement, RegimeTiers, RoleTiers } from "@/lib/compta/types";
import { BoutonsExport, Compte, Erreurs, FormulaireAction, LienPiece, Mt, Registre, useFinance } from "@/components/finance";
import { MODES, SaisieReglement, type DepartReglement } from "@/components/reglement";
import { Badge, Bouton, Carte, Definition, EtatVide, Interrupteur, Onglets, Retour, TitreCarte, cn } from "@/components/ui";

type Operation = { type: "avoir" | "litige" | "douteux" | "imputer"; poste: Poste };

export default function FicheTiers() {
  const { id } = useParams<{ id: string }>();
  const f = useFinance();
  const { c, par, droit, agir, societes } = f;
  const [onglet, setOnglet] = useState<"situation" | "fiche" | "historique">("situation");
  const [tout, setTout] = useState(false);
  const [choix, setChoix] = useState<string[]>([]);
  const [reglement, setReglement] = useState<DepartReglement | null>(null);
  const [op, setOp] = useState<Operation | null>(null);
  const [edition, setEdition] = useState(false);
  const [rib, setRib] = useState(false);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const t = tiersDe(c, id);
  if (!t || (t.societeId && !societes.some((s) => s.id === t.societeId))) return <><Retour href="/comptabilite/tiers">Tiers</Retour><Carte><EtatVide titre="Tiers introuvable" /></Carte></>;
  const soc = t.societeId ?? f.soc;
  const gere = droit("compta.tiers"), lettre = droit("compta.tiers", "compta.saisir"), regle = droit("compta.tiers", "compta.tresorerie");
  const postes = postesOuverts(c, soc, t.id);
  const restes = new Map(postes.map((p) => [p.ligne.id, p]));
  const clos = new Set(c.exercices.filter((e) => e.statut === "Clôturé définitivement").map((e) => e.id));
  const lignes = piecesDe(c, soc).filter((p) => p.etat === "Validée" && !clos.has(p.exerciceId)).flatMap((piece) => piece.lignes.filter((l) => l.tiersId === t.id && /^(4[018])/.test(l.compte)).map((ligne) => ({ piece, ligne })))
    .sort((a, b) => a.piece.date.localeCompare(b.piece.date) || a.piece.numero.localeCompare(b.piece.numero));
  const visibles = tout ? lignes : lignes.filter((l) => restes.has(l.ligne.id));
  const selection = lignes.filter((l) => choix.includes(l.ligne.id));
  const ecart = somme(selection, (l) => l.ligne.debit - l.ligne.credit);
  const solde = somme(postes, (p) => p.reste);
  const creances = somme(postes.filter((p) => p.ligne.compte.startsWith("41")), (p) => p.reste);
  const echu = somme(postes.filter((p) => p.reste > 0 === t.roles.includes("Client") && (p.ligne.echeance ?? p.piece.date) < TODAY), (p) => Math.abs(p.reste));
  const sens = /^(41|485)/.test(op?.poste.ligne.compte ?? "41") ? "client" : "fournisseur";
  const memeSens = op?.type === "imputer" ? postes.filter((p) => (sens === "client" ? /^411/.test(p.ligne.compte) && p.reste > 0 : /^401/.test(p.ligne.compte) && p.reste < 0)) : [];

  return (
    <>
      <Retour href="/comptabilite/tiers">Tiers</Retour>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500"><span className="font-mono">{t.code}</span>{t.roles.map((r) => <Badge key={r}>{r}</Badge>)}{t.douteux && <Badge ton="rouge">Douteux</Badge>}</p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900">{t.nom}</h1>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {gere && <Bouton variante="secondaire" icone={Pencil} onClick={() => setEdition(true)}>Modifier</Bouton>}
          {regle && t.roles.includes("Fournisseur") && <Bouton variante={t.roles.includes("Client") ? "secondaire" : "primaire"} icone={ArrowUpRight} onClick={() => setReglement({ societeId: soc, tiersId: t.id, sens: "fournisseur" })}>Payer</Bouton>}
          {regle && t.roles.includes("Client") && <Bouton icone={ArrowDownLeft} onClick={() => setReglement({ societeId: soc, tiersId: t.id, sens: "client" })}>Encaisser</Bouton>}
        </div>
      </div>

      <Carte className="mb-6 grid divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[{ l: solde >= 0 ? "Nous doit" : "Nous lui devons", v: Math.abs(solde), d: "solde net, toutes opérations" }, { l: "Échu", v: echu, d: echu ? "à régler sans délai" : "aucun retard", a: echu > 0 }, t.plafond > 0 ? { l: "Plafond", v: t.plafond, d: `${Math.round((creances / t.plafond) * 100)} % utilisé`, a: creances > t.plafond } : { l: "Plafond", v: 0, d: "aucune limite fixée" }].map((x) => (
          <div key={x.l} className="px-6 py-5"><p className="text-sm text-slate-500">{x.l}</p><p className={cn("mt-1 font-display text-3xl font-semibold tabular-nums text-slate-900", x.a && "text-rose-700")}>{x.v || x.l !== "Plafond" ? nombre(x.v) : "–"}</p><p className={cn("mt-0.5 text-xs", x.a ? "text-rose-700" : "text-slate-500")}>{x.d}</p></div>
        ))}
      </Carte>
      <Onglets valeur={onglet} onChange={setOnglet} onglets={[{ id: "situation", libelle: "Situation", compte: postes.length }, { id: "fiche", libelle: "Fiche" }, { id: "historique", libelle: "Historique", compte: t.historique.length }]} />
      <div className="space-y-4">
        <Erreurs liste={erreurs} />
        {onglet === "situation" && (
          <Carte className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 px-6 py-4">
              <label className="flex items-center gap-2 text-sm text-slate-600"><Interrupteur actif={tout} libelle="Montrer les lignes lettrées" onChange={() => setTout(!tout)} /> Montrer les lignes lettrées</label>
              <span className="ml-auto" />
              {lettre && <Bouton variante="secondaire" taille="sm" icone={Wand2} onClick={() => setErreurs(agir((d) => { const r = lettrageAutomatique(d.compta, soc, t.id); return r.groupes ? { c: r.c } : { erreurs: ["Aucune correspondance de référence ou de montant à lettrer."] }; }, "Lettrage automatique terminé."))}>Lettrage automatique</Bouton>}
              {lettre && <Bouton taille="sm" icone={Link2} disabled={selection.length < 2} onClick={() => { const r = agir((d) => lettrer(d.compta, choix), ecart ? "Lettrage partiel enregistré." : "Lignes lettrées."); setErreurs(r); if (!r.length) setChoix([]); }}>{selection.length < 2 ? "Lettrer" : ecart ? `Lettrer en partiel (écart ${nombre(Math.abs(ecart))})` : "Lettrer, équilibré"}</Bouton>}
              <BoutonsExport nom={`situation-${t.code}`} feuilles={() => [{ nom: t.code, lignes: [["Date", "Écriture", "Référence", "Compte", "Échéance", "Débit", "Crédit", "Lettrage", "Reste"], ...visibles.map((l) => [l.piece.date, l.piece.numero, l.piece.reference, l.ligne.compte, l.ligne.echeance ?? "", l.ligne.debit, l.ligne.credit, l.ligne.lettre ?? "", restes.get(l.ligne.id)?.reste ?? 0])] }]} />
            </div>
            {visibles.length === 0 ? <EtatVide titre="Tout est soldé" texte="Aucune facture ni aucun règlement en attente." /> : (
              <Registre legende="Lignes du tiers" entetes={[...(lettre ? [""] : []), "Date", "Référence", "Compte", "Échéance", { t: "Débit", d: true }, { t: "Crédit", d: true }, "Lettre", { t: "Reste dû", d: true }, ""]}
                pied={<tr>{lettre && <td />}<td colSpan={4}>Total</td><Mt v={somme(visibles, (l) => l.ligne.debit)} /><Mt v={somme(visibles, (l) => l.ligne.credit)} /><td /><Mt v={solde} zero /><td /></tr>}>
                {visibles.map(({ piece, ligne: l }) => {
                  const p = restes.get(l.id);
                  const ech = l.echeance ?? piece.date, retard = p && l.echeance && ech < TODAY ? diffDays(ech, TODAY) : 0;
                  const facture = !!p && (/^41[12]/.test(l.compte) ? p.reste > 0 : /^40[12]/.test(l.compte) && p.reste < 0);
                  return (
                    <tr key={l.id} className={cn(choix.includes(l.id) && "bg-brand-50/60")}>
                      {lettre && <td><input type="checkbox" className="h-4 w-4 accent-brand-600" aria-label={`Choisir ${piece.reference}`} disabled={!p} checked={choix.includes(l.id)} onChange={() => setChoix((x) => (x.includes(l.id) ? x.filter((y) => y !== l.id) : [...x, l.id]))} /></td>}
                      <td className="whitespace-nowrap">{date(piece.date)}</td>
                      <td><LienPiece id={piece.id}>{piece.reference || piece.numero}</LienPiece>{l.litige && <span className="ml-2"><Badge ton="ambre">Litige</Badge></span>}</td>
                      <td className="font-mono text-xs text-slate-500">{l.compte}</td>
                      <td className="whitespace-nowrap">{l.echeance ? date(l.echeance) : ""}{retard > 0 && <span className="block text-xs text-rose-700">{retard} j de retard</span>}</td>
                      <Mt v={l.debit} /><Mt v={l.credit} />
                      <td>{l.lettre && (lettre ? <button type="button" title="Délettrer" aria-label={`Délettrer ${l.lettre}`} onClick={() => setErreurs(agir((d) => delettrer(d.compta, l.lettre!, par), "Lettrage retiré."))} className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs hover:bg-rose-50 hover:text-rose-700">{l.lettre}</button> : <span className="font-mono text-xs">{l.lettre}</span>)}</td>
                      <Mt v={p?.reste ?? 0} fort />
                      <td className="text-right">{facture && lettre && (
                        <select aria-label={`Opérations sur ${piece.reference}`} className="h-8 max-w-28 rounded-full border border-slate-300 bg-paper px-2 text-xs" value="" onChange={(e) => {
                          const v = e.target.value;
                          if (v === "regler") setReglement({ societeId: soc, tiersId: t.id, sens: p!.reste > 0 ? "client" : "fournisseur", ligneId: l.id });
                          else if (v === "fin-litige") setErreurs(agir((d) => ({ c: auditer(modifierLignes(d.compta, new Set([l.id]), (x) => ({ ...x, litige: undefined })), par, "Litige levé", piece.reference) }), "Litige levé."));
                          else if (v) setOp({ type: v as Operation["type"], poste: p! });
                        }}>
                          <option value="">Opérations</option>
                          {regle && <option value="regler">{p!.reste > 0 ? "Encaisser" : "Payer"}</option>}
                          <option value="avoir">Créer un avoir</option>
                          {l.litige ? <option value="fin-litige">Lever le litige</option> : <option value="litige">Mettre en litige</option>}
                          {p!.reste > 0 && <option value="douteux">Classer en douteux</option>}
                        </select>
                      )}{p && /^4(19|09)/.test(l.compte) && lettre && <Bouton variante="discret" taille="sm" onClick={() => setOp({ type: "imputer", poste: p })}>Imputer</Bouton>}</td>
                    </tr>
                  );
                })}
              </Registre>
            )}
          </Carte>
        )}
        {onglet === "fiche" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Carte className="p-6"><h2 className="font-display text-lg font-semibold">Identité</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <Definition libelle="Identifiant fiscal">{t.idFiscal || "Non renseigné"}</Definition><Definition libelle="RCCM">{t.rccm || "Non renseigné"}</Definition>
              <Definition libelle="Contact">{t.contact || "Non renseigné"}</Definition><Definition libelle="Téléphone">{t.telephone || "Non renseigné"}</Definition>
              <Definition libelle="E-mail">{t.email || "Non renseigné"}</Definition><Definition libelle="Adresse">{t.adresse || "Non renseignée"}</Definition>
            </dl></Carte>
            <Carte className="p-6"><h2 className="font-display text-lg font-semibold">Comptabilité</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2">
              {t.roles.includes("Client") && <Definition libelle="Compte client"><Compte n={t.compteClient} /></Definition>}{t.roles.includes("Fournisseur") && <Definition libelle="Compte fournisseur"><Compte n={t.compteFournisseur} /></Definition>}
              <Definition libelle="Régime fiscal">{t.regime}{t.retenue > 0 && `, ${String(+(t.retenue * 100).toFixed(2)).replace(".", ",")} %`}</Definition>
              <Definition libelle="Conditions">{t.tranches.map((x) => `${nombre(x.part * 100)} % à ${x.jours} jours`).join(", ")}</Definition>
              <Definition libelle="Mode de règlement">{t.mode}</Definition><Definition libelle="Devise">{t.devise}</Definition>
            </dl></Carte>
            <Carte className="p-6 lg:col-span-2"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-lg font-semibold">Coordonnées bancaires</h2>{gere && !t.demande && <Bouton variante="secondaire" taille="sm" icone={CreditCard} onClick={() => setRib(true)}>Demander un changement</Bouton>}</div>
              <p className="mt-3 font-mono text-sm">{t.coordonnees.compte ? `${t.coordonnees.banque} · ${t.coordonnees.compte}` : "Aucun compte enregistré"}</p>
              {t.demande && <p className="mt-3 rounded-xl bg-accent-50 px-4 py-3 text-sm text-accent-700">Nouveau compte {t.demande.banque} {t.demande.compte}, demandé par {t.demande.par} le {date(t.demande.date)}. Une autre personne doit le valider dans Tiers, onglet Contrôles.</p>}
            </Carte>
          </div>
        )}
        {onglet === "historique" && <Carte className="overflow-hidden pb-2"><TitreCarte titre="Modifications de la fiche" aide="Aucune modification ne peut être effacée." />{t.historique.length === 0 ? <EtatVide titre="Aucune modification" /> : <ul className="mt-3 divide-y divide-slate-100">{t.historique.map((h, i) => <li key={i} className="px-6 py-3 text-sm"><span className="text-slate-900">{h.texte}</span><span className="block text-xs text-slate-500">{date(h.date)}, {h.par}</span></li>)}</ul>}</Carte>}
      </div>

      <SaisieReglement depart={reglement} onFermer={() => setReglement(null)} />
      <FormulaireAction titre={op?.type === "avoir" ? "Créer un avoir" : op?.type === "litige" ? "Mettre en litige" : op?.type === "douteux" ? "Classer en douteux" : "Imputer l'avance"} ouverte={!!op} onFermer={() => setOp(null)} libelleValider="Enregistrer"
        introduction={op && <>{op.poste.piece.reference}, reste dû {nombre(Math.abs(op.poste.reste))}.{op.type === "litige" && " La facture sort des relances jusqu'à la levée du litige."}{op.type === "douteux" && " La créance passe du compte 411 au compte 416 et devient dépréciable."}</>}
        champs={op?.type === "avoir" ? [{ nom: "montant", libelle: "Montant toutes taxes", type: "nombre", defaut: String(Math.abs(op.poste.reste)) }, { nom: "date", libelle: "Date", type: "date", defaut: TODAY }, { nom: "motif", libelle: "Motif", type: "zone" }]
          : op?.type === "litige" ? [{ nom: "motif", libelle: "Motif du litige", type: "zone" }]
            : op?.type === "douteux" ? [{ nom: "nature", libelle: "Nature", type: "choix", options: [{ valeur: "douteux", libelle: "Créance douteuse" }, { valeur: "litige", libelle: "Créance litigieuse" }] }, { nom: "date", libelle: "Date", type: "date", defaut: TODAY }]
              : [{ nom: "facture", libelle: "Facture à régler", type: "choix", options: memeSens.map((p) => ({ valeur: p.ligne.id, libelle: `${p.piece.reference}, ${nombre(Math.abs(p.reste))}` })) }, { nom: "date", libelle: "Date", type: "date", defaut: TODAY }]}
        onValider={(v) => agir((d) => {
          const p = op!.poste;
          if (op!.type === "avoir") return creerAvoir(d, p, Number(v.montant), v.date, v.motif, par);
          if (op!.type === "litige") return { c: auditer(modifierLignes(d.compta, new Set([p.ligne.id]), (x) => ({ ...x, litige: v.motif })), par, "Facture en litige", p.piece.reference, v.motif) };
          if (op!.type === "douteux") return classerDouteux(d.compta, soc, p, v.nature === "litige", v.date, par);
          const cible = memeSens.find((x) => x.ligne.id === v.facture);
          return cible ? imputerAvance(d, soc, p, cible, v.date, par) : { erreurs: ["Aucune facture ouverte à régler."] };
        }, "Opération enregistrée.")} />
      <FormulaireAction titre="Modifier la fiche" ouverte={edition} onFermer={() => setEdition(false)} large
        champs={[
          { nom: "nom", libelle: "Raison sociale", defaut: t.nom }, { nom: "roles", libelle: "Rôles", type: "choix", defaut: t.roles.join(" et "), options: [...new Set([t.roles.join(" et "), "Client", "Fournisseur", "Client et Fournisseur"])].map((x) => ({ valeur: x, libelle: x })) },
          { nom: "idFiscal", libelle: "Identifiant fiscal", defaut: t.idFiscal, requis: false }, { nom: "rccm", libelle: "RCCM", defaut: t.rccm, requis: false },
          { nom: "regime", libelle: "Régime fiscal", type: "choix", defaut: t.regime, options: ["Assujetti à la TVA", "Exonéré", "Retenue à la source"].map((x) => ({ valeur: x, libelle: x })) }, { nom: "retenue", libelle: "Taux de retenue (%)", type: "nombre", decimal: true, zero: true, defaut: String(+(t.retenue * 100).toFixed(2)) },
          { nom: "conditions", libelle: "Conditions de règlement", defaut: t.tranches.map((x) => `${Math.round(x.part * 100)}:${x.jours}`).join(" ; "), aide: "Part en % et délai en jours. Exemple : 30:0 ; 70:60." }, { nom: "mode", libelle: "Mode de règlement", type: "choix", defaut: t.mode, options: MODES.map((x) => ({ valeur: x, libelle: x })) },
          { nom: "plafond", libelle: "Plafond d'encours", type: "nombre", zero: true, defaut: String(t.plafond) }, { nom: "contact", libelle: "Contact", defaut: t.contact, requis: false },
          { nom: "telephone", libelle: "Téléphone", type: "telephone", defaut: t.telephone, requis: false }, { nom: "email", libelle: "E-mail", type: "email", defaut: t.email, requis: false },
          { nom: "adresse", libelle: "Adresse", defaut: t.adresse, requis: false, large: true },
        ]}
        onValider={(v) => agir((d) => {
          const tranches = v.conditions.split(";").map((x) => x.split(":").map((y) => Number(y.trim()))).map(([p, j]) => ({ part: p / 100, jours: j }));
          if (tranches.some((x) => !(x.part > 0) || !(x.jours >= 0)) || Math.abs(somme(tranches, (x) => x.part) - 1) > 0.001) return { erreurs: ["Les parts des conditions de règlement doivent totaliser 100 %."] };
          const x = doublonTiers(d.compta, { id: t.id, nom: v.nom, idFiscal: v.idFiscal, compte: "" });
          if (x) return { erreurs: [`Ces informations correspondent déjà à ${x.nom} (${x.code}).`] };
          return { c: modifierTiers(d.compta, t.id, { nom: v.nom, roles: v.roles.split(" et ") as RoleTiers[], idFiscal: v.idFiscal, rccm: v.rccm, regime: v.regime as RegimeTiers, retenue: Number(v.retenue) / 100, tranches, mode: v.mode as ModeReglement, plafond: Number(v.plafond), contact: v.contact, telephone: v.telephone, email: v.email, adresse: v.adresse }, par) };
        }, "Fiche mise à jour.")} />
      <FormulaireAction titre="Changer les coordonnées bancaires" ouverte={rib} onFermer={() => setRib(false)} libelleValider="Demander la validation" introduction="Vérifiez la demande par téléphone avec un contact connu. Le changement ne s'applique qu'après l'accord d'une deuxième personne."
        champs={[{ nom: "banque", libelle: "Banque" }, { nom: "compte", libelle: "Numéro de compte (RIB ou IBAN)" }]}
        onValider={(v) => agir((d) => {
          const x = doublonTiers(d.compta, { id: t.id, nom: t.nom, idFiscal: "", compte: v.compte });
          return x ? { erreurs: [`Ce compte bancaire est déjà celui de ${x.nom}.`] } : { c: demanderCoordonnees(d.compta, t.id, v.banque, v.compte, par) };
        }, "Demande enregistrée.")} />
    </>
  );
}
