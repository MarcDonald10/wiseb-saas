"use client";

import { useState } from "react";
import { KeyRound, LogOut, MonitorSmartphone, ShieldAlert, ShieldCheck, Smartphone, TimerReset } from "lucide-react";
import { changerMotDePasse, doubleFacteurRequis, reglerDoubleFacteur } from "@/lib/actions";
import { date, heure, maintenant } from "@/lib/format";
import { appareil, codeAleatoire, empreinte, masquerTelephone, motDePasseValide } from "@/lib/securite";
import { useApp } from "@/lib/store";
import type { Compte } from "@/lib/types";
import { Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, Definition, Modale, Perimetre, TitreCarte, cn } from "@/components/ui";
import { ReglesMotDePasse } from "@/components/securite";

export default function MonProfil() {
  const app = useApp();
  const { data, maj, toast, user } = app;
  const [activation, setActivation] = useState(false);
  if (!user) return null;

  const compte = data.comptes.find((c) => c.utilisateurId === user.id) ?? compteVide(user.id);
  const impose = data.politiqueSecurite.doubleFacteurRoles.includes(user.roleId);
  const actif = doubleFacteurRequis(data, user.id);
  const evenements = data.evenementsSecurite.filter((e) => e.utilisateurId === user.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const suspects = evenements.filter((e) => e.type === "Échec de connexion" || e.type === "Compte bloqué").length;

  return (
    <>
      <section className="motif monte relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <div className="flex flex-wrap items-center gap-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent-400 font-display text-2xl font-semibold text-ink">
            {user.nom.split(" ").map((m) => m[0]).join("")}
          </span>
          <div className="min-w-0 flex-1">
            <Perimetre clair />
            <h1 className="mt-1.5 font-display text-3xl font-medium sm:text-4xl">{user.nom}</h1>
            <p className="mt-1 text-sm text-brand-100/80">{user.role} · {user.email}</p>
          </div>
          <Bouton variante="secondaire" icone={LogOut} onClick={() => app.deconnecter()}>Se déconnecter</Bouton>
        </div>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <MotDePasse />

        <Carte>
          <TitreCarte
            titre="Double vérification"
            aide="Un code envoyé par SMS est demandé après le mot de passe."
            action={actif ? <Badge ton="vert">Activée</Badge> : <Badge ton="ambre">Désactivée</Badge>}
          />
          <div className="space-y-4 p-6">
            <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200/70">
              {actif ? <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden /> : <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-accent-700" aria-hidden />}
              <div className="text-sm">
                {actif ? (
                  <p className="text-slate-700">Les codes sont envoyés au <strong className="font-medium text-slate-900">{masquerTelephone(compte.telephone)}</strong>.</p>
                ) : (
                  <p className="text-slate-700">Votre compte n&apos;est protégé que par votre mot de passe. Activez la double vérification pour bloquer quelqu&apos;un qui l&apos;aurait découvert.</p>
                )}
                {impose && <p className="mt-1 text-slate-500">Obligatoire pour votre rôle : elle ne peut pas être désactivée.</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!actif && <Bouton icone={Smartphone} onClick={() => setActivation(true)}>Activer</Bouton>}
              {actif && <Bouton variante="secondaire" icone={Smartphone} onClick={() => setActivation(true)}>Changer de numéro</Bouton>}
              {actif && !impose && (
                <Bouton variante="danger" onClick={() => {
                  if (!window.confirm("Désactiver la double vérification ? Votre compte ne sera plus protégé que par votre mot de passe.")) return;
                  maj((d) => reglerDoubleFacteur(d, user.id, false, compte.telephone, maintenant(), appareil()));
                  toast("Double vérification désactivée.", "info");
                }}>Désactiver</Bouton>
              )}
            </div>
          </div>
        </Carte>

        <Carte>
          <TitreCarte titre="Activité du compte" aide="Les 10 derniers événements de sécurité." />
          {suspects > 0 && (
            <p className="mx-6 mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-inset ring-rose-100">
              {suspects} tentative{suspects > 1 ? "s" : ""} de connexion échouée{suspects > 1 ? "s" : ""} récemment. Si ce n&apos;était pas vous, changez votre mot de passe.
            </p>
          )}
          <ul className="divide-y divide-slate-100 pb-2">
            {evenements.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-6 py-3 text-sm">
                <MonitorSmartphone className={cn("h-4 w-4 shrink-0", e.type.startsWith("Échec") || e.type === "Compte bloqué" ? "text-rose-600" : "text-slate-400")} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-slate-900">{e.type}</span>
                  <span className="block text-xs text-slate-500">{e.appareil}</span>
                </span>
                <span className="whitespace-nowrap text-right text-xs text-slate-500">{date(e.date.slice(0, 10))}<br />{heure(e.date)}</span>
              </li>
            ))}
          </ul>
        </Carte>

        <Carte>
          <TitreCarte titre="Session" />
          <dl className="grid gap-5 p-6 sm:grid-cols-2">
            <Definition libelle="Dernière connexion">{compte.derniereConnexion ? `${date(compte.derniereConnexion.slice(0, 10))} à ${heure(compte.derniereConnexion)}` : "—"}</Definition>
            <Definition libelle="Appareil actuel">{appareil()}</Definition>
            <Definition libelle="Fin de session automatique">
              <span className="inline-flex items-center gap-1.5"><TimerReset className="h-4 w-4 text-slate-400" aria-hidden />après {data.politiqueSecurite.inactivite} minutes sans activité</span>
            </Definition>
            <Definition libelle="Mot de passe modifié le">{date(compte.motDePasseModifie)}</Definition>
          </dl>
        </Carte>
      </div>

      <Modale titre={actif ? "Changer de numéro" : "Activer la double vérification"} ouverte={activation} onFermer={() => setActivation(false)}>
        {activation && (
          <Activation
            telephone={compte.telephone}
            onAnnuler={() => setActivation(false)}
            onValider={(tel) => {
              maj((d) => reglerDoubleFacteur(d, user.id, true, tel, maintenant(), appareil()));
              setActivation(false);
              toast(actif ? "Numéro de double vérification modifié." : "Double vérification activée.");
            }}
          />
        )}
      </Modale>
    </>
  );
}

