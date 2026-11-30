"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check, PackageCheck, Save, Send, Trash2, X } from "lucide-react";
import { deciderCommande, peutValiderCommande, receptionner, soumettreCommande } from "@/lib/actions";
import { NIVEAUX_VALIDATION, circuitAchat, seuilsDe, totalAchat, tvaDe } from "@/lib/calculs";
import { TODAY, addDays, date, nombre } from "@/lib/format";
import { nouvelId, numeroSuivant } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { CommandeFournisseur, LigneAchat } from "@/lib/types";
import { Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, Definition, Etapes, EtatVide, FormulaireModale, Modale, Progression, Retour, TitreCarte, cn } from "@/components/ui";

const PETIT = "h-10 w-full rounded-lg border border-slate-300 bg-paper px-2.5 text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";

export default function PageCommande() {
  const { id } = useParams<{ id: string }>();
  const app = useApp();
  const { data, user } = app;
  const existante = data.commandesFournisseurs.find((c) => c.id === id);

  if (id !== "nouvelle" && !existante) {
    return (
      <>
        <Retour href="/achats">Achats</Retour>
        <Carte><EtatVide titre="Commande introuvable" texte="Cette commande n'existe pas ou a été supprimée." /></Carte>
      </>
    );
  }
  if (existante && !app.agencesVisibles.some((a) => a.id === existante.agenceId)) {
    return <Carte><EtatVide titre="Accès refusé" texte="Cette commande appartient à une agence hors de votre périmètre." /></Carte>;
  }
  if (!existante || existante.statut === "Brouillon") {
    return (
      <EditeurCommande
        key={existante?.id ?? "nouvelle"}
        initiale={existante ?? {
          id: "", numero: "", agenceId: app.agenceParDefaut, fournisseurId: data.fournisseurs[0].id, date: TODAY, livraisonPrevue: addDays(TODAY, data.fournisseurs[0].delaiJours),
          lignes: [], montant: 0, statut: "Brouillon", validations: [], creePar: user!.nom, note: "", confirmeeLe: null,
        }}
      />
    );
  }
  return <DetailCommande c={existante} />;
}

/* ---------- Édition d'un bon de commande ---------- */

