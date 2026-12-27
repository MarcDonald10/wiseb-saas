"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Pencil, Plus, Star } from "lucide-react";
import { FicheFournisseur } from "@/components/fiches";
import { peutValiderCommande } from "@/lib/actions";
import { TODAY, addDays, date, nombre } from "@/lib/format";
import { nouvelId, numeroSuivant } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { CommandeFournisseur, DemandeAchat, DemandePrix, FactureFournisseur, Fournisseur } from "@/lib/types";
import { useChampAgence, useColonneAgence } from "@/components/agence";
import { Filtre, Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, CLASSE_CHAMP, ChampLibre, Definition, EnTete, FormulaireModale, Modale, Onglets, cn } from "@/components/ui";

type Onglet = "demandes" | "prix" | "commandes" | "factures" | "fournisseurs";

export default function Achats() {
  const app = useApp();
  const { data, maj, toast, user } = app;
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>("commandes");
  const [formDA, setFormDA] = useState(false);
  const [formDP, setFormDP] = useState(false);
  const [statut, setStatut] = useState("");
  const [statutCde, setStatutCde] = useState("");
  const [rfq, setRfq] = useState<DemandePrix | null>(null);
  const [ff, setFf] = useState<FactureFournisseur | null>(null);
  const [fournisseurEdite, setFournisseurEdite] = useState<Fournisseur | "nouveau" | null>(null);
  const champAgence = useChampAgence();

  const article = (id: string) => data.articles.find((a) => a.id === id);
  const fournisseur = (id: string) => data.fournisseurs.find((f) => f.id === id);
  const demandes = app.filtrer(data.demandesAchat).filter((d) => !statut || d.statut === statut);
  const commandes = app.filtrer(data.commandesFournisseurs).filter((c) => !statutCde || c.statut === statutCde).sort((a, b) => b.date.localeCompare(a.date));
  const aValider = app.filtrer(data.commandesFournisseurs).filter((c) => peutValiderCommande(c, user!, app.dansScope));
  const prix = app.filtrer(data.demandesPrix).sort((a, b) => b.date.localeCompare(a.date));
  const facturesF = app.filtrer(data.facturesFournisseurs).sort((a, b) => b.date.localeCompare(a.date));

  /** Crée une commande en brouillon puis ouvre l'éditeur. */
  function brouillonDeCommande(agenceId: string, fournisseurId: string, articleId: string, quantite: number, prixUnitaire: number, apres?: (d: typeof data) => typeof data) {
    const id = nouvelId("cf");
    const f = fournisseur(fournisseurId)!;
    const c: CommandeFournisseur = {
      id, numero: numeroSuivant("BC", agenceId, data.commandesFournisseurs), agenceId, fournisseurId, date: TODAY, livraisonPrevue: addDays(TODAY, f.delaiJours),
      lignes: [{ id: nouvelId("la"), articleId, quantite, prixUnitaire, recu: 0, projetId: null }], montant: quantite * prixUnitaire,
      statut: "Brouillon", validations: [], creePar: user!.nom, note: "", confirmeeLe: null,
    };
    maj((d) => {
      const suite = { ...d, commandesFournisseurs: [...d.commandesFournisseurs, c] };
      return apres ? apres(suite) : suite;
    });
    router.push(`/achats/commandes/${id}`);
  }

  const colDemandes: Colonne<DemandeAchat>[] = [
    { id: "numero", titre: "Demande", cellule: (d) => <span className="whitespace-nowrap font-medium text-slate-900">{d.numero}</span>, valeur: (d) => d.numero },
    {
      id: "article", titre: "Article", valeur: (d) => article(d.articleId)?.nom ?? "",
      cellule: (d) => (<><span className="block text-slate-900">{article(d.articleId)?.nom}</span><span className="font-mono text-xs text-slate-500">{article(d.articleId)?.ref}</span></>),
    },
    ...useColonneAgence<DemandeAchat>(),
    { id: "quantite", titre: "Quantité", cellule: (d) => `${nombre(d.quantite)} ${article(d.articleId)?.unite ?? ""}`, valeur: (d) => d.quantite, droite: true },
    { id: "origine", titre: "Origine", cellule: (d) => <Badge>{d.origine}</Badge>, valeur: (d) => d.origine, secondaire: true },
    { id: "date", titre: "Date", cellule: (d) => date(d.date), valeur: (d) => d.date, secondaire: true },
    { id: "statut", titre: "Statut", cellule: (d) => <Badge>{d.statut}</Badge>, valeur: (d) => d.statut },
    {
      id: "actions", titre: "", droite: true,
      cellule: (d) =>
        d.statut === "À valider" ? (
          <Bouton variante="secondaire" taille="sm" onClick={() => { maj((x) => ({ ...x, demandesAchat: x.demandesAchat.map((y) => (y.id === d.id ? { ...y, statut: "Validée" as const } : y)) })); toast(`Demande ${d.numero} validée.`); }}>Valider</Bouton>
        ) : d.statut === "Validée" ? (
          <Bouton variante="secondaire" taille="sm" onClick={() => {
            const a = article(d.articleId)!;
            const f = data.fournisseurs.find((x) => x.categoriesArticles.includes(a.categorie)) ?? data.fournisseurs[0];
            brouillonDeCommande(d.agenceId, f.id, a.id, d.quantite, a.prixAchat, (x) => ({ ...x, demandesAchat: x.demandesAchat.map((y) => (y.id === d.id ? { ...y, statut: "Commandée" as const } : y)) }));
          }}>Commander</Bouton>
        ) : null,
    },
  ];

  const colPrix: Colonne<DemandePrix>[] = [
    { id: "numero", titre: "Demande de prix", cellule: (r) => <span className="whitespace-nowrap font-medium text-slate-900">{r.numero}</span>, valeur: (r) => r.numero },
    { id: "article", titre: "Article", cellule: (r) => `${nombre(r.quantite)} × ${article(r.articleId)?.nom}`, valeur: (r) => article(r.articleId)?.nom ?? "" },
    ...useColonneAgence<DemandePrix>(),
    { id: "limite", titre: "Réponse avant le", cellule: (r) => <span className={cn(r.statut === "Ouverte" && r.dateLimite < TODAY && "font-medium text-rose-700")}>{date(r.dateLimite)}</span>, valeur: (r) => r.dateLimite, secondaire: true },
    { id: "reponses", titre: "Réponses", cellule: (r) => `${r.reponses.length} / ${r.fournisseurIds.length}`, valeur: (r) => r.reponses.length, droite: true },
    {
      id: "meilleur", titre: "Meilleur prix", droite: true, valeur: (r) => Math.min(...r.reponses.map((x) => x.prixUnitaire), Infinity),
      cellule: (r) => (r.reponses.length ? nombre(Math.min(...r.reponses.map((x) => x.prixUnitaire))) : "—"),
    },
    { id: "statut", titre: "Statut", cellule: (r) => <Badge ton={r.statut === "Ouverte" ? "bleu" : "neutre"}>{r.statut}</Badge>, valeur: (r) => r.statut },
  ];

  const colCommandes: Colonne<CommandeFournisseur>[] = [
    { id: "numero", titre: "Commande", cellule: (c) => <span className="whitespace-nowrap font-medium text-slate-900">{c.numero}</span>, valeur: (c) => c.numero },
    { id: "fournisseur", titre: "Fournisseur", cellule: (c) => fournisseur(c.fournisseurId)?.nom, valeur: (c) => fournisseur(c.fournisseurId)?.nom ?? "" },
    ...useColonneAgence<CommandeFournisseur>(),
    { id: "date", titre: "Date", cellule: (c) => date(c.date), valeur: (c) => c.date, secondaire: true },
    { id: "livraison", titre: "Livraison prévue", cellule: (c) => date(c.livraisonPrevue), valeur: (c) => c.livraisonPrevue, secondaire: true },
    { id: "montant", titre: "Montant HT", cellule: (c) => app.argent(c.montant, c.agenceId), valeur: (c) => c.montant, droite: true },
    { id: "statut", titre: "Statut", cellule: (c) => <Badge ton={c.statut === "Brouillon" ? "neutre" : c.statut === "En validation" ? "ambre" : c.statut === "Refusée" ? "rouge" : undefined}>{c.statut}</Badge>, valeur: (c) => c.statut },
    {
      id: "actions", titre: "", droite: true,
      cellule: (c) => peutValiderCommande(c, user!, app.dansScope) ? <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-accent-700"><AlertTriangle className="h-3.5 w-3.5" aria-hidden />À valider</span> : null,
    },
  ];

  const colFactures: Colonne<FactureFournisseur>[] = [
    { id: "numero", titre: "Facture fournisseur", cellule: (f) => <span className="whitespace-nowrap font-mono text-sm font-medium text-slate-900">{f.numero}</span>, valeur: (f) => f.numero },
    { id: "fournisseur", titre: "Fournisseur", cellule: (f) => fournisseur(f.fournisseurId)?.nom, valeur: (f) => fournisseur(f.fournisseurId)?.nom ?? "" },
    { id: "commande", titre: "Commande", cellule: (f) => data.commandesFournisseurs.find((c) => c.id === f.commandeId)?.numero, valeur: (f) => f.commandeId, secondaire: true },
    { id: "date", titre: "Reçue le", cellule: (f) => date(f.date), valeur: (f) => f.date, secondaire: true },
    { id: "montant", titre: "Montant HT", cellule: (f) => app.argent(f.montant, f.agenceId), valeur: (f) => f.montant, droite: true },
    { id: "statut", titre: "Contrôle", cellule: (f) => <Badge ton={f.statut === "Conforme" ? "vert" : f.statut === "Écart" ? "rouge" : "ambre"}>{f.statut}</Badge>, valeur: (f) => f.statut },
  ];

  const colFournisseurs: Colonne<Fournisseur>[] = [
    { id: "nom", titre: "Fournisseur", cellule: (f) => (<><span className="block font-medium text-slate-900">{f.nom}</span><span className="text-xs text-slate-500">{f.contact} · {f.email}</span></>), valeur: (f) => f.nom },
    { id: "categorie", titre: "Catégorie", cellule: (f) => f.categorie, valeur: (f) => f.categorie },
    { id: "ville", titre: "Ville", cellule: (f) => f.ville, valeur: (f) => f.ville, secondaire: true },
    { id: "delai", titre: "Délai moyen", cellule: (f) => `${f.delaiJours} j`, valeur: (f) => f.delaiJours, droite: true },
    {
      id: "note", titre: "Évaluation", valeur: (f) => f.note, droite: true,
      cellule: (f) => (<span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-accent-400 text-accent-400" aria-hidden />{f.note.toFixed(1).replace(".", ",")}</span>),
    },
    {
      id: "portail", titre: "Portail", secondaire: true, valeur: (f) => (data.utilisateurs.some((u) => u.fournisseurId === f.id) ? 1 : 0),
      cellule: (f) => (data.utilisateurs.some((u) => u.fournisseurId === f.id && u.actif) ? <Badge ton="vert">Activé</Badge> : <span className="text-xs text-slate-400">Non invité</span>),
    },
    { id: "actions", titre: "", droite: true, cellule: (f) => <Bouton variante="discret" taille="sm" icone={Pencil} aria-label={`Modifier ${f.nom}`} onClick={(e) => { e.stopPropagation(); setFournisseurEdite(f); }} /> },
  ];

  return (
    <>
      <EnTete
        titre="Achats"
        description="Demandes, consultations de prix, commandes, réceptions et factures fournisseurs."
        action={
          <>
            {onglet === "fournisseurs" && <Bouton variante="secondaire" icone={Plus} onClick={() => setFournisseurEdite("nouveau")}>Fournisseur</Bouton>}
            <Bouton variante="secondaire" icone={Plus} onClick={() => setFormDP(true)}>Demande de prix</Bouton>
            <Bouton variante="secondaire" icone={Plus} onClick={() => setFormDA(true)}>Demande d&apos;achat</Bouton>
            <Bouton icone={Plus} onClick={() => router.push("/achats/commandes/nouvelle")}>Nouvelle commande</Bouton>
          </>
        }
      />

      {aValider.length > 0 && (
        <button type="button" onClick={() => { setOnglet("commandes"); setStatutCde("En validation"); }}
          className="mb-5 flex w-full items-center gap-3 rounded-2xl bg-accent-50 px-4 py-3 text-left text-sm text-accent-700 ring-1 ring-inset ring-accent-100 hover:bg-accent-100">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1"><strong>{aValider.length} commande{aValider.length > 1 ? "s" : ""}</strong> attend{aValider.length > 1 ? "ent" : ""} votre validation.</span>
          <span className="font-medium underline underline-offset-2">Voir</span>
        </button>
      )}

      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        onglets={[
          { id: "commandes", libelle: "Commandes", compte: app.filtrer(data.commandesFournisseurs).filter((c) => !["Reçue", "Refusée"].includes(c.statut)).length },
          { id: "demandes", libelle: "Demandes d'achat", compte: app.filtrer(data.demandesAchat).filter((d) => d.statut === "À valider").length },
          { id: "prix", libelle: "Demandes de prix", compte: prix.filter((r) => r.statut === "Ouverte").length },
          { id: "factures", libelle: "Factures fournisseurs", compte: facturesF.filter((f) => f.statut !== "Conforme").length },
          { id: "fournisseurs", libelle: "Fournisseurs", compte: data.fournisseurs.length },
        ]}
      />

      {onglet === "commandes" && (
        <Tableau
          lignes={commandes} colonnes={colCommandes} cle={(c) => c.id} exportNom="commandes-fournisseurs" onLigne={(c) => router.push(`/achats/commandes/${c.id}`)}
          texte={(c) => `${c.numero} ${fournisseur(c.fournisseurId)?.nom}`} rechercher="Rechercher une commande ou un fournisseur…"
          filtres={<Filtre libelle="Statut" valeur={statutCde} onChange={setStatutCde} options={["Brouillon", "En validation", "Envoyée", "Confirmée", "Reçue partiellement", "Reçue", "Refusée"]} />}
          vide={{ titre: "Aucune commande", action: <Bouton icone={Plus} onClick={() => router.push("/achats/commandes/nouvelle")}>Nouvelle commande</Bouton> }}
        />
      )}
      {onglet === "demandes" && (
        <Tableau
          lignes={demandes} colonnes={colDemandes} cle={(d) => d.id} exportNom="demandes-achat"
          texte={(d) => `${d.numero} ${article(d.articleId)?.nom} ${article(d.articleId)?.ref}`} rechercher="Rechercher une demande ou un article…"
          filtres={<Filtre libelle="Statut" valeur={statut} onChange={setStatut} options={["À valider", "Validée", "Commandée"]} />}
          vide={{ titre: "Aucune demande d'achat", texte: "Aucun article n'est sous son seuil dans ce périmètre." }}
        />
      )}
      {onglet === "prix" && (
        <Tableau
          lignes={prix} colonnes={colPrix} cle={(r) => r.id} onLigne={setRfq}
          texte={(r) => `${r.numero} ${article(r.articleId)?.nom}`} rechercher="Rechercher une demande de prix…"
          vide={{ titre: "Aucune demande de prix", texte: "Consultez plusieurs fournisseurs avant de commander.", action: <Bouton icone={Plus} onClick={() => setFormDP(true)}>Demande de prix</Bouton> }}
        />
      )}
      {onglet === "factures" && (
        <Tableau
          lignes={facturesF} colonnes={colFactures} cle={(f) => f.id} onLigne={setFf} exportNom="factures-fournisseurs"
          texte={(f) => `${f.numero} ${fournisseur(f.fournisseurId)?.nom}`} rechercher="Rechercher une facture…"
          vide={{ titre: "Aucune facture fournisseur", texte: "Les fournisseurs déposent leurs factures depuis leur portail." }}
        />
      )}
      {onglet === "fournisseurs" && (
        <Tableau
          lignes={data.fournisseurs} colonnes={colFournisseurs} cle={(f) => f.id} exportNom="fournisseurs" onLigne={setFournisseurEdite}
          texte={(f) => `${f.nom} ${f.categorie} ${f.ville} ${f.contact}`} rechercher="Rechercher un fournisseur…"
        />
      )}

      {/* Comparaison des réponses à une demande de prix */}
      <Modale titre={rfq ? `Demande de prix ${rfq.numero}` : ""} ouverte={!!rfq} onFermer={() => setRfq(null)} large>
        {rfq && (() => {
          const r = data.demandesPrix.find((x) => x.id === rfq.id) ?? rfq;
          const a = article(r.articleId)!;
          const meilleur = r.reponses.length ? Math.min(...r.reponses.map((x) => x.prixUnitaire)) : null;
          return (
            <>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Definition libelle="Article">{a.nom}</Definition>
                <Definition libelle="Quantité">{nombre(r.quantite)} {a.unite}</Definition>
                <Definition libelle="Agence">{app.nomAgence(r.agenceId)}</Definition>
                <Definition libelle="Réponse avant le">{date(r.dateLimite)}</Definition>
              </dl>
              <h3 className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Fournisseurs consultés</h3>
              <ul className="space-y-2">
                {r.fournisseurIds.map((fid) => {
                  const rep = r.reponses.find((x) => x.fournisseurId === fid);
                  const f = fournisseur(fid)!;
                  const retenu = r.retenu === fid;
                  return (
                    <li key={fid} className={cn("flex flex-wrap items-center gap-3 rounded-2xl border p-4", retenu ? "border-brand-500 bg-brand-50" : "border-slate-200")}>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900">{f.nom}</p>
                        <p className="text-sm text-slate-500">{rep ? `Réponse du ${date(rep.date)}${rep.commentaire ? ` · « ${rep.commentaire} »` : ""}` : "Pas encore de réponse"}</p>
                      </div>
                      {rep && (
                        <div className="text-right">
                          <p className="font-display text-xl font-semibold tabular-nums text-slate-900">{nombre(rep.prixUnitaire)} <span className="text-xs font-sans text-slate-500">FCFA HT / u</span></p>
                          <p className="text-xs text-slate-500">livraison en {rep.delaiJours} j · total {nombre(rep.prixUnitaire * r.quantite)}</p>
                        </div>
                      )}
                      {rep && rep.prixUnitaire === meilleur && <Badge ton="vert">Meilleur prix</Badge>}
                      {rep && r.statut === "Ouverte" && (
                        <Bouton taille="sm" icone={Check} onClick={() => {
                          setRfq(null);
                          brouillonDeCommande(r.agenceId, fid, r.articleId, r.quantite, rep.prixUnitaire, (d) => ({ ...d, demandesPrix: d.demandesPrix.map((x) => (x.id === r.id ? { ...x, statut: "Clôturée" as const, retenu: fid } : x)) }));
                          toast(`${f.nom} retenu. Commande créée en brouillon.`);
                        }}>Retenir</Bouton>
                      )}
                      {retenu && <Badge ton="vert">Retenu</Badge>}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 text-xs text-slate-500">Prix d&apos;achat de référence : {nombre(a.prixAchat)} FCFA HT.</p>
            </>
          );
        })()}
      </Modale>

      {/* Contrôle d'une facture fournisseur */}
      <Modale titre={ff ? `Facture ${ff.numero}` : ""} ouverte={!!ff} onFermer={() => setFf(null)}>
        {ff && (() => {
          const f = data.facturesFournisseurs.find((x) => x.id === ff.id) ?? ff;
          const c = data.commandesFournisseurs.find((x) => x.id === f.commandeId);
          const attendu = c ? c.lignes.reduce((s, l) => s + l.recu * l.prixUnitaire, 0) : 0;
          const ecart = f.montant - attendu;
          const fixer = (statut: FactureFournisseur["statut"], msg: string) => {
            maj((d) => ({ ...d, facturesFournisseurs: d.facturesFournisseurs.map((x) => (x.id === f.id ? { ...x, statut } : x)) }));
            toast(msg);
            setFf(null);
          };
          return (
            <>
              <dl className="grid grid-cols-2 gap-4">
                <Definition libelle="Fournisseur">{fournisseur(f.fournisseurId)?.nom}</Definition>
                <Definition libelle="Commande">{c?.numero}</Definition>
                <Definition libelle="Reçue le">{date(f.date)}</Definition>
                <Definition libelle="Échéance">{date(f.echeance)}</Definition>
                <Definition libelle="Pièce jointe"><span className="font-mono text-xs">{f.fichier}</span></Definition>
              </dl>
              <div className="mt-6 space-y-2 rounded-2xl bg-slate-50 p-4 text-sm">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Rapprochement commande et réception</p>
                <div className="flex justify-between"><span>Montant facturé HT</span><span className="tabular-nums">{nombre(f.montant)}</span></div>
                <div className="flex justify-between"><span>Valeur des quantités reçues</span><span className="tabular-nums">{nombre(attendu)}</span></div>
                <div className={cn("flex justify-between border-t border-slate-200 pt-2 font-semibold", ecart === 0 ? "text-brand-700" : "text-rose-700")}>
                  <span>Écart</span><span className="tabular-nums">{ecart === 0 ? "Aucun" : `${ecart > 0 ? "+" : ""}${nombre(ecart)} FCFA`}</span>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">La lecture automatique des factures et le rapprochement à 3 voies arrivent après le MVP.</p>
              <div className="mt-5 flex justify-end gap-2">
                <Bouton variante="danger" onClick={() => fixer("Écart", "Écart signalé au fournisseur.")}>Signaler un écart</Bouton>
                <Bouton icone={Check} onClick={() => fixer("Conforme", "Facture validée, transmise pour paiement.")}>Valider la facture</Bouton>
              </div>
            </>
          );
        })()}
      </Modale>

      <FormulaireModale
        titre="Nouvelle demande d'achat" ouverte={formDA} onFermer={() => setFormDA(false)} libelleValider="Créer la demande"
        champs={[
          { nom: "articleId", libelle: "Article", type: "choix", options: data.articles.map((a) => ({ valeur: a.id, libelle: `${a.ref} · ${a.nom}` })) },
          { nom: "quantite", libelle: "Quantité", type: "nombre" },
          champAgence,
        ]}
        onValider={(v) => {
          const numero = numeroSuivant("DA", v.agenceId, data.demandesAchat);
          maj((d) => ({
            ...d,
            demandesAchat: [{ id: nouvelId("da"), numero, agenceId: v.agenceId, articleId: v.articleId, quantite: Number(v.quantite), origine: "Manuelle" as const, statut: "À valider" as const, date: TODAY, demandeur: user!.nom }, ...d.demandesAchat],
          }));
          setFormDA(false);
          setOnglet("demandes");
          toast(`Demande ${numero} créée, en attente de validation.`);
        }}
      />

      <Modale titre="Nouvelle demande de prix" ouverte={formDP} onFermer={() => setFormDP(false)}>
        {formDP && (
          <FormDemandePrix
            onAnnuler={() => setFormDP(false)}
            onValider={(r) => {
              const numero = numeroSuivant("DP", r.agenceId, data.demandesPrix);
              maj((d) => ({ ...d, demandesPrix: [{ ...r, id: nouvelId("dp"), numero }, ...d.demandesPrix] }));
              setFormDP(false);
              setOnglet("prix");
              toast(`Demande ${numero} envoyée à ${r.fournisseurIds.length} fournisseur${r.fournisseurIds.length > 1 ? "s" : ""}.`);
            }}
          />
        )}
      </Modale>
      <FicheFournisseur fournisseur={fournisseurEdite} onFermer={() => setFournisseurEdite(null)} />
    </>
  );
}

function FormDemandePrix({ onValider, onAnnuler }: { onValider: (r: Omit<DemandePrix, "id" | "numero">) => void; onAnnuler: () => void }) {
  const app = useApp();
  const { data } = app;
  const [articleId, setArticleId] = useState(data.articles[0].id);
  const [quantite, setQuantite] = useState("");
  const [agenceId, setAgenceId] = useState(app.agenceParDefaut);
  const [limite, setLimite] = useState(addDays(TODAY, 5));
  const a = data.articles.find((x) => x.id === articleId)!;
  const proposes = data.fournisseurs.filter((f) => f.categoriesArticles.includes(a.categorie));
  const [choisis, setChoisis] = useState<string[]>(() => proposes.map((f) => f.id));
  const [soumis, setSoumis] = useState(false);
  const q = Number(quantite);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setSoumis(true);
        if (!(q > 0) || choisis.length === 0) return;
        onValider({ agenceId, articleId, quantite: q, date: TODAY, dateLimite: limite, fournisseurIds: choisis, reponses: [], statut: "Ouverte", retenu: null });
      }}
      className="space-y-4"
    >
      <ChampLibre libelle="Article">
        <select value={articleId} onChange={(e) => { setArticleId(e.target.value); const na = data.articles.find((x) => x.id === e.target.value)!; setChoisis(data.fournisseurs.filter((f) => f.categoriesArticles.includes(na.categorie)).map((f) => f.id)); }} className={cn(CLASSE_CHAMP, "border-slate-300")}>
          {data.articles.map((x) => <option key={x.id} value={x.id}>{x.ref} · {x.nom}</option>)}
        </select>
      </ChampLibre>
      <div className="grid grid-cols-2 gap-3">
        <ChampLibre libelle="Quantité" erreur={soumis && !(q > 0) ? "Quantité supérieure à 0." : null}>
          <input inputMode="numeric" value={quantite} onChange={(e) => setQuantite(e.target.value.replace(/\D/g, ""))} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        <ChampLibre libelle="Réponse avant le">
          <input type="date" value={limite} min={TODAY} onChange={(e) => setLimite(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
      </div>
      <ChampLibre libelle="Agence">
        <select value={agenceId} onChange={(e) => setAgenceId(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")}>
          {app.agencesVisibles.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
        </select>
      </ChampLibre>
      <fieldset>
        <legend className="text-sm font-medium text-slate-800">Fournisseurs consultés</legend>
        <div className="mt-1.5 space-y-1.5">
          {data.fournisseurs.map((f) => (
            <label key={f.id} className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={choisis.includes(f.id)} onChange={(e) => setChoisis((c) => (e.target.checked ? [...c, f.id] : c.filter((x) => x !== f.id)))} className="h-4 w-4 accent-[var(--color-brand-700)]" />
              <span className="text-slate-800">{f.nom}</span>
              {proposes.includes(f) && <span className="text-xs text-brand-700">suggéré</span>}
            </label>
          ))}
        </div>
        {soumis && choisis.length === 0 && <p className="mt-1.5 text-xs font-medium text-rose-700">Choisissez au moins un fournisseur.</p>}
      </fieldset>
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit">Envoyer la demande</Bouton>
      </div>
    </form>
  );
}