const compteVide = (utilisateurId: string): Compte => ({
  utilisateurId, empreinte: "", doubleFacteur: false, telephone: "", echecs: 0, bloqueJusqua: null, derniereConnexion: null, motDePasseModifie: "2026-01-01",
});

function MotDePasse() {
  const { data, maj, toast, user } = useApp();
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [soumis, setSoumis] = useState(false);
  const [erreurActuel, setErreurActuel] = useState<string | null>(null);
  if (!user) return null;
  const compte = data.comptes.find((c) => c.utilisateurId === user.id) ?? compteVide(user.id);
  const longueurMin = data.politiqueSecurite.longueurMin;
  const interdits = user.nom.split(/\s+/);
  const valide = motDePasseValide(nouveau, { longueurMin }, interdits);
  const different = nouveau !== actuel;
  const identiques = nouveau === confirmation;

  return (
    <Carte>
      <TitreCarte titre="Mot de passe" aide={`Modifié le ${date(compte.motDePasseModifie)}.`} />
      <form
        noValidate
        className="space-y-4 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          setSoumis(true);
          if (compte.empreinte !== empreinte(actuel, user.id)) {
            setErreurActuel("Mot de passe actuel incorrect.");
            return;
          }
          setErreurActuel(null);
          if (!valide || !identiques || !different) return;
          maj((d) => changerMotDePasse(d, user.id, nouveau, maintenant(), appareil(), "Mot de passe modifié"));
          setActuel(""); setNouveau(""); setConfirmation(""); setSoumis(false);
          toast("Mot de passe modifié. Utilisez-le dès votre prochaine connexion.");
        }}
      >
        <ChampLibre libelle="Mot de passe actuel" erreur={erreurActuel}>
          <input type="password" autoComplete="current-password" value={actuel} onChange={(e) => { setActuel(e.target.value); setErreurActuel(null); }} className={cn(CLASSE_CHAMP, erreurActuel ? "border-rose-400" : "border-slate-300")} />
        </ChampLibre>
        <ChampLibre libelle="Nouveau mot de passe" erreur={soumis && nouveau && !different ? "Le nouveau mot de passe doit être différent de l'actuel." : null}>
          <input type="password" autoComplete="new-password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} className={cn(CLASSE_CHAMP, soumis && (!valide || !different) ? "border-rose-400" : "border-slate-300")} />
        </ChampLibre>
        <ReglesMotDePasse motDePasse={nouveau} longueurMin={longueurMin} interdits={interdits} />
        <ChampLibre libelle="Confirmez le nouveau mot de passe" erreur={soumis && !identiques ? "Les deux mots de passe sont différents." : null}>
          <input type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className={cn(CLASSE_CHAMP, soumis && !identiques ? "border-rose-400" : "border-slate-300")} />
        </ChampLibre>
        <div className="flex justify-end">
          <Bouton type="submit" icone={KeyRound}>Changer le mot de passe</Bouton>
        </div>
      </form>
    </Carte>
  );
}

function Activation({ telephone, onAnnuler, onValider }: { telephone: string; onAnnuler: () => void; onValider: (tel: string) => void }) {
  const [tel, setTel] = useState(telephone);
  const [code, setCode] = useState<string | null>(null);
  const [saisie, setSaisie] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const telValide = tel.replace(/\D/g, "").length >= 9;

  if (!code) {
    return (
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (telValide) setCode(codeAleatoire()); else setErreur("Saisissez un numéro de mobile complet, avec l'indicatif du pays."); }}>
        <p className="text-sm text-slate-600">Nous allons envoyer un code à ce numéro pour vérifier qu&apos;il est bien à vous.</p>
        <ChampLibre libelle="Numéro de mobile" erreur={erreur}>
          <input type="tel" autoComplete="tel" value={tel} onChange={(e) => { setTel(e.target.value); setErreur(null); }} className={cn(CLASSE_CHAMP, erreur ? "border-rose-400" : "border-slate-300")} />
        </ChampLibre>
        <div className="flex justify-end gap-2 pt-2">
          <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
          <Bouton type="submit">Envoyer le code</Bouton>
        </div>
      </form>
    );
  }
  return (
    <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (saisie === code) onValider(tel); else setErreur("Code incorrect."); }}>
      <p className="text-sm text-slate-600">Saisissez le code envoyé au {masquerTelephone(tel)}.</p>
      <ChampLibre libelle="Code à 6 chiffres" erreur={erreur}>
        <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={saisie} onChange={(e) => { setSaisie(e.target.value.replace(/\D/g, "").slice(0, 6)); setErreur(null); }}
          className={cn(CLASSE_CHAMP, "text-center font-mono text-xl tracking-[0.4em]", erreur ? "border-rose-400" : "border-slate-300")} />
      </ChampLibre>
      <p className="rounded-xl bg-accent-50 px-3.5 py-2.5 text-sm text-accent-900 ring-1 ring-inset ring-accent-100">Démonstration : votre code est <strong className="font-mono tracking-widest">{code}</strong>.</p>
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={() => setCode(null)}>Changer de numéro</Bouton>
        <Bouton type="submit">Activer</Bouton>
      </div>
    </form>
  );
}
