"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Banknote, CheckCircle2, CreditCard, Loader2, Lock, ShieldCheck, Smartphone } from "lucide-react";
import { encaisser, referencePaiement } from "@/lib/actions";
import { date, nombre } from "@/lib/format";
import { useApp } from "@/lib/store";
import type { MoyenPaiement } from "@/lib/types";
import { Bouton, CLASSE_CHAMP, ChampLibre, Logo, cn } from "@/components/ui";

type Mode = "momo" | "carte" | "virement";
type Etat = { etape: "saisie" } | { etape: "attente" } | { etape: "reussi"; montant: number; reference: string; moyen: MoyenPaiement };

export default function PagePaiement() {
  const { id } = useParams<{ id: string }>();
  const { pret, data, maj } = useApp();
  const f = data.factures.find((x) => x.id === id);
  const societe = data.filiales.find((x) => x.id === data.agences.find((a) => a.id === f?.agenceId)?.filialeId) ?? data.filiales[0];
  const [mode, setMode] = useState<Mode>("momo");
  const [operateur, setOperateur] = useState<"MTN MoMo" | "Orange Money">("MTN MoMo");
  const [telephone, setTelephone] = useState("");
  const [carte, setCarte] = useState({ numero: "", expiration: "", cvc: "", titulaire: "" });
  const [montant, setMontant] = useState<string | null>(null);
  const [etat, setEtat] = useState<Etat>({ etape: "saisie" });
  const [soumis, setSoumis] = useState(false);

  if (!pret) return <div className="min-h-dvh bg-ivory" />;

  const cadre = (contenu: React.ReactNode) => (
    <main className="min-h-dvh bg-ivory px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-lg">
        <header className="mb-6 flex items-center gap-3">
          <Logo taille={36} />
          <div>
            <p className="font-display text-lg font-semibold text-slate-900">{societe.nom}</p>
            <p className="text-xs text-slate-500">Paiement sécurisé de facture</p>
          </div>
        </header>
        {contenu}
        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
          <Lock className="h-3.5 w-3.5" aria-hidden /> Paiement de démonstration : aucune somme n&apos;est débitée et aucune donnée bancaire n&apos;est conservée.
        </p>
      </div>
    </main>
  );

  if (!f) {
    return cadre(
      <section className="rounded-3xl bg-paper p-8 text-center shadow-card ring-1 ring-slate-200/80">
        <p className="font-display text-2xl font-semibold text-slate-900">Lien de paiement invalide</p>
        <p className="mt-2 text-sm text-slate-500">Ce lien a expiré ou la facture n&apos;existe pas. Contactez votre interlocuteur commercial.</p>
      </section>,
    );
  }

  const client = data.clients.find((c) => c.id === f.clientId);
  const agence = data.agences.find((a) => a.id === f.agenceId);
  const reste = f.montant - f.paye;

  if (etat.etape === "reussi") {
    return cadre(
      <section className="monte rounded-3xl bg-paper p-8 text-center shadow-card ring-1 ring-slate-200/80">
        <CheckCircle2 className="mx-auto h-14 w-14 text-brand-600" aria-hidden />
        <p className="mt-4 font-display text-3xl font-semibold text-slate-900">Paiement reçu</p>
        <p className="mt-2 text-sm text-slate-600">Merci. Un reçu a été envoyé à {client?.email}.</p>
        <dl className="mt-6 space-y-2 rounded-2xl bg-slate-50 p-4 text-left text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">Montant</dt><dd className="font-semibold tabular-nums">{nombre(etat.montant)} FCFA</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Moyen</dt><dd>{etat.moyen}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Référence</dt><dd className="font-mono">{etat.reference}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Facture</dt><dd className="font-mono">{f.numero}</dd></div>
          <div className="flex justify-between border-t border-slate-200 pt-2"><dt className="text-slate-500">Reste à payer</dt><dd className="font-semibold tabular-nums">{nombre(reste)} FCFA</dd></div>
        </dl>
        {reste > 0 && <Bouton variante="secondaire" className="mt-6" onClick={() => { setEtat({ etape: "saisie" }); setMontant(null); }}>Payer le reste</Bouton>}
      </section>,
    );
  }

  if (reste <= 0) {
    return cadre(
      <section className="rounded-3xl bg-paper p-8 text-center shadow-card ring-1 ring-slate-200/80">
        <CheckCircle2 className="mx-auto h-12 w-12 text-brand-600" aria-hidden />
        <p className="mt-3 font-display text-2xl font-semibold text-slate-900">Facture réglée</p>
        <p className="mt-2 text-sm text-slate-500">La facture {f.numero} a été entièrement payée. Merci.</p>
      </section>,
    );
  }

  const valeur = Number((montant ?? String(reste)).replace(/\D/g, ""));
  const chiffresTel = telephone.replace(/\D/g, "").replace(/^237/, "");
  const chiffresCarte = carte.numero.replace(/\D/g, "");
  const erreurs = {
    montant: !(valeur >= 100) ? "Montant minimum : 100 FCFA." : valeur > reste ? `Le reste dû est de ${nombre(reste)} FCFA.` : null,
    telephone: mode === "momo" && !/^6\d{8}$/.test(chiffresTel) ? "Numéro à 9 chiffres commençant par 6." : null,
    carte: mode === "carte" && (chiffresCarte.length < 15 || !/^\d{2}\/\d{2}$/.test(carte.expiration) || !/^\d{3,4}$/.test(carte.cvc) || !carte.titulaire.trim())
      ? "Vérifiez les informations de la carte." : null,
  };
  const valide = !erreurs.montant && !erreurs.telephone && !erreurs.carte;

  function payer() {
    setSoumis(true);
    if (!valide || mode === "virement") return;
    const moyen: MoyenPaiement = mode === "momo" ? "Mobile Money" : "Carte";
    const reference = referencePaiement(mode === "momo" ? (operateur === "MTN MoMo" ? "MTN" : "OM") : "CB");
    setEtat({ etape: "attente" });
    setTimeout(() => {
      maj((d) => encaisser(d, f!.id, valeur, moyen, reference));
      setEtat({ etape: "reussi", montant: valeur, reference, moyen });
    }, 2200);
  }

  const MODES: { id: Mode; libelle: string; icone: typeof Smartphone }[] = [
    { id: "momo", libelle: "Mobile Money", icone: Smartphone },
    { id: "carte", libelle: "Carte bancaire", icone: CreditCard },
    { id: "virement", libelle: "Virement", icone: Banknote },
  ];

  return cadre(
    <>
      <section className="motif rounded-3xl p-6 text-white shadow-card">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-300">Facture {f.numero}</p>
        <p className="mt-1 text-sm text-brand-100/80">{client?.nom} · émise le {date(f.date)} par l&apos;agence de {agence?.ville}</p>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-200/80">Reste à payer</p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="font-display text-5xl font-medium">{nombre(reste)}</span>
          <span className="text-brand-200">FCFA</span>
        </p>
        {f.paye > 0 && <p className="mt-1 text-sm text-brand-100/80">sur {nombre(f.montant)} FCFA · {nombre(f.paye)} déjà réglés</p>}
        <p className="mt-1 text-sm text-brand-100/80">Échéance le {date(f.echeance)}</p>
      </section>

      <section className="mt-5 rounded-3xl bg-paper p-6 shadow-card ring-1 ring-slate-200/80">
        {etat.etape === "attente" ? (
          <div className="py-10 text-center" role="status" aria-live="polite">
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-brand-600" aria-hidden />
            <p className="mt-4 font-display text-xl font-semibold text-slate-900">
              {mode === "momo" ? "Confirmez sur votre téléphone" : "Autorisation en cours"}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {mode === "momo" ? `Saisissez votre code ${operateur} dans la notification reçue au ${telephone}.` : "Votre banque vérifie la transaction."}
            </p>
          </div>
        ) : (
          <form noValidate onSubmit={(e) => { e.preventDefault(); payer(); }} className="space-y-5">
            <div role="radiogroup" aria-label="Moyen de paiement" className="grid grid-cols-3 gap-2">
              {MODES.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => setMode(m.id)}
                  className={cn("flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-xs font-medium transition-colors", mode === m.id ? "border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-100" : "border-slate-200 text-slate-600 hover:border-slate-300")}>
                  <m.icone className="h-5 w-5" aria-hidden />{m.libelle}
                </button>
              ))}
            </div>

            {mode !== "virement" && (
              <ChampLibre libelle="Montant à payer (FCFA)" erreur={soumis ? erreurs.montant : null} aide="Vous pouvez régler en plusieurs fois.">
                <input inputMode="numeric" value={montant ?? nombre(reste)} onChange={(e) => setMontant(e.target.value)} className={cn(CLASSE_CHAMP, "border-slate-300 text-lg font-semibold tabular-nums")} />
              </ChampLibre>
            )}

            {mode === "momo" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {(["MTN MoMo", "Orange Money"] as const).map((o) => (
                    <button key={o} type="button" aria-pressed={operateur === o} onClick={() => setOperateur(o)}
                      className={cn("rounded-xl border px-3 py-2.5 text-sm font-semibold", operateur === o ? (o === "MTN MoMo" ? "border-yellow-400 bg-yellow-50 text-yellow-900" : "border-orange-400 bg-orange-50 text-orange-900") : "border-slate-200 text-slate-600")}>
                      {o}
                    </button>
                  ))}
                </div>
                <ChampLibre libelle="Numéro de téléphone" erreur={soumis ? erreurs.telephone : null}>
                  <input inputMode="tel" autoComplete="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} placeholder="6XX XX XX XX" className={cn(CLASSE_CHAMP, "border-slate-300")} />
                </ChampLibre>
              </>
            )}

            {mode === "carte" && (
              <div className="space-y-3">
                <ChampLibre libelle="Numéro de carte" erreur={soumis ? erreurs.carte : null}>
                  <input inputMode="numeric" autoComplete="cc-number" value={carte.numero} placeholder="1234 5678 9012 3456"
                    onChange={(e) => setCarte({ ...carte, numero: e.target.value.replace(/\D/g, "").slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 ") })} className={cn(CLASSE_CHAMP, "border-slate-300 font-mono")} />
                </ChampLibre>
                <div className="grid grid-cols-2 gap-3">
                  <ChampLibre libelle="Expiration">
                    <input inputMode="numeric" autoComplete="cc-exp" value={carte.expiration} placeholder="MM/AA"
                      onChange={(e) => setCarte({ ...carte, expiration: e.target.value.replace(/\D/g, "").slice(0, 4).replace(/^(\d{2})(\d)/, "$1/$2") })} className={cn(CLASSE_CHAMP, "border-slate-300 font-mono")} />
                  </ChampLibre>
                  <ChampLibre libelle="Cryptogramme">
                    <input inputMode="numeric" autoComplete="cc-csc" value={carte.cvc} placeholder="123" onChange={(e) => setCarte({ ...carte, cvc: e.target.value.replace(/\D/g, "").slice(0, 4) })} className={cn(CLASSE_CHAMP, "border-slate-300 font-mono")} />
                  </ChampLibre>
                </div>
                <ChampLibre libelle="Titulaire">
                  <input autoComplete="cc-name" value={carte.titulaire} onChange={(e) => setCarte({ ...carte, titulaire: e.target.value })} className={cn(CLASSE_CHAMP, "border-slate-300")} />
                </ChampLibre>
              </div>
            )}

            {mode === "virement" && (
              <div className="space-y-3 text-sm">
                <p className="text-slate-600">Effectuez un virement de <strong className="text-slate-900">{nombre(reste)} FCFA</strong> vers le compte suivant :</p>
                <dl className="space-y-2 rounded-2xl bg-slate-50 p-4">
                  <div><dt className="text-xs text-slate-500">Bénéficiaire</dt><dd className="font-medium">{societe.nom}</dd></div>
                  <div><dt className="text-xs text-slate-500">Banque</dt><dd>{societe.banque}</dd></div>
                  <div><dt className="text-xs text-slate-500">RIB</dt><dd className="font-mono">{societe.rib}</dd></div>
                  <div><dt className="text-xs text-slate-500">Libellé à indiquer</dt><dd className="font-mono font-semibold text-brand-700">{f.numero}</dd></div>
                </dl>
                <p className="text-xs text-slate-500">Votre paiement sera rapproché automatiquement dès sa réception sur notre compte.</p>
              </div>
            )}

            {mode !== "virement" && (
              <Bouton type="submit" className="h-12 w-full text-base">
                <ShieldCheck className="h-4 w-4" aria-hidden /> Payer {valeur > 0 && valeur <= reste ? `${nombre(valeur)} FCFA` : ""}
              </Bouton>
            )}
          </form>
        )}
      </section>
    </>,
  );
}
