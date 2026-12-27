"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarPlus, ChevronLeft, ChevronRight, Clock, LogIn, LogOut, Send, Smartphone, UserRound } from "lucide-react";
import { badger, demanderConge, enregistrerFeuille, etapesConge, statutFeuille } from "@/lib/actions";
import { soldeConges } from "@/lib/calculs";
import { TODAY, addDays, date, dateCourte, decimal, joursOuvres, lundiDe } from "@/lib/format";
import { useApp } from "@/lib/store";
import { GrilleTemps } from "@/components/feuille-temps";
import { Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, Etapes, EtatVide, Modale, Perimetre, TitreCarte, cn } from "@/components/ui";

const TYPES = ["Congé annuel", "Congé maladie", "Permission exceptionnelle", "Congé sans solde"];
const heureActuelle = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

export default function MonEspace() {
  const app = useApp();
  const { data, maj, toast, employe: e } = app;
  const [demande, setDemande] = useState(false);
  const [semaine, setSemaine] = useState(lundiDe(TODAY));

  if (!e) {
    return (
      <Carte>
        <EtatVide icone={UserRound} titre="Aucune fiche salarié" texte="Votre compte n'est rattaché à aucune fiche salarié. Demandez à l'administrateur de faire le lien." />
      </Carte>
    );
  }

  const pointage = data.pointages.find((p) => p.employeId === e.id && p.date === TODAY);
  const solde = soldeConges(e, data.conges);
  const mesConges = data.conges.filter((c) => c.employeId === e.id).sort((a, b) => b.historique[0].date.localeCompare(a.historique[0].date));
  const feuille = data.feuillesTemps.find((f) => f.employeId === e.id && f.semaine === semaine);
  const modifiable = !feuille || feuille.statut === "Brouillon" || feuille.statut === "Rejetée";
  const semainePassees = data.pointages.filter((p) => p.employeId === e.id && p.date >= lundiDe(TODAY));

  return (
    <>
      {/* En-tête personnel */}
      <section className="motif monte relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <div className="flex flex-wrap items-center gap-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent-400 font-display text-2xl font-semibold text-ink">
            {e.nom.split(" ").map((m) => m[0]).join("")}
          </span>
          <div className="min-w-0 flex-1">
            <Perimetre clair />
            <h1 className="mt-1.5 font-display text-3xl font-medium sm:text-4xl">{e.nom}</h1>
            <p className="mt-1 text-sm text-brand-100/80">{e.poste} · {e.departement} · {app.nomAgence(e.agenceId)} · matricule {e.matricule}</p>
          </div>
          <div className="w-full rounded-2xl bg-white/[0.07] p-4 ring-1 ring-inset ring-white/10 sm:w-auto sm:min-w-64">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-200/80">
              <Clock className="h-3.5 w-3.5" aria-hidden />Badgeage du jour
              <Link href="/badgeage" className="ml-auto inline-flex items-center gap-1 normal-case tracking-normal text-accent-300 underline-offset-2 hover:underline"><Smartphone className="h-3.5 w-3.5" aria-hidden />Sur le téléphone</Link>
            </p>
            <p className="mt-2 text-sm text-brand-50" aria-live="polite">
              {!pointage ? "Pas encore badgé aujourd'hui." : pointage.sortie ? `Journée terminée : ${pointage.entree} → ${pointage.sortie} (${decimal(pointage.heures)} h)` : `Entrée à ${pointage.entree}. Bonne journée !`}
            </p>
            <div className="mt-3">
              {!pointage ? (
                <button type="button" onClick={() => { const h = heureActuelle(); maj((d) => badger(d, e.id, h)); toast(`Entrée enregistrée à ${h}.`); }}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent-400 px-5 text-sm font-semibold text-ink hover:bg-accent-300">
                  <LogIn className="h-4 w-4" aria-hidden /> Badger l&apos;entrée
                </button>
              ) : !pointage.sortie ? (
                <button type="button" onClick={() => { const h = heureActuelle(); maj((d) => badger(d, e.id, h)); toast(`Sortie enregistrée à ${h}.`); }}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white/10 px-5 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 hover:bg-white/15">
                  <LogOut className="h-4 w-4" aria-hidden /> Badger la sortie
                </button>
              ) : (
                <p className="text-xs text-brand-200/80">{semainePassees.length} jour{semainePassees.length > 1 ? "s" : ""} pointé{semainePassees.length > 1 ? "s" : ""} cette semaine.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        {/* Congés */}
        <Carte>
          <TitreCarte titre="Mes congés" aide={`Année ${TODAY.slice(0, 4)} · congés annuels`} action={<Bouton taille="sm" icone={CalendarPlus} onClick={() => setDemande(true)}>Demander</Bouton>} />
          <div className="grid max-w-xl grid-cols-4 gap-2 px-6 pt-5">
            {[
              { l: "Acquis", v: solde.acquis },
              { l: "Pris", v: solde.pris },
              { l: "En attente", v: solde.enAttente },
              { l: "Restants", v: solde.restant, fort: true },
            ].map((x) => (
              <div key={x.l} className={cn("rounded-2xl p-3 text-center", x.fort ? "bg-brand-700 text-white" : "bg-slate-100")}>
                <p className={cn("font-display text-2xl font-semibold", !x.fort && "text-slate-900")}>{x.v}</p>
                <p className={cn("truncate text-[11px] font-medium", x.fort ? "text-accent-300" : "text-slate-500")}>{x.l}</p>
              </div>
            ))}
          </div>
          <h3 className="px-6 pb-2 pt-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Mes demandes</h3>
          {mesConges.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-slate-500">Aucune demande pour le moment.</p>
          ) : (
            <ul className="divide-y divide-slate-100 pb-2">
              {mesConges.slice(0, 5).map((c) => (
                <li key={c.id} className="px-6 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-slate-900">{c.type} · {c.jours} jour{c.jours > 1 ? "s" : ""}</p>
                    <Badge>{c.statut}</Badge>
                  </div>
                  <p className="text-sm text-slate-500">Du {date(c.debut)} au {date(c.fin)}{c.motif && ` · ${c.motif}`}</p>
                  <div className="mt-3 overflow-x-auto"><Etapes etapes={etapesConge(c)} /></div>
                </li>
              ))}
            </ul>
          )}
        </Carte>

        {/* Feuille de temps */}
        <Carte>
          <TitreCarte
            titre="Ma feuille de temps"
            aide={`Semaine du ${dateCourte(semaine)} au ${dateCourte(addDays(semaine, 6))}`}
            action={
              <div className="flex items-center gap-1">
                <Bouton variante="secondaire" taille="sm" icone={ChevronLeft} aria-label="Semaine précédente" onClick={() => setSemaine(addDays(semaine, -7))} />
                <Bouton variante="secondaire" taille="sm" icone={ChevronRight} aria-label="Semaine suivante" disabled={semaine >= lundiDe(TODAY)} onClick={() => setSemaine(addDays(semaine, 7))} />
              </div>
            }
          />
          <div className="p-6">
            {feuille && (
              <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
                <Badge ton={feuille.statut === "Validée" ? "vert" : feuille.statut === "Soumise" ? "bleu" : feuille.statut === "Rejetée" ? "rouge" : "neutre"}>{feuille.statut}</Badge>
                {feuille.statut === "Brouillon" && <span className="text-slate-500">Enregistrée automatiquement à chaque saisie.</span>}
                {feuille.statut === "Soumise" && <span className="text-slate-500">En attente de validation par votre responsable.</span>}
                {feuille.statut === "Rejetée" && <span className="text-rose-700">À corriger : {feuille.commentaire || "voir avec votre responsable."}</span>}
              </div>
            )}
            {!feuille && semaine < lundiDe(TODAY) ? (
              <p className="py-6 text-center text-sm text-slate-500">Aucune feuille de temps pour cette semaine.</p>
            ) : (
              <GrilleTemps
                feuille={feuille ?? { semaine, lignes: [], nuit: [0, 0, 0, 0, 0, 0, 0] }}
                employe={e}
                editable={modifiable}
                onChange={(lignes, nuit) => maj((d) => enregistrerFeuille(d, e.id, semaine, lignes, nuit))}
              />
            )}
            {feuille && modifiable && (
              <div className="mt-5 flex justify-end">
                <Bouton icone={Send} disabled={!feuille.lignes.some((l) => l.heures.some((h) => h > 0))} onClick={() => { maj((d) => statutFeuille(d, feuille.id, "Soumise")); toast("Feuille de temps envoyée pour validation."); }}>
                  Soumettre pour validation
                </Bouton>
              </div>
            )}
          </div>
        </Carte>
      </div>

      <Modale titre="Demander un congé" ouverte={demande} onFermer={() => setDemande(false)}>
        {demande && (
          <FormulaireConge
            restant={solde.restant}
            onAnnuler={() => setDemande(false)}
            onValider={(type, debut, fin, motif) => {
              maj((d) => demanderConge(d, e.id, type, debut, fin, motif));
              setDemande(false);
              toast("Demande envoyée. Vous serez notifié à chaque étape.");
            }}
          />
        )}
      </Modale>
    </>
  );
}

function FormulaireConge({ restant, onValider, onAnnuler }: { restant: number; onValider: (type: string, debut: string, fin: string, motif: string) => void; onAnnuler: () => void }) {
  const { data, employe } = useApp();
  const [type, setType] = useState(TYPES[0]);
  const [debut, setDebut] = useState(addDays(TODAY, 7));
  const [fin, setFin] = useState(addDays(TODAY, 11));
  const [motif, setMotif] = useState("");
  const [soumis, setSoumis] = useState(false);
  const jours = debut && fin && fin >= debut ? joursOuvres(debut, fin) : 0;
  const erreurDates = !debut || !fin ? "Indiquez les deux dates." : fin < debut ? "Le dernier jour doit suivre le premier." : jours === 0 ? "La période ne contient aucun jour ouvré." : null;
  const depasse = type === "Congé annuel" && jours > restant;
  const directeur = data.agences.find((a) => a.id === employe?.agenceId)?.responsable === employe?.nom;

  return (
    <form
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        setSoumis(true);
        if (erreurDates || depasse) return;
        onValider(type, debut, fin, motif.trim());
      }}
      className="space-y-4"
    >
      <ChampLibre libelle="Type de congé">
        <select value={type} onChange={(ev) => setType(ev.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")}>
          {TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </ChampLibre>
      <div className="grid grid-cols-2 gap-3">
        <ChampLibre libelle="Premier jour" erreur={soumis ? erreurDates : null}>
          <input type="date" value={debut} min={TODAY} onChange={(ev) => setDebut(ev.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        <ChampLibre libelle="Dernier jour">
          <input type="date" value={fin} min={debut} onChange={(ev) => setFin(ev.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
      </div>
      <ChampLibre libelle="Motif (facultatif)">
        <input value={motif} onChange={(ev) => setMotif(ev.target.value)} placeholder="Ex. vacances en famille" className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>

      <div className={cn("rounded-2xl p-4 text-sm", depasse ? "bg-rose-50 text-rose-800" : "bg-brand-50 text-brand-900")}>
        <p className="font-display text-2xl font-semibold">{jours} jour{jours > 1 ? "s" : ""} ouvré{jours > 1 ? "s" : ""}</p>
        <p className="mt-0.5">
          {depasse ? `Votre solde restant est de ${restant} jours.` : "Week-ends et jours fériés exclus."}
        </p>
        <p className="mt-2 text-xs opacity-80">
          Circuit de validation : {directeur ? "Ressources humaines" : "votre responsable, puis les Ressources humaines"}.
        </p>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit">Envoyer la demande</Bouton>
      </div>
    </form>
  );
}
