"use client";

import { useState } from "react";
import { Lock, Pencil, Plus, Save } from "lucide-react";
import { TODAY, nombre } from "@/lib/format";
import { MOT_DE_PASSE_DEMO, empreinte } from "@/lib/securite";
import { OngletSecurite } from "@/components/securite-admin";
import { nouvelId } from "@/lib/mock";
import { useApp } from "@/lib/store";
import { agencesDuPerimetre } from "@/lib/store";
import type { Droit, ModuleId, NiveauPerimetre, Role, SeuilsAchat, Utilisateur } from "@/lib/types";
import { Tableau, type Colonne } from "@/components/tableau";
import { Avatar, Badge, Bouton, CLASSE_CHAMP, Carte, ChampLibre, EnTete, Interrupteur, Modale, Onglets, TitreCarte, cn } from "@/components/ui";

type Onglet = "utilisateurs" | "roles" | "circuits" | "securite";

const MODULES: { id: ModuleId; libelle: string }[] = [
  { id: "tableau-de-bord", libelle: "Tableau de bord" },
  { id: "moi", libelle: "Mon espace (badgeage, congés, temps)" },
  { id: "ventes", libelle: "Ventes" },
  { id: "achats", libelle: "Achats" },
  { id: "stocks", libelle: "Stocks" },
  { id: "magasin", libelle: "Application magasinier" },
  { id: "projets", libelle: "Projets" },
  { id: "rh", libelle: "Ressources humaines" },
  { id: "agences", libelle: "Agences" },
  { id: "utilisateurs", libelle: "Utilisateurs et rôles" },
  { id: "import", libelle: "Import de données" },
  { id: "groupe", libelle: "Groupe et pays" },
  { id: "production", libelle: "Production" },
  { id: "atelier", libelle: "Écran atelier" },
  { id: "integrations", libelle: "Intégrations" },
  { id: "comptabilite", libelle: "Comptabilité" },
  { id: "immobilisations", libelle: "Immobilisations" },
];
const DROITS: { id: Droit; libelle: string }[] = [
  { id: "conge.responsable", libelle: "Valider les congés (responsable)" },
  { id: "conge.rh", libelle: "Valider les congés (RH)" },
  { id: "temps.valider", libelle: "Valider les feuilles de temps" },
  { id: "achat.agence", libelle: "Valider les achats (agence)" },
  { id: "achat.filiale", libelle: "Valider les achats (DG de filiale)" },
  { id: "achat.region", libelle: "Valider les achats (DG de sous-région)" },
  { id: "achat.groupe", libelle: "Valider les achats (PDG)" },
  { id: "production.lancer", libelle: "Lancer les ordres de fabrication" },
  { id: "rh.taux", libelle: "Voir les taux horaires et majorations" },
  { id: "compta.saisir", libelle: "Saisir les écritures, lettrer, déclarer la TVA" },
  { id: "compta.valider", libelle: "Valider les écritures et les lots de paiement" },
  { id: "compta.cloturer", libelle: "Clôturer et rouvrir les périodes" },
  { id: "compta.tiers", libelle: "Gérer les tiers, règlements et relances" },
  { id: "compta.tresorerie", libelle: "Gérer les banques, caisses et rapprochements" },
  { id: "compta.parametrer", libelle: "Paramétrer la comptabilité" },
  { id: "immo.gerer", libelle: "Gérer les fiches d'immobilisations" },
  { id: "immo.valider", libelle: "Approuver les sorties et révisions de biens" },
  { id: "immo.inventaire", libelle: "Pointer l'inventaire des biens" },
  { id: "immo.parametrer", libelle: "Paramétrer les immobilisations" },
];

