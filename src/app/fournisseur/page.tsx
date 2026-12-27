"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FileUp, Inbox, LogOut, PackageCheck, Send, Upload } from "lucide-react";
import { TODAY, addDays, date, nombre } from "@/lib/format";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { CommandeFournisseur, DemandePrix } from "@/lib/types";
import { Avatar, Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, EtatVide, Indicateur, Marque, Modale, Onglets, Progression, cn } from "@/components/ui";

type Onglet = "prix" | "commandes" | "factures";

export default function PortailFournisseur() {
  const app = useApp();
  const { pret, user, data, maj, toast } = app;
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>("prix");
  const [repondre, setRepondre] = useState<DemandePrix | null>(null);
  const [confirmer, setConfirmer] = useState<CommandeFournisseur | null>(null);
  const [depot, setDepot] = useState(false);

  useEffect(() => {
    if (pret && !user) router.replace("/login");
    else if (pret && user && !user.externe) router.replace("/tableau-de-bord");
  }, [pret, user, router]);

  if (!pret || !user?.fournisseurId) return <div className="min-h-dvh bg-ivory" />;

  const fid = user.fournisseurId;
  const f = data.fournisseurs.find((x) => x.id === fid)!;
  const article = (id: string) => data.articles.find((a) => a.id === id)!;
  const demandes = data.demandesPrix.filter((r) => r.fournisseurIds.includes(fid)).sort((a, b) => b.date.localeCompare(a.date));
  const aRepondre = demandes.filter((r) => r.statut === "Ouverte" && !r.reponses.some((x) => x.fournisseurId === fid));
  const commandes = data.commandesFournisseurs.filter((c) => c.fournisseurId === fid && !["Brouillon", "En validation", "Refusée"].includes(c.statut)).sort((a, b) => b.date.localeCompare(a.date));
  const aConfirmer = commandes.filter((c) => c.statut === "Envoyée");
  const factures = data.facturesFournisseurs.filter((x) => x.fournisseurId === fid).sort((a, b) => b.date.localeCompare(a.date));
  const facturables = commandes.filter((c) => c.lignes.some((l) => l.recu > 0) && !factures.some((x) => x.commandeId === c.id));

  return (
    <div className="min-h-dvh bg-ivory">
      <header className="motif text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-5 sm:px-8">
          <Marque clair />
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-accent-300 ring-1 ring-inset ring-white/15">Portail fournisseurs</span>
          <div className="ml-auto flex items-center gap-3">
            <Avatar nom={user.nom} ton="fonce" />
            <div className="hidden text-sm sm:block">
              <p className="font-medium">{user.nom}</p>
              <p className="text-xs text-brand-200/80">{f.nom}</p>
            </div>
            <button type="button" onClick={() => app.deconnecter()} aria-label="Se déconnecter" className="rounded-full p-2 text-brand-100 hover:bg-white/10"><LogOut className="h-4 w-4" aria-hidden /></button>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-8 pt-4 sm:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-300">Espace de {f.nom}</p>
          <h1 className="mt-2 font-display text-3xl font-medium sm:text-4xl">Bonjour {user.nom.split(" ")[0]}.</h1>
          <p className="mt-1 text-sm text-brand-100/80">Répondez aux demandes de prix, confirmez les commandes et déposez vos factures, sans e-mail ni relance.</p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div className="mb-7 grid gap-4 sm:grid-cols-3">
          <Indicateur libelle="Demandes de prix à traiter" valeur={`${aRepondre.length}`} icone={Inbox} alerte={aRepondre.length > 0} />
          <Indicateur libelle="Commandes à confirmer" valeur={`${aConfirmer.length}`} icone={PackageCheck} alerte={aConfirmer.length > 0} />
          <Indicateur libelle="Livraisons à facturer" valeur={`${facturables.length}`} icone={FileUp} />
        </div>

        <Onglets
          valeur={onglet}
          onChange={setOnglet}
          onglets={[
            { id: "prix", libelle: "Demandes de prix", compte: aRepondre.length },
            { id: "commandes", libelle: "Commandes", compte: aConfirmer.length },
            { id: "factures", libelle: "Factures", compte: factures.length },
          ]}
        />

        {onglet === "prix" && (
          demandes.length === 0 ? <Carte><EtatVide titre="Aucune demande de prix" /></Carte> : (
            <ul className="grid gap-4 md:grid-cols-2">
              {demandes.map((r) => {
                const a = article(r.articleId);
                const rep = r.reponses.find((x) => x.fournisseurId === fid);
                const ouverte = r.statut === "Ouverte" && r.dateLimite >= TODAY;
                return (
                  <li key={r.id}>
                    <Carte className="flex h-full flex-col p-6">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-mono text-xs text-slate-500">{r.numero}</p>
                        <Badge ton={rep ? "vert" : ouverte ? "ambre" : "neutre"}>{rep ? "Répondu" : ouverte ? "À répondre" : r.statut === "Clôturée" ? "Clôturée" : "Expirée"}</Badge>
                      </div>
                      <p className="mt-2 font-display text-xl font-semibold text-slate-900">{nombre(r.quantite)} × {a.nom}</p>
                      <p className="text-sm text-slate-500">Livraison à l&apos;agence de {data.agences.find((x) => x.id === r.agenceId)?.ville} · réponse avant le {date(r.dateLimite)}</p>
                      {rep && (
                        <p className="mt-4 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
                          Votre offre : <strong>{nombre(rep.prixUnitaire)} FCFA HT</strong> l&apos;unité, livraison en {rep.delaiJours} jours.
                          {r.retenu === fid && <strong className="block">Offre retenue : une commande va vous être adressée.</strong>}
                        </p>
                      )}
                      <div className="mt-auto pt-5">
                        {ouverte && <Bouton taille="sm" icone={Send} onClick={() => setRepondre(r)}>{rep ? "Modifier mon offre" : "Répondre"}</Bouton>}
                      </div>
                    </Carte>
                  </li>
                );
              })}
            </ul>
          )
        )}

        {onglet === "commandes" && (
          commandes.length === 0 ? <Carte><EtatVide titre="Aucune commande" /></Carte> : (
            <ul className="space-y-3">
              {commandes.map((c) => {
                const q = c.lignes.reduce((s, l) => s + l.quantite, 0);
                const r = c.lignes.reduce((s, l) => s + l.recu, 0);
                return (
                  <li key={c.id}>
                    <Carte className="grid gap-4 p-5 md:grid-cols-[1fr_12rem_auto] md:items-center">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono font-semibold text-slate-900">{c.numero}</p>
                          <Badge>{c.statut}</Badge>
                        </div>
                        <p className="mt-1 text-sm text-slate-600">{c.lignes.map((l) => `${nombre(l.quantite)} × ${article(l.articleId).nom}`).join(" · ")}</p>
                        <p className="text-xs text-slate-500">Agence de {data.agences.find((x) => x.id === c.agenceId)?.ville} · livraison souhaitée le {date(c.livraisonPrevue)} · {nombre(c.montant)} FCFA HT</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">{nombre(r)} / {nombre(q)} livrés</p>
                        <div className="mt-1.5"><Progression valeur={r / q} /></div>
                      </div>
                      <div className="flex justify-end">
                        {c.statut === "Envoyée" ? <Bouton taille="sm" icone={Check} onClick={() => setConfirmer(c)}>Confirmer</Bouton>
                          : <span className="text-xs text-slate-500">{c.confirmeeLe ? `Confirmée le ${date(c.confirmeeLe)}` : ""}</span>}
                      </div>
                    </Carte>
                  </li>
                );
              })}
            </ul>
          )
        )}

        {onglet === "factures" && (
          <>
            <div className="mb-4 flex justify-end">
              <Bouton icone={Upload} disabled={facturables.length === 0} onClick={() => setDepot(true)}>Déposer une facture</Bouton>
            </div>
            {factures.length === 0 ? <Carte><EtatVide titre="Aucune facture déposée" texte="Déposez votre facture dès qu'une livraison a été réceptionnée." /></Carte> : (
              <Carte>
                <ul className="divide-y divide-slate-100">
                  {factures.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-3 px-6 py-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono font-semibold text-slate-900">{x.numero}</p>
                        <p className="text-xs text-slate-500">Commande {data.commandesFournisseurs.find((c) => c.id === x.commandeId)?.numero} · déposée le {date(x.date)} · échéance {date(x.echeance)}</p>
                      </div>
                      <p className="font-semibold tabular-nums text-slate-900">{nombre(x.montant)} FCFA HT</p>
                      <Badge ton={x.statut === "Conforme" ? "vert" : x.statut === "Écart" ? "rouge" : "ambre"}>{x.statut === "Conforme" ? "Validée · en paiement" : x.statut === "Écart" ? "Écart à justifier" : "En contrôle"}</Badge>
                    </li>
                  ))}
                </ul>
              </Carte>
            )}
          </>
        )}
      </main>

      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {app.toasts.map((t) => (
          <div key={t.id} className="toast-in pointer-events-auto rounded-full bg-ink px-5 py-3 text-sm text-white shadow-xl ring-1 ring-white/10">{t.message}</div>
        ))}
      </div>

      <Modale titre={repondre ? `Votre offre · ${repondre.numero}` : ""} ouverte={!!repondre} onFermer={() => setRepondre(null)}>
        {repondre && (
          <FormOffre
            r={repondre}
            fid={fid}
            onAnnuler={() => setRepondre(null)}
            onValider={(prixUnitaire, delaiJours, commentaire) => {
              maj((d) => ({
                ...d,
                demandesPrix: d.demandesPrix.map((x) => x.id !== repondre.id ? x : {
                  ...x, reponses: [...x.reponses.filter((y) => y.fournisseurId !== fid), { fournisseurId: fid, prixUnitaire, delaiJours, commentaire, date: TODAY }],
                }),
              }));
              setRepondre(null);
              toast("Offre envoyée. L'acheteur est notifié.");
            }}
          />
        )}
      </Modale>

      <Modale titre={confirmer ? `Confirmer ${confirmer.numero}` : ""} ouverte={!!confirmer} onFermer={() => setConfirmer(null)}>
        {confirmer && (
          <FormConfirmation
            c={confirmer}
            onAnnuler={() => setConfirmer(null)}
            onValider={(livraison) => {
              maj((d) => ({ ...d, commandesFournisseurs: d.commandesFournisseurs.map((x) => (x.id === confirmer.id ? { ...x, statut: "Confirmée" as const, confirmeeLe: TODAY, livraisonPrevue: livraison } : x)) }));
              setConfirmer(null);
              toast("Commande confirmée. L'agence connaît votre date de livraison.");
            }}
          />
        )}
      </Modale>

      <Modale titre="Déposer une facture" ouverte={depot} onFermer={() => setDepot(false)}>
        {depot && (
          <FormDepot
            commandes={facturables}
            onAnnuler={() => setDepot(false)}
            onValider={(commandeId, numero, montant, fichier) => {
              const c = data.commandesFournisseurs.find((x) => x.id === commandeId)!;
              maj((d) => ({ ...d, facturesFournisseurs: [{ id: nouvelId("ff"), numero, fournisseurId: fid, commandeId, agenceId: c.agenceId, date: TODAY, echeance: addDays(TODAY, 45), montant, fichier, statut: "À contrôler" as const }, ...d.facturesFournisseurs] }));
              setDepot(false);
              toast("Facture déposée. Elle est en cours de contrôle.");
            }}
          />
        )}
      </Modale>
    </div>
  );
}

