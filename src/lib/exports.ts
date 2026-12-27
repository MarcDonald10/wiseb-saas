/** Exports de tableaux : CSV et classeur Excel (.xlsx), fabriqués dans le navigateur sans dépendance. */

export type Cellule = string | number | null | undefined;
export type Feuille = { nom: string; lignes: Cellule[][] };

function telecharger(nom: string, contenu: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exporterCsv(nom: string, lignes: Cellule[][]) {
  const e = (v: Cellule) => (typeof v === "number" ? String(v).replace(".", ",") : `"${String(v ?? "").replace(/"/g, '""')}"`);
  telecharger(`${nom}.csv`, "\ufeff" + lignes.map((l) => l.map(e).join(";")).join("\r\n"), "text/csv;charset=utf-8");
}

/* ---------- Classeur Excel ---------- */

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(d: Uint8Array) {
  let c = 0xffffffff;
  for (const o of d) c = TABLE[(c ^ o) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** Archive ZIP sans compression : suffisant pour un classeur, et lisible par Excel et LibreOffice. */
function zip(fichiers: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const morceaux: Uint8Array[] = [], central: Uint8Array[] = [];
  let pos = 0;
  for (const [nom, texte] of fichiers) {
    const n = enc.encode(nom), d = enc.encode(texte), crc = crc32(d);
    const entete = (signature: number, taille: number) => {
      const v = new DataView(new ArrayBuffer(taille));
      const o = signature === 0x02014b50 ? 2 : 0;
      v.setUint32(0, signature, true);
      if (o) v.setUint16(4, 20, true);
      v.setUint16(4 + o, 20, true);
      v.setUint16(6 + o, 0x0800, true);
      v.setUint16(12 + o, 0x5c21, true);
      v.setUint32(14 + o, crc, true);
      v.setUint32(18 + o, d.length, true);
      v.setUint32(22 + o, d.length, true);
      v.setUint16(26 + o, n.length, true);
      return v;
    };
    const local = entete(0x04034b50, 30), c = entete(0x02014b50, 46);
    c.setUint32(42, pos, true);
    morceaux.push(new Uint8Array(local.buffer), n, d);
    central.push(new Uint8Array(c.buffer), n);
    pos += 30 + n.length + d.length;
  }
  const taille = central.reduce((s, x) => s + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, fichiers.length, true);
  fin.setUint16(10, fichiers.length, true);
  fin.setUint32(12, taille, true);
  fin.setUint32(16, pos, true);
  const tout = [...morceaux, ...central, new Uint8Array(fin.buffer)];
  const r = new Uint8Array(tout.reduce((s, x) => s + x.length, 0));
  let i = 0;
  for (const x of tout) { r.set(x, i); i += x.length; }
  return r;
}
const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const colonne = (i: number): string => (i < 26 ? "" : colonne(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

export function classeur(feuilles: Feuille[]): Uint8Array<ArrayBuffer> {
  const noms = feuilles.map((f, i) => `${f.nom.replace(/[\\/?*[\]:]/g, " ").slice(0, 28)}${feuilles.findIndex((x) => x.nom === f.nom) < i ? ` ${i + 1}` : ""}`);
  const tete = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", pk = "http://schemas.openxmlformats.org/package/2006";
  return zip([
    ["[Content_Types].xml", `${tete}<Types xmlns="${pk}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${feuilles.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${tete}<Relationships xmlns="${pk}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${tete}<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${noms.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${tete}<Relationships xmlns="${pk}/relationships">${feuilles.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${feuilles.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${tete}<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" numFmtId="3" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...feuilles.map((f, i): [string, string] => {
      const n = Math.max(1, ...f.lignes.map((l) => l.length));
      const cols = Array.from({ length: n }, (_, k) => `<col min="${k + 1}" max="${k + 1}" width="${Math.min(60, Math.max(10, ...f.lignes.slice(0, 200).map((l) => String(l[k] ?? "").length + 2)))}" customWidth="1"/>`).join("");
      const rows = f.lignes.map((l, r) => `<row r="${r + 1}">${l.map((v, k) => (v === null || v === undefined || v === "" ? "" : typeof v === "number" ? `<c r="${colonne(k)}${r + 1}" s="2"><v>${v}</v></c>` : `<c r="${colonne(k)}${r + 1}" t="inlineStr"${r === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xml(v)}</t></is></c>`)).join("")}</row>`).join("");
      return [`xl/worksheets/sheet${i + 1}.xml`, `${tete}<worksheet xmlns="${ns}"><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`];
    }),
  ]);
}
export const exporterExcel = (nom: string, feuilles: Feuille[]) => telecharger(`${nom}.xlsx`, classeur(feuilles), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
