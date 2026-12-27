"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CloudOff, Download, RefreshCw, Share, X } from "lucide-react";
import { simulerCoupure, useReseau } from "@/lib/hors-ligne";
import { Interrupteur, cn } from "./ui";

/** Enregistre le service worker (en production seulement) pour que l'application s'ouvre sans réseau. */
export function EnregistrementSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* navigateur sans service worker : l'application reste utilisable en ligne */
    });
  }, []);
  return null;
}

/** Bandeau d'état du réseau et de la file d'envoi. */
export function BandeauReseau() {
  const { enLigne, file, envoi, dernierEnvoi } = useReseau();
  const [vu, setVu] = useState(0);
  const recent = dernierEnvoi && dernierEnvoi.date > vu;

  useEffect(() => {
    if (!dernierEnvoi) return;
    const t = window.setTimeout(() => setVu(dernierEnvoi.date), 4000);
    return () => window.clearTimeout(t);
  }, [dernierEnvoi]);

  if (enLigne && !envoi && !recent) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center gap-2.5 px-4 py-2.5 text-sm",
        !enLigne ? "bg-accent-400 text-ink" : envoi ? "bg-brand-700 text-white" : "bg-brand-50 text-brand-800",
      )}
    >
      {!enLigne ? <CloudOff className="h-4 w-4 shrink-0" aria-hidden /> : envoi ? <RefreshCw className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />}
      <span className="flex-1">
        {!enLigne
          ? file.length
            ? <><strong>Hors ligne.</strong> {file.length} saisie{file.length > 1 ? "s" : ""} en attente d&apos;envoi.</>
            : <><strong>Hors ligne.</strong> Vous pouvez continuer : vos saisies seront envoyées au retour du réseau.</>
          : envoi
            ? `Réseau revenu : envoi de ${file.length} saisie${file.length > 1 ? "s" : ""}…`
            : `${dernierEnvoi!.nombre} saisie${dernierEnvoi!.nombre > 1 ? "s" : ""} envoyée${dernierEnvoi!.nombre > 1 ? "s" : ""}.`}
      </span>
    </div>
  );
}

/** Liste des saisies en attente (affichée quand la file n'est pas vide). */
export function FileAttente() {
  const { file, enLigne } = useReseau();
  if (!file.length) return null;
  return (
    <section className="rounded-2xl bg-paper p-4 ring-1 ring-accent-200">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-700">En attente d&apos;envoi · {file.length}</h2>
      <ul className="mt-2 space-y-1.5 text-sm">
        {file.slice(-5).reverse().map((e) => (
          <li key={e.id} className="flex items-center gap-2 text-slate-700">
            <span className="font-mono text-xs text-slate-500">{e.date}</span>
            <span className="min-w-0 flex-1 truncate">{e.libelle}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">{enLigne ? "Envoi en cours…" : "Envoi automatique dès le retour du réseau, avec l'heure réelle de chaque saisie."}</p>
    </section>
  );
}

type InvitationInstallation = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/** Proposition d'installation sur l'écran d'accueil (Android et ordinateur), ou mode d'emploi sur iPhone. */
export function Installation({ nom }: { nom: string }) {
  const [invitation, setInvitation] = useState<InvitationInstallation | null>(null);
  const [ios, setIos] = useState(false);
  const [installee, setInstallee] = useState(false);
  const [ferme, setFerme] = useState(false);

  useEffect(() => {
    const autonome = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- état du navigateur lu une fois au chargement
    setInstallee(autonome);
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) && !autonome);
    const surInvitation = (e: Event) => {
      e.preventDefault();
      setInvitation(e as InvitationInstallation);
    };
    const surInstallee = () => setInstallee(true);
    window.addEventListener("beforeinstallprompt", surInvitation);
    window.addEventListener("appinstalled", surInstallee);
    return () => {
      window.removeEventListener("beforeinstallprompt", surInvitation);
      window.removeEventListener("appinstalled", surInstallee);
    };
  }, []);

  if (installee || ferme || (!invitation && !ios)) return null;
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-ink p-4 text-white shadow-lg">
      <Download className="mt-0.5 h-5 w-5 shrink-0 text-accent-300" aria-hidden />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">Installer {nom}</p>
        {invitation ? (
          <p className="mt-0.5 text-brand-100/80">Une icône sur l&apos;écran d&apos;accueil, l&apos;ouverture en plein écran et le travail sans réseau.</p>
        ) : (
          <p className="mt-0.5 text-brand-100/80">Touchez <Share className="inline h-3.5 w-3.5" aria-label="Partager" /> puis « Sur l&apos;écran d&apos;accueil ».</p>
        )}
        {invitation && (
          <button
            type="button"
            onClick={async () => {
              await invitation.prompt();
              const choix = await invitation.userChoice;
              if (choix.outcome === "accepted") setInstallee(true);
              setInvitation(null);
            }}
            className="mt-3 rounded-full bg-accent-400 px-4 py-2 text-sm font-semibold text-ink hover:bg-accent-300"
          >
            Installer
          </button>
        )}
      </div>
      <button type="button" onClick={() => setFerme(true)} aria-label="Fermer" className="rounded-full p-1 text-brand-100 hover:bg-white/10"><X className="h-4 w-4" aria-hidden /></button>
    </div>
  );
}

/** Interrupteur de démonstration pour couper le réseau sans les outils du navigateur. */
export function SimulationCoupure() {
  const { coupure } = useReseau();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 px-4 py-3 text-sm">
      <span className="flex-1">
        <span className="block font-medium text-slate-800">Simuler une coupure réseau</span>
        <span className="block text-xs text-slate-500">Démonstration : vos saisies partent dans la file d&apos;envoi.</span>
      </span>
      <Interrupteur actif={coupure} libelle="Simuler une coupure réseau" onChange={() => simulerCoupure(!coupure)} />
    </div>
  );
}
