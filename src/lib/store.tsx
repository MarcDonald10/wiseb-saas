"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { convertir as convertirDevise, deviseDe, filialeDe } from "./calculs";
import { journaliser } from "./actions";
import { comptabiliser } from "./compta/automatismes";
import { maintenant, montant, montantCourt } from "./format";
import { appareil } from "./securite";
import { donneesInitiales, type Donnees } from "./mock";
import type { Agence, Droit, Employe, Filiale, ModuleId, Perimetre, Profil } from "./types";

/* ---------- Session (démo : conservée dans le navigateur) ---------- */

const CLE = "wised.session";
const ecouteurs = new Set<() => void>();
let memoire = ""; // repli si localStorage est indisponible

function lire(): string {
  try {
    return window.localStorage.getItem(CLE) ?? "";
  } catch {
    return memoire;
  }
}
function ecrire(valeur: string) {
  memoire = valeur;
  try {
    if (valeur) window.localStorage.setItem(CLE, valeur);
    else window.localStorage.removeItem(CLE);
  } catch {
    /* stockage indisponible : la session reste en mémoire */
  }
  ecouteurs.forEach((f) => f());
}
function abonner(f: () => void) {
  ecouteurs.add(f);
  return () => {
    ecouteurs.delete(f);
  };
}

/* ---------- Activité (fin de session pour inactivité) ---------- */

const CLE_ACTIVITE = "wised.activite";
export const CLE_MESSAGE = "wised.message";
let activiteMemoire = 0;
let derniereEcriture = 0;
/** Dernière activité, partagée entre les onglets ouverts. */
function derniereActivite() {
  try {
    return Number(window.localStorage.getItem(CLE_ACTIVITE)) || activiteMemoire;
  } catch {
    return activiteMemoire;
  }
}
function marquerActivite(force: boolean) {
  const t = Date.now();
  activiteMemoire = t;
  if (!force && t - derniereEcriture < 5000) return;
  derniereEcriture = t;
  try {
    window.localStorage.setItem(CLE_ACTIVITE, String(t));
  } catch {
    /* stockage indisponible : l'activité reste en mémoire */
  }
}

/* ---------- Données (démo : sauvegardées dans le navigateur) ---------- */

const CLE_DONNEES = "wised.donnees";
const VERSION = 6;

function lireDonnees(): Donnees {
  if (typeof window === "undefined") return donneesInitiales;
  try {
    const brut = window.localStorage.getItem(CLE_DONNEES);
    if (brut) {
      const s = JSON.parse(brut) as { v?: number; d?: Donnees };
      if (s.v === VERSION && s.d) return s.d;
    }
  } catch {
    /* données illisibles : on repart des données de démonstration */
  }
  return donneesInitiales;
}

/** Agences couvertes par un périmètre, résolues à chaque fois : une agence ajoutée à une filiale y entre aussitôt. */
export function agencesDuPerimetre(d: Pick<Donnees, "agences" | "filiales">, p: Perimetre): string[] {
  if (p.niveau === "groupe") return d.agences.map((a) => a.id);
  if (p.niveau === "region") return d.agences.filter((a) => p.ids.includes(d.filiales.find((f) => f.id === a.filialeId)?.regionId ?? "")).map((a) => a.id);
  if (p.niveau === "filiale") return d.agences.filter((a) => p.ids.includes(a.filialeId)).map((a) => a.id);
  return d.agences.filter((a) => p.ids.includes(a.id)).map((a) => a.id);
}

/** Nœud du sélecteur de périmètre : groupe, sous-région, filiale ou agence. */
export type Noeud = { cle: string; libelle: string; niveau: "groupe" | "region" | "filiale" | "agence"; profondeur: number; agences: string[]; detail: string };

/* ---------- Contexte ---------- */

type Toast = { id: number; message: string; ton: "succes" | "info" };

