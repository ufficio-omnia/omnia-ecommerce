// Componenti visivi DETERMINISTICI (FASE 09 TER): diagrammi di processo, checklist, tabelle visuali, confronti, infografiche con cifre.
// Producono SVG statico dal codice: nessuno script, nessun collegamento esterno, testo sempre ESCAPATO, colori del sito. I numeri
// arrivano solo dalla specifica già validata (piano.ts: numeri presenti nella bozza o nei fatti verificati).
import type { SpecificaChecklist, SpecificaConfronto, SpecificaDiagramma, SpecificaInfografica, SpecificaTabella, TipoVisuale } from "./piano";

const C = { fondo: "#ffffff", testo: "#0f1b33", tenue: "#55607a", primario: "#1f4fd1", chiaro: "#e8eefc", bordo: "#d5dcea", ok: "#14804a" };
const FONT = "Montserrat, 'Segoe UI', Arial, sans-serif";
export const LARGHEZZA_SVG = 1200;

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** A capo semplice per larghezza in caratteri (SVG non va a capo da solo). */
export function righe(s: string, max: number, maxRighe = 3): string[] {
  const out: string[] = [];
  let r = "";
  for (const p of s.split(/\s+/)) {
    if ((r + " " + p).trim().length > max) {
      if (r) out.push(r);
      r = p;
    } else r = (r + " " + p).trim();
  }
  if (r) out.push(r);
  if (out.length > maxRighe) {
    const tagliate = out.slice(0, maxRighe);
    tagliate[maxRighe - 1] = tagliate[maxRighe - 1].replace(/\s*\S*$/, "") + "…";
    return tagliate;
  }
  return out;
}
const testo = (x: number, y: number, linee: string[], o: { size: number; peso?: number; colore?: string; centro?: boolean; interlinea?: number }) =>
  linee
    .map((l, i) => `<text x="${x}" y="${y + i * (o.interlinea ?? o.size * 1.3)}" font-family="${FONT}" font-size="${o.size}" font-weight="${o.peso ?? 400}" fill="${o.colore ?? C.testo}"${o.centro ? ' text-anchor="middle"' : ""}>${esc(l)}</text>`)
    .join("");
const svg = (h: number, corpo: string, titolo: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGHEZZA_SVG} ${h}" width="${LARGHEZZA_SVG}" height="${h}" role="img"><title>${esc(titolo)}</title><rect width="100%" height="100%" fill="${C.fondo}"/>${corpo}</svg>`;

export function diagramma(s: SpecificaDiagramma, titolo: string): string {
  const n = s.passi.length;
  const perRiga = n <= 4 ? n : Math.ceil(n / 2);
  const l = (LARGHEZZA_SVG - 80 - (perRiga - 1) * 40) / perRiga;
  const h = 240;
  const file = Math.ceil(n / perRiga);
  let corpo = "";
  s.passi.forEach((p, i) => {
    const r = Math.floor(i / perRiga);
    const c = i % perRiga;
    const x = 40 + c * (l + 40);
    const y = 40 + r * (h + 50);
    corpo += `<rect x="${x}" y="${y}" width="${l}" height="${h}" rx="18" fill="${C.chiaro}" stroke="${C.bordo}"/>`;
    corpo += `<circle cx="${x + 36}" cy="${y + 40}" r="20" fill="${C.primario}"/>` + testo(x + 36, y + 47, [String(i + 1)], { size: 20, peso: 700, colore: "#fff", centro: true });
    corpo += testo(x + 20, y + 92, righe(p.titolo, Math.floor(l / 13), 2), { size: 22, peso: 700 });
    if (p.testo) corpo += testo(x + 20, y + 152, righe(p.testo, Math.floor(l / 10), 3), { size: 17, colore: C.tenue });
    if (c < perRiga - 1 && i < n - 1) corpo += `<path d="M${x + l + 6} ${y + h / 2} l26 0 m-10 -9 l10 9 l-10 9" stroke="${C.primario}" stroke-width="3" fill="none"/>`;
  });
  return svg(80 + file * h + (file - 1) * 50, corpo, titolo);
}

export function checklist(s: SpecificaChecklist, titolo: string): string {
  let y = 50;
  let corpo = "";
  for (const v of s.voci) {
    const ls = righe(v, 80, 2);
    corpo += `<rect x="50" y="${y - 24}" width="30" height="30" rx="6" fill="#fff" stroke="${C.primario}" stroke-width="3"/><path d="M57 ${y - 9} l7 8 l14 -16" stroke="${C.ok}" stroke-width="4" fill="none"/>`;
    corpo += testo(100, y, ls, { size: 22 });
    y += 30 * ls.length + 26;
  }
  return svg(y + 10, corpo, titolo);
}

