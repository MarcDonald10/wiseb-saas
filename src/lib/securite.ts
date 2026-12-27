/**
 * Sécurité des comptes, côté interface de démonstration.
 * Le vrai contrôle se fera sur le serveur (empreinte Argon2, codes envoyés par SMS ou e-mail, jetons à durée limitée).
 * Ici, tout est simulé dans le navigateur pour que les écrans soient complets et testables.
 */
import type { PolitiqueSecurite } from "./types";

/** Mot de passe des comptes de démonstration. */
export const MOT_DE_PASSE_DEMO = "Wised2026!";

/** Empreinte de démonstration (FNV-1a salée et répétée). Ne protège rien : le serveur la remplacera. */
export function empreinte(motDePasse: string, sel: string) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const texte = `${sel}:${motDePasse}`;
  for (let tour = 0; tour < 64; tour++) {
    for (let i = 0; i < texte.length; i++) {
      h1 = Math.imul(h1 ^ texte.charCodeAt(i), 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (texte.charCodeAt(i) + tour), 0x5bd1e995) >>> 0;
    }
  }
  return `demo$${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export type RegleMotDePasse = { libelle: string; ok: boolean };

/** Règles du mot de passe, avec l'état de chacune pour l'aide à la saisie. */
export function reglesMotDePasse(mdp: string, politique: Pick<PolitiqueSecurite, "longueurMin">, interdits: string[] = []): RegleMotDePasse[] {
  const bas = mdp.toLowerCase();
  return [
    { libelle: `Au moins ${politique.longueurMin} caractères`, ok: mdp.length >= politique.longueurMin },
    { libelle: "Une majuscule et une minuscule", ok: /[a-zà-ÿ]/.test(mdp) && /[A-ZÀ-Þ]/.test(mdp) },
    { libelle: "Au moins un chiffre", ok: /\d/.test(mdp) },
    { libelle: "Ne contient pas votre nom", ok: mdp.length > 0 && !interdits.some((m) => m.length > 2 && bas.includes(m.toLowerCase())) },
  ];
}

export const motDePasseValide = (mdp: string, politique: Pick<PolitiqueSecurite, "longueurMin">, interdits: string[] = []) =>
  reglesMotDePasse(mdp, politique, interdits).every((r) => r.ok);

/** Code à 6 chiffres (double vérification, réinitialisation). */
export const codeAleatoire = () => String(Math.floor(100000 + Math.random() * 900000));

/** Masque un numéro : +237 6•• •• •• 12 */
export function masquerTelephone(tel: string) {
  const chiffres = tel.replace(/\s+/g, " ").trim();
  if (chiffres.length < 6) return chiffres;
  return chiffres.slice(0, 6) + chiffres.slice(6, -2).replace(/\d/g, "•") + chiffres.slice(-2);
}

/** Masque une adresse : p•••••@helios.exemple.cm */
export function masquerEmail(email: string) {
  const [nom, domaine] = email.split("@");
  if (!domaine) return email;
  return `${nom.charAt(0)}${"•".repeat(Math.max(3, nom.length - 1))}@${domaine}`;
}

/** Description courte de l'appareil, pour le journal des connexions. */
export function appareil() {
  if (typeof navigator === "undefined") return "Navigateur";
  const ua = navigator.userAgent;
  const nav = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navigateur";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${nav} sur ${os}` : nav;
}
