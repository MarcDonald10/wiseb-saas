"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CadreFinance, profilRestreint } from "@/components/finance";
import { useApp } from "@/lib/store";

const LIENS = [
  { href: "/comptabilite", libelle: "Vue d'ensemble", synthese: true },
  { href: "/comptabilite/ecritures", libelle: "Écritures" },
  { href: "/comptabilite/tiers", libelle: "Tiers" },
  { href: "/comptabilite/tresorerie", libelle: "Trésorerie" },
  { href: "/comptabilite/tva", libelle: "TVA et retenues", synthese: true },
  { href: "/comptabilite/cloture", libelle: "Clôture", synthese: true },
  { href: "/comptabilite/etats", libelle: "États" },
  { href: "/comptabilite/parametres", libelle: "Paramètres", synthese: true },
];
export default function MiseEnPage({ children }: { children: React.ReactNode }) {
  const { user } = useApp();
  const chemin = usePathname();
  const router = useRouter();
  const restreint = !!user && profilRestreint(user.droits);
  // La comptable clients et fournisseurs arrive sur les tiers : les écrans de synthèse montrent la paie et les capitaux.
  const refuse = restreint && LIENS.some((l) => l.synthese && l.href === chemin);
  useEffect(() => { if (refuse) router.replace("/comptabilite/tiers"); }, [refuse, router]);
  return <CadreFinance liens={LIENS.map((l) => ({ ...l, visible: !(restreint && l.synthese) }))}>{refuse ? null : children}</CadreFinance>;
}
