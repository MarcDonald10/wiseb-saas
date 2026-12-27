"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, ArrowLeftRight, Check, ChevronLeft, ChevronRight, ClipboardList, Home, LogOut, Minus, PackageCheck, PackageOpen, Plus,
  ScanLine, Truck, type LucideIcon,
} from "lucide-react";
import { disponibilitesCommande, expedierTransfert, livrerCommande, receptionner, recevoirTransfert, validerComptage } from "@/lib/actions";
import { memoriser } from "@/lib/hors-ligne";
import { BandeauReseau, EnregistrementSW, FileAttente, Installation, SimulationCoupure } from "@/components/hors-ligne";
import { etatLot, lotsOrdonnes } from "@/lib/calculs";
import { TODAY, addDays, date, dateCourte, diffDays } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { Article, CommandeClient, CommandeFournisseur, Transfert } from "@/lib/types";
import { Scanner } from "@/components/code-barres";
import { Avatar, Badge, Bouton, EtatVide, Logo, cn } from "@/components/ui";

type Vue = "accueil" | "scanner" | "reception" | "transfert" | "inventaire" | "livraison";

export default function AppMagasinier() {
  const app = useApp();
  const { pret, user, data } = app;
  const router = useRouter();
  const [vue, setVue] = useState<Vue>("accueil");
  const entrepots = data.entrepots.filter((e) => app.agencesVisibles.some((a) => a.id === e.agenceId));
  const [entrepotId, setEntrepotId] = useState("");
  const entrepot = entrepots.find((e) => e.id === entrepotId) ?? entrepots[0];

  useEffect(() => {
    if (pret && !user) router.replace("/login?retour=/magasin");
  }, [pret, user, router]);

  if (!pret || !user) return <div className="min-h-dvh bg-ink" />;
  if (!app.peut("magasin") || !entrepot) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-ivory p-6">
        <div className="max-w-sm rounded-3xl bg-paper shadow-card">
          <EtatVide titre="Accès refusé" texte="Votre profil n'a pas accès à l'application magasinier." action={<Link href="/tableau-de-bord" className="text-sm font-medium text-brand-700 underline">Retour à l&apos;ERP</Link>} />
        </div>
      </main>
    );
  }

  const NAV: { id: Vue; libelle: string; icone: LucideIcon }[] = [
    { id: "accueil", libelle: "Accueil", icone: Home },
    { id: "reception", libelle: "Recevoir", icone: PackageCheck },
    { id: "scanner", libelle: "Scanner", icone: ScanLine },
    { id: "transfert", libelle: "Transférer", icone: ArrowLeftRight },
    { id: "inventaire", libelle: "Inventaire", icone: ClipboardList },
  ];

  return (
    <div className="min-h-dvh bg-slate-200/60 lg:py-6">
      <EnregistrementSW />
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col bg-ivory shadow-2xl lg:min-h-[calc(100dvh-3rem)] lg:overflow-hidden lg:rounded-[2.5rem] lg:ring-8 lg:ring-ink">
        <header className="motif sticky top-0 z-20 px-4 pb-4 pt-4 text-white lg:pt-6">
          <div className="flex items-center gap-2.5">
            <Logo taille={28} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent-300">Magasin</p>
              <label className="block">
                <span className="sr-only">Entrepôt</span>
                <select value={entrepot.id} onChange={(e) => setEntrepotId(e.target.value)} className="-ml-1 w-full max-w-full truncate rounded-md bg-transparent px-1 font-display text-lg font-semibold text-white focus:bg-white/10 focus:outline-none [&>option]:text-ink">
                  {entrepots.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
                </select>
              </label>
            </div>
            <Link href="/tableau-de-bord" className="rounded-full px-2.5 py-1 text-xs text-brand-100 ring-1 ring-inset ring-white/20 hover:bg-white/10">ERP</Link>
            <button type="button" onClick={() => app.deconnecter()} aria-label="Se déconnecter" className="rounded-full p-2 text-brand-100 hover:bg-white/10"><LogOut className="h-4 w-4" aria-hidden /></button>
          </div>
        </header>

        <BandeauReseau />
        <main className="flex-1 px-4 pb-28 pt-4">
          {vue === "accueil" && <Accueil key={entrepot.id} entrepotId={entrepot.id} aller={setVue} />}
          {vue === "scanner" && <VueScanner key={entrepot.id} entrepotId={entrepot.id} />}
          {vue === "reception" && <VueReception key={entrepot.id} entrepotId={entrepot.id} />}
          {vue === "transfert" && <VueTransfert key={entrepot.id} entrepotId={entrepot.id} />}
          {vue === "inventaire" && <VueInventaire key={entrepot.id} entrepotId={entrepot.id} />}
          {vue === "livraison" && <VueLivraison key={entrepot.id} entrepotId={entrepot.id} retour={() => setVue("accueil")} />}
        </main>

        <nav aria-label="Application magasinier" className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-slate-200 bg-paper/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur lg:absolute">
          <ul className="grid grid-cols-5 items-end">
            {NAV.map((n) => {
              const actif = vue === n.id;
              const central = n.id === "scanner";
              return (
                <li key={n.id} className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVue(n.id)}
                    aria-current={actif ? "page" : undefined}
                    className={cn("flex flex-col items-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] font-medium", actif ? "text-brand-700" : "text-slate-500")}
                  >
                    <span className={cn("flex items-center justify-center rounded-full", central ? "-mt-6 h-14 w-14 bg-brand-700 text-accent-300 shadow-lg ring-4 ring-ivory" : "h-7 w-7", central && actif && "bg-ink")}>
                      <n.icone className={central ? "h-6 w-6" : "h-5 w-5"} aria-hidden />
                    </span>
                    {n.libelle}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <ToastsMagasin />
      </div>
    </div>
  );
}

function ToastsMagasin() {
  const { toasts } = useApp();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 mx-auto flex max-w-md flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast-in rounded-full bg-ink px-4 py-2.5 text-sm text-white shadow-xl">{t.message}</div>
      ))}
    </div>
  );
}