function EditeurCommande({ initiale }: { initiale: CommandeFournisseur }) {
  const app = useApp();
  const { data, maj, toast } = app;
  const router = useRouter();
  const [c, setC] = useState(initiale);
  const [soumis, setSoumis] = useState(false);
  const f = data.fournisseurs.find((x) => x.id === c.fournisseurId)!;
  const montant = totalAchat(c.lignes);
  const seuils = seuilsDe(data, c.agenceId);
  const TVA = tvaDe(data, c.agenceId);
  const filiale = app.filiale(c.agenceId);
  const circuit = circuitAchat(montant, seuils);
  const projets = data.projets.filter((p) => p.agenceId === c.agenceId && p.statut !== "Terminé");

  const majLigne = (lid: string, patch: Partial<LigneAchat>) => setC((x) => ({ ...x, lignes: x.lignes.map((l) => (l.id === lid ? { ...l, ...patch } : l)) }));
  const erreurs = [
    c.lignes.length === 0 && "Ajoutez au moins une ligne.",
    c.lignes.some((l) => !(l.quantite > 0) || !(l.prixUnitaire > 0)) && "Chaque ligne doit avoir une quantité et un prix.",
  ].filter(Boolean) as string[];

  function sauver(soumettre: boolean) {
    setSoumis(true);
    if (erreurs.length) return;
    const cid = c.id || nouvelId("cf");
    const finale: CommandeFournisseur = { ...c, id: cid, numero: c.numero || numeroSuivant("BC", c.agenceId, data.commandesFournisseurs), montant };
    if (soumettre) {
      maj((d) => soumettreCommande(d, finale));
      toast(circuit.length ? `Commande ${finale.numero} soumise : ${circuit.map((v) => v.libelle).join(" puis ")}.` : `Commande ${finale.numero} envoyée à ${f.nom}.`);
    } else {
      maj((d) => ({ ...d, commandesFournisseurs: d.commandesFournisseurs.some((x) => x.id === cid) ? d.commandesFournisseurs.map((x) => (x.id === cid ? finale : x)) : [...d.commandesFournisseurs, finale] }));
      toast("Brouillon enregistré.");
    }
    router.replace(`/achats/commandes/${cid}`);
    if (!soumettre) setC(finale);
  }

  return (
    <>
      <Retour href="/achats">Achats</Retour>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">{c.numero ? `Bon de commande ${c.numero}` : "Nouveau bon de commande"}</p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900">{f.nom}</h1>
          <p className="mt-2 text-sm text-slate-500"><Badge>Brouillon</Badge> <span className="ml-1">créé par {c.creePar}</span></p>
        </div>
        <div className="flex gap-2">
          {c.id && (
            <Bouton variante="danger" icone={Trash2} onClick={() => {
              if (!window.confirm("Supprimer ce brouillon de commande ?")) return;
              maj((d) => ({ ...d, commandesFournisseurs: d.commandesFournisseurs.filter((x) => x.id !== c.id) }));
              toast("Brouillon supprimé.");
              router.push("/achats");
            }}>Supprimer</Bouton>
          )}
          <Bouton variante="secondaire" icone={Save} onClick={() => sauver(false)}>Enregistrer</Bouton>
          <Bouton icone={Send} onClick={() => sauver(true)}>{circuit.length ? "Soumettre à validation" : "Envoyer au fournisseur"}</Bouton>
        </div>
      </div>

      {soumis && erreurs.length > 0 && (
        <div role="alert" className="mb-5 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-inset ring-rose-100">{erreurs.map((e) => <p key={e}>{e}</p>)}</div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_21rem]">
        <div className="space-y-6">
          <Carte className="grid gap-4 p-6 sm:grid-cols-3">
            <ChampLibre libelle="Fournisseur">
              <select value={c.fournisseurId} onChange={(e) => { const nf = data.fournisseurs.find((x) => x.id === e.target.value)!; setC({ ...c, fournisseurId: nf.id, livraisonPrevue: addDays(TODAY, nf.delaiJours) }); }} className={cn(CLASSE_CHAMP, "border-slate-300")}>
                {data.fournisseurs.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
              </select>
            </ChampLibre>
            <ChampLibre libelle="Agence de livraison">
              <select value={c.agenceId} onChange={(e) => setC({ ...c, agenceId: e.target.value, lignes: c.lignes.map((l) => ({ ...l, projetId: null })) })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
                {app.agencesVisibles.map((a) => <option key={a.id} value={a.id}>{a.nom}</option>)}
              </select>
            </ChampLibre>
            <ChampLibre libelle="Livraison souhaitée" aide={`Délai habituel : ${f.delaiJours} jours`}>
              <input type="date" value={c.livraisonPrevue} min={TODAY} onChange={(e) => setC({ ...c, livraisonPrevue: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
            </ChampLibre>
          </Carte>

          <Carte>
            <TitreCarte titre="Articles commandés" aide="Imputez une ligne à un projet pour suivre son coût réel." />
            <div className="mt-4 hidden grid-cols-[minmax(0,1fr)_5.5rem_8rem_minmax(0,12rem)_7.5rem_2.5rem] gap-2 border-b border-slate-200 px-6 pb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 lg:grid">
              <span>Article</span><span className="text-right">Qté</span><span className="text-right">Prix unit. HT</span><span>Projet imputé</span><span className="text-right">Total HT</span><span />
            </div>
            <ul className="divide-y divide-slate-100">
              {c.lignes.map((l) => {
                const a = data.articles.find((x) => x.id === l.articleId)!;
                return (
                  <li key={l.id} className="grid grid-cols-2 gap-2 px-6 py-3 lg:grid-cols-[minmax(0,1fr)_5.5rem_8rem_minmax(0,12rem)_7.5rem_2.5rem] lg:items-center">
                    <div className="col-span-2 min-w-0 lg:col-span-1">
                      <p className="truncate text-sm font-medium text-slate-900">{a.nom}</p>
                      <p className="font-mono text-xs text-slate-500">{a.ref} · référence {nombre(a.prixAchat)} FCFA</p>
                    </div>
                    <label><span className="text-[10px] uppercase text-slate-500 lg:sr-only">Quantité</span>
                      <input inputMode="numeric" value={l.quantite || ""} onChange={(e) => majLigne(l.id, { quantite: Number(e.target.value.replace(/\D/g, "")) })} className={cn(PETIT, "text-right")} />
                    </label>
                    <label><span className="text-[10px] uppercase text-slate-500 lg:sr-only">Prix unitaire HT</span>
                      <input inputMode="numeric" value={l.prixUnitaire ? nombre(l.prixUnitaire) : ""} onChange={(e) => majLigne(l.id, { prixUnitaire: Number(e.target.value.replace(/\D/g, "")) })} className={cn(PETIT, "text-right")} />
                    </label>
                    <label className="col-span-2 lg:col-span-1"><span className="text-[10px] uppercase text-slate-500 lg:sr-only">Projet imputé</span>
                      <select value={l.projetId ?? ""} onChange={(e) => majLigne(l.id, { projetId: e.target.value || null })} className={PETIT}>
                        <option value="">Stock (aucun projet)</option>
                        {projets.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.nom}</option>)}
                      </select>
                    </label>
                    <p className="text-right text-sm font-semibold tabular-nums text-slate-900">{nombre(l.quantite * l.prixUnitaire)}</p>
                    <div className="flex justify-end"><Bouton variante="discret" taille="sm" icone={Trash2} aria-label={`Retirer ${a.nom}`} onClick={() => setC({ ...c, lignes: c.lignes.filter((x) => x.id !== l.id) })} /></div>
                  </li>
                );
              })}
            </ul>
            {c.lignes.length === 0 && <p className="px-6 py-8 text-center text-sm text-slate-500">Ajoutez les articles à commander.</p>}
            <div className="border-t border-slate-200/80 px-6 py-4">
              <label className="block sm:max-w-md">
                <span className="sr-only">Ajouter un article</span>
                <select value="" onChange={(e) => {
                  const a = data.articles.find((x) => x.id === e.target.value);
                  if (a) setC({ ...c, lignes: [...c.lignes, { id: nouvelId("la"), articleId: a.id, quantite: 1, prixUnitaire: a.prixAchat, recu: 0, projetId: null }] });
                }} className="h-10 w-full rounded-full border border-slate-300 bg-paper px-4 text-sm">
                  <option value="">+ Ajouter un article…</option>
                  <optgroup label={`Catalogue habituel de ${f.nom}`}>
                    {data.articles.filter((a) => f.categoriesArticles.includes(a.categorie)).map((a) => <option key={a.id} value={a.id}>{a.ref} · {a.nom}</option>)}
                  </optgroup>
                  <optgroup label="Autres articles">
                    {data.articles.filter((a) => !f.categoriesArticles.includes(a.categorie)).map((a) => <option key={a.id} value={a.id}>{a.ref} · {a.nom}</option>)}
                  </optgroup>
                </select>
              </label>
            </div>
          </Carte>

          <Carte className="p-6">
            <ChampLibre libelle="Instructions pour le fournisseur (facultatif)">
              <textarea rows={2} value={c.note} onChange={(e) => setC({ ...c, note: e.target.value })} placeholder="Ex. livraison au quai 2, prévenir 24 h avant" className={cn(CLASSE_CHAMP, "h-auto border-slate-300 py-2.5")} />
            </ChampLibre>
          </Carte>
        </div>

        <aside className="space-y-6 xl:sticky xl:top-24 xl:self-start">
          <Carte className="p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">Montant</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600"><dt>Total HT</dt><dd className="tabular-nums">{nombre(montant)}</dd></div>
              <div className="flex justify-between text-slate-600"><dt>TVA récupérable</dt><dd className="tabular-nums">{nombre(montant * TVA)}</dd></div>
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
                <dt className="font-semibold text-slate-900">Total TTC</dt>
                <dd className="font-display text-3xl font-semibold tabular-nums text-slate-900">{nombre(montant * (1 + TVA))}</dd>
              </div>
            </dl>
          </Carte>
          <Carte className="p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">Circuit de validation</h2>
            <p className="mt-1 text-sm text-slate-500">Règles de la filiale {filiale?.pays}, montants HT en {filiale?.devise} :</p>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                { l: `Jusqu'à ${nombre(seuils.libre)}`, v: "envoi direct", actif: circuit.length === 0 },
                ...[seuils.agence, seuils.filiale, seuils.region].map((b, i) => ({ l: `Jusqu'à ${nombre(b)}`, v: NIVEAUX_VALIDATION.slice(0, i + 1).join(" → "), actif: circuit.length === i + 1 })),
                { l: "Au-delà", v: `… → ${NIVEAUX_VALIDATION[3]}`, actif: circuit.length === 4 },
              ].map((r) => (
                <li key={r.l} className={cn("flex justify-between gap-3 rounded-xl px-3 py-2", r.actif ? "bg-accent-50 font-medium text-accent-700 ring-1 ring-inset ring-accent-100" : "text-slate-500")}>
                  <span>{r.l}</span><span className="text-right">{r.v}</span>
                </li>
              ))}
            </ul>
          </Carte>
        </aside>
      </div>
    </>
  );
}

/* ---------- Commande soumise : validation, envoi, réception ---------- */

function DetailCommande({ c }: { c: CommandeFournisseur }) {
  const app = useApp();
  const { data, maj, toast, user } = app;
  const [refus, setRefus] = useState(false);
  const [reception, setReception] = useState(false);
  const f = data.fournisseurs.find((x) => x.id === c.fournisseurId)!;
  const aValider = peutValiderCommande(c, user!, app.dansScope);
  const receptions = data.receptions.filter((r) => r.commandeId === c.id);
  const factures = data.facturesFournisseurs.filter((x) => x.commandeId === c.id);
  const totalQ = c.lignes.reduce((s, l) => s + l.quantite, 0);
  const totalR = c.lignes.reduce((s, l) => s + l.recu, 0);
  const peutRecevoir = ["Envoyée", "Confirmée", "Reçue partiellement"].includes(c.statut) && (app.peut("stocks") || app.peut("magasin"));

  const etapes = [
    { libelle: "Création", detail: c.creePar, etat: "fait" as const },
    ...c.validations.map((v) => ({
      libelle: v.libelle, detail: v.par ? `${v.par} · ${date(v.date!)}` : "En attente",
      etat: v.statut === "Approuvé" ? ("fait" as const) : v.statut === "Refusé" ? ("refuse" as const) : c.validations.find((x) => x.statut === "En attente") === v ? ("encours" as const) : ("attente" as const),
    })),
    { libelle: "Confirmation fournisseur", detail: c.confirmeeLe ? date(c.confirmeeLe) : c.statut === "Envoyée" ? "En attente" : "—", etat: c.confirmeeLe ? ("fait" as const) : c.statut === "Envoyée" ? ("encours" as const) : ("attente" as const) },
    { libelle: "Réception", detail: totalR ? `${Math.round((totalR / totalQ) * 100)} % reçu` : "—", etat: c.statut === "Reçue" ? ("fait" as const) : totalR > 0 ? ("encours" as const) : ("attente" as const) },
  ];

  return (
    <>
      <Retour href="/achats">Achats</Retour>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">Bon de commande {c.numero}</p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-slate-900">{f.nom}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <Badge ton={c.statut === "En validation" ? "ambre" : c.statut === "Refusée" ? "rouge" : undefined}>{c.statut}</Badge>
            <span>{app.nomAgence(c.agenceId)} · du {date(c.date)} · livraison prévue le {date(c.livraisonPrevue)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {aValider && (
            <>
              <Bouton variante="danger" icone={X} onClick={() => setRefus(true)}>Refuser</Bouton>
              <Bouton icone={Check} onClick={() => { maj((d) => deciderCommande(d, c.id, true, user!.nom)); const suivants = c.validations.filter((v) => v.statut === "En attente"); toast(suivants.length > 1 ? `Commande approuvée, transmise au niveau suivant : ${suivants[1].libelle}.` : `Commande approuvée et envoyée à ${f.nom}.`); }}>
                Approuver ({aValider.libelle.toLowerCase()})
              </Bouton>
            </>
          )}
          {peutRecevoir && <Bouton icone={PackageCheck} onClick={() => setReception(true)}>Réceptionner</Bouton>}
        </div>
      </div>

      <Carte className="mb-6 overflow-x-auto p-6">
        <Etapes etapes={etapes} />
        {c.validations.some((v) => v.statut === "Refusé") && (
          <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">Refusée par {c.validations.find((v) => v.statut === "Refusé")!.par} : {c.validations.find((v) => v.statut === "Refusé")!.commentaire || "sans motif"}.</p>
        )}
      </Carte>

      <div className="grid gap-6 xl:grid-cols-[1fr_21rem]">
        <Carte>
          <TitreCarte titre="Articles" aide={`${nombre(totalR)} reçus sur ${nombre(totalQ)} commandés`} />
          <ul className="mt-4 divide-y divide-slate-100">
            {c.lignes.map((l) => {
              const a = data.articles.find((x) => x.id === l.articleId)!;
              const p = l.projetId && data.projets.find((x) => x.id === l.projetId);
              return (
                <li key={l.id} className="grid gap-x-6 gap-y-2 px-6 py-4 sm:grid-cols-[1fr_9rem_8rem]">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{a.nom}</p>
                    <p className="text-xs text-slate-500"><span className="font-mono">{a.ref}</span>{p && <> · imputé au projet <strong className="font-medium text-slate-700">{p.nom}</strong></>}</p>
                  </div>
                  <div>
                    <p className="text-sm tabular-nums text-slate-700">{nombre(l.recu)} / {nombre(l.quantite)} {a.unite}</p>
                    <div className="mt-1.5"><Progression valeur={l.recu / l.quantite} /></div>
                  </div>
                  <p className="text-right text-sm tabular-nums text-slate-900">{nombre(l.quantite * l.prixUnitaire)}</p>
                </li>
              );
            })}
          </ul>
          <div className="flex justify-between border-t border-slate-200 px-6 py-4 text-sm font-semibold">
            <span>Total HT</span><span className="tabular-nums">{nombre(c.montant)} FCFA</span>
          </div>
        </Carte>

        <aside className="space-y-6">
          <Carte className="p-6">
            <dl className="grid grid-cols-2 gap-4">
              <Definition libelle="Contact">{f.contact}</Definition>
              <Definition libelle="Téléphone">{f.telephone}</Definition>
              <Definition libelle="Créée par">{c.creePar}</Definition>
              <Definition libelle="Confirmée le">{c.confirmeeLe ? date(c.confirmeeLe) : "—"}</Definition>
            </dl>
            {c.note && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{c.note}</p>}
          </Carte>
          <Carte>
            <TitreCarte titre="Réceptions" />
            {receptions.length === 0 ? <p className="px-6 py-5 text-sm text-slate-500">Aucune réception.</p> : (
              <ul className="mt-3 divide-y divide-slate-100 pb-2">
                {receptions.map((r) => (
                  <li key={r.id} className="px-6 py-3 text-sm">
                    <p className="font-mono font-medium text-slate-900">{r.numero}</p>
                    <p className="text-xs text-slate-500">{date(r.date)} · {r.par} · {data.entrepots.find((e) => e.id === r.entrepotId)?.nom}</p>
                    <p className="text-xs text-slate-500">{r.lignes.reduce((s, l) => s + l.quantite, 0)} unités{r.lignes.some((l) => l.lot) && ` · lots ${r.lignes.filter((l) => l.lot).map((l) => l.lot).join(", ")}`}</p>
                  </li>
                ))}
              </ul>
            )}
          </Carte>
          {factures.length > 0 && (
            <Carte>
              <TitreCarte titre="Factures du fournisseur" />
              <ul className="mt-3 divide-y divide-slate-100 pb-2">
                {factures.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2 px-6 py-3 text-sm">
                    <span><span className="block font-mono">{x.numero}</span><span className="text-xs text-slate-500">{nombre(x.montant)} FCFA HT</span></span>
                    <Badge ton={x.statut === "Conforme" ? "vert" : x.statut === "Écart" ? "rouge" : "ambre"}>{x.statut}</Badge>
                  </li>
                ))}
              </ul>
            </Carte>
          )}
        </aside>
      </div>

      <FormulaireModale
        titre="Refuser la commande" ouverte={refus} onFermer={() => setRefus(false)} libelleValider="Confirmer le refus"
        champs={[{ nom: "motif", libelle: "Motif communiqué au demandeur", placeholder: "Ex. budget du trimestre atteint" }]}
        onValider={(v) => { maj((d) => deciderCommande(d, c.id, false, user!.nom, v.motif.trim())); toast("Commande refusée."); setRefus(false); }}
      />

      <Modale titre={`Réceptionner ${c.numero}`} ouverte={reception} onFermer={() => setReception(false)} large>
        {reception && <FormReception c={c} onFermer={() => setReception(false)} />}
      </Modale>
    </>
  );
}

function FormReception({ c, onFermer }: { c: CommandeFournisseur; onFermer: () => void }) {
  const { data, maj, toast, user } = useApp();
  const entrepots = data.entrepots.filter((e) => e.agenceId === c.agenceId);
  const [entrepotId, setEntrepotId] = useState(entrepots[0]?.id ?? "");
  const [lignes, setLignes] = useState(() =>
    c.lignes.filter((l) => l.recu < l.quantite).map((l, i) => {
      const a = data.articles.find((x) => x.id === l.articleId)!;
      return {
        ligneId: l.id, quantite: l.quantite - l.recu, max: l.quantite - l.recu,
        lot: a.suivi === "Lot" ? `L${TODAY.slice(2, 4)}${TODAY.slice(5, 7)}-${c.numero.slice(-3)}${i}` : null,
        peremption: a.conservation ? addDays(TODAY, a.conservation) : null,
      };
    }),
  );
  const total = lignes.reduce((s, l) => s + l.quantite, 0);
  const partielle = lignes.some((l) => l.quantite < l.max);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!total) return;
        maj((d) => receptionner(d, c.id, entrepotId, user!.nom, lignes));
        toast(partielle ? `Réception partielle enregistrée (${total} unités). Le reliquat reste attendu.` : `Commande ${c.numero} entièrement reçue.`);
        onFermer();
      }}
      className="space-y-5"
    >
      <ChampLibre libelle="Entrepôt de réception">
        <select value={entrepotId} onChange={(e) => setEntrepotId(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")}>
          {entrepots.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
        </select>
      </ChampLibre>
      <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
        {lignes.map((l, i) => {
          const ligne = c.lignes.find((x) => x.id === l.ligneId)!;
          const a = data.articles.find((x) => x.id === ligne.articleId)!;
          const maj1 = (patch: Partial<typeof l>) => setLignes((ls) => ls.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <li key={l.ligneId} className="grid gap-3 p-4 sm:grid-cols-[1fr_7rem]">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">{a.nom}</p>
                <p className="text-xs text-slate-500">Attendu : {nombre(l.max)} {a.unite} · suivi {a.suivi === "Aucun" ? "en quantité" : `par ${a.suivi.toLowerCase()}`}</p>
                {l.lot !== null && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <label className="text-xs text-slate-600">N° de lot
                      <input value={l.lot} onChange={(e) => maj1({ lot: e.target.value })} className={cn(PETIT, "mt-1 font-mono")} />
                    </label>
                    {l.peremption !== null && (
                      <label className="text-xs text-slate-600">Péremption
                        <input type="date" value={l.peremption} onChange={(e) => maj1({ peremption: e.target.value })} className={cn(PETIT, "mt-1")} />
                      </label>
                    )}
                  </div>
                )}
              </div>
              <label className="text-xs text-slate-600">Quantité reçue
                <input inputMode="numeric" value={l.quantite} onChange={(e) => maj1({ quantite: Math.min(l.max, Number(e.target.value.replace(/\D/g, ""))) })} className={cn(PETIT, "mt-1 text-right text-base font-semibold")} />
              </label>
            </li>
          );
        })}
      </ul>
      {partielle && <p className="rounded-xl bg-accent-50 px-3 py-2 text-sm text-accent-700">Réception partielle : la commande restera ouverte pour le reliquat.</p>}
      <div className="flex justify-end gap-2">
        <Bouton variante="secondaire" onClick={onFermer}>Annuler</Bouton>
        <Bouton type="submit" icone={PackageCheck} disabled={!total}>Valider la réception ({nombre(total)} unités)</Bouton>
      </div>
    </form>
  );
}

