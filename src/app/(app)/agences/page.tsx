"use client";

import { useState } from "react";
import { Building2, MapPin, Pencil, Plus, Warehouse } from "lucide-react";
import { indicateurs } from "@/lib/calculs";
import { pct } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { Agence } from "@/lib/types";
import { Badge, Barres, Bouton, Carte, EnTete, FormulaireModale, TitreCarte } from "@/components/ui";

export default function Agences() {
  const app = useApp();
  const { data, maj, toast } = app;
  const [form, setForm] = useState(false);
  const [edition, setEdition] = useState<Agence | null>(null);
  const peutCreer = app.peut("groupe") || app.user!.perimetre.niveau !== "agence";

  const lignes = app.agencesAffichees.map((a) => ({
    agence: a, k: indicateurs(data, (id) => id === a.id, app.deviseVue), entrepots: data.entrepots.filter((e) => e.agenceId === a.id), filiale: app.filiale(a.id),
  }));
  const filiales = data.filiales.filter((f) => lignes.some((l) => l.filiale?.id === f.id));
  const filialesPossibles = data.filiales.filter((f) => data.agences.some((a) => a.filialeId === f.id && app.dansScope(a.id)) || app.user!.perimetre.niveau === "groupe");

  return (
    <>
      <EnTete
        titre="Agences"
        description="Chaque agence appartient à une filiale, donc à un pays, une devise et des règles fiscales. Les montants sont convertis dans la devise d'affichage."
        action={peutCreer ? <Bouton icone={Plus} onClick={() => setForm(true)}>Nouvelle agence</Bouton> : undefined}
      />

      {filiales.map((f) => (
        <section key={f.id} className="mb-8">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-display text-xl font-semibold text-slate-900">{f.pays}</h2>
            <span className="text-sm text-slate-500">{f.nom} · {f.devise} · TVA {pct(f.tva).replace(",0 ", " ")} · {data.regions.find((r) => r.id === f.regionId)?.nom}</span>
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {lignes.filter((l) => l.filiale?.id === f.id).map(({ agence: a, k, entrepots }) => (
              <li key={a.id}>
                <Carte className="h-full p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="rounded-lg bg-brand-50 p-2.5 text-brand-600"><Building2 className="h-5 w-5" aria-hidden /></span>
                      <div>
                        <h3 className="font-display text-xl font-semibold text-slate-900">{a.nom}</h3>
                        <p className="flex items-center gap-1 text-sm text-slate-500"><MapPin className="h-3.5 w-3.5" aria-hidden />{a.ville} · code {a.code}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {a.siege && <Badge ton="bleu">Siège</Badge>}
                      {peutCreer && <Bouton variante="discret" taille="sm" icone={Pencil} aria-label={`Modifier ${a.nom}`} onClick={() => setEdition(a)} />}
                    </div>
                  </div>
                  <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
                    <div><dt className="text-xs text-slate-500">Facturé</dt><dd className="font-display text-xl font-semibold text-slate-900">{app.totalCourt(k.ca)}</dd></div>
                    <div><dt className="text-xs text-slate-500">Stock</dt><dd className="font-display text-xl font-semibold text-slate-900">{app.totalCourt(k.valeurStock)}</dd></div>
                    <div><dt className="text-xs text-slate-500">Projets actifs</dt><dd className="font-display text-xl font-semibold text-slate-900">{k.projetsActifs}</dd></div>
                    <div><dt className="text-xs text-slate-500">Effectif</dt><dd className="font-display text-xl font-semibold text-slate-900">{k.effectif}</dd></div>
                  </dl>
                  <p className="mt-4 flex items-start gap-1.5 border-t border-slate-100 pt-3 text-sm text-slate-600">
                    <Warehouse className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                    {entrepots.length ? entrepots.map((e) => e.nom).join(", ") : "Aucun entrepôt pour le moment"}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-slate-500">Responsable : {a.responsable}</p>
                    {app.peutConsolider && (
                      <Bouton variante="secondaire" taille="sm" onClick={() => { app.choisirAgence(a.id); toast(`Périmètre : ${a.nom}.`, "info"); }} disabled={app.selection === a.id}>
                        {app.selection === a.id ? "Périmètre actuel" : "Voir cette agence"}
                      </Bouton>
                    )}
                  </div>
                </Carte>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {lignes.length > 1 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Carte>
            <TitreCarte titre="Reste à encaisser par agence" aide={`Converti en ${app.deviseVue}`} />
            <div className="p-5">
              <Barres lignes={lignes.map(({ agence, k }) => ({ libelle: agence.nom, valeur: k.reste, affichage: app.totalCourt(k.reste), detail: k.retardNb ? `${k.retardNb} en retard` : undefined }))} />
            </div>
          </Carte>
          <Carte>
            <TitreCarte titre="Taux de présence par agence" aide="Salariés présents aujourd'hui" />
            <div className="p-5">
              <Barres lignes={lignes.map(({ agence, k }) => ({ libelle: agence.nom, valeur: k.effectif ? k.presents / k.effectif : 0, affichage: k.effectif ? pct(k.presents / k.effectif) : "—", detail: `${k.presents}/${k.effectif}` }))} />
            </div>
          </Carte>
        </div>
      )}

      <FormulaireModale
        titre="Nouvelle agence" ouverte={form} onFermer={() => setForm(false)} libelleValider="Créer l'agence"
        champs={[
          { nom: "filialeId", libelle: "Filiale (pays)", type: "choix", options: filialesPossibles.map((f) => ({ valeur: f.id, libelle: `${f.pays} · ${f.nom}` })), aide: "Fixe la devise, la TVA et les mentions légales des documents de l'agence." },
          { nom: "ville", libelle: "Ville", placeholder: "Ex. Kribi" },
          { nom: "code", libelle: "Code (3 lettres)", placeholder: "Ex. KBI", aide: "Utilisé dans la numérotation des documents : FAC-KBI-2026-00001." },
          { nom: "responsable", libelle: "Responsable" },
        ]}
        onValider={(v) => {
          const code = v.code.trim().toUpperCase();
          if (!/^[A-Z]{3}$/.test(code)) { toast("Le code doit comporter exactement 3 lettres.", "info"); return; }
          if (data.agences.some((a) => a.code === code)) { toast(`Le code ${code} est déjà utilisé par une autre agence.`, "info"); return; }
          const id = code.toLowerCase();
          maj((d) => ({
            ...d,
            agences: [...d.agences, { id, code, nom: v.ville, ville: v.ville, responsable: v.responsable, siege: false, filialeId: v.filialeId }],
            entrepots: [...d.entrepots, { id: `e-${id}`, agenceId: id, nom: `Dépôt ${v.ville}` }],
            stocks: [...d.stocks, ...d.articles.map((a) => ({ articleId: a.id, entrepotId: `e-${id}`, physique: 0, reserve: 0, seuil: 0, emplacement: "À définir", dernierComptage: d.groupe.tauxMisAJour }))],
          }));
          setForm(false);
          toast(`Agence ${v.ville} créée avec son dépôt. Elle apparaît dans le sélecteur de périmètre.`);
        }}
      />

      <FormulaireModale
        titre={edition ? `Modifier ${edition.nom}` : ""} ouverte={!!edition} onFermer={() => setEdition(null)} libelleValider="Enregistrer"
        champs={edition ? [
          { nom: "nom", libelle: "Nom affiché", defaut: edition.nom },
          { nom: "filialeId", libelle: "Filiale (pays)", type: "choix", defaut: edition.filialeId, options: filialesPossibles.map((f) => ({ valeur: f.id, libelle: `${f.pays} · ${f.nom}` })) },
          { nom: "responsable", libelle: "Responsable", defaut: edition.responsable },
          { nom: "telephone", libelle: "Téléphone", requis: false, defaut: edition.telephone ?? "" },
        ] : []}
        onValider={(v) => {
          maj((d) => ({ ...d, agences: d.agences.map((a) => (a.id === edition!.id ? { ...a, nom: v.nom, filialeId: v.filialeId, responsable: v.responsable, telephone: v.telephone || a.telephone } : a)) }));
          toast(v.filialeId !== edition!.filialeId ? "Agence rattachée à sa nouvelle filiale : devise et TVA mises à jour." : "Agence mise à jour.");
          setEdition(null);
        }}
      />
    </>
  );
}
