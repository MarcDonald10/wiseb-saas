"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Eye, EyeOff, KeyRound, LockKeyhole, Mail, ShieldCheck, Smartphone } from "lucide-react";
import { changerMotDePasse, connexionReussie, doubleFacteurRequis, verifierIdentifiants } from "@/lib/actions";
import { heure, maintenant } from "@/lib/format";
import { MOT_DE_PASSE_DEMO, appareil, codeAleatoire, masquerEmail, masquerTelephone, motDePasseValide } from "@/lib/securite";
import { CLE_MESSAGE, useApp } from "@/lib/store";
import { Avatar, Bouton, CLASSE_CHAMP, ChampLibre, Marque, cn } from "@/components/ui";
import { ReglesMotDePasse } from "@/components/securite";

type Etape =
  | { id: "identifiants" }
  | { id: "code"; utilisateurId: string; code: string; essais: number; envoyeA: number }
  | { id: "oubli" }
  | { id: "oubli-envoye"; email: string; utilisateurId: string | null; code: string }
  | { id: "nouveau"; utilisateurId: string }
  | { id: "termine" };

const DIRECTION = ["r-pdg", "r-dgr", "r-dgf"];

export default function Connexion() {
  const app = useApp();
  const { pret, user, data, maj } = app;
  const router = useRouter();
  const [etape, setEtape] = useState<Etape>({ id: "identifiants" });
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    if (!pret || !user) return;
    // Retour vers l'application installée (magasin, badgeage) qui a demandé la connexion.
    const retour = new URLSearchParams(window.location.search).get("retour");
    if (retour && ["/magasin", "/badgeage", "/atelier"].includes(retour)) {
      router.replace(retour);
      return;
    }
    router.replace(user.externe ? "/fournisseur" : user.modules.includes("tableau-de-bord") ? "/tableau-de-bord" : user.modules.includes("comptabilite") ? "/comptabilite" : user.modules.includes("immobilisations") ? "/immobilisations" : user.modules.includes("atelier") ? "/atelier" : "/moi");
  }, [pret, user, router]);

  // Message laissé par une fin de session automatique.
  useEffect(() => {
    try {
      const m = window.sessionStorage.getItem(CLE_MESSAGE);
      if (m === "expiree") {
        window.sessionStorage.removeItem(CLE_MESSAGE);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- message lu une seule fois au chargement
        setMessage(`Votre session a été fermée après ${data.politiqueSecurite.inactivite} minutes sans activité. Reconnectez-vous pour continuer.`);
      }
    } catch {
      /* stockage indisponible */
    }
  }, [data.politiqueSecurite.inactivite]);

  const ouvrir = (utilisateurId: string) => {
    maj((d) => connexionReussie(d, utilisateurId, maintenant(), appareil()));
    app.connecter(utilisateurId);
  };

  function seConnecter(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!email.trim() || !mdp) {
      setErreur("Saisissez votre adresse e-mail et votre mot de passe.");
      return;
    }
    const { donnees, resultat } = verifierIdentifiants(data, email, mdp, maintenant(), appareil());
    maj(() => donnees);
    if (resultat.etat === "incorrect") {
      setErreur(resultat.restant <= 2
        ? `Adresse e-mail ou mot de passe incorrect. Encore ${resultat.restant} essai${resultat.restant > 1 ? "s" : ""} avant le blocage du compte.`
        : "Adresse e-mail ou mot de passe incorrect.");
      return;
    }
    if (resultat.etat === "bloque") {
      setErreur(`Trop d'essais. Ce compte est bloqué jusqu'à ${heure(resultat.jusqua)}. Vous pouvez aussi réinitialiser votre mot de passe.`);
      return;
    }
    if (resultat.etat === "inactif") {
      setErreur("Ce compte est désactivé. Contactez votre administrateur.");
      return;
    }
    setErreur(null);
    if (doubleFacteurRequis(donnees, resultat.utilisateurId)) {
      setEtape({ id: "code", utilisateurId: resultat.utilisateurId, code: codeAleatoire(), essais: 0, envoyeA: Date.now() });
    } else {
      ouvrir(resultat.utilisateurId);
    }
  }

  const comptes = data.utilisateurs.filter((u) => u.actif);
  const role = (id: string) => data.roles.find((r) => r.id === id);
  const groupes = [
    { titre: "Direction du groupe", liste: comptes.filter((u) => DIRECTION.includes(u.roleId)) },
    { titre: "Équipes", liste: comptes.filter((u) => !role(u.roleId)?.externe && !DIRECTION.includes(u.roleId)) },
    { titre: "Partenaires", liste: comptes.filter((u) => role(u.roleId)?.externe) },
  ].filter((g) => g.liste.length);

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="motif relative hidden flex-col justify-between overflow-hidden p-14 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <Marque clair />
        <div className="monte">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-300">ERP multi-pays et multi-agences</p>
          <h1 className="mt-5 font-display text-[3.4rem] font-medium leading-[1.05]">
            Tous vos pays.
            <br />
            <span className="italic text-accent-300">Une seule</span> vérité.
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-brand-100/80">
            Ventes, achats, stocks, production et équipes : pilotez une agence, un pays, une sous-région ou tout le groupe, sur les mêmes chiffres.
          </p>
          <ul className="mt-10 flex flex-wrap gap-2">
            {data.agences.map((a) => (
              <li key={a.id} className="flex items-center gap-2 rounded-full bg-white/[0.07] py-1.5 pl-2 pr-3.5 text-sm text-brand-100 ring-1 ring-inset ring-white/10">
                <span className="rounded-md bg-white/10 px-1.5 py-px font-mono text-[10px] font-semibold tracking-wider text-accent-300">{a.code}</span>
                {a.ville}
              </li>
            ))}
          </ul>
        </div>
        <p className="flex items-center gap-2 text-sm text-brand-200/70"><LockKeyhole className="h-4 w-4" aria-hidden /> Connexion chiffrée · double vérification pour la direction</p>
      </div>

      <div className="flex items-start justify-center p-6 sm:p-10 lg:items-center lg:py-14">
        <div className="monte w-full max-w-md">
          <div className="mb-10 lg:hidden"><Marque /></div>

          {message && (
            <p role="status" className="mb-6 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-900 ring-1 ring-inset ring-accent-100">{message}</p>
          )}

          {etape.id === "identifiants" && (
            <>
              <h2 className="font-display text-4xl font-semibold text-slate-900">Bon retour.</h2>
              <p className="mt-2 text-sm text-slate-500">Connectez-vous avec votre adresse e-mail professionnelle.</p>
              <form noValidate onSubmit={seConnecter} className="mt-8 space-y-4">
                <ChampLibre libelle="Adresse e-mail">
                  <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom.nom@entreprise.com"
                    className={cn(CLASSE_CHAMP, erreur ? "border-rose-400" : "border-slate-300")} />
                </ChampLibre>
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="mdp" className="text-sm font-medium text-slate-800">Mot de passe</label>
                    <button type="button" onClick={() => { setErreur(null); setEtape({ id: "oubli" }); }} className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline">
                      Mot de passe oublié ?
                    </button>
                  </div>
                  <div className="relative mt-1.5">
                    <input id="mdp" type={voir ? "text" : "password"} autoComplete="current-password" value={mdp} onChange={(e) => setMdp(e.target.value)}
                      aria-invalid={!!erreur} aria-describedby={erreur ? "erreur-connexion" : undefined}
                      className={cn(CLASSE_CHAMP, "pr-11", erreur ? "border-rose-400" : "border-slate-300")} />
                    <button type="button" onClick={() => setVoir(!voir)} aria-label={voir ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                      className="absolute inset-y-0 right-1 my-auto flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
                      {voir ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                    </button>
                  </div>
                </div>
                {erreur && <p id="erreur-connexion" role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 ring-1 ring-inset ring-rose-100">{erreur}</p>}
                <Bouton type="submit" className="h-12 w-full text-base" disabled={!pret}>
                  Se connecter <ArrowRight className="h-4 w-4" aria-hidden />
                </Bouton>
              </form>

              {/* Comptes de démonstration : remplissent le formulaire. */}
              <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-paper/60">
                <button type="button" aria-expanded={demo} onClick={() => setDemo(!demo)} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium text-slate-700">
                  <KeyRound className="h-4 w-4 text-accent-700" aria-hidden />
                  Comptes de démonstration
                  <span className="ml-1 font-normal text-slate-500">· mot de passe {MOT_DE_PASSE_DEMO}</span>
                  <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform", demo && "rotate-180")} aria-hidden />
                </button>
                {demo && (
                  <div className="space-y-4 px-3 pb-3">
                    {groupes.map((g) => (
                      <div key={g.titre}>
                        <p className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{g.titre}</p>
                        <ul className="space-y-1">
                          {g.liste.map((u) => (
                            <li key={u.id}>
                              <button
                                type="button"
                                onClick={() => { setEmail(u.email); setMdp(MOT_DE_PASSE_DEMO); setErreur(null); setDemo(false); }}
                                className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-100", email === u.email && "bg-brand-50")}
                              >
                                <Avatar nom={u.nom} taille="sm" />
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm font-medium text-slate-900">{u.nom}</span>
                                  <span className="block truncate text-xs text-slate-500">{role(u.roleId)?.nom} · {u.email}</span>
                                </span>
                                {DIRECTION.includes(u.roleId) && <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label="Double vérification" />}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {etape.id === "code" && (
            <EtapeCode
              etape={etape}
              telephone={data.comptes.find((c) => c.utilisateurId === etape.utilisateurId)?.telephone ?? ""}
              onRetour={() => { setEtape({ id: "identifiants" }); setMdp(""); }}
              onRenvoyer={() => setEtape({ ...etape, code: codeAleatoire(), essais: 0, envoyeA: Date.now() })}
              onEssai={(code) => {
                if (code === etape.code) {
                  ouvrir(etape.utilisateurId);
                  return null;
                }
                if (etape.essais + 1 >= 3) {
                  setEtape({ id: "identifiants" });
                  setMdp("");
                  setErreur("Code incorrect trois fois. Reprenez la connexion depuis le début.");
                  return null;
                }
                setEtape({ ...etape, essais: etape.essais + 1 });
                return `Code incorrect. Encore ${2 - etape.essais} essai${2 - etape.essais > 1 ? "s" : ""}.`;
              }}
            />
          )}

          {etape.id === "oubli" && (
            <EtapeOubli
              emailInitial={email}
              onRetour={() => setEtape({ id: "identifiants" })}
              onEnvoyer={(adresse) => {
                const u = data.utilisateurs.find((x) => x.actif && x.email.toLowerCase() === adresse.trim().toLowerCase());
                setEtape({ id: "oubli-envoye", email: adresse.trim(), utilisateurId: u?.id ?? null, code: codeAleatoire() });
              }}
            />
          )}

          {etape.id === "oubli-envoye" && (
            <>
              <EnTeteEtape icone={Mail} titre="Vérifiez vos e-mails" onRetour={() => setEtape({ id: "identifiants" })} />
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Si un compte existe pour <strong className="font-medium text-slate-900">{masquerEmail(etape.email)}</strong>, un lien de réinitialisation vient d&apos;y être envoyé.
                Il reste valable 30 minutes et ne sert qu&apos;une fois.
              </p>
              {etape.utilisateurId ? (
                <div className="mt-6 rounded-2xl bg-accent-50 p-4 text-sm ring-1 ring-inset ring-accent-100">
                  <p className="font-medium text-accent-900">Démonstration</p>
                  <p className="mt-1 text-accent-900/80">Aucun e-mail n&apos;est envoyé : ouvrez directement le lien reçu.</p>
                  <Bouton taille="sm" className="mt-3" onClick={() => setEtape({ id: "nouveau", utilisateurId: etape.utilisateurId! })}>Ouvrir le lien reçu</Bouton>
                </div>
              ) : (
                <p className="mt-6 rounded-2xl bg-slate-100 p-4 text-sm text-slate-600">Démonstration : aucun compte ne correspond à cette adresse, aucun e-mail n&apos;est donc parti.</p>
              )}
            </>
          )}

          {etape.id === "nouveau" && (
            <EtapeNouveau
              nom={data.utilisateurs.find((u) => u.id === etape.utilisateurId)?.nom ?? ""}
              longueurMin={data.politiqueSecurite.longueurMin}
              onRetour={() => setEtape({ id: "identifiants" })}
              onValider={(nouveau) => {
                maj((d) => changerMotDePasse(d, etape.utilisateurId, nouveau, maintenant(), appareil(), "Mot de passe réinitialisé"));
                setEmail(data.utilisateurs.find((u) => u.id === etape.utilisateurId)?.email ?? email);
                setMdp("");
                setEtape({ id: "termine" });
              }}
            />
          )}

          {etape.id === "termine" && (
            <>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100"><Check className="h-6 w-6" aria-hidden /></span>
              <h2 className="mt-5 font-display text-3xl font-semibold text-slate-900">Mot de passe modifié</h2>
              <p className="mt-2 text-sm text-slate-600">Vous pouvez vous connecter avec votre nouveau mot de passe.</p>
              <Bouton className="mt-6 h-12 w-full text-base" onClick={() => setEtape({ id: "identifiants" })}>Se connecter</Bouton>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function EnTeteEtape({ icone: Icone, titre, onRetour }: { icone: typeof Mail; titre: string; onRetour: () => void }) {
  return (
    <>
      <button type="button" onClick={onRetour} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Retour à la connexion
      </button>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100"><Icone className="h-6 w-6" aria-hidden /></span>
      <h2 className="mt-5 font-display text-3xl font-semibold text-slate-900">{titre}</h2>
    </>
  );
}

function EtapeCode({ etape, telephone, onRetour, onRenvoyer, onEssai }: {
  etape: Extract<Etape, { id: "code" }>; telephone: string; onRetour: () => void; onRenvoyer: () => void; onEssai: (code: string) => string | null;
}) {
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [attente, setAttente] = useState(30);
  const champ = useRef<HTMLInputElement>(null);

  useEffect(() => {
    champ.current?.focus();
    const t = window.setInterval(() => setAttente(Math.max(0, 30 - Math.floor((Date.now() - etape.envoyeA) / 1000))), 500);
    return () => window.clearInterval(t);
  }, [etape.envoyeA]);

  const valider = (valeur: string) => {
    const err = onEssai(valeur);
    if (err) {
      setErreur(err);
      setCode("");
      champ.current?.focus();
    }
  };

  return (
    <>
      <EnTeteEtape icone={Smartphone} titre="Double vérification" onRetour={onRetour} />
      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        Votre rôle protège des données sensibles. Saisissez le code à 6 chiffres envoyé par SMS au <strong className="font-medium text-slate-900">{masquerTelephone(telephone)}</strong>.
      </p>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (code.length === 6) valider(code); else setErreur("Le code comporte 6 chiffres."); }} className="mt-6">
        <label htmlFor="code" className="text-sm font-medium text-slate-800">Code reçu</label>
        <input
          ref={champ} id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
          aria-invalid={!!erreur} aria-describedby={erreur ? "erreur-code" : undefined}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            setErreur(null);
            if (v.length === 6) valider(v);
          }}
          className={cn(CLASSE_CHAMP, "mt-1.5 h-14 text-center font-mono text-2xl tracking-[0.5em]", erreur ? "border-rose-400" : "border-slate-300")}
        />
        {erreur && <p id="erreur-code" role="alert" className="mt-2 text-sm font-medium text-rose-700">{erreur}</p>}
        <Bouton type="submit" className="mt-5 h-12 w-full text-base">Vérifier</Bouton>
      </form>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
        <button type="button" disabled={attente > 0} onClick={() => { onRenvoyer(); setErreur(null); setCode(""); }} className="font-medium text-brand-700 underline-offset-4 hover:underline disabled:text-slate-400 disabled:no-underline">
          {attente > 0 ? `Renvoyer le code dans ${attente} s` : "Renvoyer le code"}
        </button>
      </div>
      <p className="mt-6 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-900 ring-1 ring-inset ring-accent-100">
        Démonstration : aucun SMS n&apos;est envoyé. Votre code est <strong className="font-mono text-base tracking-widest">{etape.code}</strong>.
      </p>
    </>
  );
}

function EtapeOubli({ emailInitial, onRetour, onEnvoyer }: { emailInitial: string; onRetour: () => void; onEnvoyer: (email: string) => void }) {
  const [email, setEmail] = useState(emailInitial);
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <>
      <EnTeteEtape icone={KeyRound} titre="Mot de passe oublié" onRetour={onRetour} />
      <p className="mt-3 text-sm text-slate-600">Saisissez votre adresse e-mail professionnelle. Nous vous enverrons un lien pour choisir un nouveau mot de passe.</p>
      <form
        noValidate
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) setErreur("Saisissez une adresse e-mail valide.");
          else onEnvoyer(email);
        }}
      >
        <ChampLibre libelle="Adresse e-mail" erreur={erreur}>
          <input type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setErreur(null); }} className={cn(CLASSE_CHAMP, erreur ? "border-rose-400" : "border-slate-300")} />
        </ChampLibre>
        <Bouton type="submit" className="h-12 w-full text-base">Envoyer le lien</Bouton>
      </form>
    </>
  );
}

function EtapeNouveau({ nom, longueurMin, onRetour, onValider }: { nom: string; longueurMin: number; onRetour: () => void; onValider: (mdp: string) => void }) {
  const [mdp, setMdp] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [soumis, setSoumis] = useState(false);
  const interdits = nom.split(/\s+/);
  const valide = motDePasseValide(mdp, { longueurMin }, interdits);
  const identiques = mdp === confirmation;
  return (
    <>
      <EnTeteEtape icone={LockKeyhole} titre="Nouveau mot de passe" onRetour={onRetour} />
      <p className="mt-3 text-sm text-slate-600">Compte de {nom}. Choisissez un mot de passe que vous n&apos;utilisez nulle part ailleurs.</p>
      <form noValidate className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); setSoumis(true); if (valide && identiques) onValider(mdp); }}>
        <ChampLibre libelle="Nouveau mot de passe">
          <input type="password" autoComplete="new-password" value={mdp} onChange={(e) => setMdp(e.target.value)} className={cn(CLASSE_CHAMP, soumis && !valide ? "border-rose-400" : "border-slate-300")} />
        </ChampLibre>
        <ReglesMotDePasse motDePasse={mdp} longueurMin={longueurMin} interdits={interdits} />
        <ChampLibre libelle="Confirmez le mot de passe" erreur={soumis && !identiques ? "Les deux mots de passe sont différents." : null}>
          <input type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className={cn(CLASSE_CHAMP, soumis && !identiques ? "border-rose-400" : "border-slate-300")} />
        </ChampLibre>
        <Bouton type="submit" className="h-12 w-full text-base">Enregistrer le mot de passe</Bouton>
      </form>
    </>
  );
}
