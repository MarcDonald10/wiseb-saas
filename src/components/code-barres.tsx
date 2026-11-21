"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, ScanLine } from "lucide-react";
import { Bouton, CLASSE_CHAMP, cn } from "./ui";

/* ---------- EAN-13 en SVG (étiquettes d'articles) ---------- */

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
const PARITE = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

function modulesEan13(code: string) {
  const c = code.split("").map(Number);
  let m = "101";
  for (let i = 1; i <= 6; i++) m += (PARITE[c[0]][i - 1] === "L" ? L : G)[c[i]];
  m += "01010";
  for (let i = 7; i <= 12; i++) m += R[c[i]];
  return m + "101";
}

export function CodeBarres({ code, hauteur = 56 }: { code: string; hauteur?: number }) {
  if (!/^\d{13}$/.test(code)) return null;
  const m = modulesEan13(code);
  const largeur = m.length + 18;
  const garde = (i: number) => i < 3 || (i >= 45 && i < 50) || i >= 92;
  return (
    <svg viewBox={`0 0 ${largeur} ${hauteur + 12}`} className="h-auto w-full max-w-60" role="img" aria-label={`Code-barres EAN-13 ${code}`}>
      <rect width={largeur} height={hauteur + 12} fill="#fff" />
      {m.split("").map((b, i) =>
        b === "1" ? <rect key={i} x={i + 9} y={2} width={1} height={garde(i) ? hauteur + 4 : hauteur} fill="#0a2019" /> : null,
      )}
      <text x={3} y={hauteur + 10} fontSize={8} fontFamily="ui-monospace, monospace" fill="#0a2019">{code[0]}</text>
      <text x={12 + 21} y={hauteur + 10} fontSize={8} fontFamily="ui-monospace, monospace" fill="#0a2019" textAnchor="middle" letterSpacing={1.6}>{code.slice(1, 7)}</text>
      <text x={9 + 50 + 21} y={hauteur + 10} fontSize={8} fontFamily="ui-monospace, monospace" fill="#0a2019" textAnchor="middle" letterSpacing={1.6}>{code.slice(7)}</text>
    </svg>
  );
}

/* ---------- Scanner : caméra du téléphone, douchette ou saisie ---------- */

type Detecteur = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type ConstructeurDetecteur = new (options?: { formats: string[] }) => Detecteur;

export function Scanner({ onCode, exemples = [], invite = "Scannez ou saisissez un code" }: {
  onCode: (code: string) => void;
  exemples?: { code: string; libelle: string }[];
  invite?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<"arret" | "active" | "indisponible">("arret");
  const [saisie, setSaisie] = useState("");
  const rappel = useRef(onCode);
  useEffect(() => {
    rappel.current = onCode;
  }, [onCode]);

  useEffect(() => {
    if (camera !== "active") return;
    let flux: MediaStream | null = null;
    let minuterie: ReturnType<typeof setInterval> | null = null;
    let actif = true;
    const Ctor = (window as unknown as { BarcodeDetector?: ConstructeurDetecteur }).BarcodeDetector;
    (async () => {
      try {
        if (!Ctor || !navigator.mediaDevices?.getUserMedia) throw new Error("non pris en charge");
        flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!actif || !video.current) return;
        video.current.srcObject = flux;
        await video.current.play();
        const detecteur = new Ctor({ formats: ["ean_13", "code_128", "qr_code"] });
        let dernier = "";
        minuterie = setInterval(async () => {
          if (!video.current) return;
          const trouves = await detecteur.detect(video.current).catch(() => []);
          const v = trouves[0]?.rawValue;
          if (v && v !== dernier) {
            dernier = v;
            navigator.vibrate?.(60);
            rappel.current(v);
            setTimeout(() => (dernier = ""), 1500);
          }
        }, 300);
      } catch {
        if (actif) setCamera("indisponible");
      }
    })();
    return () => {
      actif = false;
      if (minuterie) clearInterval(minuterie);
      flux?.getTracks().forEach((t) => t.stop());
    };
  }, [camera]);

  const valider = () => {
    const v = saisie.trim();
    if (!v) return;
    rappel.current(v);
    setSaisie("");
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl bg-ink">
        {camera === "active" ? (
          <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" />
        ) : (
          <div className="motif flex aspect-[4/3] flex-col items-center justify-center gap-3 p-6 text-center text-brand-100">
            {camera === "indisponible" ? <CameraOff className="h-8 w-8 text-accent-300" aria-hidden /> : <ScanLine className="h-8 w-8 text-accent-300" aria-hidden />}
            <p className="text-sm">
              {camera === "indisponible"
                ? "La caméra n'est pas disponible sur cet appareil. Utilisez la douchette ou la saisie."
                : invite}
            </p>
            {camera === "arret" && (
              <Bouton variante="secondaire" taille="sm" icone={Camera} onClick={() => setCamera("active")}>Activer la caméra</Bouton>
            )}
          </div>
        )}
        {camera === "active" && (
          <>
            <div aria-hidden className="pointer-events-none absolute inset-x-10 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-accent-400 shadow-[0_0_16px_rgb(231_181_71)]" />
            <button type="button" onClick={() => setCamera("arret")} className="absolute right-3 top-3 rounded-full bg-ink/70 px-3 py-1 text-xs text-white">Arrêter</button>
          </>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          valider();
        }}
        className="flex gap-2"
      >
        <label className="flex-1">
          <span className="sr-only">Code-barres ou référence</span>
          <input
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder="Code-barres ou référence"
            inputMode="text"
            autoComplete="off"
            className={cn(CLASSE_CHAMP, "border-slate-300 font-mono")}
          />
        </label>
        <Bouton type="submit" className="h-11">OK</Bouton>
      </form>

      {exemples.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Codes de démonstration</p>
          <div className="flex flex-wrap gap-1.5">
            {exemples.map((x) => (
              <button key={x.code} type="button" onClick={() => rappel.current(x.code)} className="rounded-full border border-slate-300 bg-paper px-3 py-1 text-xs text-slate-700 hover:border-brand-500 hover:text-brand-800">
                {x.libelle}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
