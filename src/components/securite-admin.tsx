"use client";

import { useState } from "react";
import { LockOpen, Mail, Save, ShieldCheck } from "lucide-react";
import { doubleFacteurRequis, journaliser } from "@/lib/actions";
import { date, heure, maintenant } from "@/lib/format";
import { appareil, masquerEmail } from "@/lib/securite";
import { useApp } from "@/lib/store";
import type { PolitiqueSecurite, Utilisateur } from "@/lib/types";
import { Tableau, type Colonne } from "./tableau";
import { Avatar, Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, TitreCarte, cn } from "./ui";

/** Onglet « Sécurité des comptes » : politique de mots de passe et de sessions, état de chaque compte. */
export function OngletSecurite() {
  const { data, maj, toast } = useApp();
  const [pol, setPol] = useState<PolitiqueSecurite>(data.politiqueSecurite);
  const maintenantIso = maintenant();
  const compte = (id: string) => data.comptes.find((c) => c.utilisateurId === id);
  const bloque = (id: string) => {
    const c = compte(id);
    return !!c?.bloqueJusqua && c.bloqueJusqua > maintenantIso;
  };
  const roles = data.roles.filter((r) => !r.externe);
  const erreurs = [
    !(pol.inactivite >= 5 && pol.inactivite <= 480) && "La durée d'inactivité doit être comprise entre 5 et 480 minutes.",
    !(pol.longueurMin >= 8 && pol.longueurMin <= 64) && "La longueur minimale doit être comprise entre 8 et 64 caractères.",
    !(pol.tentativesMax >= 3 && pol.tentativesMax <= 20) && "Le nombre d'essais doit être compris entre 3 et 20.",
    !(pol.blocage >= 1 && pol.blocage <= 1440) && "La durée de blocage doit être comprise entre 1 et 1 440 minutes.",
  ].filter(Boolean) as string[];

  const colonnes: Colonne<Utilisateur>[] = [
    {
      id: "nom", titre: "Utilisateur", valeur: (u) => u.nom,
      cellule: (u) => (
        <span className="flex items-center gap-2.5">
          <Avatar nom={u.nom} taille="sm" />
          <span className="min-w-0"><span className="block whitespace-nowrap font-medium text-slate-900">{u.nom}</span><span className="block truncate text-xs text-slate-500">{u.email}</span></span>
        </span>
      ),
    },
    {
      id: "etat", titre: "État", valeur: (u) => (bloque(u.id) ? "Bloqué" : u.actif ? "Actif" : "Désactivé"),
      cellule: (u) => bloque(u.id) ? <Badge ton="rouge">{`Bloqué jusqu'à ${heure(compte(u.id)!.bloqueJusqua!)}`}</Badge> : <Badge ton={u.actif ? "vert" : "neutre"}>{u.actif ? "Actif" : "Désactivé"}</Badge>,
    },
    {
      id: "2fa", titre: "Double vérification", valeur: (u) => (doubleFacteurRequis(data, u.id) ? "Oui" : "Non"),
      cellule: (u) => doubleFacteurRequis(data, u.id)
        ? <span className="inline-flex items-center gap-1.5 text-brand-700"><ShieldCheck className="h-4 w-4" aria-hidden />{pol.doubleFacteurRoles.includes(u.roleId) ? "Imposée" : "Activée"}</span>
        : <span className="text-slate-500">Non</span>,
    },
    {
      id: "connexion", titre: "Dernière connexion", secondaire: true, valeur: (u) => compte(u.id)?.derniereConnexion ?? "",
      cellule: (u) => { const c = compte(u.id)?.derniereConnexion; return c ? `${date(c.slice(0, 10))} · ${heure(c)}` : "Jamais"; },
    },
    {
      id: "actions", titre: "", droite: true,
      cellule: (u) => (
        <span className="flex justify-end gap-1">
          {bloque(u.id) && (
            <Bouton variante="secondaire" taille="sm" icone={LockOpen} onClick={(e) => {
              e.stopPropagation();
              maj((d) => ({ ...d, comptes: d.comptes.map((c) => (c.utilisateurId === u.id ? { ...c, bloqueJusqua: null, echecs: 0 } : c)) }));
              toast(`Compte de ${u.nom} débloqué.`);
            }}>Débloquer</Bouton>
          )}
          <Bouton variante="discret" taille="sm" icone={Mail} aria-label={`Envoyer un lien de réinitialisation à ${u.nom}`} title="Envoyer un lien de réinitialisation" onClick={(e) => {
            e.stopPropagation();
            maj((d) => journaliser(d, u.id, "Mot de passe réinitialisé", maintenant(), `${appareil()} · par l'administrateur`));
            toast(`Lien de réinitialisation envoyé à ${masquerEmail(u.email)}.`);
          }} />
        </span>
      ),
    },
  ];

  const nombreChamp = (k: keyof Omit<PolitiqueSecurite, "doubleFacteurRoles">, libelle: string, aide: string) => (
    <ChampLibre libelle={libelle} aide={aide}>
      <input inputMode="numeric" value={pol[k] || ""} onChange={(e) => setPol({ ...pol, [k]: Number(e.target.value.replace(/\D/g, "")) })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
    </ChampLibre>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1.6fr]">
      <Carte>
        <TitreCarte
          titre="Règles de sécurité"
          aide="S'appliquent à tous les comptes du groupe."
          action={<Bouton taille="sm" icone={Save} disabled={erreurs.length > 0} onClick={() => { maj((d) => ({ ...d, politiqueSecurite: pol })); toast("Règles de sécurité enregistrées."); }}>Enregistrer</Bouton>}
        />
        <div className="grid gap-4 p-6 sm:grid-cols-2">
          {nombreChamp("inactivite", "Fin de session après (minutes)", "Sans activité de l'utilisateur.")}
          {nombreChamp("longueurMin", "Longueur minimale du mot de passe", "Avec majuscule, minuscule et chiffre.")}
          {nombreChamp("tentativesMax", "Essais avant blocage", "Mots de passe erronés à la suite.")}
          {nombreChamp("blocage", "Durée du blocage (minutes)", "L'administrateur peut débloquer avant.")}
        </div>
        {erreurs.length > 0 && <div role="alert" className="mx-6 mb-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">{erreurs.map((e) => <p key={e}>{e}</p>)}</div>}
        <fieldset className="border-t border-slate-200/80 px-6 py-5">
          <legend className="sr-only">Double vérification obligatoire</legend>
          <p className="text-sm font-medium text-slate-800">Double vérification obligatoire pour</p>
          <p className="text-xs text-slate-500">Les autres utilisateurs peuvent l&apos;activer depuis leur profil.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {roles.map((r) => (
              <label key={r.id} className="flex items-center gap-2.5 text-sm text-slate-700">
                <input type="checkbox" checked={pol.doubleFacteurRoles.includes(r.id)} className="h-4 w-4 accent-[var(--color-brand-700)]"
                  onChange={() => setPol({ ...pol, doubleFacteurRoles: pol.doubleFacteurRoles.includes(r.id) ? pol.doubleFacteurRoles.filter((x) => x !== r.id) : [...pol.doubleFacteurRoles, r.id] })} />
                {r.nom}
              </label>
            ))}
          </div>
        </fieldset>
      </Carte>
      <Tableau lignes={[...data.utilisateurs].sort((x, y) => Number(bloque(y.id)) - Number(bloque(x.id)))} colonnes={colonnes} cle={(u) => u.id} exportNom="securite-comptes" texte={(u) => `${u.nom} ${u.email}`} rechercher="Rechercher un compte…" />
    </div>
  );
}
