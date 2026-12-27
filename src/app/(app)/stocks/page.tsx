"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, CalendarX2, PackageX, Plus, Smartphone, TrendingDown } from "lucide-react";
import { alertesStock, etatLot, etatStock } from "@/lib/calculs";
import { TODAY, date, diffDays, nombre } from "@/lib/format";
import { numeroSuivant } from "@/lib/mock";
import { useApp } from "@/lib/store";
import type { Article, Mouvement, Transfert } from "@/lib/types";
import { useChampAgence, useColonneAgence } from "@/components/agence";
import { Filtre, Tableau, type Colonne } from "@/components/tableau";
import { Badge, Bouton, Carte, EnTete, FormulaireModale, Indicateur, Onglets, TitreCarte, cn } from "@/components/ui";
import { FicheArticle } from "@/components/fiches";

type Onglet = "articles" | "alertes" | "transferts" | "mouvements";
type Ligne = Article & { physique: number; reserve: number; seuil: number; etat: string; valeur: number };

export default function Stocks() {
  const app = useApp();
  const { data, maj, toast, dansPerimetre, versVue } = app;
  const router = useRouter();
  const [nouvelArticle, setNouvelArticle] = useState<"nouveau" | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("articles");
  const [form, setForm] = useState(false);
  const [etat, setEtat] = useState("");
  const [type, setType] = useState("");
  const champVers = useChampAgence("Agence de destination");

  const entrepots = useMemo(() => data.entrepots.filter((e) => dansPerimetre(e.agenceId)), [data.entrepots, dansPerimetre]);
  const lignes = useMemo<Ligne[]>(() => {
    const ids = entrepots.map((e) => e.id);
    return data.articles.map((a) => {
      const s = data.stocks.filter((x) => x.articleId === a.id && ids.includes(x.entrepotId));
      const physique = s.reduce((t, x) => t + x.physique, 0);
      const reserve = s.reduce((t, x) => t + x.reserve, 0);
      const seuil = s.reduce((t, x) => t + x.seuil, 0);
      // En consolidé, un article est signalé si au moins un entrepôt est sous son seuil.
      const alerte = s.some((x) => x.physique < x.seuil);
      const e = etatStock(physique, reserve, seuil);
      const valeur = s.reduce((t, x) => t + versVue(x.physique * a.prixAchat, data.entrepots.find((en) => en.id === x.entrepotId)!.agenceId), 0);
      return { ...a, physique, reserve, seuil, etat: e === "Disponible" && alerte ? "Sous le seuil" : e, valeur };
    });
  }, [data.articles, data.stocks, data.entrepots, entrepots, versVue]);
  const alertes = alertesStock(data, dansPerimetre);

  const article = (id: string) => data.articles.find((a) => a.id === id);
  const nomEntrepot = (id: string) => data.entrepots.find((e) => e.id === id)?.nom ?? "—";
  const transferts = data.transferts.filter((t) => dansPerimetre(t.deAgenceId) || dansPerimetre(t.versAgenceId));
  const mouvements = app.filtrer(data.mouvements).filter((m) => !type || m.type === type);

  const colArticles: Colonne<Ligne>[] = [
    {
      id: "article", titre: "Article", valeur: (l) => l.nom,
      cellule: (l) => (<><span className="block font-medium text-slate-900">{l.nom}</span><span className="text-xs text-slate-500"><span className="font-mono">{l.ref}</span> · {l.categorie} · {l.suivi === "Aucun" ? "quantité" : `suivi par ${l.suivi.toLowerCase()}`}</span></>),
    },
    { id: "physique", titre: "Physique", cellule: (l) => nombre(l.physique), valeur: (l) => l.physique, droite: true },
    { id: "reserve", titre: "Réservé", cellule: (l) => nombre(l.reserve), valeur: (l) => l.reserve, droite: true, secondaire: true },
    { id: "dispo", titre: "Disponible", cellule: (l) => <strong className="font-semibold text-slate-900">{nombre(l.physique - l.reserve)}</strong>, valeur: (l) => l.physique - l.reserve, droite: true },
    { id: "seuil", titre: "Seuil", cellule: (l) => nombre(l.seuil), valeur: (l) => l.seuil, droite: true, secondaire: true },
    { id: "valeur", titre: "Valeur", cellule: (l) => app.totalCourt(l.valeur), valeur: (l) => l.valeur, droite: true, secondaire: true },
    { id: "etat", titre: "État", cellule: (l) => <Badge>{l.etat}</Badge>, valeur: (l) => l.etat },
  ];

  const colTransferts: Colonne<Transfert>[] = [
    { id: "numero", titre: "Transfert", cellule: (t) => <span className="whitespace-nowrap font-medium text-slate-900">{t.numero}</span>, valeur: (t) => t.numero },
    {
      id: "trajet", titre: "Trajet", valeur: (t) => `${app.nomAgence(t.deAgenceId)} > ${app.nomAgence(t.versAgenceId)}`,
      cellule: (t) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {app.nomAgence(t.deAgenceId)} <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-label="vers" /> {app.nomAgence(t.versAgenceId)}
          {app.filiale(t.deAgenceId)?.id !== app.filiale(t.versAgenceId)?.id && <Badge ton="ambre">Entre pays</Badge>}
        </span>
      ),
    },
    { id: "article", titre: "Article", cellule: (t) => article(t.articleId)?.nom, valeur: (t) => article(t.articleId)?.nom ?? "", secondaire: true },
    { id: "quantite", titre: "Quantité", cellule: (t) => nombre(t.quantite), valeur: (t) => t.quantite, droite: true },
    { id: "date", titre: "Date", cellule: (t) => date(t.date), valeur: (t) => t.date, secondaire: true },
    { id: "statut", titre: "Statut", cellule: (t) => <Badge>{t.statut}</Badge>, valeur: (t) => t.statut },
  ];

  const colMouvements: Colonne<Mouvement>[] = [
    { id: "date", titre: "Date", cellule: (m) => date(m.date), valeur: (m) => m.date },
    { id: "type", titre: "Type", cellule: (m) => <Badge ton={m.type === "Entrée" ? "vert" : m.type === "Sortie" ? "bleu" : m.type === "Transfert" ? "ambre" : "neutre"}>{m.type}</Badge>, valeur: (m) => m.type },
    { id: "article", titre: "Article", cellule: (m) => <Link href={`/stocks/articles/${m.articleId}`} className="hover:underline">{article(m.articleId)?.nom}</Link>, valeur: (m) => article(m.articleId)?.nom ?? "" },
    { id: "entrepot", titre: "Entrepôt", cellule: (m) => nomEntrepot(m.entrepotId), valeur: (m) => nomEntrepot(m.entrepotId), secondaire: true },
    ...useColonneAgence<Mouvement>(),
    {
      id: "quantite", titre: "Quantité", droite: true, valeur: (m) => (m.type === "Sortie" ? -m.quantite : m.quantite),
      cellule: (m) => { const q = m.type === "Sortie" ? -m.quantite : m.quantite; return q > 0 ? `+${q}` : `${q}`; },
    },
    { id: "reference", titre: "Référence", cellule: (m) => <span className="font-mono text-xs">{m.reference}{m.lot && ` · ${m.lot}`}</span>, valeur: (m) => m.reference, secondaire: true },
    { id: "par", titre: "Par", cellule: (m) => m.par, valeur: (m) => m.par, secondaire: true },
  ];

  const nAlertes = alertes.ruptures.length + alertes.sousSeuil.length + alertes.expires.length + alertes.bientot.length;

  return (
    <>
      <EnTete
        titre="Stocks"
        description={`${entrepots.length} entrepôt${entrepots.length > 1 ? "s" : ""} · ${app.totalCourt(lignes.reduce((s, l) => s + l.valeur, 0))} de stock. Cliquez sur un article pour voir ses lots et son historique.`}
        action={
          <>
            {app.peut("magasin") && <Link href="/magasin" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-300 bg-paper px-5 text-sm font-medium text-slate-800 hover:bg-slate-50"><Smartphone className="h-4 w-4" aria-hidden />Application magasinier</Link>}
            <Bouton variante="secondaire" icone={Plus} onClick={() => setNouvelArticle("nouveau")}>Article</Bouton>
            <Bouton icone={Plus} onClick={() => setForm(true)}>Demander un transfert</Bouton>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur libelle="Ruptures" valeur={`${alertes.ruptures.length}`} detail="lignes sans stock disponible" icone={PackageX} alerte={alertes.ruptures.length > 0} />
        <Indicateur libelle="Sous le seuil" valeur={`${alertes.sousSeuil.length}`} detail="à réapprovisionner" icone={TrendingDown} />
        <Indicateur libelle="Lots expirés" valeur={`${alertes.expires.length}`} detail="à retirer de la vente" icone={CalendarX2} alerte={alertes.expires.length > 0} />
        <Indicateur libelle="Péremption proche" valeur={`${alertes.bientot.length}`} detail="lots à moins de 60 jours" icone={AlertTriangle} />
      </div>

      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        onglets={[
          { id: "articles", libelle: "Articles", compte: lignes.length },
          { id: "alertes", libelle: "Alertes", compte: nAlertes },
          { id: "transferts", libelle: "Transferts inter-agences", compte: transferts.filter((t) => t.statut !== "Reçu").length },
          { id: "mouvements", libelle: "Mouvements" },
        ]}
      />

      {onglet === "articles" && (
        <Tableau
          lignes={lignes.filter((l) => !etat || l.etat === etat)} colonnes={colArticles} cle={(l) => l.id} exportNom="stock" onLigne={(l) => router.push(`/stocks/articles/${l.id}`)}
          texte={(l) => `${l.nom} ${l.ref} ${l.categorie} ${l.ean}`} rechercher="Article, référence ou code-barres…"
          filtres={<Filtre libelle="État" valeur={etat} onChange={setEtat} options={["Disponible", "Sous le seuil", "Rupture"]} />}
        />
      )}

      {onglet === "alertes" && (
        <div className="grid gap-6 xl:grid-cols-2">
          <Carte>
            <TitreCarte titre="Ruptures et seuils" aide="Par entrepôt, les plus critiques d'abord" />
            <ul className="mt-3 divide-y divide-slate-100 pb-2">
              {[...alertes.ruptures, ...alertes.sousSeuil].map((s) => {
                const a = article(s.articleId)!;
                const rupture = s.physique - s.reserve <= 0;
                return (
                  <li key={s.articleId + s.entrepotId}>
                    <Link href={`/stocks/articles/${a.id}`} className="flex items-center gap-3 px-6 py-3 hover:bg-slate-50/80">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", rupture ? "bg-rose-500" : "bg-accent-400")} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{a.nom}</span>
                        <span className="text-xs text-slate-500">{nomEntrepot(s.entrepotId)} · {s.emplacement}</span>
                      </span>
                      <span className="text-right text-sm tabular-nums"><strong className="text-slate-900">{s.physique - s.reserve}</strong> <span className="text-slate-500">/ seuil {s.seuil}</span></span>
                      <Badge>{rupture ? "Rupture" : "Sous le seuil"}</Badge>
                    </Link>
                  </li>
                );
              })}
              {alertes.ruptures.length + alertes.sousSeuil.length === 0 && <li className="px-6 py-6 text-sm text-slate-500">Aucune alerte de quantité.</li>}
            </ul>
          </Carte>
          <Carte>
            <TitreCarte titre="Péremption" aide="Lots expirés ou à moins de 60 jours" />
            <ul className="mt-3 divide-y divide-slate-100 pb-2">
              {[...alertes.expires, ...alertes.bientot].sort((x, y) => (x.peremption ?? "").localeCompare(y.peremption ?? "")).map((l) => {
                const a = article(l.articleId)!;
                const e = etatLot(l);
                const j = diffDays(TODAY, l.peremption!);
                return (
                  <li key={l.id}>
                    <Link href={`/stocks/articles/${a.id}`} className="flex items-center gap-3 px-6 py-3 hover:bg-slate-50/80">
                      <CalendarX2 className={cn("h-4 w-4 shrink-0", e === "Expiré" ? "text-rose-600" : "text-accent-500")} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{a.nom}</span>
                        <span className="text-xs text-slate-500">Lot <span className="font-mono">{l.numero}</span> · {nomEntrepot(l.entrepotId)} · {l.quantite} {a.unite}</span>
                      </span>
                      <span className="text-right text-sm text-slate-600">{date(l.peremption!)}</span>
                      <Badge ton={e === "Expiré" ? "rouge" : "ambre"}>{e === "Expiré" ? `Expiré depuis ${-j} j` : `Dans ${j} j`}</Badge>
                    </Link>
                  </li>
                );
              })}
              {alertes.expires.length + alertes.bientot.length === 0 && <li className="px-6 py-6 text-sm text-slate-500">Aucun lot à surveiller.</li>}
            </ul>
          </Carte>
        </div>
      )}

      {onglet === "transferts" && (
        <Tableau
          lignes={transferts} colonnes={colTransferts} cle={(t) => t.id} exportNom="transferts"
          texte={(t) => `${t.numero} ${article(t.articleId)?.nom} ${app.nomAgence(t.deAgenceId)} ${app.nomAgence(t.versAgenceId)}`} rechercher="Rechercher un transfert…"
          vide={{ titre: "Aucun transfert", texte: "Demandez un transfert pour approvisionner une agence depuis une autre.", action: <Bouton icone={Plus} onClick={() => setForm(true)}>Demander un transfert</Bouton> }}
        />
      )}
      {onglet === "mouvements" && (
        <Tableau
          lignes={mouvements} colonnes={colMouvements} cle={(m) => m.id} exportNom="mouvements-stock"
          texte={(m) => `${article(m.articleId)?.nom} ${m.reference} ${nomEntrepot(m.entrepotId)} ${m.lot ?? ""}`} rechercher="Rechercher un mouvement, une référence ou un lot…"
          filtres={<Filtre libelle="Type" valeur={type} onChange={setType} options={["Entrée", "Sortie", "Transfert", "Ajustement"]} />}
        />
      )}

      <FormulaireModale
        titre="Demander un transfert inter-agences" ouverte={form} onFermer={() => setForm(false)} libelleValider="Envoyer la demande"
        champs={[
          { nom: "articleId", libelle: "Article", type: "choix", options: data.articles.map((a) => ({ valeur: a.id, libelle: `${a.ref} · ${a.nom}` })) },
          { nom: "quantite", libelle: "Quantité", type: "nombre" },
          { nom: "deAgenceId", libelle: "Agence d'origine", type: "choix", options: data.agences.map((a) => ({ valeur: a.id, libelle: a.nom })), aide: "Le magasin d'origine prépare et expédie depuis l'application magasinier." },
          { ...champVers, nom: "versAgenceId" },
        ]}
        onValider={(v) => {
          if (v.deAgenceId === v.versAgenceId) {
            toast("L'agence d'origine et l'agence de destination doivent être différentes.", "info");
            return;
          }
          const numero = numeroSuivant("TRF", v.deAgenceId, data.transferts);
          maj((d) => ({
            ...d,
            transferts: [{ id: `tr${Date.now().toString(36)}`, numero, deAgenceId: v.deAgenceId, versAgenceId: v.versAgenceId, articleId: v.articleId, quantite: Number(v.quantite), statut: "Demandé" as const, date: TODAY }, ...d.transferts],
          }));
          setForm(false);
          setOnglet("transferts");
          toast(`Transfert ${numero} demandé.`);
        }}
      />
      <FicheArticle article={nouvelArticle} onFermer={() => setNouvelArticle(null)} onEnregistre={(id) => router.push(`/stocks/articles/${id}`)} />
    </>
  );
}