export function tabella(s: SpecificaTabella, titolo: string): string {
  const nc = s.intestazioni.length;
  const l = (LARGHEZZA_SVG - 80) / nc;
  let y = 40;
  let corpo = `<rect x="40" y="${y}" width="${LARGHEZZA_SVG - 80}" height="56" rx="10" fill="${C.primario}"/>`;
  s.intestazioni.forEach((h, i) => (corpo += testo(56 + i * l, y + 36, righe(h, Math.floor(l / 12), 1), { size: 19, peso: 700, colore: "#fff" })));
  y += 56;
  s.righe.forEach((r, ri) => {
    const linee = r.map((c) => righe(c, Math.floor(l / 10), 3));
    const h = 24 + Math.max(...linee.map((x) => x.length)) * 24;
    corpo += `<rect x="40" y="${y}" width="${LARGHEZZA_SVG - 80}" height="${h}" fill="${ri % 2 ? C.chiaro : "#fff"}" stroke="${C.bordo}"/>`;
    linee.forEach((ls, i) => (corpo += testo(56 + i * l, y + 32, ls, { size: 18, interlinea: 24 })));
    y += h;
  });
  return svg(y + 40, corpo, titolo);
}

export function confronto(s: SpecificaConfronto, titolo: string): string {
  const lv = 300;
  const lc = (LARGHEZZA_SVG - 80 - lv) / 2;
  let y = 40;
  let corpo = `<rect x="${40 + lv}" y="${y}" width="${lc * 2}" height="56" rx="10" fill="${C.primario}"/>`;
  s.colonne.forEach((c, i) => (corpo += testo(40 + lv + i * lc + lc / 2, y + 36, [c], { size: 20, peso: 700, colore: "#fff", centro: true })));
  y += 56;
  s.righe.forEach((r, ri) => {
    const a = righe(r.a, Math.floor(lc / 10), 3);
    const b = righe(r.b, Math.floor(lc / 10), 3);
    const v = righe(r.voce, 24, 3);
    const h = 24 + Math.max(a.length, b.length, v.length) * 24;
    corpo += `<rect x="40" y="${y}" width="${LARGHEZZA_SVG - 80}" height="${h}" fill="${ri % 2 ? C.chiaro : "#fff"}" stroke="${C.bordo}"/>`;
    corpo += testo(56, y + 32, v, { size: 18, peso: 700, interlinea: 24 }) + testo(56 + lv, y + 32, a, { size: 18, interlinea: 24 }) + testo(56 + lv + lc, y + 32, b, { size: 18, interlinea: 24 });
    y += h;
  });
  return svg(y + 40, corpo, titolo);
}

export function infografica(s: SpecificaInfografica, titolo: string): string {
  const n = s.cifre.length;
  const l = (LARGHEZZA_SVG - 80 - (n - 1) * 30) / n;
  let corpo = "";
  s.cifre.forEach((c, i) => {
    const x = 40 + i * (l + 30);
    corpo += `<rect x="${x}" y="40" width="${l}" height="260" rx="20" fill="${C.chiaro}" stroke="${C.bordo}"/>`;
    corpo += testo(x + l / 2, 150, [c.valore], { size: 64, peso: 800, colore: C.primario, centro: true });
    corpo += testo(x + l / 2, 210, righe(c.etichetta, Math.floor(l / 11), 3), { size: 20, colore: C.testo, centro: true });
  });
  return svg(340, corpo, titolo);
}

/** SVG del componente per tipo (null per i tipi del generatore di immagini). */
export function svgDi(tipo: TipoVisuale, specifica: unknown, titolo: string): string | null {
  if (tipo === "diagramma" || tipo === "schema") return diagramma(specifica as SpecificaDiagramma, titolo);
  if (tipo === "checklist") return checklist(specifica as SpecificaChecklist, titolo);
  if (tipo === "tabella") return tabella(specifica as SpecificaTabella, titolo);
  if (tipo === "confronto") return confronto(specifica as SpecificaConfronto, titolo);
  if (tipo === "infografica") return infografica(specifica as SpecificaInfografica, titolo);
  return null;
}

/** Controllo di sicurezza dell'SVG prodotto (difesa in profondità: nessuno script, evento, collegamento o risorsa esterna). */
export function svgSicuro(s: string): boolean {
  return s.startsWith("<svg ") && !/<script|<foreignObject|\son[a-z]+\s*=|href\s*=|url\(|<image|<iframe|<!ENTITY|<!DOCTYPE/i.test(s);
}