type App = {
  /** false tant que la session n'a pas été lue (premier rendu) */
  pret: boolean;
  user: Profil | null;
  /** fiche salarié de l'utilisateur connecté */
  employe: Employe | null;
  /** ouvre la session (après vérification du mot de passe et, si besoin, du code) */
  connecter: (utilisateurId: string) => void;
  /** ferme la session ; « expiree » affiche un message sur la page de connexion */
  deconnecter: (raison?: "expiree") => void;
  /** secondes avant la fin de session pour inactivité, quand il en reste moins d'une minute */
  finSessionDans: number | null;
  prolongerSession: () => void;
  /** sélection : "all", "r:<région>", "f:<filiale>" ou un identifiant d'agence */
  selection: string;
  /** agence sélectionnée seule, ou "all" si plusieurs agences sont affichées */
  agenceId: string;
  choisirAgence: (cle: string) => void;
  noeuds: Noeud[];
  libellePerimetre: string;
  agencesVisibles: Agence[];
  agencesAffichees: Agence[];
  consolide: boolean;
  peutConsolider: boolean;
  /** vrai si l'enregistrement appartient au périmètre affiché */
  dansPerimetre: (agenceId: string) => boolean;
  /** vrai si l'agence fait partie des agences de l'utilisateur (quel que soit le périmètre affiché) */
  dansScope: (agenceId: string) => boolean;
  filtrer: <T extends { agenceId: string }>(liste: T[]) => T[];
  nomAgence: (id: string) => string;
  filiale: (agenceId: string) => Filiale | undefined;
  /** agence par défaut pour une création */
  agenceParDefaut: string;
  peut: (module: ModuleId) => boolean;
  droit: (d: Droit) => boolean;
  /* Devises */
  multiDevise: boolean;
  deviseVue: string;
  choisirDevise: (code: string) => void;
  /** montant d'un document, dans la devise de son agence */
  argent: (n: number, agenceId: string) => string;
  argentCourt: (n: number, agenceId: string) => string;
  /** montant agrégé, déjà converti dans la devise d'affichage */
  total: (n: number) => string;
  totalCourt: (n: number) => string;
  /** convertit un montant d'une agence vers la devise d'affichage */
  versVue: (n: number, agenceId: string) => number;
  data: Donnees;
  maj: (f: (d: Donnees) => Donnees) => void;
  reinitialiser: () => void;
  toast: (message: string, ton?: Toast["ton"]) => void;
  toasts: Toast[];
};