/* ---------- Outils ---------- */

function useMagasin(entrepotId: string) {
  const app = useApp();
  const { data } = app;
  const entrepot = data.entrepots.find((e) => e.id === entrepotId)!;
  const trouverArticle = (code: string): Article | null => {
    const c = code.trim().toUpperCase();
    const qr = c.startsWith("WSD|") ? c.split("|")[1] : c;
    return data.articles.find((a) => a.ean === qr || a.ref.toUpperCase() === qr) ?? null;
  };
  const stock = (articleId: string) => data.stocks.find((s) => s.articleId === articleId && s.entrepotId === entrepotId);
  const exemples = useMemo(
    () => data.stocks.filter((s) => s.entrepotId === entrepotId).slice(0, 5).map((s) => {
      const a = data.articles.find((x) => x.id === s.articleId)!;
      return { code: a.ean, libelle: a.ref };
    }),
    [data.stocks, data.articles, entrepotId],
  );
  /** Enregistre une saisie : appliquée tout de suite, et mise en file d'envoi si le téléphone est hors ligne. */
  const maj = (f: Parameters<typeof app.maj>[0], libelle = "Saisie au magasin") => {
    app.maj(f);
    memoriser(`${libelle} · ${entrepot.nom}`, "magasin");
  };
  return { ...app, maj, entrepot, trouverArticle, stock, exemples };
}

const vibrer = () => {
  try {
    navigator.vibrate?.(40);
  } catch {
    /* vibration indisponible */
  }
};

function Titre({ children, sous }: { children: React.ReactNode; sous?: string }) {
  return (
    <div className="mb-4">
      <h1 className="font-display text-2xl font-semibold text-slate-900">{children}</h1>
      {sous && <p className="text-sm text-slate-500">{sous}</p>}
    </div>
  );
}

function Pas({ valeur, onChange, max }: { valeur: number; onChange: (v: number) => void; max?: number }) {
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label="Moins" onClick={() => onChange(Math.max(0, valeur - 1))} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:bg-slate-200"><Minus className="h-4 w-4" aria-hidden /></button>
      <input aria-label="Quantité" inputMode="numeric" value={valeur} onChange={(e) => onChange(Math.min(max ?? Infinity, Number(e.target.value.replace(/\D/g, "")) || 0))} className="h-11 w-16 rounded-xl border border-slate-300 bg-paper text-center text-lg font-semibold tabular-nums focus:border-brand-500 focus:outline-none" />
      <button type="button" aria-label="Plus" onClick={() => onChange(Math.min(max ?? Infinity, valeur + 1))} className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-700 text-white active:bg-brand-800"><Plus className="h-4 w-4" aria-hidden /></button>
    </div>
  );
}

/* ---------- Accueil ---------- */

