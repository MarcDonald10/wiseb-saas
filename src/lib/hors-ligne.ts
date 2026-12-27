"use client";

/**
 * Travail sans réseau (application magasinier et badgeage).
 * Chaque saisie est appliquée tout de suite sur le téléphone et gardée dans une file d'envoi.
 * Dès que le réseau revient, la file est envoyée au serveur, dans l'ordre, avec l'heure réelle de chaque saisie.
 * En démonstration, l'envoi est simulé ; le serveur branchera ici l'appel POST /v1/synchronisation.
 */
import { useSyncExternalStore } from "react";

export type Envoi = { id: string; libelle: string; app: "magasin" | "badgeage"; date: string };
type Etat = { enLigne: boolean; coupure: boolean; file: Envoi[]; envoi: boolean; dernierEnvoi: { nombre: number; date: number } | null };

const CLE_FILE = "wised.file";
const CLE_COUPURE = "wised.coupure";
const ecouteurs = new Set<() => void>();
let etat: Etat = { enLigne: true, coupure: false, file: [], envoi: false, dernierEnvoi: null };
let demarre = false;
const SERVEUR: Etat = { enLigne: true, coupure: false, file: [], envoi: false, dernierEnvoi: null };

function lireFile(): Envoi[] {
  try {
    return JSON.parse(window.localStorage.getItem(CLE_FILE) ?? "[]") as Envoi[];
  } catch {
    return [];
  }
}
function ecrireFile(file: Envoi[]) {
  try {
    window.localStorage.setItem(CLE_FILE, JSON.stringify(file));
  } catch {
    /* stockage plein : la file reste en mémoire */
  }
}
function changer(patch: Partial<Etat>) {
  etat = { ...etat, ...patch };
  ecouteurs.forEach((f) => f());
}

const reseauReel = () => (typeof navigator === "undefined" ? true : navigator.onLine);

function recalculer() {
  const enLigne = reseauReel() && !etat.coupure;
  changer({ enLigne });
  if (enLigne) envoyer();
}

/** Envoi de la file, simulé : une demi-seconde par lot de saisies. */
function envoyer() {
  if (etat.envoi || etat.file.length === 0 || !etat.enLigne) return;
  changer({ envoi: true });
  window.setTimeout(() => {
    if (!etat.enLigne) {
      changer({ envoi: false });
      return;
    }
    const nombre = etat.file.length;
    ecrireFile([]);
    changer({ file: [], envoi: false, dernierEnvoi: { nombre, date: Date.now() } });
  }, 1200);
}

function demarrer() {
  if (demarre || typeof window === "undefined") return;
  demarre = true;
  let coupure = false;
  try {
    coupure = window.sessionStorage.getItem(CLE_COUPURE) === "1";
  } catch {
    /* sans effet */
  }
  etat = { ...etat, coupure, file: lireFile() };
  window.addEventListener("online", recalculer);
  window.addEventListener("offline", recalculer);
  window.addEventListener("storage", (e) => {
    if (e.key === CLE_FILE) changer({ file: lireFile() });
  });
  recalculer();
}

function abonner(f: () => void) {
  demarrer();
  ecouteurs.add(f);
  return () => {
    ecouteurs.delete(f);
  };
}

/** Ajoute une saisie à la file si le téléphone est hors ligne. */
export function memoriser(libelle: string, app: Envoi["app"]) {
  if (etat.enLigne) return false;
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  const envoi: Envoi = { id: `${d.getTime().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, libelle, app, date: `${p(d.getHours())}:${p(d.getMinutes())}` };
  const file = [...etat.file, envoi];
  ecrireFile(file);
  changer({ file });
  return true;
}

/** Simule une coupure de réseau (démonstration), sans passer par les outils du navigateur. */
export function simulerCoupure(active: boolean) {
  try {
    if (active) window.sessionStorage.setItem(CLE_COUPURE, "1");
    else window.sessionStorage.removeItem(CLE_COUPURE);
  } catch {
    /* sans effet */
  }
  changer({ coupure: active });
  recalculer();
}

export function useReseau() {
  return useSyncExternalStore(abonner, () => etat, () => SERVEUR);
}