function FormOffre({ r, fid, onValider, onAnnuler }: { r: DemandePrix; fid: string; onValider: (p: number, d: number, c: string) => void; onAnnuler: () => void }) {
  const existante = r.reponses.find((x) => x.fournisseurId === fid);
  const [prix, setPrix] = useState(existante ? String(existante.prixUnitaire) : "");
  const [delai, setDelai] = useState(existante ? String(existante.delaiJours) : "");
  const [commentaire, setCommentaire] = useState(existante?.commentaire ?? "");
  const [soumis, setSoumis] = useState(false);
  const p = Number(prix.replace(/\D/g, ""));
  const d = Number(delai);
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setSoumis(true); if (p > 0 && d > 0) onValider(p, d, commentaire.trim()); }} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <ChampLibre libelle="Prix unitaire HT (FCFA)" erreur={soumis && !(p > 0) ? "Indiquez un prix." : null}>
          <input inputMode="numeric" value={prix} onChange={(e) => setPrix(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300 tabular-nums")} />
        </ChampLibre>
        <ChampLibre libelle="Délai de livraison (jours)" erreur={soumis && !(d > 0) ? "Indiquez un délai." : null}>
          <input inputMode="numeric" value={delai} onChange={(e) => setDelai(e.target.value.replace(/\D/g, ""))} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
      </div>
      {p > 0 && <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">Total de l&apos;offre : <strong className="text-slate-900">{nombre(p * r.quantite)} FCFA HT</strong></p>}
      <ChampLibre libelle="Commentaire (facultatif)">
        <input value={commentaire} onChange={(e) => setCommentaire(e.target.value)} placeholder="Ex. prix ferme 30 jours, garantie 10 ans" className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit" icone={Send}>Envoyer l&apos;offre</Bouton>
      </div>
    </form>
  );
}

function FormConfirmation({ c, onValider, onAnnuler }: { c: CommandeFournisseur; onValider: (livraison: string) => void; onAnnuler: () => void }) {
  const [livraison, setLivraison] = useState(c.livraisonPrevue);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onValider(livraison); }} className="space-y-4">
      <p className="text-sm text-slate-600">En confirmant, vous vous engagez sur les quantités, les prix et la date de livraison ci-dessous.</p>
      <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm">Montant : <strong>{nombre(c.montant)} FCFA HT</strong>{c.note && <span className="block text-slate-600">Consignes : {c.note}</span>}</p>
      <ChampLibre libelle="Date de livraison confirmée">
        <input type="date" value={livraison} min={TODAY} onChange={(e) => setLivraison(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit" icone={Check}>Confirmer la commande</Bouton>
      </div>
    </form>
  );
}