function Accueil({ entrepotId, aller }: { entrepotId: string; aller: (v: Vue) => void }) {
  const { data, user, entrepot } = useMagasin(entrepotId);
  const attendues = data.commandesFournisseurs.filter((c) => c.agenceId === entrepot.agenceId && ["Envoyée", "Confirmée", "Reçue partiellement"].includes(c.statut));
  const aRecevoir = data.transferts.filter((t) => t.versAgenceId === entrepot.agenceId && (t.statut === "Expédié" || t.statut === "En transit"));
  const aExpedier = data.transferts.filter((t) => t.deAgenceId === entrepot.agenceId && t.statut === "Demandé");
  const aLivrer = data.commandesClients.filter((c) => c.entrepotId === entrepotId && (c.statut === "Confirmée" || c.statut === "Livrée partiellement"));
  const lignes = data.stocks.filter((s) => s.entrepotId === entrepotId);
  const sousSeuil = lignes.filter((s) => s.physique < s.seuil);
  const aCompter = lignes.filter((s) => diffDays(s.dernierComptage, TODAY) > 30);
  const lots = data.lots.filter((l) => l.entrepotId === entrepotId && l.quantite > 0 && etatLot(l) !== "Conforme");
  const activite = data.mouvements.filter((m) => m.entrepotId === entrepotId).slice(0, 6);

  const taches: { n: number; libelle: string; vue: Vue; icone: LucideIcon; urgent?: boolean }[] = [
    { n: attendues.length, libelle: "livraisons fournisseurs attendues", vue: "reception", icone: Truck },
    { n: aRecevoir.length, libelle: "transferts entrants à réceptionner", vue: "reception", icone: PackageCheck },
    { n: aLivrer.length, libelle: "commandes clients à livrer", vue: "livraison", icone: PackageOpen, urgent: true },
    { n: aExpedier.length, libelle: "transferts à préparer et expédier", vue: "transfert", icone: ArrowLeftRight, urgent: true },
    { n: aCompter.length, libelle: "emplacements non comptés depuis 30 jours", vue: "inventaire", icone: ClipboardList },
  ];

  return (
    <>
      <p className="text-sm text-slate-500">Bonjour {user!.nom.split(" ")[0]},</p>
      <h1 className="font-display text-3xl font-semibold text-slate-900">Votre journée</h1>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-paper p-4 shadow-card ring-1 ring-slate-200/80">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Sous le seuil</p>
          <p className={cn("mt-1 font-display text-3xl font-semibold", sousSeuil.length ? "text-rose-700" : "text-slate-900")}>{sousSeuil.length}</p>
          <p className="text-xs text-slate-500">articles à réapprovisionner</p>
        </div>
        <div className="rounded-2xl bg-paper p-4 shadow-card ring-1 ring-slate-200/80">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Péremption</p>
          <p className={cn("mt-1 font-display text-3xl font-semibold", lots.length ? "text-accent-700" : "text-slate-900")}>{lots.length}</p>
          <p className="text-xs text-slate-500">lots à surveiller</p>
        </div>
      </div>

      <h2 className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">À faire</h2>
      <ul className="space-y-2">
        {taches.map((t) => (
          <li key={t.libelle}>
            <button type="button" onClick={() => aller(t.vue)} disabled={t.n === 0} className="flex w-full items-center gap-3 rounded-2xl bg-paper p-4 text-left shadow-xs ring-1 ring-slate-200/80 active:bg-slate-50 disabled:opacity-50">
              <span className={cn("rounded-xl p-2.5", t.n && t.urgent ? "bg-accent-100 text-accent-700" : "bg-brand-50 text-brand-700")}><t.icone className="h-5 w-5" aria-hidden /></span>
              <span className="flex-1 text-sm text-slate-700"><strong className="font-display text-xl font-semibold text-slate-900">{t.n}</strong> {t.libelle}</span>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      {lots.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Lots à sortir en priorité</h2>
          <ul className="space-y-2">
            {lots.map((l) => {
              const a = data.articles.find((x) => x.id === l.articleId)!;
              const e = etatLot(l);
              return (
                <li key={l.id} className="flex items-center gap-3 rounded-2xl bg-paper p-3.5 ring-1 ring-slate-200/80">
                  <AlertTriangle className={cn("h-5 w-5 shrink-0", e === "Expiré" ? "text-rose-600" : "text-accent-500")} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{a.nom}</p>
                    <p className="text-xs text-slate-500">Lot {l.numero} · {l.quantite} {a.unite} · {e === "Expiré" ? "expiré le" : "périme le"} {date(l.peremption!)}</p>
                  </div>
                  <Badge ton={e === "Expiré" ? "rouge" : "ambre"}>{e === "Expiré" ? "Expiré" : `J−${diffDays(TODAY, l.peremption!)}`}</Badge>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="mt-6 space-y-3">
        <FileAttente />
        <Installation nom="l'application magasinier" />
      </div>

      <h2 className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Derniers mouvements</h2>
      <ul className="divide-y divide-slate-200/70 rounded-2xl bg-paper ring-1 ring-slate-200/80">
        {activite.map((m) => {
          const a = data.articles.find((x) => x.id === m.articleId)!;
          const q = m.type === "Sortie" ? -m.quantite : m.quantite;
          return (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="w-14 shrink-0 text-xs text-slate-500">{dateCourte(m.date)}</span>
              <span className="min-w-0 flex-1 truncate text-slate-800">{a.nom}</span>
              <span className={cn("font-semibold tabular-nums", q > 0 ? "text-brand-700" : "text-slate-700")}>{q > 0 ? `+${q}` : q}</span>
            </li>
          );
        })}
      </ul>
      <div className="mt-6"><SimulationCoupure /></div>
    </>
  );
}

/* ---------- Scanner : fiche express d'un article ---------- */

function VueScanner({ entrepotId }: { entrepotId: string }) {
  const { data, trouverArticle, stock, exemples, toast } = useMagasin(entrepotId);
  const [article, setArticle] = useState<Article | null>(null);
  const [inconnu, setInconnu] = useState("");

  const s = article && stock(article.id);
  const lots = article ? lotsOrdonnes(data.lots.filter((l) => l.articleId === article.id && l.entrepotId === entrepotId), article) : [];
  const ailleurs = article ? data.stocks.filter((x) => x.articleId === article.id && x.entrepotId !== entrepotId && x.physique > 0) : [];

  return (
    <>
      <Titre sous="Caméra, douchette ou saisie de la référence">Scanner un article</Titre>
      <Scanner
        exemples={exemples}
        onCode={(code) => {
          const a = trouverArticle(code);
          vibrer();
          if (a) { setArticle(a); setInconnu(""); } else { setArticle(null); setInconnu(code); toast("Code inconnu dans le catalogue."); }
        }}
      />
      {inconnu && <p className="mt-4 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">Le code <span className="font-mono">{inconnu}</span> ne correspond à aucun article.</p>}
      {article && s && (
        <section className="monte mt-5 rounded-3xl bg-paper p-5 shadow-card ring-1 ring-slate-200/80">
          <p className="font-mono text-xs text-slate-500">{article.ref} · {article.ean}</p>
          <h2 className="mt-1 font-display text-xl font-semibold text-slate-900">{article.nom}</h2>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-brand-700 p-3 text-white"><p className="font-display text-2xl font-semibold">{s.physique - s.reserve}</p><p className="text-[11px] text-accent-300">disponibles</p></div>
            <div className="rounded-2xl bg-slate-100 p-3"><p className="font-display text-2xl font-semibold text-slate-900">{s.reserve}</p><p className="text-[11px] text-slate-500">réservés</p></div>
            <div className="rounded-2xl bg-slate-100 p-3"><p className="font-display text-xl font-semibold text-slate-900">{s.emplacement}</p><p className="text-[11px] text-slate-500">emplacement</p></div>
          </div>
          {s.physique < s.seuil && <p className="mt-3 rounded-xl bg-accent-50 px-3 py-2 text-sm text-accent-700">Sous le seuil de {s.seuil} {article.unite} : une demande d&apos;achat est proposée automatiquement.</p>}
          {lots.length > 0 && (
            <>
              <h3 className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Ordre de sortie ({article.rotation})</h3>
              <ol className="space-y-1.5">
                {lots.map((l, i) => {
                  const e = etatLot(l);
                  return (
                    <li key={l.id} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm", i === 0 ? "bg-brand-50 ring-1 ring-inset ring-brand-200" : "bg-slate-50")}>
                      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i === 0 ? "bg-brand-700 text-white" : "bg-slate-200 text-slate-600")}>{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-mono font-medium text-slate-900">{l.numero}</span>
                        <span className="text-xs text-slate-500">entré le {date(l.entree)}{l.peremption && ` · périme le ${date(l.peremption)}`}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{l.quantite}</span>
                      {e !== "Conforme" && <Badge ton={e === "Expiré" ? "rouge" : "ambre"}>{e === "Expiré" ? "Expiré" : "Bientôt"}</Badge>}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          {ailleurs.length > 0 && (
            <p className="mt-4 text-xs text-slate-500">
              Aussi en stock : {ailleurs.map((x) => `${data.entrepots.find((e) => e.id === x.entrepotId)?.nom} (${x.physique})`).join(" · ")}
            </p>
          )}
        </section>
      )}
    </>
  );
}

/* ---------- Réception : commandes fournisseurs et transferts entrants ---------- */

function VueReception({ entrepotId }: { entrepotId: string }) {
  const { data, maj, toast, user, entrepot } = useMagasin(entrepotId);
  const [commande, setCommande] = useState<CommandeFournisseur | null>(null);
  const attendues = data.commandesFournisseurs.filter((c) => c.agenceId === entrepot.agenceId && ["Envoyée", "Confirmée", "Reçue partiellement"].includes(c.statut));
  const transferts = data.transferts.filter((t) => t.versAgenceId === entrepot.agenceId && (t.statut === "Expédié" || t.statut === "En transit"));

  if (commande) return <ReceptionCommande entrepotId={entrepotId} c={commande} onFin={() => setCommande(null)} />;

  return (
    <>
      <Titre sous={entrepot.nom}>Recevoir</Titre>
      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Livraisons fournisseurs</h2>
      {attendues.length === 0 ? <p className="rounded-2xl bg-paper p-4 text-sm text-slate-500 ring-1 ring-slate-200/80">Aucune livraison attendue.</p> : (
        <ul className="space-y-2">
          {attendues.map((c) => {
            const f = data.fournisseurs.find((x) => x.id === c.fournisseurId)!;
            const q = c.lignes.reduce((s, l) => s + l.quantite - l.recu, 0);
            const retard = c.livraisonPrevue < TODAY;
            return (
              <li key={c.id}>
                <button type="button" onClick={() => setCommande(c)} className="flex w-full items-center gap-3 rounded-2xl bg-paper p-4 text-left shadow-xs ring-1 ring-slate-200/80 active:bg-slate-50">
                  <Truck className="h-5 w-5 shrink-0 text-brand-700" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-slate-900">{f.nom}</span>
                    <span className="block text-xs text-slate-500"><span className="font-mono">{c.numero}</span> · {q} unités attendues</span>
                  </span>
                  <Badge ton={retard ? "rouge" : c.statut === "Reçue partiellement" ? "ambre" : "bleu"}>{retard ? "En retard" : c.statut === "Reçue partiellement" ? "Reliquat" : dateCourte(c.livraisonPrevue)}</Badge>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Transferts d&apos;autres agences</h2>
      {transferts.length === 0 ? <p className="rounded-2xl bg-paper p-4 text-sm text-slate-500 ring-1 ring-slate-200/80">Aucun transfert en route.</p> : (
        <ul className="space-y-2">
          {transferts.map((t: Transfert) => {
            const a = data.articles.find((x) => x.id === t.articleId)!;
            return (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-paper p-4 ring-1 ring-slate-200/80">
                <ArrowLeftRight className="h-5 w-5 shrink-0 text-accent-500" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{t.quantite} × {a.nom}</p>
                  <p className="text-xs text-slate-500">De {data.agences.find((x) => x.id === t.deAgenceId)?.ville} · <span className="font-mono">{t.numero}</span></p>
                </div>
                <Bouton taille="sm" icone={Check} onClick={() => { maj((d) => recevoirTransfert(d, t.id, entrepotId, user!.nom), `Réception du transfert ${t.numero}`); vibrer(); toast(`${t.quantite} ${a.unite}(s) entrés en stock.`); }}>Reçu</Bouton>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function ReceptionCommande({ entrepotId, c, onFin }: { entrepotId: string; c: CommandeFournisseur; onFin: () => void }) {
  const { data, maj, toast, user, trouverArticle } = useMagasin(entrepotId);
  const f = data.fournisseurs.find((x) => x.id === c.fournisseurId)!;
  const restantes = c.lignes.filter((l) => l.recu < l.quantite);
  const [qte, setQte] = useState<Record<string, number>>(() => Object.fromEntries(restantes.map((l) => [l.id, 0])));
  const [lots, setLots] = useState<Record<string, { lot: string; peremption: string }>>(() =>
    Object.fromEntries(restantes.map((l, i) => {
      const a = data.articles.find((x) => x.id === l.articleId)!;
      return [l.id, { lot: a.suivi === "Lot" ? `L${TODAY.slice(2, 4)}${TODAY.slice(5, 7)}-${c.numero.slice(-3)}${i}` : "", peremption: a.conservation ? addDays(TODAY, a.conservation) : "" }];
    })),
  );
  const total = Object.values(qte).reduce((s, n) => s + n, 0);
  const exemples = restantes.map((l) => {
    const a = data.articles.find((x) => x.id === l.articleId)!;
    return { code: a.ean, libelle: a.ref };
  });

  return (
    <>
      <button type="button" onClick={onFin} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-600"><ChevronLeft className="h-4 w-4" aria-hidden />Recevoir</button>
      <Titre sous={`${c.numero} · scannez chaque colis ou ajustez les quantités`}>{f.nom}</Titre>
      <Scanner
        exemples={exemples}
        invite="Scannez les articles livrés"
        onCode={(code) => {
          const a = trouverArticle(code);
          const l = a && restantes.find((x) => x.articleId === a.id);
          vibrer();
          if (!l) { toast("Cet article ne fait pas partie de la commande."); return; }
          setQte((q) => ({ ...q, [l.id]: Math.min(l.quantite - l.recu, (q[l.id] ?? 0) + 1) }));
        }}
      />
      <ul className="mt-5 space-y-2">
        {restantes.map((l) => {
          const a = data.articles.find((x) => x.id === l.articleId)!;
          const max = l.quantite - l.recu;
          const n = qte[l.id] ?? 0;
          return (
            <li key={l.id} className={cn("rounded-2xl bg-paper p-4 ring-1", n === max ? "ring-brand-400" : "ring-slate-200/80")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{a.nom}</p>
                  <p className="text-xs text-slate-500">{n} / {max} {a.unite} {n === max && <span className="font-medium text-brand-700">· complet</span>}</p>
                </div>
                <Pas valeur={n} max={max} onChange={(v) => setQte((q) => ({ ...q, [l.id]: v }))} />
              </div>
              {a.suivi === "Lot" && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="text-xs text-slate-600">N° de lot
                    <input value={lots[l.id].lot} onChange={(e) => setLots((x) => ({ ...x, [l.id]: { ...x[l.id], lot: e.target.value } }))} className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-paper px-2.5 font-mono text-sm" />
                  </label>
                  {a.conservation && (
                    <label className="text-xs text-slate-600">Péremption
                      <input type="date" value={lots[l.id].peremption} onChange={(e) => setLots((x) => ({ ...x, [l.id]: { ...x[l.id], peremption: e.target.value } }))} className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-paper px-2.5 text-sm" />
                    </label>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Bouton
        className="mt-5 h-12 w-full text-base"
        icone={PackageCheck}
        disabled={total === 0}
        onClick={() => {
          maj((d) => receptionner(d, c.id, entrepotId, user!.nom, restantes.map((l) => ({ ligneId: l.id, quantite: qte[l.id] ?? 0, lot: lots[l.id].lot || null, peremption: lots[l.id].peremption || null }))), `Réception de ${c.numero} (${total} unités)`);
          vibrer();
          toast(restantes.every((l) => (qte[l.id] ?? 0) >= l.quantite - l.recu) ? "Commande entièrement reçue." : `Réception partielle : ${total} unités entrées.`);
          onFin();
        }}
      >
        Valider la réception ({total})
      </Bouton>
    </>
  );
}

/* ---------- Transfert inter-agences ---------- */

function VueTransfert({ entrepotId }: { entrepotId: string }) {
  const { data, maj, toast, user, entrepot, trouverArticle, stock, exemples } = useMagasin(entrepotId);
  const destinations = data.agences.filter((a) => a.id !== entrepot.agenceId);
  const [vers, setVers] = useState(destinations[0]?.id ?? "");
  const [panier, setPanier] = useState<Record<string, number>>({});
  const aExpedier = data.transferts.filter((t) => t.deAgenceId === entrepot.agenceId && t.statut === "Demandé");
  const lignes = Object.entries(panier).filter(([, n]) => n > 0);

  return (
    <>
      <Titre sous={`Depuis ${entrepot.nom}`}>Transférer</Titre>
      {aExpedier.length > 0 && (
        <>
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Demandes à préparer</h2>
          <ul className="mb-6 space-y-2">
            {aExpedier.map((t) => {
              const a = data.articles.find((x) => x.id === t.articleId)!;
              const dispo = (stock(a.id)?.physique ?? 0) - (stock(a.id)?.reserve ?? 0);
              return (
                <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-paper p-4 ring-1 ring-slate-200/80">
                  <PackageOpen className="h-5 w-5 shrink-0 text-accent-500" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{t.quantite} × {a.nom}</p>
                    <p className="text-xs text-slate-500">Pour {data.agences.find((x) => x.id === t.versAgenceId)?.ville} · {dispo} disponibles ici</p>
                  </div>
                  <Bouton taille="sm" disabled={dispo < t.quantite} onClick={() => {
                    maj((d) => ({
                      ...expedierTransfert({ ...d, transferts: d.transferts.filter((x) => x.id !== t.id) }, entrepotId, t.versAgenceId, t.articleId, t.quantite, user!.nom),
                    }), `Expédition de ${t.numero}`);
                    vibrer();
                    toast(`Transfert expédié vers ${data.agences.find((x) => x.id === t.versAgenceId)?.ville}.`);
                  }}>Expédier</Bouton>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Nouvel envoi</h2>
      <label className="mb-3 block">
        <span className="text-sm font-medium text-slate-800">Agence de destination</span>
        <select value={vers} onChange={(e) => setVers(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-paper px-3 text-base">
          {destinations.map((a) => <option key={a.id} value={a.id}>{a.nom}</option>)}
        </select>
      </label>
      <Scanner
        exemples={exemples}
        invite="Scannez les articles à envoyer"
        onCode={(code) => {
          const a = trouverArticle(code);
          vibrer();
          if (!a) { toast("Code inconnu."); return; }
          const dispo = (stock(a.id)?.physique ?? 0) - (stock(a.id)?.reserve ?? 0);
          setPanier((p) => {
            const n = (p[a.id] ?? 0) + 1;
            if (n > dispo) { toast(`Stock disponible insuffisant (${dispo}).`); return p; }
            return { ...p, [a.id]: n };
          });
        }}
      />
      {lignes.length > 0 && (
        <ul className="mt-5 space-y-2">
          {lignes.map(([aid, n]) => {
            const a = data.articles.find((x) => x.id === aid)!;
            const dispo = (stock(aid)?.physique ?? 0) - (stock(aid)?.reserve ?? 0);
            return (
              <li key={aid} className="flex items-center justify-between gap-2 rounded-2xl bg-paper p-4 ring-1 ring-slate-200/80">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900">{a.nom}</p>
                  <p className="text-xs text-slate-500">{dispo} disponibles</p>
                </div>
                <Pas valeur={n} max={dispo} onChange={(v) => setPanier((p) => ({ ...p, [aid]: v }))} />
              </li>
            );
          })}
        </ul>
      )}
      <Bouton
        className="mt-5 h-12 w-full text-base"
        icone={Truck}
        disabled={lignes.length === 0}
        onClick={() => {
          maj((d) => lignes.reduce((acc, [aid, n]) => expedierTransfert(acc, entrepotId, vers, aid, n, user!.nom), d), `Transfert vers ${data.agences.find((a) => a.id === vers)?.ville}`);
          vibrer();
          toast(`${lignes.length} transfert${lignes.length > 1 ? "s" : ""} expédié${lignes.length > 1 ? "s" : ""} vers ${data.agences.find((a) => a.id === vers)?.ville}.`);
          setPanier({});
        }}
      >
        Expédier ({lignes.reduce((s, [, n]) => s + n, 0)} unités)
      </Bouton>
    </>
  );
}

/* ---------- Inventaire tournant (comptage à l'aveugle) ---------- */

function VueInventaire({ entrepotId }: { entrepotId: string }) {
  const { data, maj, toast, user, entrepot, trouverArticle } = useMagasin(entrepotId);
  // La sélection du jour reste stable pendant le comptage (la vue est recréée à chaque changement d'entrepôt).
  const [selection] = useState(() =>
    data.stocks.filter((s) => s.entrepotId === entrepotId).sort((a, b) => a.dernierComptage.localeCompare(b.dernierComptage)).slice(0, 6),
  );
  const [compte, setCompte] = useState<Record<string, number | null>>(() => Object.fromEntries(selection.map((s) => [s.articleId, null])));
  const [revue, setRevue] = useState(false);
  const saisis = selection.filter((s) => compte[s.articleId] !== null).length;
  const historique = data.comptages.filter((c) => c.entrepotId === entrepotId).slice(0, 3);

  const lignes = selection.map((s) => ({ articleId: s.articleId, theorique: s.physique, compte: compte[s.articleId] ?? s.physique }));
  const ecarts = lignes.filter((l) => compte[l.articleId] !== null && l.compte !== l.theorique);

  if (revue) {
    return (
      <>
        <button type="button" onClick={() => setRevue(false)} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-600"><ChevronLeft className="h-4 w-4" aria-hidden />Reprendre le comptage</button>
        <Titre sous={`${saisis} emplacements comptés`}>Écarts constatés</Titre>
        {ecarts.length === 0 ? (
          <p className="rounded-2xl bg-brand-50 p-4 text-sm text-brand-900">Aucun écart : le stock théorique est juste.</p>
        ) : (
          <ul className="space-y-2">
            {ecarts.map((l) => {
              const a = data.articles.find((x) => x.id === l.articleId)!;
              const d = l.compte - l.theorique;
              return (
                <li key={l.articleId} className="flex items-center gap-3 rounded-2xl bg-paper p-4 ring-1 ring-slate-200/80">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{a.nom}</p>
                    <p className="text-xs text-slate-500">Théorique {l.theorique} · compté {l.compte}</p>
                  </div>
                  <span className={cn("font-display text-xl font-semibold tabular-nums", d < 0 ? "text-rose-700" : "text-brand-700")}>{d > 0 ? `+${d}` : d}</span>
                </li>
              );
            })}
          </ul>
        )}
        <Bouton className="mt-5 h-12 w-full text-base" icone={Check} onClick={() => {
          maj((d) => validerComptage(d, entrepotId, user!.nom, lignes.filter((l) => compte[l.articleId] !== null)), `Inventaire (${lignes.length} articles)`);
          vibrer();
          toast(ecarts.length ? `Inventaire validé : ${ecarts.length} ajustement${ecarts.length > 1 ? "s" : ""} de stock.` : "Inventaire validé sans écart.");
          setRevue(false);
          setCompte(Object.fromEntries(selection.map((s) => [s.articleId, null])));
        }}>
          Valider et ajuster le stock
        </Bouton>
      </>
    );
  }

  return (
    <>
      <Titre sous={`${entrepot.nom} · comptage à l'aveugle : le stock théorique s'affiche après validation`}>Inventaire tournant</Titre>
      <Scanner
        exemples={selection.slice(0, 4).map((s) => ({ code: data.articles.find((a) => a.id === s.articleId)!.ean, libelle: data.articles.find((a) => a.id === s.articleId)!.ref }))}
        invite="Scannez chaque unité de l'emplacement"
        onCode={(code) => {
          const a = trouverArticle(code);
          vibrer();
          if (!a || !(a.id in compte)) { toast("Article hors de la liste du jour."); return; }
          setCompte((c) => ({ ...c, [a.id]: (c[a.id] ?? 0) + 1 }));
        }}
      />
      <h2 className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Emplacements du jour · {saisis}/{selection.length}</h2>
      <ul className="space-y-2">
        {selection.map((s) => {
          const a = data.articles.find((x) => x.id === s.articleId)!;
          const v = compte[s.articleId];
          return (
            <li key={s.articleId} className={cn("flex items-center gap-3 rounded-2xl bg-paper p-4 ring-1", v !== null ? "ring-brand-400" : "ring-slate-200/80")}>
              <span className="w-14 shrink-0 rounded-lg bg-slate-100 py-1.5 text-center font-mono text-xs font-semibold text-slate-700">{s.emplacement}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{a.nom}</p>
                <p className="text-xs text-slate-500">dernier comptage {dateCourte(s.dernierComptage)}</p>
              </div>
              <Pas valeur={v ?? 0} onChange={(n) => setCompte((c) => ({ ...c, [s.articleId]: n }))} />
            </li>
          );
        })}
      </ul>
      <Bouton className="mt-5 h-12 w-full text-base" disabled={saisis === 0} onClick={() => setRevue(true)}>Terminer le comptage</Bouton>

      {historique.length > 0 && (
        <>
          <h2 className="mb-2 mt-7 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Derniers inventaires</h2>
          <ul className="divide-y divide-slate-200/70 rounded-2xl bg-paper ring-1 ring-slate-200/80">
            {historique.map((h) => {
              const nEcarts = h.lignes.filter((l) => l.compte !== l.theorique).length;
              return (
                <li key={h.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <Avatar nom={h.par} taille="sm" />
                  <span className="min-w-0 flex-1"><span className="block font-mono text-xs text-slate-900">{h.numero}</span><span className="text-xs text-slate-500">{date(h.date)} · {h.lignes.length} emplacements</span></span>
                  <Badge ton={nEcarts ? "ambre" : "vert"}>{nEcarts ? `${nEcarts} écart${nEcarts > 1 ? "s" : ""}` : "Juste"}</Badge>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}


/* ---------- Livraison des commandes clients ---------- */

function VueLivraison({ entrepotId, retour }: { entrepotId: string; retour: () => void }) {
  const { data, entrepot } = useMagasin(entrepotId);
  const [choix, setChoix] = useState<CommandeClient | null>(null);
  const commandes = data.commandesClients
    .filter((c) => c.entrepotId === entrepotId && (c.statut === "Confirmée" || c.statut === "Livrée partiellement"))
    .sort((a, b) => a.livraisonPrevue.localeCompare(b.livraisonPrevue));
  if (choix) return <PreparerLivraison key={choix.id} entrepotId={entrepotId} commande={data.commandesClients.find((c) => c.id === choix.id) ?? choix} onFin={() => setChoix(null)} />;
  return (
    <>
      <button type="button" onClick={retour} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-600"><ChevronLeft className="h-4 w-4" aria-hidden />Accueil</button>
      <Titre sous={`Depuis ${entrepot.nom}, par date de livraison`}>Livrer les clients</Titre>
      {commandes.length === 0 ? (
        <div className="rounded-3xl bg-paper shadow-card"><EtatVide titre="Aucune commande à livrer" texte="Les commandes confirmées dans l'ERP apparaissent ici." /></div>
      ) : (
        <ul className="space-y-2">
          {commandes.map((c) => {
            const client = data.clients.find((x) => x.id === c.clientId);
            const dispo = disponibilitesCommande(data, c);
            const pret = dispo.every((x) => x.reste === 0 || x.manque === 0);
            const retard = c.livraisonPrevue < TODAY;
            return (
              <li key={c.id}>
                <button type="button" onClick={() => setChoix(c)} className="flex w-full items-center gap-3 rounded-2xl bg-paper p-4 text-left ring-1 ring-slate-200/80 active:bg-slate-50">
                  <Truck className={cn("h-5 w-5 shrink-0", retard ? "text-rose-600" : "text-brand-700")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-900">{client?.nom}</span>
                    <span className="block text-xs text-slate-500">{c.numero} · {retard ? "en retard, prévue le" : "prévue le"} {date(c.livraisonPrevue)}</span>
                  </span>
                  <Badge ton={pret ? "vert" : "ambre"}>{pret ? "Prêt" : "Incomplet"}</Badge>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function PreparerLivraison({ entrepotId, commande: c, onFin }: { entrepotId: string; commande: CommandeClient; onFin: () => void }) {
  const { data, maj, toast, user } = useMagasin(entrepotId);
  const client = data.clients.find((x) => x.id === c.clientId);
  const dispo = disponibilitesCommande(data, c);
  const lignes = c.lignes.filter((l) => l.quantite > l.livre);
  const [qte, setQte] = useState<Record<string, number>>(() => Object.fromEntries(lignes.map((l) => {
    const d = dispo.find((x) => x.ligneId === l.id)!;
    return [l.id, Math.min(d.reste, d.disponible)];
  })));
  const [receptionnaire, setReceptionnaire] = useState(client?.contact ?? "");
  const total = Object.values(qte).reduce((s, n) => s + n, 0);
  return (
    <>
      <button type="button" onClick={onFin} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-600"><ChevronLeft className="h-4 w-4" aria-hidden />Commandes à livrer</button>
      <Titre sous={`${c.numero} · ${c.adresseLivraison}`}>{client?.nom}</Titre>
      {c.note && <p className="mb-4 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-900 ring-1 ring-inset ring-accent-100">Consigne : {c.note}</p>}
      <ul className="space-y-2">
        {lignes.map((l) => {
          const d = dispo.find((x) => x.ligneId === l.id)!;
          const max = Math.min(d.reste, d.disponible);
          const s = l.articleId ? data.stocks.find((x) => x.articleId === l.articleId && x.entrepotId === entrepotId) : null;
          return (
            <li key={l.id} className="rounded-2xl bg-paper p-4 ring-1 ring-slate-200/80">
              <p className="font-medium text-slate-900">{l.designation}</p>
              <p className="text-xs text-slate-500">
                Reste {d.reste}{s ? ` · emplacement ${s.emplacement}` : " · prestation"}
                {d.manque > 0 && <span className="font-medium text-rose-700"> · manque {d.manque}</span>}
              </p>
              <div className="mt-3 flex justify-end"><Pas valeur={qte[l.id] ?? 0} onChange={(v) => setQte({ ...qte, [l.id]: Math.min(max, v) })} max={max} /></div>
            </li>
          );
        })}
      </ul>
      <label className="mt-4 block">
        <span className="text-sm font-medium text-slate-800">Réceptionnaire chez le client</span>
        <input value={receptionnaire} onChange={(e) => setReceptionnaire(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-paper px-3.5 text-sm focus:border-brand-500 focus:outline-none" />
      </label>
      <Bouton
        className="mt-5 h-12 w-full text-base"
        icone={Truck}
        disabled={total === 0 || !receptionnaire.trim()}
        onClick={() => {
          const r = livrerCommande(data, c.id, Object.entries(qte).map(([ligneId, quantite]) => ({ ligneId, quantite })), { par: user!.nom, transporteur: "Véhicule de l'agence", receptionnaire: receptionnaire.trim() });
          if (!r.livraison) { toast("Rien à livrer pour le moment."); return; }
          maj(() => r.donnees, `Livraison ${r.livraison.numero} pour ${client?.nom}`);
          vibrer();
          toast(`Bon de livraison ${r.livraison.numero} créé : ${total} unités sorties.`);
          onFin();
        }}
      >
        Valider la livraison ({total})
      </Bouton>
    </>
  );
}