const Ctx = createContext<App | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const brut = useSyncExternalStore(abonner, lire, () => null);
  const [data, setData] = useState<Donnees>(lireDonnees);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [finSessionDans, setFinSessionDans] = useState<number | null>(null);
  const compteur = useRef(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(CLE_DONNEES, JSON.stringify({ v: VERSION, d: data }));
    } catch {
      /* stockage plein ou indisponible : les données restent en mémoire */
    }
  }, [data]);

  const session = useMemo(() => {
    if (!brut) return { u: "", a: "all", dv: "" };
    try {
      const s = JSON.parse(brut) as { u?: string; a?: string; dv?: string };
      return { u: s.u ?? "", a: s.a ?? "all", dv: s.dv ?? "" };
    } catch {
      return { u: "", a: "all", dv: "" };
    }
  }, [brut]);

  const user = useMemo<Profil | null>(() => {
    const u = data.utilisateurs.find((x) => x.id === session.u && x.actif);
    const role = u && data.roles.find((r) => r.id === u.roleId);
    if (!u || !role) return null;
    const p = u.perimetre;
    const fournisseur = u.fournisseurId ? data.fournisseurs.find((f) => f.id === u.fournisseurId)?.nom : null;
    const lieu =
      p.niveau === "groupe" ? "Groupe"
        : p.niveau === "region" ? p.ids.map((id) => data.regions.find((r) => r.id === id)?.nom).join(", ")
          : p.niveau === "filiale" ? p.ids.map((id) => data.filiales.find((f) => f.id === id)?.pays).join(", ")
            : p.ids.map((id) => data.agences.find((a) => a.id === id)?.ville).join(", ");
    return {
      ...u, roleNom: role.nom, modules: role.modules, droits: role.droits, externe: !!role.externe,
      scope: p.niveau === "groupe" ? "all" : agencesDuPerimetre(data, p),
      role: fournisseur ? `Fournisseur · ${fournisseur}` : p.niveau === "groupe" ? role.nom : `${role.nom} · ${lieu}`,
    };
  }, [data, session.u]);

  // Fin de session après une période d'inactivité (durée réglée dans la politique de sécurité).
  const inactivite = data.politiqueSecurite.inactivite;
  const fermer = useCallback((raison?: "expiree") => {
    const uid = session.u;
    if (uid) {
      setData((d) => journaliser(d, uid, raison === "expiree" ? "Session expirée" : "Déconnexion", maintenant(), appareil()));
      if (raison) {
        try { window.sessionStorage.setItem(CLE_MESSAGE, raison); } catch { /* sans effet */ }
      }
    }
    setFinSessionDans(null);
    ecrire("");
  }, [session.u]);
  const prolongerSession = useCallback(() => {
    marquerActivite(true);
    setFinSessionDans(null);
  }, []);
  useEffect(() => {
    if (!user) return;
    marquerActivite(true);
    const surActivite = () => marquerActivite(false);
    const evenements = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    evenements.forEach((e) => window.addEventListener(e, surActivite, { passive: true }));
    const minuterie = window.setInterval(() => {
      const reste = Math.round((derniereActivite() + inactivite * 60000 - Date.now()) / 1000);
      if (reste <= 0) fermer("expiree");
      else setFinSessionDans(reste <= 60 ? reste : null);
    }, 1000);
    return () => {
      evenements.forEach((e) => window.removeEventListener(e, surActivite));
      window.clearInterval(minuterie);
    };
  }, [user, inactivite, fermer]);

  const toast = useCallback((message: string, ton: Toast["ton"] = "succes") => {
    const id = ++compteur.current;
    setToasts((t) => [...t, { id, message, ton }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const valeur = useMemo<App>(() => {
    const ids = user ? agencesDuPerimetre(data, user.perimetre) : [];
    const agencesVisibles = data.agences.filter((a) => ids.includes(a.id));

    // Nœuds du sélecteur : seulement ceux entièrement compris dans le périmètre de l'utilisateur.
    const noeuds: Noeud[] = [];
    const dans = (liste: string[]) => liste.length > 0 && liste.every((x) => ids.includes(x));
    if (ids.length > 1) {
      const pays = new Set(agencesVisibles.map((a) => a.filialeId)).size;
      noeuds.push({ cle: "all", libelle: user?.perimetre.niveau === "groupe" ? data.groupe.nom : "Tout mon périmètre", niveau: "groupe", profondeur: 0, agences: ids, detail: `${pays} pays · ${ids.length} agences` });
    }
    for (const r of data.regions) {
      const agR = data.agences.filter((a) => data.filiales.find((f) => f.id === a.filialeId)?.regionId === r.id).map((a) => a.id);
      const regionEntiere = dans(agR);
      if (regionEntiere && agR.length > 0) noeuds.push({ cle: `r:${r.id}`, libelle: r.nom, niveau: "region", profondeur: 1, agences: agR, detail: "Sous-région" });
      for (const f of data.filiales.filter((x) => x.regionId === r.id)) {
        const agF = data.agences.filter((a) => a.filialeId === f.id).map((a) => a.id);
        const filialeEntiere = dans(agF);
        if (filialeEntiere && agF.length > 1) noeuds.push({ cle: `f:${f.id}`, libelle: f.pays, niveau: "filiale", profondeur: 2, agences: agF, detail: `${f.devise} · ${agF.length} agences` });
        for (const a of data.agences.filter((x) => x.filialeId === f.id && ids.includes(x.id))) {
          noeuds.push({ cle: a.id, libelle: a.nom, niveau: "agence", profondeur: agF.length > 1 && filialeEntiere ? 3 : 2, agences: [a.id], detail: agF.length > 1 ? a.code : `${f.pays} · ${f.devise}` });
        }
      }
    }
    const noeud = noeuds.find((n) => n.cle === session.a) ?? noeuds[0];
    const selection = noeud?.cle ?? "all";
    const selectionnees = noeud?.agences ?? ids;
    const agencesAffichees = data.agences.filter((a) => selectionnees.includes(a.id));
    const dansPerimetre = (id: string) => selectionnees.includes(id);

    const devisesAffichees = [...new Set(agencesAffichees.map((a) => deviseDe(data, a.id)))];
    const multiDevise = devisesAffichees.length > 1;
    const deviseVue = session.dv && data.devises.some((x) => x.code === session.dv)
      ? session.dv
      : multiDevise ? data.groupe.deviseConsolidation : (devisesAffichees[0] ?? data.groupe.deviseConsolidation);
    const ecrireSession = (patch: Partial<typeof session>) => ecrire(JSON.stringify({ ...session, ...patch }));

    const libellePerimetre = !noeud ? "—"
      : noeud.niveau === "groupe" ? (noeud.cle === "all" && user?.perimetre.niveau === "groupe" ? `Groupe · ${noeud.detail}` : `${noeud.libelle} · ${noeud.detail}`)
        : noeud.niveau === "region" ? `Sous-région ${noeud.libelle}`
          : noeud.niveau === "filiale" ? `Filiale ${noeud.libelle}`
            : `Agence ${noeud.libelle}`;

    return {
      pret: brut !== null,
      user,
      employe: (user?.employeId && data.employes.find((e) => e.id === user.employeId)) || null,
      connecter: (id) => {
        marquerActivite(true);
        ecrire(JSON.stringify({ u: id, a: "all", dv: "" }));
      },
      deconnecter: fermer,
      finSessionDans,
      prolongerSession,
      selection,
      agenceId: noeud?.niveau === "agence" ? noeud.cle : "all",
      choisirAgence: (cle) => ecrireSession({ a: cle }),
      noeuds,
      libellePerimetre,
      agencesVisibles,
      agencesAffichees,
      consolide: selectionnees.length > 1,
      peutConsolider: ids.length > 1,
      dansPerimetre,
      dansScope: (id) => ids.includes(id),
      filtrer: (liste) => liste.filter((x) => dansPerimetre(x.agenceId)),
      nomAgence: (id) => data.agences.find((a) => a.id === id)?.nom ?? "—",
      filiale: (agenceId) => filialeDe(data, agenceId),
      agenceParDefaut: selectionnees[0] ?? ids[0] ?? "",
      peut: (m) => !!user?.modules.includes(m),
      droit: (d) => !!user?.droits.includes(d),
      multiDevise,
      deviseVue,
      choisirDevise: (code) => ecrireSession({ dv: code }),
      argent: (n, agenceId) => montant(n, deviseDe(data, agenceId), multiDevise),
      argentCourt: (n, agenceId) => montantCourt(n, deviseDe(data, agenceId), multiDevise),
      total: (n) => montant(n, deviseVue, multiDevise || deviseVue !== devisesAffichees[0]),
      totalCourt: (n) => montantCourt(n, deviseVue, multiDevise || deviseVue !== devisesAffichees[0]),
      versVue: (n, agenceId) => convertirDevise(data, n, deviseDe(data, agenceId), deviseVue),
      data,
      // Chaque opération métier passe ses écritures comptables dans la foulée.
      maj: (f) => setData((d) => comptabiliser(d, f(d))),
      reinitialiser: () => setData(donneesInitiales),
      toast,
      toasts,
    };
  }, [brut, user, session, data, toast, toasts, fermer, finSessionDans, prolongerSession]);

  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp doit être utilisé dans <AppProvider>");
  return ctx;
}
