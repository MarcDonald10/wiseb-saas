"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus, Printer, Send, Wand2, X } from "lucide-react";
import { TODAY, date, nombre } from "@/lib/format";
import { balanceAgee, type LigneAgee } from "@/lib/compta/etats";
import { auditer, idc, lettrageAutomatique, postesOuverts, somme, tiersDe } from "@/lib/compta/moteur";
import { deciderCoordonnees, doublonTiers } from "@/lib/compta/operations";
import { nouveauTiers } from "@/lib/compta/automatismes";
import type { Relance, RoleTiers, Tiers } from "@/lib/compta/types";
import { BoutonsExport, Erreurs, FormulaireAction, Mt, Registre, TitreFinance, imprimerTexte, parametre, useFinance } from "@/components/finance";
import { Filtre, Tableau } from "@/components/tableau";
import { Badge, Bouton, Carte, EtatVide, Onglets, TitreCarte, cn } from "@/components/ui";

type Onglet = "annuaire" | "clients" | "fournisseurs" | "relances" | "controles";
const ROLES: RoleTiers[] = ["Client", "Fournisseur", "Personnel", "Organisme", "Associé"];

export default function PageTiers() {
  const f = useFinance();
  const { c, soc, societe, par, droit, agir } = f;
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>(() => (parametre("onglet") as Onglet) || "annuaire");
  const [role, setRole] = useState("");
  const [creer, setCreer] = useState(false);
  const [relance, setRelance] = useState<LigneAgee | null>(null);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const gere = droit("compta.tiers");

  const tiers = c.tiers.filter((t) => !t.societeId || t.societeId === soc);
  const soldesTiers = new Map<string, number>();
  for (const p of postesOuverts(c, soc)) soldesTiers.set(p.ligne.tiersId!, (soldesTiers.get(p.ligne.tiersId!) ?? 0) + p.reste);
  const clients = balanceAgee(c, soc, "client"), fournisseurs = balanceAgee(c, soc, "fournisseur");
  const relances = c.relances.filter((r) => r.societeId === soc);
  const enRetard = clients.lignes.filter((l) => somme(l.tranches, (x) => x) - l.litige > 0 && l.retardMax > 0);
  const niveau = (tiersId: string) => Math.min(3, (relances.find((r) => r.tiersId === tiersId)?.niveau ?? 0) + 1) as 1 | 2 | 3;
  const ribs = tiers.filter((t) => t.demande);
  const plafonds = tiers.filter((t) => t.plafond > 0 && t.roles.includes("Client")).map((t) => ({ t, encours: somme(postesOuverts(c, soc, t.id).filter((p) => p.ligne.compte.startsWith("41")), (p) => p.reste) })).filter((x) => x.encours > x.t.plafond * 0.8).sort((a, b) => b.encours / b.t.plafond - a.encours / a.t.plafond);
  const doublons = tiers.map((t) => ({ t, x: doublonTiers({ ...c, tiers }, { id: t.id, nom: t.nom, idFiscal: t.idFiscal, compte: t.coordonnees.compte }) })).filter((d): d is { t: Tiers; x: Tiers } => !!d.x && d.t.id < d.x.id);

  const texteRelance = (l: LigneAgee, n: 1 | 2 | 3) => {
    const t = tiersDe(c, l.tiersId)!;
    const dus = postesOuverts(c, soc, t.id).filter((p) => p.reste > 0 && /^41[12]/.test(p.ligne.compte) && (p.ligne.echeance ?? p.piece.date) < TODAY && !p.ligne.litige);
    const total = somme(dus, (p) => p.reste);
    const corps = n === 1 ? "Sauf erreur de notre part, les factures suivantes restent à régler :" : n === 2 ? "Malgré notre précédente relance, les factures suivantes restent impayées :" : "MISE EN DEMEURE. Nos relances étant restées sans effet, nous vous mettons en demeure de régler les factures suivantes :";
    const fin = n === 1 ? "Si votre règlement s'est croisé avec ce courrier, ne tenez pas compte de ce message." : n === 2 ? "Merci de nous faire parvenir votre règlement sous huit jours." : "Sans règlement sous huit jours, nous transmettrons le dossier à notre service contentieux.";
    return { total, texte: `${societe.nom}\n${societe.adresse}\n${societe.telephone}\n\nÀ l'attention de ${t.contact || t.nom}\n${t.nom}\n${t.adresse}\n\nLe ${date(TODAY)}\n\nMadame, Monsieur,\n\n${corps}\n\n${dus.map((p) => `• ${p.piece.reference}, échue le ${date(p.ligne.echeance ?? p.piece.date)} : ${nombre(p.reste)} ${societe.devise}`).join("\n")}\n\nTotal dû : ${nombre(total)} ${societe.devise}\n\n${fin}\n\nCordialement,\n${par}` };
  };

  const Agee = ({ b, sens }: { b: ReturnType<typeof balanceAgee>; sens: string }) => {
    const titres = ["Non échu", ...b.bornes.map((x, i) => `${i ? b.bornes[i - 1] + 1 : 1} à ${x} j`), `Plus de ${b.bornes.at(-1)} j`];
    return (
      <Carte className="overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 pr-6 pb-3"><TitreCarte titre={`Balance âgée des ${sens}`} aide={`Au ${date(TODAY)}, selon la date d'échéance.`} />
          <BoutonsExport nom={`balance-agee-${sens}-${soc}`} feuilles={() => [{ nom: "Balance âgée", lignes: [["Code", "Tiers", "Total", ...titres, "Avances", "En litige"], ...b.lignes.map((l) => [l.code, l.nom, l.total, l.nonEchu, ...l.tranches, l.avances, l.litige])] }]} /></div>
        {b.lignes.length === 0 ? <EtatVide titre="Aucun solde" /> : (
          <Registre legende={`Balance âgée des ${sens}`} entetes={["Tiers", { t: "Total", d: true }, ...titres.map((t) => ({ t, d: true })), { t: "Avances", d: true }, { t: "En litige", d: true }]}
            pied={<tr><td>Total</td><Mt v={b.total.total} /><Mt v={b.total.nonEchu} />{b.total.tranches.map((x, i) => <Mt key={i} v={x} />)}<Mt v={b.total.avances} /><Mt v={b.total.litige} /></tr>}>
            {b.lignes.map((l) => <tr key={l.tiersId}><td><Link href={`/comptabilite/tiers/${l.tiersId}`} className="font-medium text-slate-900 hover:underline">{l.nom}</Link></td><Mt v={l.total} fort /><Mt v={l.nonEchu} />{l.tranches.map((x, i) => <Mt key={i} v={x} />)}<Mt v={l.avances} /><Mt v={l.litige} /></tr>)}
          </Registre>
        )}
      </Carte>
    );
  };

  return (
    <>
      <TitreFinance titre="Tiers" description="Une fiche unique par partenaire, même s'il est à la fois client et fournisseur."
        action={<>{droit("compta.tiers", "compta.saisir") && <Bouton variante="secondaire" icone={Wand2} onClick={() => { let n = 0; setErreurs(agir((d) => { const r = lettrageAutomatique(d.compta, soc); n = r.groupes; return n ? { c: auditer(r.c, par, "Lettrage automatique", soc.toUpperCase(), `${n} groupe(s)`) } : { erreurs: ["Aucun nouveau rapprochement trouvé : tout ce qui pouvait être lettré l'est déjà."] }; }, "Lettrage automatique terminé.")); }}>Lettrage automatique</Bouton>}{gere && <Bouton icone={Plus} onClick={() => setCreer(true)}>Nouveau tiers</Bouton>}</>} />
      <Onglets<Onglet> valeur={onglet} onChange={setOnglet} onglets={[{ id: "annuaire", libelle: "Annuaire" }, { id: "clients", libelle: "Balance âgée clients" }, { id: "fournisseurs", libelle: "Balance âgée fournisseurs" }, { id: "relances", libelle: "Relances", compte: enRetard.length }, { id: "controles", libelle: "Contrôles", compte: ribs.length + plafonds.filter((p) => p.encours > p.t.plafond).length + doublons.length }]} />
      <div className="space-y-6">
        <Erreurs liste={erreurs} />
        {onglet === "annuaire" && (
          <Tableau lignes={tiers.filter((t) => !role || t.roles.includes(role as RoleTiers))} cle={(t) => t.id} parPage={15} exportNom={`tiers-${soc}`} onLigne={(t) => router.push(`/comptabilite/tiers/${t.id}`)}
            texte={(t) => `${t.code} ${t.nom} ${t.idFiscal} ${t.contact}`} rechercher="Code, nom, identifiant fiscal" filtres={<Filtre libelle="Rôle" valeur={role} onChange={setRole} options={ROLES} />}
            colonnes={[
              { id: "nom", titre: "Tiers", valeur: (t) => t.nom, cellule: (t) => <span><span className="block font-medium text-slate-900">{t.nom}</span><span className="font-mono text-xs text-slate-500">{t.code}</span></span> },
              { id: "roles", titre: "Rôles", valeur: (t) => t.roles.join(", "), cellule: (t) => <span className="flex flex-wrap gap-1">{t.roles.map((r) => <Badge key={r}>{r}</Badge>)}</span> },
              { id: "regime", titre: "Régime", secondaire: true, valeur: (t) => t.regime, cellule: (t) => t.regime },
              { id: "conditions", titre: "Conditions", secondaire: true, cellule: (t) => t.tranches.map((x) => `${nombre(x.part * 100)} % à ${x.jours} j`).join(", ") },
              { id: "solde", titre: "Solde", droite: true, valeur: (t) => soldesTiers.get(t.id) ?? 0, cellule: (t) => { const s = soldesTiers.get(t.id) ?? 0; return s ? <span className="font-medium text-slate-900">{nombre(Math.abs(s))} <span className="text-xs text-slate-500">{s > 0 ? "à recevoir" : "à payer"}</span></span> : <span className="text-slate-400">Soldé</span>; } },
              { id: "etat", titre: "État", cellule: (t) => (t.douteux ? <Badge ton="rouge">Douteux</Badge> : t.demande ? <Badge ton="ambre">RIB à valider</Badge> : <Badge ton="vert">Actif</Badge>) },
            ]} />
        )}
        {onglet === "clients" && <Agee b={clients} sens="clients" />}
        {onglet === "fournisseurs" && <Agee b={fournisseurs} sens="fournisseurs" />}
        {onglet === "relances" && (
          <>
            <Carte className="overflow-hidden pb-2">
              <TitreCarte titre="Clients en retard" aide="Les factures en litige ne sont pas relancées. Chaque relance monte d'un niveau, jusqu'à la mise en demeure." />
              {enRetard.length === 0 ? <EtatVide titre="Aucun retard" texte="Toutes les factures échues sont réglées." /> : <div className="mt-3"><Registre entetes={["Client", { t: "Échu", d: true }, { t: "Retard maximal", d: true }, "Dernière relance", ""]}>
                {enRetard.map((l) => { const der = relances.find((r) => r.tiersId === l.tiersId); return <tr key={l.tiersId}><td><Link href={`/comptabilite/tiers/${l.tiersId}`} className="font-medium text-slate-900 hover:underline">{l.nom}</Link></td><Mt v={somme(l.tranches, (x) => x) - l.litige} fort /><td className="text-right tabular-nums">{l.retardMax} j</td><td className="text-slate-500">{der ? `Niveau ${der.niveau}, ${date(der.date)}` : "Jamais"}</td><td className="text-right">{gere && <Bouton variante="secondaire" taille="sm" icone={Send} onClick={() => setRelance(l)}>Relancer</Bouton>}</td></tr>; })}
              </Registre></div>}
            </Carte>
            {relances.length > 0 && <Carte className="overflow-hidden pb-2"><TitreCarte titre="Historique des relances" /><div className="mt-3"><Registre entetes={["Date", "Client", "Niveau", "Envoi", { t: "Montant", d: true }, ""]}>
              {relances.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{date(r.date)}</td><td className="font-medium text-slate-900">{tiersDe(c, r.tiersId)?.nom}</td><td><Badge ton={r.niveau === 3 ? "rouge" : r.niveau === 2 ? "ambre" : "neutre"}>{r.niveau === 3 ? "Mise en demeure" : `Niveau ${r.niveau}`}</Badge></td><td>{r.canal}, {r.par}</td><Mt v={r.montant} /><td className="text-right"><Bouton variante="discret" taille="sm" icone={Printer} onClick={() => imprimerTexte("Relance", r.texte)}>Courrier</Bouton></td></tr>)}
            </Registre></div></Carte>}
          </>
        )}
        {onglet === "controles" && (
          <>
            <Carte className="overflow-hidden pb-2">
              <TitreCarte titre="Coordonnées bancaires à valider" aide="Un changement de compte bancaire exige l'accord d'une deuxième personne : c'est la première cible des fraudes au virement." />
              {ribs.length === 0 ? <EtatVide titre="Aucune demande" /> : <div className="mt-3"><Registre entetes={["Tiers", "Compte actuel", "Nouveau compte", "Demandé par", ""]}>
                {ribs.map((t) => <tr key={t.id}><td><Link href={`/comptabilite/tiers/${t.id}`} className="font-medium text-slate-900 hover:underline">{t.nom}</Link></td><td className="font-mono text-xs">{t.coordonnees.compte || "Aucun"}</td><td className="font-mono text-xs font-semibold text-slate-900">{t.demande!.banque} {t.demande!.compte}</td><td>{t.demande!.par}, {date(t.demande!.date)}</td><td>{droit("compta.valider", "compta.tiers") && <span className="flex justify-end gap-1"><Bouton variante="secondaire" taille="sm" icone={X} onClick={() => setErreurs(agir((d) => deciderCoordonnees(d.compta, t.id, false, par), "Demande refusée."))}>Refuser</Bouton><Bouton taille="sm" icone={Check} onClick={() => setErreurs(agir((d) => deciderCoordonnees(d.compta, t.id, true, par), "Coordonnées bancaires validées."))}>Valider</Bouton></span>}</td></tr>)}
              </Registre></div>}
            </Carte>
            <Carte className="overflow-hidden pb-2">
              <TitreCarte titre="Plafonds d'encours" aide="Clients à plus de 80 % de leur plafond." />
              {plafonds.length === 0 ? <EtatVide titre="Aucun client proche de son plafond" /> : <div className="mt-3"><Registre entetes={["Client", { t: "Encours", d: true }, { t: "Plafond", d: true }, { t: "Utilisé", d: true }]}>
                {plafonds.map(({ t, encours }) => <tr key={t.id}><td><Link href={`/comptabilite/tiers/${t.id}`} className="font-medium text-slate-900 hover:underline">{t.nom}</Link></td><Mt v={encours} /><Mt v={t.plafond} /><td className={cn("text-right tabular-nums", encours > t.plafond && "font-semibold text-rose-700")}>{Math.round((encours / t.plafond) * 100)} %</td></tr>)}
              </Registre></div>}
            </Carte>
            <Carte className="overflow-hidden pb-2">
              <TitreCarte titre="Doublons possibles" aide="Même nom, même identifiant fiscal ou même compte bancaire." />
              {doublons.length === 0 ? <EtatVide titre="Aucun doublon détecté" /> : <ul className="mt-3 divide-y divide-slate-100 px-6 text-sm">{doublons.map(({ t, x }) => <li key={t.id} className="py-3"><Link href={`/comptabilite/tiers/${t.id}`} className="font-medium hover:underline">{t.nom} ({t.code})</Link> et <Link href={`/comptabilite/tiers/${x.id}`} className="font-medium hover:underline">{x.nom} ({x.code})</Link></li>)}</ul>}
            </Carte>
          </>
        )}
      </div>

      <FormulaireAction titre="Nouveau tiers" ouverte={creer} onFermer={() => setCreer(false)} large libelleValider="Créer la fiche"
        champs={[
          { nom: "nom", libelle: "Raison sociale" }, { nom: "role", libelle: "Rôle", type: "choix", options: ["Client", "Fournisseur", "Client et fournisseur", "Personnel", "Organisme", "Associé"].map((x) => ({ valeur: x, libelle: x })) },
          { nom: "idFiscal", libelle: societe.idFiscalLibelle, requis: false }, { nom: "rccm", libelle: "RCCM", requis: false },
          { nom: "regime", libelle: "Régime fiscal", type: "choix", options: ["Assujetti à la TVA", "Exonéré", "Retenue à la source"].map((x) => ({ valeur: x, libelle: x })) }, { nom: "jours", libelle: "Délai de règlement (jours)", type: "nombre", zero: true, defaut: "30" },
          { nom: "plafond", libelle: "Plafond d'encours", type: "nombre", zero: true, defaut: "0", aide: "0 : pas de limite." }, { nom: "telephone", libelle: "Téléphone", type: "telephone", requis: false },
          { nom: "email", libelle: "E-mail", type: "email", requis: false }, { nom: "adresse", libelle: "Adresse", requis: false },
        ]}
        onValider={(v) => agir((d) => {
          const x = doublonTiers(d.compta, { nom: v.nom, idFiscal: v.idFiscal, compte: "" });
          if (x) return { erreurs: [`Ce tiers existe déjà : ${x.nom} (${x.code}).`] };
          const roles = (v.role === "Client et fournisseur" ? ["Client", "Fournisseur"] : [v.role]) as RoleTiers[];
          const t = nouveauTiers(d.compta.tiers, roles[0] === "Client" ? "C" : roles[0] === "Fournisseur" ? "F" : "T", { nom: v.nom, roles, societeId: soc, idFiscal: v.idFiscal, rccm: v.rccm, regime: v.regime as Tiers["regime"], retenue: v.regime === "Retenue à la source" ? 0.055 : 0, tranches: [{ part: 1, jours: Number(v.jours) }], plafond: Number(v.plafond), telephone: v.telephone, email: v.email, adresse: v.adresse, devise: societe.devise });
          return { c: auditer({ ...d.compta, tiers: [...d.compta.tiers, t] }, par, "Tiers créé", t.code, t.nom) };
        }, "Fiche tiers créée.")} />
      <FormulaireAction titre={relance ? `Relancer ${relance.nom}` : ""} ouverte={!!relance} onFermer={() => setRelance(null)} large libelleValider="Enregistrer la relance"
        introduction={relance && <>Relance de niveau {niveau(relance.tiersId)} sur 3 pour {nombre(texteRelance(relance, niveau(relance.tiersId)).total)} {societe.devise}.</>}
        champs={relance ? [{ nom: "canal", libelle: "Envoi", type: "choix", options: ["E-mail", "Courrier", "SMS"].map((x) => ({ valeur: x, libelle: x })) }, { nom: "texte", libelle: "Texte", type: "zone", defaut: texteRelance(relance, niveau(relance.tiersId)).texte }] : []}
        onValider={(v) => agir((d) => {
          const n = niveau(relance!.tiersId);
          return { c: auditer({ ...d.compta, relances: [{ id: idc("rl"), societeId: soc, tiersId: relance!.tiersId, date: TODAY, niveau: n, canal: v.canal as Relance["canal"], montant: texteRelance(relance!, n).total, texte: v.texte, par }, ...d.compta.relances] }, par, "Relance client", relance!.code, `Niveau ${n}`) };
        }, "Relance enregistrée.")} />
    </>
  );
}
