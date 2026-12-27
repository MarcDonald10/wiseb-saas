"use client";

import { CadreFinance } from "@/components/finance";

export default function MiseEnPageImmobilisations({ children }: { children: React.ReactNode }) {
  return <CadreFinance liens={[{ href: "/immobilisations", libelle: "Immobilisations" }]}>{children}</CadreFinance>;
}
