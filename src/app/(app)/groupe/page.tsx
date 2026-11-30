"use client";

import { Fragment, useState } from "react";
import { ArrowUpRight, Building2, Download, Globe2, MapPinned, Pencil, Plus, Save, Users } from "lucide-react";
import { agencesDeFiliale, agencesDeRegion, indicateurs } from "@/lib/calculs";
import { TODAY, date, montant, taux } from "@/lib/format";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { Devise, Filiale, Region } from "@/lib/types";
import { Avatar, Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, EnTete, FormulaireModale, Indicateur, Modale, Onglets, TitreCarte, cn } from "@/components/ui";

type Onglet = "organisation" | "devises" | "rapport";

export default function Groupe() {
  const app = useApp();
  const { data, maj, toast, deviseVue } = app;
  const [onglet, setOnglet] = useState<Onglet>("organisation");
  const [filiale, setFiliale] = useState<Filiale | null>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const [nouvelleDevise, setNouvelleDevise] = useState(false);
  const [saisies, setSaisies] = useState<Record<string, string>>(() => Object.fromEntries(data.devises.map((d) => [d.code, String(Math.round((1 / d.tauxEur) * 1000) / 1000).replace(".", ",")])));
  const groupe = app.user!.perimetre.niveau === "groupe";
  const visibles = new Set(app.agencesVisibles.map((a) => a.id));
  const filialesVisibles = data.filiales.filter((f) => agencesDeFiliale(data, f.id).some((id) => visibles.has(id)));
  const regionsVisibles = data.regions.filter((r) => filialesVisibles.some((f) => f.regionId === r.id) || groupe);
  const kGroupe = indicateurs(data, (id) => visibles.has(id), deviseVue);

  const ligneRapport = (ids: string[]) => {
    const k = indicateurs(data, (id) => ids.includes(id) && visibles.has(id), deviseVue);
    return { ca: k.ca + k.internes, internes: k.internes, consolide: k.ca, encaisse: k.encaisse, reste: k.reste, stock: k.valeurStock, effectif: k.effectif };
  };
  const rapport = regionsVisibles.map((r) => ({
    region: r,
    total: ligneRapport(agencesDeRegion(data, r.id)),
    filiales: filialesVisibles.filter((f) => f.regionId === r.id).map((f) => ({ f, l: ligneRapport(agencesDeFiliale(data, f.id)) })),
  }));
  const totalGroupe = ligneRapport([...visibles]);

  function exporter() {
    const cols = ["Niveau", "Nom", "Devise d'origine", `Facturé (${deviseVue})`, `Ventes internes (${deviseVue})`, `Facturé consolidé (${deviseVue})`, `Encaissé (${deviseVue})`, `Reste à encaisser (${deviseVue})`, `Stock (${deviseVue})`, "Effectif"];
    const r = (n: number) => Math.round(n);
    const lignes = [cols];
    for (const x of rapport) {
      lignes.push(["Sous-région", x.region.nom, "", r(x.total.ca), r(x.total.internes), r(x.total.consolide), r(x.total.encaisse), r(x.total.reste), r(x.total.stock), x.total.effectif].map(String));
      for (const { f, l } of x.filiales) lignes.push(["Filiale", f.pays, f.devise, r(l.ca), r(l.internes), r(l.consolide), r(l.encaisse), r(l.reste), r(l.stock), l.effectif].map(String));
    }
    lignes.push(["Groupe", data.groupe.nom, "", r(totalGroupe.ca), r(totalGroupe.internes), r(totalGroupe.consolide), r(totalGroupe.encaisse), r(totalGroupe.reste), r(totalGroupe.stock), totalGroupe.effectif].map(String));
    const csv = lignes.map((l) => l.map((c) => `"${c}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `rapport-consolide-${TODAY}-${deviseVue}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Rapport consolidé exporté.");
  }

  return (
    <>
      <EnTete
        titre="Groupe et pays"
        description="L'organisation du groupe : sous-régions, filiales par pays et agences. Tout est modifiable ; les droits et les chiffres suivent automatiquement."
        action={onglet === "organisation" && groupe ? (
          <>
            <Bouton variante="secondaire" icone={Plus} onClick={() => setRegion({ id: "", nom: "", dirigeant: "" })}>Sous-région</Bouton>
            <Bouton icone={Plus} onClick={() => setFiliale({ id: "", nom: "", pays: "", codePays: "", regionId: data.regions[0]?.id ?? "", devise: "XAF", tva: 0.18, mentionTva: "", rccm: "", idFiscalLibelle: "NIF", idFiscal: "", adresse: "", telephone: "", email: "", banque: "", rib: "", dirigeant: "" })}>Filiale</Bouton>
          </>
        ) : onglet === "rapport" ? <Bouton icone={Download} onClick={exporter}>Exporter</Bouton> : undefined}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur libelle="Pays" valeur={`${filialesVisibles.length}`} detail={`${regionsVisibles.length} sous-région${regionsVisibles.length > 1 ? "s" : ""}`} icone={Globe2} />
        <Indicateur libelle="Agences" valeur={`${visibles.size}`} detail={`${new Set(filialesVisibles.map((f) => f.devise)).size} devise(s) : ${[...new Set(filialesVisibles.map((f) => f.devise))].join(", ")}`} icone={Building2} />
        <Indicateur libelle="Facturé consolidé" valeur={app.totalCourt(kGroupe.ca).split(" ")[0]} unite={app.totalCourt(kGroupe.ca).split(" ").slice(1).join(" ")} detail={kGroupe.internes ? `hors ${app.totalCourt(kGroupe.internes)} de ventes internes` : "aucune vente interne"} icone={MapPinned} />
        <Indicateur libelle="Effectif" valeur={`${kGroupe.effectif}`} detail="salariés dans le périmètre" icone={Users} />
      </div>

      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        onglets={[
          { id: "organisation", libelle: "Organisation" },
          { id: "devises", libelle: "Devises et taux", compte: data.devises.length },
          { id: "rapport", libelle: "Rapport consolidé" },
        ]}
      />

      {onglet === "organisation" && (
        <div className="space-y-6">
          {regionsVisibles.map((r) => {
            const fr = filialesVisibles.filter((f) => f.regionId === r.id);
            const kr = indicateurs(data, (id) => agencesDeRegion(data, r.id).includes(id) && visibles.has(id), deviseVue);
            return (
              <Carte key={r.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-4 border-b border-slate-200/80 bg-slate-50/60 px-6 py-4">
                  <span className="rounded-xl bg-accent-100 p-2.5 text-accent-700"><Globe2 className="h-5 w-5" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">Sous-région</p>
                    <h2 className="font-display text-2xl font-semibold text-slate-900">{r.nom}</h2>
                    <p className="text-sm text-slate-500">DG de sous-région : {r.dirigeant || "à désigner"}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Facturé consolidé</p>
                    <p className="font-display text-xl font-semibold text-slate-900">{app.totalCourt(kr.ca)}</p>
                  </div>
                  <div className="flex gap-1">
                    {app.noeuds.some((n) => n.cle === `r:${r.id}`) && <Bouton variante="secondaire" taille="sm" icone={ArrowUpRight} onClick={() => { app.choisirAgence(`r:${r.id}`); toast(`Périmètre : ${r.nom}.`, "info"); }}>Voir</Bouton>}
                    {groupe && <Bouton variante="discret" taille="sm" icone={Pencil} aria-label={`Modifier ${r.nom}`} onClick={() => setRegion(r)} />}
                  </div>
                </div>
                <ul className="grid gap-4 p-5 lg:grid-cols-2">
                  {fr.length === 0 && <li className="text-sm text-slate-500">Aucune filiale dans cette sous-région.</li>}
                  {fr.map((f) => {
                    const ids = agencesDeFiliale(data, f.id);
                    const kf = indicateurs(data, (id) => ids.includes(id), deviseVue);
                    return (
                      <li key={f.id} className="rounded-2xl border border-slate-200/80 bg-paper p-5">
                        <div className="flex items-start gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-700 font-mono text-sm font-bold text-accent-300">{f.codePays}</span>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-xl font-semibold text-slate-900">{f.pays}</h3>
                            <p className="truncate text-sm text-slate-500">{f.nom}</p>
                          </div>
                          {(groupe || app.dansScope(ids[0])) && <Bouton variante="discret" taille="sm" icone={Pencil} aria-label={`Modifier ${f.nom}`} onClick={() => setFiliale(f)} />}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <Badge ton="bleu">{f.devise}</Badge>
                          <Badge ton="neutre">{`TVA ${taux(f.tva)}`}</Badge>
                          <Badge ton="neutre">{`${f.idFiscalLibelle} ${f.idFiscal}`}</Badge>
                        </div>
                        <p className="mt-3 flex items-center gap-2 text-sm text-slate-600"><Avatar nom={f.dirigeant || "?"} taille="sm" />DG : {f.dirigeant || "à désigner"}</p>
                        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-3 text-sm">
                          <div><dt className="text-xs text-slate-500">Facturé</dt><dd className="font-semibold tabular-nums text-slate-900">{app.totalCourt(kf.ca)}</dd></div>
                          <div><dt className="text-xs text-slate-500">À encaisser</dt><dd className="font-semibold tabular-nums text-slate-900">{app.totalCourt(kf.reste)}</dd></div>
                          <div><dt className="text-xs text-slate-500">Effectif</dt><dd className="font-semibold tabular-nums text-slate-900">{kf.effectif}</dd></div>
                        </dl>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {data.agences.filter((a) => a.filialeId === f.id).map((a) => (
                            <button key={a.id} type="button" disabled={!visibles.has(a.id)} onClick={() => { app.choisirAgence(a.id); toast(`Périmètre : ${a.nom}.`, "info"); }}
                              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-1.5 pr-3 text-xs text-slate-700 hover:bg-brand-50 hover:text-brand-800 disabled:opacity-50">
                              <span className="rounded bg-paper px-1 font-mono text-[10px] font-semibold">{a.code}</span>{a.ville}
                            </button>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Carte>
            );
          })}
        </div>
      )}

      {onglet === "devises" && (
        <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
          <Carte>
            <TitreCarte titre="Taux de change" aide={`Exprimés pour 1 euro. Dernière mise à jour : ${date(data.groupe.tauxMisAJour)}.`}
              action={groupe ? <Bouton taille="sm" icone={Save} onClick={() => {
                const erreurs = Object.entries(saisies).filter(([, v]) => !(Number(v.replace(",", ".")) > 0));
                if (erreurs.length) { toast(`Taux invalide pour ${erreurs.map(([c]) => c).join(", ")}.`, "info"); return; }
                maj((d) => ({ ...d, groupe: { ...d.groupe, tauxMisAJour: TODAY }, devises: d.devises.map((x) => ({ ...x, tauxEur: x.code === "EUR" ? 1 : 1 / Number(saisies[x.code].replace(",", ".")) })) }));
                toast("Taux enregistrés. Toutes les vues consolidées sont recalculées.");
              }}>Enregistrer</Bouton> : undefined} />
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                  <th scope="col" className="px-6 py-2.5 text-left font-semibold">Devise</th>
                  <th scope="col" className="px-3 py-2.5 text-left font-semibold">Pays</th>
                  <th scope="col" className="px-6 py-2.5 text-right font-semibold">Pour 1 EUR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.devises.map((d) => (
                  <tr key={d.code}>
                    <th scope="row" className="px-6 py-3 text-left font-normal">
                      <span className="font-mono font-semibold text-slate-900">{d.code}</span> <span className="text-slate-500">{d.nom}</span>
                      {d.code === data.groupe.deviseConsolidation && <span className="ml-2"><Badge ton="vert">Consolidation</Badge></span>}
                    </th>
                    <td className="px-3 py-3 text-slate-600">{data.filiales.filter((f) => f.devise === d.code).map((f) => f.pays).join(", ") || "—"}</td>
                    <td className="px-6 py-3 text-right">
                      {d.code === "EUR" ? <span className="tabular-nums text-slate-500">1</span> : (
                        <input aria-label={`Taux ${d.code}`} inputMode="decimal" disabled={!groupe} value={saisies[d.code] ?? ""} onChange={(e) => setSaisies({ ...saisies, [d.code]: e.target.value })}
                          className="h-9 w-32 rounded-lg border border-slate-300 bg-paper px-2.5 text-right tabular-nums focus:border-brand-500 focus:outline-none disabled:bg-transparent" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {groupe && <div className="p-5"><Bouton variante="secondaire" taille="sm" icone={Plus} onClick={() => setNouvelleDevise(true)}>Ajouter une devise</Bouton></div>}
          </Carte>
          <div className="space-y-6">
            <Carte className="p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">Devise de consolidation</h2>
              <p className="mt-1 text-sm text-slate-500">Devise des chiffres du groupe par défaut. Chacun peut afficher une autre devise depuis le sélecteur de périmètre.</p>
              <select disabled={!groupe} value={data.groupe.deviseConsolidation} onChange={(e) => { const v = e.target.value; maj((d) => ({ ...d, groupe: { ...d.groupe, deviseConsolidation: v } })); toast(`Devise de consolidation : ${v}.`); }}
                className={cn(CLASSE_CHAMP, "mt-3 border-slate-300")}>
                {data.devises.map((d) => <option key={d.code} value={d.code}>{d.code} · {d.nom}</option>)}
              </select>
            </Carte>
            <Carte className="p-6 text-sm text-slate-600">
              <h2 className="font-display text-lg font-semibold text-slate-900">Comment les montants sont convertis</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Chaque facture, devis ou commande reste dans la devise de son pays.</li>
                <li>Les totaux de plusieurs pays sont convertis au taux du jour dans la devise d&apos;affichage.</li>
                <li>Le XAF et le XOF ont une parité fixe avec l&apos;euro (655,957). Les autres taux sont à mettre à jour.</li>
                <li>Les ventes entre filiales sont retirées du chiffre consolidé quand les deux filiales sont dans la vue.</li>
              </ul>
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2">Exemple : {montant(1000000, "XOF", true)} = {montant(app.data.devises.find((x) => x.code === "XOF") ? 1000000 * (app.data.devises.find((x) => x.code === "XOF")!.tauxEur / app.data.devises.find((x) => x.code === "EUR")!.tauxEur) : 0, "EUR", true)}</p>
            </Carte>
          </div>
        </div>
      )}

      {onglet === "rapport" && (
        <Carte className="overflow-hidden">
          <TitreCarte titre="Rapport consolidé" aide={`Depuis juin 2026, montants convertis en ${deviseVue}. Les ventes entre filiales du périmètre sont neutralisées.`} />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm tabular-nums">
              <thead>
                <tr className="border-y border-slate-200/80 bg-slate-50/60 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                  <th scope="col" className="px-6 py-2.5 text-left font-semibold">Périmètre</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Facturé</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Ventes internes</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Consolidé</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Encaissé</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">À encaisser</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Stock</th>
                  <th scope="col" className="px-6 py-2.5 text-right font-semibold">Effectif</th>
                </tr>
              </thead>
              <tbody>
                {rapport.map((x) => (
                  <Fragment key={x.region.id}>
                    <tr className="border-b border-slate-100 bg-accent-50/40 font-semibold text-slate-900">
                      <th scope="row" className="px-6 py-3 text-left">{x.region.nom}</th>
                      <td className="px-3 py-3 text-right">{app.totalCourt(x.total.ca)}</td>
                      <td className="px-3 py-3 text-right text-slate-500">{x.total.internes ? `−${app.totalCourt(x.total.internes)}` : "—"}</td>
                      <td className="px-3 py-3 text-right">{app.totalCourt(x.total.consolide)}</td>
                      <td className="px-3 py-3 text-right">{app.totalCourt(x.total.encaisse)}</td>
                      <td className="px-3 py-3 text-right">{app.totalCourt(x.total.reste)}</td>
                      <td className="px-3 py-3 text-right">{app.totalCourt(x.total.stock)}</td>
                      <td className="px-6 py-3 text-right">{x.total.effectif}</td>
                    </tr>
                    {x.filiales.map(({ f, l }) => (
                      <tr key={f.id} className="border-b border-slate-100 text-slate-700">
                        <th scope="row" className="py-2.5 pl-10 pr-6 text-left font-normal">{f.pays} <span className="font-mono text-xs text-slate-400">{f.devise}</span></th>
                        <td className="px-3 py-2.5 text-right">{app.totalCourt(l.ca)}</td>
                        <td className="px-3 py-2.5 text-right text-slate-500">{l.internes ? `−${app.totalCourt(l.internes)}` : "—"}</td>
                        <td className="px-3 py-2.5 text-right">{app.totalCourt(l.consolide)}</td>
                        <td className="px-3 py-2.5 text-right">{app.totalCourt(l.encaisse)}</td>
                        <td className="px-3 py-2.5 text-right">{app.totalCourt(l.reste)}</td>
                        <td className="px-3 py-2.5 text-right">{app.totalCourt(l.stock)}</td>
                        <td className="px-6 py-2.5 text-right">{l.effectif}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-brand-700 font-semibold text-white">
                  <th scope="row" className="px-6 py-3 text-left">{groupe ? data.groupe.nom : "Mon périmètre"}</th>
                  <td className="px-3 py-3 text-right">{app.totalCourt(totalGroupe.ca)}</td>
                  <td className="px-3 py-3 text-right text-brand-100">{totalGroupe.internes ? `−${app.totalCourt(totalGroupe.internes)}` : "—"}</td>
                  <td className="px-3 py-3 text-right text-accent-300">{app.totalCourt(totalGroupe.consolide)}</td>
                  <td className="px-3 py-3 text-right">{app.totalCourt(totalGroupe.encaisse)}</td>
                  <td className="px-3 py-3 text-right">{app.totalCourt(totalGroupe.reste)}</td>
                  <td className="px-3 py-3 text-right">{app.totalCourt(totalGroupe.stock)}</td>
                  <td className="px-6 py-3 text-right">{totalGroupe.effectif}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="px-6 py-4 text-xs text-slate-500">
            Le total d&apos;une sous-région n&apos;additionne pas toujours ses pays : une vente entre deux pays de la même sous-région est neutralisée au niveau de la sous-région, mais pas dans le pays vendeur.
          </p>
        </Carte>
      )}

      <Modale titre={filiale?.id ? `Modifier ${filiale.nom}` : "Nouvelle filiale"} ouverte={!!filiale} onFermer={() => setFiliale(null)} large>
        {filiale && <FormFiliale initiale={filiale} onAnnuler={() => setFiliale(null)} onValider={(f) => {
          const id = f.id || f.codePays.toLowerCase() || nouvelId("fi");
          maj((d) => ({
            ...d,
            filiales: f.id ? d.filiales.map((x) => (x.id === f.id ? f : x)) : [...d.filiales, { ...f, id }],
            seuilsAchat: f.id ? d.seuilsAchat : { ...d.seuilsAchat, [id]: { libre: 300000, agence: 3000000, filiale: 10000000, region: 30000000 } },
          }));
          toast(f.id ? `${f.nom} mise à jour.` : `Filiale ${f.pays} créée. Ajoutez-lui une agence depuis l'écran Agences.`);
          setFiliale(null);
        }} />}
      </Modale>

      <FormulaireModale
        titre={region?.id ? `Modifier ${region.nom}` : "Nouvelle sous-région"} ouverte={!!region} onFermer={() => setRegion(null)} libelleValider="Enregistrer"
        champs={region ? [
          { nom: "nom", libelle: "Nom de la sous-région", defaut: region.nom, placeholder: "Ex. Afrique de l'Est" },
          { nom: "dirigeant", libelle: "DG de sous-région", requis: false, defaut: region.dirigeant },
        ] : []}
        onValider={(v) => {
          maj((d) => ({ ...d, regions: region!.id ? d.regions.map((r) => (r.id === region!.id ? { ...r, nom: v.nom, dirigeant: v.dirigeant } : r)) : [...d.regions, { id: nouvelId("r"), nom: v.nom, dirigeant: v.dirigeant }] }));
          toast(region!.id ? "Sous-région mise à jour." : `Sous-région ${v.nom} créée.`);
          setRegion(null);
        }}
      />

      <FormulaireModale
        titre="Ajouter une devise" ouverte={nouvelleDevise} onFermer={() => setNouvelleDevise(false)} libelleValider="Ajouter"
        champs={[
          { nom: "code", libelle: "Code ISO (3 lettres)", placeholder: "Ex. GNF" },
          { nom: "nom", libelle: "Nom", placeholder: "Ex. Franc guinéen" },
          { nom: "symbole", libelle: "Symbole", placeholder: "Ex. FG" },
          { nom: "taux", libelle: "Pour 1 EUR", type: "nombre", placeholder: "Ex. 9300" },
        ]}
        onValider={(v) => {
          const code = v.code.trim().toUpperCase();
          if (!/^[A-Z]{3}$/.test(code) || data.devises.some((d) => d.code === code)) { toast("Code invalide ou déjà présent.", "info"); return; }
          const devise: Devise = { code, nom: v.nom, symbole: v.symbole, tauxEur: 1 / Number(v.taux.replace(",", ".")) };
          maj((d) => ({ ...d, devises: [...d.devises, devise] }));
          setSaisies({ ...saisies, [code]: v.taux });
          setNouvelleDevise(false);
          toast(`Devise ${code} ajoutée.`);
        }}
      />
    </>
  );
}

function FormFiliale({ initiale, onValider, onAnnuler }: { initiale: Filiale; onValider: (f: Filiale) => void; onAnnuler: () => void }) {
  const { data } = useApp();
  const [f, setF] = useState(initiale);
  const [soumis, setSoumis] = useState(false);
  const champ = (cle: keyof Filiale, libelle: string, props: { placeholder?: string; className?: string; aide?: string } = {}) => (
    <ChampLibre libelle={libelle} className={props.className} aide={props.aide}
      erreur={soumis && ["nom", "pays", "codePays"].includes(cle) && !String(f[cle]).trim() ? "Obligatoire." : null}>
      <input value={String(f[cle] ?? "")} placeholder={props.placeholder} onChange={(e) => setF({ ...f, [cle]: cle === "codePays" ? e.target.value.toUpperCase().slice(0, 2) : e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
    </ChampLibre>
  );
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setSoumis(true); if (f.nom.trim() && f.pays.trim() && f.codePays.trim()) onValider({ ...f, codePays: f.codePays.toUpperCase() }); }} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {champ("pays", "Pays", { placeholder: "Ex. Congo" })}
        {champ("codePays", "Code pays", { placeholder: "CG", aide: "Deux lettres (ISO)" })}
        <ChampLibre libelle="Sous-région">
          <select value={f.regionId} onChange={(e) => setF({ ...f, regionId: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            {data.regions.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}
          </select>
        </ChampLibre>
      </div>
      {champ("nom", "Raison sociale", { placeholder: "Ex. Helios Énergies Congo SA" })}
      <div className="grid gap-4 sm:grid-cols-3">
        <ChampLibre libelle="Devise">
          <select value={f.devise} onChange={(e) => setF({ ...f, devise: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            {data.devises.map((d) => <option key={d.code} value={d.code}>{d.code} · {d.nom}</option>)}
          </select>
        </ChampLibre>
        <ChampLibre libelle="Taux de TVA (%)">
          <input inputMode="decimal" value={String(Math.round(f.tva * 10000) / 100).replace(".", ",")} onChange={(e) => setF({ ...f, tva: (Number(e.target.value.replace(",", ".")) || 0) / 100 })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
        </ChampLibre>
        {champ("dirigeant", "DG de filiale")}
      </div>
      {champ("mentionTva", "Mention TVA imprimée sur les factures", { placeholder: "Ex. TVA au taux normal de 18 %." })}
      <div className="grid gap-4 sm:grid-cols-3">
        {champ("rccm", "RCCM")}
        {champ("idFiscalLibelle", "Nom de l'identifiant fiscal", { placeholder: "NIU, NIF, NCC, NINEA…" })}
        {champ("idFiscal", "Identifiant fiscal")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {champ("adresse", "Adresse du siège")}
        {champ("telephone", "Téléphone")}
        {champ("email", "E-mail")}
        {champ("banque", "Banque")}
      </div>
      {champ("rib", "RIB ou IBAN")}
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit">Enregistrer</Bouton>
      </div>
    </form>
  );
}