function FormDepot({ commandes, onValider, onAnnuler }: { commandes: CommandeFournisseur[]; onValider: (commandeId: string, numero: string, montant: number, fichier: string) => void; onAnnuler: () => void }) {
  const [commandeId, setCommandeId] = useState(commandes[0]?.id ?? "");
  const c = commandes.find((x) => x.id === commandeId);
  const livre = c ? c.lignes.reduce((s, l) => s + l.recu * l.prixUnitaire, 0) : 0;
  const [numero, setNumero] = useState("");
  const [montant, setMontant] = useState(String(livre));
  const [fichier, setFichier] = useState("");
  const [soumis, setSoumis] = useState(false);
  const m = Number(montant.replace(/\D/g, ""));
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setSoumis(true); if (numero.trim() && m > 0 && fichier) onValider(commandeId, numero.trim(), m, fichier); }} className="space-y-4">
      <ChampLibre libelle="Commande facturée">
        <select value={commandeId} onChange={(e) => { setCommandeId(e.target.value); const nc = commandes.find((x) => x.id === e.target.value); setMontant(String(nc ? nc.lignes.reduce((s, l) => s + l.recu * l.prixUnitaire, 0) : 0)); }} className={cn(CLASSE_CHAMP, "border-slate-300")}>
          {commandes.map((x) => <option key={x.id} value={x.id}>{x.numero} · {date(x.date)}</option>)}
        </select>
      </ChampLibre>
      <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">Valeur des quantités réceptionnées : <strong className="text-slate-900">{nombre(livre)} FCFA HT</strong></p>
      <div className="grid grid-cols-2 gap-3">
        <ChampLibre libelle="N° de votre facture" erreur={soumis && !numero.trim() ? "Obligatoire." : null}>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="FA-2026-0412" className={cn(CLASSE_CHAMP, "border-slate-300 font-mono")} />
        </ChampLibre>
        <ChampLibre libelle="Montant HT (FCFA)" erreur={soumis && !(m > 0) ? "Obligatoire." : null}>
          <input inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300 tabular-nums")} />
        </ChampLibre>
      </div>
      <ChampLibre libelle="Facture au format PDF" erreur={soumis && !fichier ? "Joignez le PDF de votre facture." : null}>
        <input type="file" accept="application/pdf,image/*" onChange={(e) => setFichier(e.target.files?.[0]?.name ?? "")} className="block w-full rounded-xl border border-dashed border-slate-300 bg-paper p-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-brand-800" />
      </ChampLibre>
      {m > 0 && m !== livre && <p className="rounded-xl bg-accent-50 px-3 py-2 text-sm text-accent-700">Le montant diffère de la valeur réceptionnée : la facture sera contrôlée avant paiement.</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit" icone={Upload}>Déposer</Bouton>
      </div>
    </form>
  );
}
