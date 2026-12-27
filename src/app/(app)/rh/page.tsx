"use client";

import { useState } from "react";
import { Check, Pencil, Plus, X } from "lucide-react";
import { FicheSalarie } from "@/components/fiches";
import { deciderConge, demanderConge, etapesConge, peutDeciderConge, statutFeuille } from "@/lib/actions";
import { calculHeures } from "@/lib/calculs";
import { TODAY, addDays, date, dateCourte, decimal, fcfa, joursOuvres } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { Conge, Employe, FeuilleTemps, Pointage } from "@/lib/types";
import { useColonneAgence } from "@/components/agence";
import { GrilleTemps } from "@/components/feuille-temps";
import { Filtre, Tableau, type Colonne } from "@/components/tableau";
import { Avatar, Badge, Bouton, Carte, Definition, EnTete, Etapes, FormulaireModale, Indicateur, Modale, Onglets, cn } from "@/components/ui";
import { CalendarClock, Clock, Moon, Users } from "lucide-react";

type Onglet = "pointage" | "conges" | "temps" | "salaries" | "organigramme";
const duree = (h: number) => (h ? `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}` : "—");

export default function RessourcesHumaines() {
  const app = useApp();
  const { data, maj, toast, user } = app;
  const [onglet, setOnglet] = useState<Onglet>("conges");
  const [form, setForm] = useState(false);
  const [salarie, setSalarie] = useState<Employe | "nouveau" | null>(null);
  const [jour, setJour] = useState(TODAY);
  const [statutConge, setStatutConge] = useState("");
  const [departement, setDepartement] = useState("");
  const [detailConge, setDetailConge] = useState<Conge | null>(null);
  const [refus, setRefus] = useState<Conge | null>(null);
  const [feuille, setFeuille] = useState<FeuilleTemps | null>(null);
  const [rejet, setRejet] = useState(false);

  const voirTaux = app.droit("rh.taux");
  const employes = app.filtrer(data.employes);
  const employe = (id: string) => data.employes.find((e) => e.id === id);
  const conges = app.filtrer(data.conges).filter((c) => !statutConge || c.statut === statutConge);
  const aDecider = app.filtrer(data.conges).filter((c) => peutDeciderConge(c, user!, app.dansScope));
  const pointages = app.filtrer(data.pointages).filter((p) => p.date === jour);
  const jours = [...new Set(data.pointages.map((p) => p.date))].sort().reverse();
  const feuilles = app.filtrer(data.feuillesTemps).filter((f) => f.statut !== "Brouillon").sort((a, b) => b.semaine.localeCompare(a.semaine));
  const aValider = feuilles.filter((f) => f.statut === "Soumise");
  const peutValiderTemps = app.droit("temps.valider");

  function decider(c: Conge, approuve: boolean, motif = "") {
    maj((d) => deciderConge(d, c.id, approuve, user!.nom, motif));
    const nom = employe(c.employeId)?.nom;
    toast(!approuve ? `Congé de ${nom} refusé.` : c.etape === "Responsable" ? `Congé de ${nom} approuvé, transmis aux RH.` : `Congé de ${nom} approuvé définitivement.`);
    setDetailConge(null);
  }

  const actionsConge = (c: Conge) =>
    peutDeciderConge(c, user!, app.dansScope) ? (
      <span className="flex justify-end gap-1">
        <Bouton variante="danger" taille="sm" icone={X} aria-label={`Refuser le congé de ${employe(c.employeId)?.nom}`} onClick={(e) => { e.stopPropagation(); setRefus(c); }} />
        <Bouton variante="secondaire" taille="sm" icone={Check} onClick={(e) => { e.stopPropagation(); decider(c, true); }}>Approuver</Bouton>
      </span>
    ) : null;

  const colConges: Colonne<Conge>[] = [
    {
      id: "salarie", titre: "Salarié", valeur: (c) => employe(c.employeId)?.nom ?? "",
      cellule: (c) => <span className="flex items-center gap-2.5"><Avatar nom={employe(c.employeId)?.nom ?? "?"} taille="sm" /><span className="whitespace-nowrap font-medium text-slate-900">{employe(c.employeId)?.nom}</span></span>,
    },
    ...useColonneAgence<Conge>(),
    { id: "type", titre: "Type", cellule: (c) => c.type, valeur: (c) => c.type, secondaire: true },
    { id: "periode", titre: "Période", cellule: (c) => `${date(c.debut)} → ${date(c.fin)}`, valeur: (c) => c.debut },
    { id: "jours", titre: "Jours", cellule: (c) => c.jours, valeur: (c) => c.jours, droite: true },
    { id: "etape", titre: "Étape", cellule: (c) => (c.etape ? <span className="whitespace-nowrap text-sm text-slate-600">Attente {c.etape === "RH" ? "RH" : "responsable"}</span> : "—"), valeur: (c) => c.etape ?? "" },
    { id: "statut", titre: "Statut", cellule: (c) => <Badge>{c.statut}</Badge>, valeur: (c) => c.statut },
    { id: "actions", titre: "", droite: true, cellule: actionsConge },
  ];

  const colPointages: Colonne<Pointage>[] = [
    {
      id: "salarie", titre: "Salarié", valeur: (p) => employe(p.employeId)?.nom ?? "",
      cellule: (p) => (<><span className="block font-medium text-slate-900">{employe(p.employeId)?.nom}</span><span className="text-xs text-slate-500">{employe(p.employeId)?.poste}</span></>),
    },
    ...useColonneAgence<Pointage>(),
    { id: "entree", titre: "Entrée", cellule: (p) => <span className={cn(p.entree > "08:00" && "font-medium text-accent-700")}>{p.entree}</span>, valeur: (p) => p.entree, droite: true },
    { id: "sortie", titre: "Sortie", cellule: (p) => p.sortie ?? <Badge ton="vert">En poste</Badge>, valeur: (p) => p.sortie ?? "", droite: true },
    { id: "heures", titre: "Heures", cellule: (p) => duree(p.heures), valeur: (p) => p.heures, droite: true },
    { id: "sup", titre: "Heures sup.", cellule: (p) => (p.heuresSup ? <span className="font-medium text-accent-700">+{duree(p.heuresSup)}</span> : "—"), valeur: (p) => p.heuresSup, droite: true, secondaire: true },
  ];

  const colFeuilles: Colonne<FeuilleTemps>[] = [
    {
      id: "salarie", titre: "Salarié", valeur: (f) => employe(f.employeId)?.nom ?? "",
      cellule: (f) => <span className="flex items-center gap-2.5"><Avatar nom={employe(f.employeId)?.nom ?? "?"} taille="sm" /><span className="whitespace-nowrap font-medium text-slate-900">{employe(f.employeId)?.nom}</span></span>,
    },
    ...useColonneAgence<FeuilleTemps>(),
    { id: "semaine", titre: "Semaine", cellule: (f) => `${dateCourte(f.semaine)} → ${dateCourte(addDays(f.semaine, 6))}`, valeur: (f) => f.semaine },
    { id: "total", titre: "Heures", cellule: (f) => `${decimal(calculHeures(f, data.reglesTemps).total)} h`, valeur: (f) => calculHeures(f, data.reglesTemps).total, droite: true },
    {
      id: "sup", titre: "Heures sup.", droite: true, valeur: (f) => calculHeures(f, data.reglesTemps).sup,
      cellule: (f) => { const s = calculHeures(f, data.reglesTemps).sup; return s ? <span className="font-medium text-accent-700">+{decimal(s)} h</span> : "—"; },
    },
    { id: "nuit", titre: "Nuit", cellule: (f) => { const n = calculHeures(f, data.reglesTemps).nuit; return n ? `${decimal(n)} h` : "—"; }, valeur: (f) => calculHeures(f, data.reglesTemps).nuit, droite: true, secondaire: true },
    { id: "statut", titre: "Statut", cellule: (f) => <Badge ton={f.statut === "Validée" ? "vert" : f.statut === "Soumise" ? "ambre" : "rouge"}>{f.statut === "Soumise" ? "À valider" : f.statut}</Badge>, valeur: (f) => f.statut },
  ];

  const colSalaries: Colonne<Employe>[] = [
    { id: "nom", titre: "Salarié", cellule: (e) => <span className="flex items-center gap-2.5"><Avatar nom={e.nom} taille="sm" /><span className="whitespace-nowrap font-medium text-slate-900">{e.nom}</span></span>, valeur: (e) => e.nom },
    { id: "poste", titre: "Poste", cellule: (e) => e.poste, valeur: (e) => e.poste },
    { id: "departement", titre: "Département", cellule: (e) => e.departement, valeur: (e) => e.departement, secondaire: true },
    ...useColonneAgence<Employe>(),
    { id: "contrat", titre: "Contrat", cellule: (e) => e.contrat, valeur: (e) => e.contrat, secondaire: true },
    ...(voirTaux ? [{ id: "taux", titre: "Taux horaire", cellule: (e: Employe) => fcfa(e.tauxHoraire), valeur: (e: Employe) => e.tauxHoraire, droite: true, secondaire: true } satisfies Colonne<Employe>] : []),
    { id: "statut", titre: "Aujourd'hui", cellule: (e) => <Badge>{e.statut}</Badge>, valeur: (e) => e.statut },
    { id: "actions", titre: "", droite: true, cellule: (e) => <Bouton variante="discret" taille="sm" icone={Pencil} aria-label={`Modifier ${e.nom}`} onClick={(ev) => { ev.stopPropagation(); setSalarie(e); }} /> },
  ];

  const tousPointages = app.filtrer(data.pointages).filter((p) => p.date === TODAY);
  const supSemaine = app.filtrer(data.pointages).filter((p) => p.date >= addDays(TODAY, -6)).reduce((s, p) => s + p.heuresSup, 0);

  return (
    <>
      <EnTete
        titre="Ressources humaines"
        description="Présences, congés, temps de travail et organisation des équipes."
        action={
          <>
            <Bouton variante="secondaire" icone={Plus} onClick={() => setSalarie("nouveau")}>Salarié</Bouton>
            <Bouton icone={Plus} onClick={() => setForm(true)}>Saisir un congé</Bouton>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur libelle="Présents aujourd'hui" valeur={`${employes.filter((e) => e.statut === "Présent").length}`} unite={`/ ${employes.length}`} icone={Users} jauge={employes.length ? employes.filter((e) => e.statut === "Présent").length / employes.length : 0} />
        <Indicateur libelle="Arrivées après 8 h" valeur={`${tousPointages.filter((p) => p.entree > "08:00").length}`} detail="aujourd'hui" icone={Clock} />
        <Indicateur libelle="Congés à traiter" valeur={`${aDecider.length}`} detail="à votre étape du circuit" icone={CalendarClock} alerte={aDecider.length > 0} />
        <Indicateur libelle="Heures sup. sur 7 jours" valeur={decimal(supSemaine)} unite="h" detail={`${aValider.length} feuilles de temps à valider`} icone={Moon} />
      </div>

      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        onglets={[
          { id: "conges", libelle: "Congés", compte: aDecider.length },
          { id: "temps", libelle: "Feuilles de temps", compte: aValider.length },
          { id: "pointage", libelle: "Pointage" },
          { id: "salaries", libelle: "Salariés", compte: employes.length },
          { id: "organigramme", libelle: "Organigramme" },
        ]}
      />

      {onglet === "conges" && (
        <>
          {aDecider.length > 0 && (
            <p className="mb-3 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-700 ring-1 ring-inset ring-accent-100">
              {aDecider.length} demande{aDecider.length > 1 ? "s attendent" : " attend"} votre décision. Cliquez sur une ligne pour voir le circuit complet.
            </p>
          )}
          <Tableau
            lignes={conges} colonnes={colConges} cle={(c) => c.id} exportNom="conges" onLigne={setDetailConge}
            texte={(c) => `${employe(c.employeId)?.nom} ${c.type}`} rechercher="Rechercher un salarié…"
            filtres={<Filtre libelle="Statut" valeur={statutConge} onChange={setStatutConge} options={["En attente", "Approuvé", "Refusé"]} />}
            vide={{ titre: "Aucune demande de congé" }}
          />
        </>
      )}

      {onglet === "temps" && (
        <Tableau
          lignes={feuilles} colonnes={colFeuilles} cle={(f) => f.id} exportNom="feuilles-de-temps" onLigne={setFeuille}
          texte={(f) => employe(f.employeId)?.nom ?? ""} rechercher="Rechercher un salarié…"
          vide={{ titre: "Aucune feuille de temps soumise", texte: "Les feuilles apparaissent ici dès que les salariés les soumettent depuis leur espace." }}
        />
      )}

      {onglet === "pointage" && (
        <Tableau
          lignes={pointages} colonnes={colPointages} cle={(p) => p.id} exportNom={`pointages-${jour}`}
          texte={(p) => `${employe(p.employeId)?.nom} ${employe(p.employeId)?.poste}`} rechercher="Rechercher un salarié…"
          filtres={
            <label>
              <span className="sr-only">Jour</span>
              <select value={jour} onChange={(e) => setJour(e.target.value)} className="h-9 rounded-full border border-slate-300 bg-paper px-3.5 text-sm text-slate-700">
                {jours.map((j) => <option key={j} value={j}>{j === TODAY ? "Aujourd'hui" : date(j)}</option>)}
              </select>
            </label>
          }
          vide={{ titre: "Aucun pointage ce jour-là" }}
        />
      )}

      {onglet === "salaries" && (
        <Tableau
          lignes={employes.filter((e) => !departement || e.departement === departement)} colonnes={colSalaries} cle={(e) => e.id} exportNom="salaries" onLigne={setSalarie}
          texte={(e) => `${e.nom} ${e.poste} ${e.departement} ${e.matricule}`} rechercher="Rechercher un salarié ou un poste…"
          filtres={<Filtre libelle="Département" valeur={departement} onChange={setDepartement} options={[...new Set(data.employes.map((e) => e.departement))].sort()} />}
        />
      )}

      {onglet === "organigramme" && <Organigramme />}

      <FicheSalarie employe={salarie} onFermer={() => setSalarie(null)} />

      {/* Détail d'un congé */}
      <Modale titre="Demande de congé" ouverte={!!detailConge} onFermer={() => setDetailConge(null)} large>
        {detailConge && (() => {
          const c = data.conges.find((x) => x.id === detailConge.id) ?? detailConge;
          const e = employe(c.employeId)!;
          const chevauchements = data.conges.filter((x) => x.id !== c.id && x.statut !== "Refusé" && x.agenceId === c.agenceId && x.debut <= c.fin && x.fin >= c.debut && employe(x.employeId)?.departement === e.departement);
          return (
            <>
              <div className="flex items-center gap-3">
                <Avatar nom={e.nom} taille="lg" />
                <div>
                  <p className="font-display text-xl font-semibold text-slate-900">{e.nom}</p>
                  <p className="text-sm text-slate-500">{e.poste} · {app.nomAgence(e.agenceId)}</p>
                </div>
                <span className="ml-auto"><Badge>{c.statut}</Badge></span>
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Definition libelle="Type">{c.type}</Definition>
                <Definition libelle="Période">{date(c.debut)} → {date(c.fin)}</Definition>
                <Definition libelle="Jours ouvrés">{c.jours}</Definition>
                <Definition libelle="Motif">{c.motif || "—"}</Definition>
              </dl>
              <h3 className="mb-3 mt-7 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Circuit de validation</h3>
              <div className="overflow-x-auto"><Etapes etapes={etapesConge(c)} /></div>
              {c.historique.some((h) => h.decision.startsWith("Refusé")) && (
                <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{c.historique.find((h) => h.decision.startsWith("Refusé"))!.decision}</p>
              )}
              {chevauchements.length > 0 && (
                <p className="mt-4 rounded-xl bg-accent-50 px-3 py-2 text-sm text-accent-700">
                  Absences simultanées dans le département {e.departement} : {chevauchements.map((x) => employe(x.employeId)?.nom).join(", ")}.
                </p>
              )}
              {peutDeciderConge(c, user!, app.dansScope) && (
                <div className="mt-6 flex justify-end gap-2">
                  <Bouton variante="danger" onClick={() => setRefus(c)}>Refuser</Bouton>
                  <Bouton icone={Check} onClick={() => decider(c, true)}>Approuver{c.etape === "Responsable" ? " et transmettre aux RH" : ""}</Bouton>
                </div>
              )}
            </>
          );
        })()}
      </Modale>

      <FormulaireModale
        titre="Refuser la demande" ouverte={!!refus} onFermer={() => setRefus(null)} libelleValider="Confirmer le refus"
        champs={[{ nom: "motif", libelle: "Motif communiqué au salarié", placeholder: "Ex. période de forte activité" }]}
        onValider={(v) => { if (refus) decider(refus, false, v.motif.trim()); setRefus(null); }}
      />

      {/* Feuille de temps à valider */}
      <Modale titre="Feuille de temps" ouverte={!!feuille} onFermer={() => setFeuille(null)} large>
        {feuille && (() => {
          const f = data.feuillesTemps.find((x) => x.id === feuille.id) ?? feuille;
          const e = employe(f.employeId)!;
          return (
            <>
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <Avatar nom={e.nom} />
                <div>
                  <p className="font-semibold text-slate-900">{e.nom}</p>
                  <p className="text-sm text-slate-500">Semaine du {date(f.semaine)}</p>
                </div>
                <span className="ml-auto"><Badge ton={f.statut === "Validée" ? "vert" : f.statut === "Soumise" ? "ambre" : "rouge"}>{f.statut}</Badge></span>
              </div>
              <GrilleTemps feuille={f} employe={e} editable={false} />
              {f.statut === "Soumise" && peutValiderTemps && app.dansScope(f.agenceId) && f.employeId !== user?.employeId && (
                <div className="mt-6 flex justify-end gap-2">
                  <Bouton variante="danger" onClick={() => setRejet(true)}>Renvoyer pour correction</Bouton>
                  <Bouton icone={Check} onClick={() => { maj((d) => statutFeuille(d, f.id, "Validée")); toast(`Feuille de ${e.nom} validée.`); setFeuille(null); }}>Valider</Bouton>
                </div>
              )}
            </>
          );
        })()}
      </Modale>

      <FormulaireModale
        titre="Renvoyer pour correction" ouverte={rejet} onFermer={() => setRejet(false)} libelleValider="Renvoyer"
        champs={[{ nom: "commentaire", libelle: "Ce qu'il faut corriger", placeholder: "Ex. heures du jeudi à imputer au projet clinique" }]}
        onValider={(v) => { if (feuille) { maj((d) => statutFeuille(d, feuille.id, "Rejetée", v.commentaire.trim())); toast("Feuille renvoyée au salarié."); } setRejet(false); setFeuille(null); }}
      />

      <FormulaireModale
        titre="Saisir un congé pour un salarié" ouverte={form} onFermer={() => setForm(false)} libelleValider="Envoyer la demande"
        champs={[
          { nom: "employeId", libelle: "Salarié", type: "choix", options: employes.map((e) => ({ valeur: e.id, libelle: `${e.nom} · ${e.poste}` })) },
          { nom: "type", libelle: "Type de congé", type: "choix", options: ["Congé annuel", "Congé maladie", "Permission exceptionnelle", "Congé sans solde"].map((t) => ({ valeur: t, libelle: t })) },
          { nom: "debut", libelle: "Premier jour", type: "date", defaut: addDays(TODAY, 7) },
          { nom: "fin", libelle: "Dernier jour", type: "date", defaut: addDays(TODAY, 9) },
          { nom: "motif", libelle: "Motif", requis: false },
        ]}
        onValider={(v) => {
          if (v.fin < v.debut || joursOuvres(v.debut, v.fin) === 0) {
            toast("La période doit contenir au moins un jour ouvré.", "info");
            return;
          }
          maj((d) => demanderConge(d, v.employeId, v.type, v.debut, v.fin, v.motif));
          setForm(false);
          setOnglet("conges");
          toast("Demande enregistrée et placée dans le circuit de validation.");
        }}
      />
    </>
  );
}

/** Organigramme : direction de l'agence, puis un bloc par département. */
function Organigramme() {
  const app = useApp();
  const { data } = app;
  const agences = app.agencesVisibles.filter((a) => app.dansPerimetre(a.id));
  return (
    <div className="space-y-6">
      {agences.map((a) => {
        const equipe = data.employes.filter((e) => e.agenceId === a.id);
        const directeur = equipe.find((e) => e.nom === a.responsable) ?? equipe[0];
        const departements = [...new Set(equipe.filter((e) => e !== directeur).map((e) => e.departement))].sort();
        return (
          <Carte key={a.id} className="p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-slate-900">{a.nom}</h2>
              <p className="text-sm text-slate-500">{equipe.length} salariés · {departements.length} départements</p>
            </div>
            {directeur && (
              <div className="mt-6 flex flex-col items-center">
                <div className="flex items-center gap-3 rounded-2xl bg-brand-700 px-5 py-3 text-white shadow-card">
                  <Avatar nom={directeur.nom} ton="fonce" />
                  <div>
                    <p className="font-semibold">{directeur.nom}</p>
                    <p className="text-xs text-accent-300">{directeur.poste}</p>
                  </div>
                </div>
                <span aria-hidden className="h-6 w-px bg-slate-300" />
              </div>
            )}
            <div className="relative grid gap-4 border-t border-slate-300 pt-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {departements.map((dep) => {
                const membres = equipe.filter((e) => e.departement === dep && e !== directeur);
                return (
                  <section key={dep} className="relative rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200/70">
                    <span aria-hidden className="absolute -top-6 left-1/2 h-6 w-px bg-slate-300" />
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-700">{dep} <span className="text-slate-400">· {membres.length}</span></h3>
                    <ul className="mt-3 space-y-2.5">
                      {membres.map((m) => (
                        <li key={m.id} className="flex items-center gap-2.5">
                          <Avatar nom={m.nom} taille="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">{m.nom}</p>
                            <p className="truncate text-xs text-slate-500">{m.poste}</p>
                          </div>
                          <span aria-label={m.statut} title={m.statut} className={cn("ml-auto h-2 w-2 shrink-0 rounded-full", m.statut === "Présent" ? "bg-brand-500" : m.statut === "En congé" ? "bg-accent-400" : "bg-rose-400")} />
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </Carte>
        );
      })}
    </div>
  );
}