export default function Utilisateurs() {
  const app = useApp();
  const { data, maj, toast, user } = app;
  const [onglet, setOnglet] = useState<Onglet>("utilisateurs");
  const [edition, setEdition] = useState<Utilisateur | null>(null);
  const [nouveauRole, setNouveauRole] = useState(false);
  const [seuils, setSeuils] = useState<Record<string, SeuilsAchat>>(data.seuilsAchat);

  const role = (id: string) => data.roles.find((r) => r.id === id);
  const perimetre = (u: Utilisateur) =>
    u.fournisseurId ? data.fournisseurs.find((f) => f.id === u.fournisseurId)?.nom ?? "—"
      : libellePerimetre(u);
  function libellePerimetre(u: Utilisateur) {
    const p = u.perimetre;
    if (p.niveau === "groupe") return "Tout le groupe";
    if (p.niveau === "region") return `Sous-région ${p.ids.map((id) => data.regions.find((r) => r.id === id)?.nom).join(", ")}`;
    if (p.niveau === "filiale") return p.ids.map((id) => data.filiales.find((f) => f.id === id)?.pays).join(", ");
    return p.ids.map((id) => data.agences.find((a) => a.id === id)?.ville).join(", ");
  }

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
    { id: "role", titre: "Rôle", cellule: (u) => <Badge ton={role(u.roleId)?.externe ? "ambre" : "bleu"}>{role(u.roleId)?.nom ?? "—"}</Badge>, valeur: (u) => role(u.roleId)?.nom ?? "" },
    { id: "perimetre", titre: "Périmètre", cellule: (u) => perimetre(u), valeur: (u) => perimetre(u) },
    { id: "fiche", titre: "Fiche salarié", cellule: (u) => (u.employeId ? data.employes.find((e) => e.id === u.employeId)?.matricule : "—"), valeur: (u) => u.employeId ?? "", secondaire: true },
    {
      id: "statut", titre: "Statut", valeur: (u) => (u.actif ? "Actif" : "Désactivé"),
      cellule: (u) => (
        <span className="flex items-center gap-2">
          <Interrupteur actif={u.actif} libelle={`Compte de ${u.nom} actif`} disabled={u.id === user!.id} onChange={() => {
            maj((d) => ({ ...d, utilisateurs: d.utilisateurs.map((x) => (x.id === u.id ? { ...x, actif: !x.actif } : x)) }));
            toast(u.actif ? `Compte de ${u.nom} désactivé.` : `Compte de ${u.nom} réactivé.`);
          }} />
          <span className="text-xs text-slate-500">{u.actif ? "Actif" : "Désactivé"}</span>
        </span>
      ),
    },
    { id: "actions", titre: "", droite: true, cellule: (u) => <Bouton variante="discret" taille="sm" icone={Pencil} aria-label={`Modifier ${u.nom}`} onClick={(e) => { e.stopPropagation(); setEdition(u); }} /> },
  ];

  function basculer(r: Role, champ: "modules" | "droits", valeur: string) {
    maj((d) => ({
      ...d,
      roles: d.roles.map((x) => {
        if (x.id !== r.id) return x;
        const liste = x[champ] as string[];
        const suivante = liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur];
        return { ...x, [champ]: suivante };
      }),
    }));
  }

  const rolesEditables = data.roles.filter((r) => !r.externe);

  return (
    <>
      <EnTete
        titre="Utilisateurs et rôles"
        description="Qui accède à quoi, et dans quelles agences. Les droits s'appliquent dès la prochaine action de l'utilisateur."
        action={onglet === "roles" ? <Bouton icone={Plus} onClick={() => setNouveauRole(true)}>Nouveau rôle</Bouton> : onglet === "utilisateurs" ? (
          <Bouton icone={Plus} onClick={() => setEdition({ id: "", nom: "", email: "", roleId: "r-emp", perimetre: { niveau: "agence", ids: [app.agenceParDefaut] }, employeId: null, fournisseurId: null, actif: true })}>Inviter un utilisateur</Bouton>
        ) : undefined}
      />

      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        onglets={[
          { id: "utilisateurs", libelle: "Utilisateurs", compte: data.utilisateurs.length },
          { id: "roles", libelle: "Rôles et droits", compte: rolesEditables.length },
          { id: "circuits", libelle: "Circuits de validation" },
          { id: "securite", libelle: "Sécurité des comptes" },
        ]}
      />

      {onglet === "securite" && <OngletSecurite />}

      {onglet === "utilisateurs" && (
        <Tableau lignes={data.utilisateurs} colonnes={colonnes} cle={(u) => u.id} onLigne={setEdition} exportNom="utilisateurs"
          texte={(u) => `${u.nom} ${u.email} ${role(u.roleId)?.nom}`} rechercher="Rechercher un utilisateur…" />
      )}

      {onglet === "roles" && (
        <Carte className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 align-bottom">
                  <th scope="col" className="sticky left-0 z-10 w-64 bg-paper px-6 py-4 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">Accès</th>
                  {rolesEditables.map((r) => (
                    <th key={r.id} scope="col" className="px-2 py-4 text-center">
                      <span className="block text-xs font-semibold text-slate-900">{r.nom}</span>
                      <span className="block text-[10px] font-normal text-slate-500">{data.utilisateurs.filter((u) => u.roleId === r.id).length} util.</span>
                      {r.id === "r-pdg" && <Lock className="mx-auto mt-1 h-3 w-3 text-slate-400" aria-label="Rôle verrouillé" />}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr><th colSpan={rolesEditables.length + 1} className="bg-slate-50 px-6 py-2 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-700">Modules</th></tr>
                {MODULES.map((m) => (
                  <tr key={m.id} className="border-b border-slate-100">
                    <th scope="row" className="sticky left-0 bg-paper px-6 py-2.5 text-left font-normal text-slate-800">{m.libelle}</th>
                    {rolesEditables.map((r) => (
                      <td key={r.id} className="px-2 py-2.5 text-center">
                        <input type="checkbox" aria-label={`${r.nom} : ${m.libelle}`} checked={r.modules.includes(m.id)} disabled={r.id === "r-pdg"} onChange={() => basculer(r, "modules", m.id)} className="h-4 w-4 accent-[var(--color-brand-700)]" />
                      </td>
                    ))}
                  </tr>
                ))}
                <tr><th colSpan={rolesEditables.length + 1} className="bg-slate-50 px-6 py-2 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-700">Validations et données sensibles</th></tr>
                {DROITS.map((dr) => (
                  <tr key={dr.id} className="border-b border-slate-100">
                    <th scope="row" className="sticky left-0 bg-paper px-6 py-2.5 text-left font-normal text-slate-800">{dr.libelle}</th>
                    {rolesEditables.map((r) => (
                      <td key={r.id} className="px-2 py-2.5 text-center">
                        <input type="checkbox" aria-label={`${r.nom} : ${dr.libelle}`} checked={r.droits.includes(dr.id)} disabled={r.id === "r-pdg"} onChange={() => basculer(r, "droits", dr.id)} className="h-4 w-4 accent-[var(--color-brand-700)]" />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-200/80 px-6 py-3 text-xs text-slate-500">
            Le périmètre d&apos;agences se règle par utilisateur. Le rôle PDG est verrouillé pour éviter de perdre l&apos;accès à l&apos;administration. En production, ces droits sont contrôlés par le serveur.
          </p>
        </Carte>
      )}

      {onglet === "circuits" && (
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <Carte>
            <TitreCarte titre="Seuils de validation des achats" aide="Par filiale, hors taxes, dans la devise du pays" action={<Bouton taille="sm" icone={Save} onClick={() => { maj((d) => ({ ...d, seuilsAchat: seuils })); toast("Seuils enregistrés. Ils s'appliquent aux prochaines commandes."); }}>Enregistrer</Bouton>} />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                    <th scope="col" className="px-6 py-2.5 text-left font-semibold">Filiale</th>
                    <th scope="col" className="px-2 py-2.5 text-right font-semibold">Sans validation<br />jusqu&apos;à</th>
                    <th scope="col" className="px-2 py-2.5 text-right font-semibold">Direction d&apos;agence<br />jusqu&apos;à</th>
                    <th scope="col" className="px-2 py-2.5 text-right font-semibold">DG de filiale<br />jusqu&apos;à</th>
                    <th scope="col" className="px-6 py-2.5 text-right font-semibold">DG de sous-région<br />jusqu&apos;à</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.filiales.map((f) => {
                    const s = seuils[f.id] ?? { libre: 0, agence: 0, filiale: 0, region: 0 };
                    const champ = (k: keyof SeuilsAchat, libelle: string) => (
                      <input inputMode="numeric" aria-label={`${f.pays} : ${libelle}`} value={nombre(s[k])}
                        onChange={(e) => setSeuils({ ...seuils, [f.id]: { ...s, [k]: Number(e.target.value.replace(/\D/g, "")) } })}
                        className="h-9 w-32 rounded-lg border border-slate-300 bg-paper px-2.5 text-right tabular-nums focus:border-brand-500 focus:outline-none" />
                    );
                    const incoherent = !(s.libre <= s.agence && s.agence <= s.filiale && s.filiale <= s.region);
                    return (
                      <tr key={f.id}>
                        <th scope="row" className="px-6 py-3 text-left font-medium text-slate-900">
                          {f.pays} <span className="font-mono text-xs font-normal text-slate-500">{f.devise}</span>
                          {incoherent && <span className="block text-xs font-normal text-rose-700">Les seuils doivent aller croissant.</span>}
                        </th>
                        <td className="px-2 py-3 text-right">{champ("libre", "sans validation")}</td>
                        <td className="px-2 py-3 text-right">{champ("agence", "direction d'agence")}</td>
                        <td className="px-2 py-3 text-right">{champ("filiale", "DG de filiale")}</td>
                        <td className="px-6 py-3 text-right">{champ("region", "DG de sous-région")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="px-6 py-4 text-xs text-slate-500">Chaque seuil franchi ajoute un niveau de validation. Au-delà du dernier, le PDG valide en dernier.</p>
          </Carte>
          <div className="space-y-6">
            <Carte className="p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">Congés</h2>
              <ol className="mt-3 space-y-2 text-sm text-slate-600">
                <li><strong className="text-slate-900">1.</strong> Le salarié dépose sa demande depuis son espace.</li>
                <li><strong className="text-slate-900">2.</strong> Son responsable (direction d&apos;agence) approuve ou refuse.</li>
                <li><strong className="text-slate-900">3.</strong> Les Ressources humaines valident définitivement.</li>
              </ol>
              <p className="mt-3 text-xs text-slate-500">La demande d&apos;un directeur d&apos;agence va directement aux RH.</p>
            </Carte>
            <Carte className="p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">Temps de travail</h2>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-slate-600">Durée légale</dt><dd>{data.reglesTemps.dureeLegale} h / semaine</dd></div>
                {data.reglesTemps.tranches.map((t, i) => (
                  <div key={i} className="flex justify-between"><dt className="text-slate-600">{t.jusqua ? `Jusqu'à la ${t.jusqua}ᵉ heure` : "Au-delà"}</dt><dd>+{Math.round(t.taux * 100)} %</dd></div>
                ))}
                <div className="flex justify-between"><dt className="text-slate-600">Nuit ({data.reglesTemps.nuitDebut} – {data.reglesTemps.nuitFin})</dt><dd>+{Math.round(data.reglesTemps.majorationNuit * 100)} %</dd></div>
              </dl>
              <p className="mt-3 rounded-xl bg-accent-50 px-3 py-2 text-xs text-accent-700">Règles par défaut, à confirmer avec vous et votre convention collective.</p>
            </Carte>
          </div>
        </div>
      )}

      <Modale titre={edition?.id ? `Modifier ${edition.nom}` : "Inviter un utilisateur"} ouverte={!!edition} onFermer={() => setEdition(null)}>
        {edition && (
          <FormUtilisateur
            initial={edition}
            onAnnuler={() => setEdition(null)}
            onValider={(u) => {
              const id = u.id || nouvelId("u");
              if (data.utilisateurs.some((x) => x.id !== u.id && x.email.toLowerCase() === u.email.trim().toLowerCase())) {
                toast(`L'adresse ${u.email} est déjà utilisée par un autre compte.`, "info");
                return;
              }
              maj((d) => ({
                ...d,
                utilisateurs: u.id ? d.utilisateurs.map((x) => (x.id === u.id ? u : x)) : [...d.utilisateurs, { ...u, id }],
                // Un compte invité reçoit un lien pour choisir son mot de passe ; en démonstration, il reçoit le mot de passe commun.
                comptes: d.comptes.some((c) => c.utilisateurId === id) ? d.comptes : [...d.comptes, {
                  utilisateurId: id, empreinte: empreinte(MOT_DE_PASSE_DEMO, id), doubleFacteur: false,
                  telephone: d.employes.find((e) => e.id === u.employeId)?.telephone ?? "", echecs: 0, bloqueJusqua: null, derniereConnexion: null, motDePasseModifie: TODAY,
                }],
              }));
              toast(u.id ? `Compte de ${u.nom} mis à jour.` : `Invitation envoyée à ${u.email}. Démonstration : mot de passe ${MOT_DE_PASSE_DEMO}.`);
              setEdition(null);
            }}
          />
        )}
      </Modale>

      <Modale titre="Nouveau rôle" ouverte={nouveauRole} onFermer={() => setNouveauRole(false)}>
        {nouveauRole && (
          <FormRole
            onAnnuler={() => setNouveauRole(false)}
            onValider={(nom, description, modeleId) => {
              const modele = data.roles.find((r) => r.id === modeleId)!;
              maj((d) => ({ ...d, roles: [...d.roles, { id: nouvelId("r-"), nom, description, modules: [...modele.modules], droits: [...modele.droits] }] }));
              toast(`Rôle « ${nom} » créé à partir de « ${modele.nom} ».`);
              setNouveauRole(false);
            }}
          />
        )}
      </Modale>
    </>
  );
}

function FormUtilisateur({ initial, onValider, onAnnuler }: { initial: Utilisateur; onValider: (u: Utilisateur) => void; onAnnuler: () => void }) {
  const { data, user } = useApp();
  const [u, setU] = useState(initial);
  const [soumis, setSoumis] = useState(false);
  const role = data.roles.find((r) => r.id === u.roleId);
  const externe = !!role?.externe;
  const lui = u.id === user!.id;
  const erreurs = {
    nom: !u.nom.trim() ? "Indiquez le nom." : null,
    email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email) ? "Adresse e-mail invalide." : data.utilisateurs.some((x) => x.email.toLowerCase() === u.email.toLowerCase() && x.id !== u.id) ? "Cette adresse est déjà utilisée." : null,
    scope: !externe && u.perimetre.niveau !== "groupe" && u.perimetre.ids.length === 0 ? "Choisissez au moins un élément." : null,
  };
  const couvertes = agencesDuPerimetre(data, u.perimetre);
  const salaries = data.employes.filter((e) => couvertes.includes(e.agenceId));
  const choix: Record<Exclude<NiveauPerimetre, "groupe">, { id: string; libelle: string }[]> = {
    region: data.regions.map((r) => ({ id: r.id, libelle: `${r.nom} (${data.filiales.filter((f) => f.regionId === r.id).map((f) => f.pays).join(", ")})` })),
    filiale: data.filiales.map((f) => ({ id: f.id, libelle: `${f.pays} · ${f.nom}` })),
    agence: data.agences.map((a) => ({ id: a.id, libelle: `${a.nom} · ${data.filiales.find((f) => f.id === a.filialeId)?.pays}` })),
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setSoumis(true);
        if (Object.values(erreurs).some(Boolean)) return;
        onValider({ ...u, nom: u.nom.trim(), email: u.email.trim(), perimetre: externe ? { niveau: "agence", ids: [] } : u.perimetre, fournisseurId: externe ? (u.fournisseurId ?? data.fournisseurs[0].id) : null, employeId: externe ? null : u.employeId });
      }}
      className="space-y-4"
    >
      <ChampLibre libelle="Nom complet" erreur={soumis ? erreurs.nom : null}>
        <input value={u.nom} onChange={(e) => setU({ ...u, nom: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>
      <ChampLibre libelle="E-mail de connexion" erreur={soumis ? erreurs.email : null}>
        <input type="email" value={u.email} onChange={(e) => setU({ ...u, email: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>
      <ChampLibre libelle="Rôle" aide={role?.description}>
        <select value={u.roleId} disabled={lui} onChange={(e) => setU({ ...u, roleId: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
          {data.roles.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}
        </select>
      </ChampLibre>
      {externe ? (
        <ChampLibre libelle="Fournisseur représenté">
          <select value={u.fournisseurId ?? data.fournisseurs[0].id} onChange={(e) => setU({ ...u, fournisseurId: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
            {data.fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
          </select>
        </ChampLibre>
      ) : (
        <>
          <fieldset>
            <legend className="text-sm font-medium text-slate-800">Périmètre</legend>
            <div role="radiogroup" className="mt-1.5 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
              {([["groupe", "Groupe"], ["region", "Sous-région"], ["filiale", "Pays"], ["agence", "Agences"]] as const).map(([n, l]) => (
                <button key={n} type="button" role="radio" aria-checked={u.perimetre.niveau === n} disabled={lui}
                  onClick={() => setU({ ...u, perimetre: { niveau: n, ids: n === "groupe" ? [] : u.perimetre.niveau === n ? u.perimetre.ids : [] } })}
                  className={cn("rounded-lg py-1.5 text-xs font-medium", u.perimetre.niveau === n ? "bg-paper text-slate-900 shadow-xs" : "text-slate-600")}>
                  {l}
                </button>
              ))}
            </div>
            {u.perimetre.niveau === "groupe" ? (
              <p className="mt-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">Tous les pays et toutes les agences, avec la vue consolidée du groupe.</p>
            ) : (
              <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3">
                {choix[u.perimetre.niveau].map((c) => {
                  const coche = u.perimetre.ids.includes(c.id);
                  return (
                    <label key={c.id} className="flex items-center gap-2.5 text-sm">
                      <input type="checkbox" disabled={lui} checked={coche}
                        onChange={() => setU({ ...u, perimetre: { ...u.perimetre, ids: coche ? u.perimetre.ids.filter((x) => x !== c.id) : [...u.perimetre.ids, c.id] } })}
                        className="h-4 w-4 accent-[var(--color-brand-700)]" />
                      {c.libelle}
                    </label>
                  );
                })}
              </div>
            )}
            <p className="mt-1.5 text-xs text-slate-500">{couvertes.length} agence{couvertes.length > 1 ? "s" : ""} couverte{couvertes.length > 1 ? "s" : ""}. Une agence ajoutée plus tard à ce périmètre y entrera automatiquement.</p>
            {soumis && erreurs.scope && <p className="mt-1.5 text-xs font-medium text-rose-700">{erreurs.scope}</p>}
          </fieldset>
          <ChampLibre libelle="Fiche salarié liée" aide="Donne accès au badgeage, aux congés et à la feuille de temps.">
            <select value={u.employeId ?? ""} onChange={(e) => setU({ ...u, employeId: e.target.value || null })} className={cn(CLASSE_CHAMP, "border-slate-300")}>
              <option value="">Aucune</option>
              {salaries.map((e) => <option key={e.id} value={e.id}>{e.nom} · {e.poste} · {e.matricule}</option>)}
            </select>
          </ChampLibre>
        </>
      )}
      {lui && <p className="text-xs text-slate-500">Vous ne pouvez pas modifier votre propre rôle ni votre périmètre.</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit">{initial.id ? "Enregistrer" : "Envoyer l'invitation"}</Bouton>
      </div>
    </form>
  );
}

function FormRole({ onValider, onAnnuler }: { onValider: (nom: string, description: string, modele: string) => void; onAnnuler: () => void }) {
  const { data } = useApp();
  const [nom, setNom] = useState("");
  const [description, setDescription] = useState("");
  const [modele, setModele] = useState("r-emp");
  const [soumis, setSoumis] = useState(false);
  const doublon = data.roles.some((r) => r.nom.toLowerCase() === nom.trim().toLowerCase());
  const erreur = !nom.trim() ? "Indiquez un nom." : doublon ? "Ce rôle existe déjà." : null;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setSoumis(true); if (!erreur) onValider(nom.trim(), description.trim(), modele); }} className="space-y-4">
      <ChampLibre libelle="Nom du rôle" erreur={soumis ? erreur : null}>
        <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Comptable d'agence" className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>
      <ChampLibre libelle="Description (facultatif)">
        <input value={description} onChange={(e) => setDescription(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")} />
      </ChampLibre>
      <ChampLibre libelle="Partir des droits de" aide="Vous ajusterez ensuite les cases dans la matrice.">
        <select value={modele} onChange={(e) => setModele(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300")}>
          {data.roles.filter((r) => !r.externe).map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}
        </select>
      </ChampLibre>
      <div className="flex justify-end gap-2 pt-2">
        <Bouton variante="secondaire" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton type="submit">Créer le rôle</Bouton>
      </div>
    </form>
  );
}
