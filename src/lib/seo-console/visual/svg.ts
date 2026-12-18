// Componenti visivi DETERMINISTICI (FASE 09 TER, AUT-3): diagrammi di processo, mappe, timeline, alberi decisionali, matrici, checklist,
// tabelle visuali, confronti, infografiche con cifre. Producono SVG statico dal codice: nessuno script, nessun collegamento esterno, testo
// sempre ESCAPATO. I numeri arrivano solo dalla specifica già validata (piano.ts: numeri presenti nella bozza o nei fatti verificati).
//
// AUT-3 (mobile): ogni componente ha DUE disposizioni, non una sola immagine rimpicciolita.
//  - desktop: larghezza 1200, disposizione orizzontale (colonna di lettura ≈ 880 px → corpo minimo ≈ 14 px a schermo);
//  - mobile: larghezza 640, disposizione VERTICALE a schede (colonna ≈ 340 px → corpo minimo ≈ 13,5 px a schermo).
// Il sito sceglie la variante con <picture> (pagina-registro.tsx), quindi niente scorrimento orizzontale e testo leggibile.
// Colori e caratteri: gli stessi di omnia-ai.it (tema chiaro: viola #5b4bd0, testo #1b1930, titoli Montserrat, testo Space Grotesk).
import type { SpecificaChecklist, SpecificaConfronto, SpecificaDecisione, SpecificaDiagramma, SpecificaInfografica, SpecificaMatrice, SpecificaTabella, SpecificaTimeline, TipoVisuale } from "./piano";

export const COLORI_SITO = { fondo: "#ffffff", testo: "#1b1930", tenue: "#5d5b78", primario: "#5b4bd0", scuro: "#4a3bb8", chiaro: "#f1effc", bordo: "#d9d5f2", ok: "#09704e", ambra: "#8f5509" } as const;
const C = COLORI_SITO;
const FONT_TITOLI = "Montserrat, 'Segoe UI', Arial, sans-serif";
const FONT_TESTO = "'Space Grotesk', 'Segoe UI', Arial, sans-serif";
export const LARGHEZZA_SVG = 1200;
export const LARGHEZZA_SVG_MOBILE = 640;
export type FormatoSvg = "desktop" | "mobile";
/** Corpo minimo dei caratteri (unità SVG) per formato: è la garanzia di leggibilità verificata dalla batteria. */
export const CORPO_MINIMO: Record<FormatoSvg, number> = { desktop: 19, mobile: 25 };

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** A capo semplice per larghezza in caratteri (SVG non va a capo da solo). */
export function righe(s: string, max: number, maxRighe = 3): string[] {
  const out: string[] = [];
  let r = "";
  // riferimenti che non si spezzano a fine riga («art. 101», «c. 1», «n. 57/2026», «sent. 99/2026»): spazio non separabile
  const legato = s.replace(/\b(art|artt|c|cc|n|nn|sent|lett|d\.lgs)\.\s+(?=[\dA-Za-z])/gi, (m) => m.replace(/\s+$/, "\u00a0"));
  for (const p of legato.split(/[ \t\n\r]+/)) {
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
/** Caratteri che stanno in una larghezza (stima prudente: carattere medio ≈ 0,52 del corpo; 0,58 per il grassetto dei titoli). */
const caratteri = (larghezza: number, corpo: number, grassetto = false) => Math.max(8, Math.floor(larghezza / (corpo * (grassetto ? 0.58 : 0.52))));
type OpzTesto = { size: number; peso?: number; colore?: string; centro?: boolean; interlinea?: number; titolo?: boolean };
const testo = (x: number, y: number, linee: string[], o: OpzTesto) =>
  linee
    .map((l, i) => `<text x="${x}" y="${y + i * (o.interlinea ?? o.size * 1.3)}" font-family="${o.titolo || (o.peso ?? 400) >= 700 ? FONT_TITOLI : FONT_TESTO}" font-size="${o.size}" font-weight="${o.peso ?? 400}" fill="${o.colore ?? C.testo}"${o.centro ? ' text-anchor="middle"' : ""}>${esc(l)}</text>`)
    .join("");
const altezzaTesto = (n: number, o: OpzTesto) => (n ? (n - 1) * (o.interlinea ?? o.size * 1.3) + o.size : 0);
const svg = (larghezza: number, h: number, corpo: string, titolo: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${larghezza} ${Math.ceil(h)}" width="${larghezza}" height="${Math.ceil(h)}" role="img"><title>${esc(titolo)}</title><rect width="100%" height="100%" fill="${C.fondo}"/>${corpo}</svg>`;
const freccia = (x: number, y: number, verso: "destra" | "giu") =>
  verso === "destra"
    ? `<path d="M${x} ${y} l26 0 m-10 -9 l10 9 l-10 9" stroke="${C.primario}" stroke-width="3" fill="none"/>`
    : `<path d="M${x} ${y} l0 22 m-9 -10 l9 10 l9 -10" stroke="${C.primario}" stroke-width="3" fill="none"/>`;
const pallino = (cx: number, cy: number, n: string, r: number, size: number) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.primario}"/>` + testo(cx, cy + size * 0.36, [n], { size, peso: 700, colore: "#fff", centro: true });

// ───────────────────────── Schede verticali (mobile): un solo schema riusato da quasi tutti i componenti ─────────────────────────
type Scheda = { etichetta?: string; titolo: string; righe?: string[]; campi?: { etichetta: string; testo: string }[]; accento?: string };
const M = { margine: 24, interno: 22, corpoTitolo: 30, corpoTesto: 26 };
function schedeVerticali(schede: Scheda[], titolo: string, o: { frecce?: boolean; numerate?: boolean } = {}): string {
  const W = LARGHEZZA_SVG_MOBILE;
  const lw = W - 2 * M.margine;
  const dentro = lw - 2 * M.interno - (o.numerate ? 54 : 0);
  let y = M.margine;
  let corpo = "";
  schede.forEach((s, i) => {
    const et = s.etichetta ? righe(s.etichetta, caratteri(dentro, M.corpoTesto - 1, true), 3) : [];
    // su mobile il testo NON si tronca mai: le schede crescono in altezza (la specifica ha già lunghezze massime, piano.ts)
    const ti = righe(s.titolo, caratteri(dentro, M.corpoTitolo, true), 8);
    const tx = (s.righe ?? []).flatMap((r) => righe(r, caratteri(dentro, M.corpoTesto), 8));
    const oEt: OpzTesto = { size: M.corpoTesto - 1, peso: 700, colore: s.accento ?? C.primario };
    const oTi: OpzTesto = { size: M.corpoTitolo, peso: 700 };
    const oTx: OpzTesto = { size: M.corpoTesto, colore: C.tenue, interlinea: M.corpoTesto * 1.35 };
    // campi «etichetta: valore» (tabelle e confronti su mobile): etichetta su una riga propria, nel colore del sito
    const oCe: OpzTesto = { size: M.corpoTesto - 1, peso: 700, colore: C.primario };
    const campi = (s.campi ?? []).map((c) => ({ et: righe(c.etichetta, caratteri(dentro, oCe.size, true), 2), tx: righe(c.testo, caratteri(dentro, M.corpoTesto), 8) }));
    const hCampi = campi.reduce((a, c) => a + 16 + altezzaTesto(c.et.length, oCe) + 6 + altezzaTesto(c.tx.length, oTx), 0);
    const h = M.interno * 2 + altezzaTesto(et.length, oEt) + (et.length ? 12 : 0) + altezzaTesto(ti.length, oTi) + (tx.length ? 14 + altezzaTesto(tx.length, oTx) : 0) + hCampi;
    const x0 = M.margine + M.interno + (o.numerate ? 54 : 0);
    corpo += `<rect x="${M.margine}" y="${y}" width="${lw}" height="${h}" rx="16" fill="${C.chiaro}" stroke="${C.bordo}"/>`;
    if (s.accento) corpo += `<rect x="${M.margine}" y="${y}" width="8" height="${h}" rx="4" fill="${s.accento}"/>`;
    if (o.numerate) corpo += pallino(M.margine + M.interno + 22, y + M.interno + 22, String(i + 1), 23, M.corpoTesto);
    let yy = y + M.interno + oEt.size;
    if (et.length) {
      corpo += testo(x0, yy, et, oEt);
      yy += altezzaTesto(et.length, oEt) - oEt.size + 12 + oTi.size;
    } else yy = y + M.interno + oTi.size;
    corpo += testo(x0, yy, ti, oTi);
    yy += altezzaTesto(ti.length, oTi) - oTi.size;
    if (tx.length) {
      corpo += testo(x0, yy + 14 + oTx.size, tx, oTx);
      yy += 14 + altezzaTesto(tx.length, oTx);
    }
    for (const c of campi) {
      yy += 16 + oCe.size;
      corpo += testo(x0, yy, c.et, oCe);
      yy += altezzaTesto(c.et.length, oCe) - oCe.size + 6 + oTx.size;
      corpo += testo(x0, yy, c.tx, oTx);
      yy += altezzaTesto(c.tx.length, oTx) - oTx.size;
    }
    y += h;
    if (i < schede.length - 1) {
      if (o.frecce) {
        corpo += freccia(W / 2, y + 6, "giu");
        y += 34;
      } else y += 16;
    }
  });
  return svg(W, y + M.margine, corpo, titolo);
}

// ───────────────────────── Processo (diagramma e mappa) ─────────────────────────
export function diagramma(s: SpecificaDiagramma, titolo: string, formato: FormatoSvg = "desktop"): string {
  if (formato === "mobile") return schedeVerticali(s.passi.map((p) => ({ titolo: p.titolo, righe: p.testo ? [p.testo] : [] })), titolo, { frecce: true, numerate: true });
  const n = s.passi.length;
  const perRiga = n <= 4 ? n : Math.ceil(n / 2);
  const l = (LARGHEZZA_SVG - 80 - (perRiga - 1) * 40) / perRiga;
  const conTesto = s.passi.some((p) => p.testo);
  // altezza delle schede adattiva: titolo (60 caratteri, fino a 5 righe) e testo (140, fino a 8) interi anche con 4 schede per riga
  const oT: OpzTesto = { size: 24, peso: 700 };
  const oX: OpzTesto = { size: 20, colore: C.tenue, interlinea: 26 };
  const titoli = s.passi.map((p) => righe(p.titolo, caratteri(l - 44, 24, true), 5));
  const testi = s.passi.map((p) => (p.testo ? righe(p.testo, caratteri(l - 44, 20), 8) : []));
  const altT = Math.max(...titoli.map((t) => altezzaTesto(t.length, oT)));
  const yTesto = 98 + altT - oT.size + 46;
  const h = Math.max(conTesto ? 270 : 170, conTesto ? yTesto + Math.max(...testi.map((t) => altezzaTesto(t.length, oX))) - oX.size + 34 : 98 + altT - oT.size + 40);
  const file = Math.ceil(n / perRiga);
  let corpo = "";
  s.passi.forEach((p, i) => {
    const r = Math.floor(i / perRiga);
    const c = i % perRiga;
    const x = 40 + c * (l + 40);
    const y = 40 + r * (h + 50);
    corpo += `<rect x="${x}" y="${y}" width="${l}" height="${h}" rx="18" fill="${C.chiaro}" stroke="${C.bordo}"/>`;
    corpo += pallino(x + 38, y + 40, String(i + 1), 21, 21);
    corpo += testo(x + 22, y + 98, titoli[i], oT);
    if (testi[i].length) corpo += testo(x + 22, y + yTesto, testi[i], oX);
    if (c < perRiga - 1 && i < n - 1) corpo += freccia(x + l + 7, y + h / 2, "destra");
  });
  return svg(LARGHEZZA_SVG, 80 + file * h + (file - 1) * 50, corpo, titolo);
}

// ───────────────────────── Timeline ─────────────────────────
export function timeline(s: SpecificaTimeline, titolo: string, formato: FormatoSvg = "desktop"): string {
  if (formato === "mobile") {
    const W = LARGHEZZA_SVG_MOBILE;
    const xLinea = 52;
    const lw = W - xLinea - 40 - M.margine;
    let y = M.margine + 8;
    let corpo = "";
    const inizio = y;
    const pezzi: string[] = [];
    for (const t of s.tappe) {
      const q = righe(t.quando, caratteri(lw, M.corpoTesto - 1, true), 3);
      const ti = righe(t.titolo, caratteri(lw, M.corpoTitolo, true), 8);
      const tx = t.testo ? righe(t.testo, caratteri(lw, M.corpoTesto), 8) : [];
      const oQ: OpzTesto = { size: M.corpoTesto - 1, peso: 700, colore: C.primario };
      const oTi: OpzTesto = { size: M.corpoTitolo, peso: 700 };
      const oTx: OpzTesto = { size: M.corpoTesto, colore: C.tenue, interlinea: M.corpoTesto * 1.35 };
      pezzi.push(`<circle cx="${xLinea}" cy="${y + 12}" r="13" fill="#fff" stroke="${C.primario}" stroke-width="5"/>`);
      let yy = y + oQ.size;
      pezzi.push(testo(xLinea + 40, yy, q, oQ));
      yy += altezzaTesto(q.length, oQ) - oQ.size + 10 + oTi.size;
      pezzi.push(testo(xLinea + 40, yy, ti, oTi));
      yy += altezzaTesto(ti.length, oTi) - oTi.size;
      if (tx.length) {
        pezzi.push(testo(xLinea + 40, yy + 12 + oTx.size, tx, oTx));
        yy += 12 + altezzaTesto(tx.length, oTx);
      }
      y = yy + 36;
    }
    corpo += `<line x1="${xLinea}" y1="${inizio + 12}" x2="${xLinea}" y2="${y - 48}" stroke="${C.bordo}" stroke-width="5"/>` + pezzi.join("");
    return svg(W, y - 36 + M.margine, corpo, titolo);
  }
  const n = s.tappe.length;
  const l = (LARGHEZZA_SVG - 80) / n;
  const yLinea = 70;
  let corpo = `<line x1="${40 + l / 2}" y1="${yLinea}" x2="${40 + l * (n - 0.5)}" y2="${yLinea}" stroke="${C.bordo}" stroke-width="5"/>`;
  let hMax = 0;
  s.tappe.forEach((t, i) => {
    const cx = 40 + l * (i + 0.5);
    corpo += `<circle cx="${cx}" cy="${yLinea}" r="14" fill="#fff" stroke="${C.primario}" stroke-width="5"/>`;
    const q = righe(t.quando, caratteri(l - 24, 19, true), 2);
    const ti = righe(t.titolo, caratteri(l - 24, 22, true), 3);
    const tx = t.testo ? righe(t.testo, caratteri(l - 24, 19), 4) : [];
    let y = yLinea + 54;
    corpo += testo(cx, y, q, { size: 19, peso: 700, colore: C.primario, centro: true });
    y += altezzaTesto(q.length, { size: 19 }) + 12 + 22 - 19;
    corpo += testo(cx, y, ti, { size: 22, peso: 700, centro: true });
    y += altezzaTesto(ti.length, { size: 22 }) - 22;
    if (tx.length) {
      corpo += testo(cx, y + 34, tx, { size: 19, colore: C.tenue, centro: true, interlinea: 25 });
      y += 34 + altezzaTesto(tx.length, { size: 19, interlinea: 25 }) - 19;
    }
    hMax = Math.max(hMax, y);
  });
  return svg(LARGHEZZA_SVG, hMax + 40, corpo, titolo);
}

// ───────────────────────── Albero decisionale ─────────────────────────
export function decisione(s: SpecificaDecisione, titolo: string, formato: FormatoSvg = "desktop"): string {
  if (formato === "mobile") {
    const domanda: Scheda = { titolo: s.domanda, accento: C.primario };
    return schedeVerticali([domanda, ...s.rami.map((r) => ({ etichetta: r.condizione, titolo: r.esito, accento: C.ok }))], titolo, { frecce: false });
  }
  const n = s.rami.length;
  const dq = righe(s.domanda, caratteri(860, 26, true), 2);
  const hq = 44 + altezzaTesto(dq.length, { size: 26 });
  let corpo = `<rect x="150" y="40" width="900" height="${hq}" rx="18" fill="${C.primario}"/>` + testo(600, 40 + 22 + 26, dq, { size: 26, peso: 700, colore: "#fff", centro: true });
  const l = (LARGHEZZA_SVG - 80 - (n - 1) * 30) / n;
  const yR = 40 + hq + 80;
  let hMax = 0;
  s.rami.forEach((r, i) => {
    const x = 40 + i * (l + 30);
    const cx = x + l / 2;
    corpo += `<path d="M600 ${40 + hq} C600 ${yR - 40} ${cx} ${40 + hq + 30} ${cx} ${yR - 6}" stroke="${C.primario}" stroke-width="3" fill="none"/>`;
    const c = righe(r.condizione, caratteri(l - 40, 20, true), 2);
    const e = righe(r.esito, caratteri(l - 40, 22), 8);
    const h = 40 + altezzaTesto(c.length, { size: 20 }) + 16 + altezzaTesto(e.length, { size: 22 });
    corpo += `<rect x="${x}" y="${yR}" width="${l}" height="${h}" rx="16" fill="${C.chiaro}" stroke="${C.bordo}"/><rect x="${x}" y="${yR}" width="${l}" height="8" rx="4" fill="${C.ok}"/>`;
    corpo += testo(x + 20, yR + 20 + 20, c, { size: 20, peso: 700, colore: C.ok });
    corpo += testo(x + 20, yR + 20 + altezzaTesto(c.length, { size: 20 }) + 16 + 22, e, { size: 22 });
    hMax = Math.max(hMax, yR + h);
  });
  return svg(LARGHEZZA_SVG, hMax + 40, corpo, titolo);
}

// ───────────────────────── Matrice 2×2 ─────────────────────────
export function matrice(s: SpecificaMatrice, titolo: string, formato: FormatoSvg = "desktop"): string {
  if (formato === "mobile") {
    const schede: Scheda[] = [];
    s.righe.forEach((r, i) => s.colonne.forEach((c, j) => schede.push({ etichetta: `${r} · ${c}`, titolo: s.celle[i][j] })));
    return schedeVerticali(schede.map((x) => ({ ...x, accento: C.primario })), titolo);
  }
  const xL = 240;
  const lc = (LARGHEZZA_SVG - 40 - xL) / 2;
  let corpo = "";
  s.colonne.forEach((c, j) => (corpo += testo(xL + j * lc + lc / 2, 70, righe(c, caratteri(lc - 30, 21, true), 2), { size: 21, peso: 700, colore: C.primario, centro: true })));
  let y = 110;
  s.righe.forEach((r, i) => {
    const celle = s.colonne.map((_, j) => righe(s.celle[i][j], caratteri(lc - 60, 21), 8));
    const et = righe(r, caratteri(xL - 60, 21, true), 3);
    const hc = Math.max(110, 56 + Math.max(...celle.map((x) => x.length)) * 28, 40 + et.length * 28);
    corpo += testo(40, y + hc / 2 - ((et.length - 1) * 28) / 2 + 7, et, { size: 21, peso: 700, colore: C.primario, interlinea: 28 });
    celle.forEach((ls, j) => {
      const x = xL + j * lc;
      corpo += `<rect x="${x + 8}" y="${y}" width="${lc - 16}" height="${hc}" rx="16" fill="${(i + j) % 2 ? C.chiaro : "#fff"}" stroke="${C.bordo}"/>`;
      corpo += testo(x + 30, y + 44, ls, { size: 21, interlinea: 28 });
    });
    y += hc + 16;
  });
  return svg(LARGHEZZA_SVG, y + 24, corpo, titolo);
}

// ───────────────────────── Checklist ─────────────────────────
export function checklist(s: SpecificaChecklist, titolo: string, formato: FormatoSvg = "desktop"): string {
  const W = formato === "mobile" ? LARGHEZZA_SVG_MOBILE : LARGHEZZA_SVG;
  const size = formato === "mobile" ? M.corpoTesto : 22;
  const x0 = formato === "mobile" ? 74 : 100;
  let y = 50;
  let corpo = "";
  for (const v of s.voci) {
    const ls = righe(v, caratteri(W - x0 - 30, size), formato === "mobile" ? 8 : 3);
    corpo += `<rect x="${x0 - 50}" y="${y - 24}" width="30" height="30" rx="6" fill="#fff" stroke="${C.primario}" stroke-width="3"/><path d="M${x0 - 43} ${y - 9} l7 8 l14 -16" stroke="${C.ok}" stroke-width="4" fill="none"/>`;
    corpo += testo(x0, y, ls, { size, interlinea: size * 1.35 });
    y += size * 1.35 * ls.length + 24;
  }
  return svg(W, y + 10, corpo, titolo);
}

// ───────────────────────── Tabella ─────────────────────────
export function tabella(s: SpecificaTabella, titolo: string, formato: FormatoSvg = "desktop"): string {
  if (formato === "mobile")
    return schedeVerticali(
      s.righe.map((r) => ({ titolo: r[0], campi: r.slice(1).map((c, i) => ({ etichetta: s.intestazioni[i + 1], testo: c })), accento: C.primario })),
      titolo,
    );
  // larghezze delle colonne proporzionate al testo più lungo di ciascuna (tra 14 e 60 caratteri), così non restano colonne vuote
  const pesi = s.intestazioni.map((h, i) => Math.min(60, Math.max(14, h.length, ...s.righe.map((r) => r[i].length))));
  const tot = pesi.reduce((a, b) => a + b, 0);
  const ls = pesi.map((p) => ((LARGHEZZA_SVG - 80) * p) / tot);
  const xs = ls.map((_, i) => 40 + ls.slice(0, i).reduce((a, b) => a + b, 0));
  let y = 40;
  let corpo = `<rect x="40" y="${y}" width="${LARGHEZZA_SVG - 80}" height="58" rx="10" fill="${C.primario}"/>`;
  s.intestazioni.forEach((h, i) => (corpo += testo(xs[i] + 16, y + 37, righe(h, caratteri(ls[i] - 24, 20, true), 1), { size: 20, peso: 700, colore: "#fff" })));
  y += 58;
  s.righe.forEach((r, ri) => {
    const linee = r.map((c, i) => righe(c, caratteri(ls[i] - 28, 19, i === 0), 4));
    const h = 26 + Math.max(...linee.map((x) => x.length)) * 26;
    corpo += `<rect x="40" y="${y}" width="${LARGHEZZA_SVG - 80}" height="${h}" fill="${ri % 2 ? C.chiaro : "#fff"}" stroke="${C.bordo}"/>`;
    linee.forEach((lin, i) => (corpo += testo(xs[i] + 16, y + 34, lin, { size: 19, interlinea: 26, peso: i === 0 ? 700 : 400 })));
    y += h;
  });
  return svg(LARGHEZZA_SVG, y + 40, corpo, titolo);
}

// ───────────────────────── Confronto ─────────────────────────
export function confronto(s: SpecificaConfronto, titolo: string, formato: FormatoSvg = "desktop"): string {
  if (formato === "mobile") return schedeVerticali(s.righe.map((r) => ({ titolo: r.voce, campi: [{ etichetta: s.colonne[0], testo: r.a }, { etichetta: s.colonne[1], testo: r.b }], accento: C.primario })), titolo);
  const lv = 300;
  const lc = (LARGHEZZA_SVG - 80 - lv) / 2;
  let y = 40;
  let corpo = `<rect x="${40 + lv}" y="${y}" width="${lc * 2}" height="58" rx="10" fill="${C.primario}"/>`;
  s.colonne.forEach((c, i) => (corpo += testo(40 + lv + i * lc + lc / 2, y + 37, [c], { size: 21, peso: 700, colore: "#fff", centro: true })));
  y += 58;
  s.righe.forEach((r, ri) => {
    const a = righe(r.a, caratteri(lc - 32, 19), 4);
    const b = righe(r.b, caratteri(lc - 32, 19), 4);
    const v = righe(r.voce, caratteri(lv - 32, 19, true), 3);
    const h = 26 + Math.max(a.length, b.length, v.length) * 26;
    corpo += `<rect x="40" y="${y}" width="${LARGHEZZA_SVG - 80}" height="${h}" fill="${ri % 2 ? C.chiaro : "#fff"}" stroke="${C.bordo}"/>`;
    corpo += testo(56, y + 34, v, { size: 19, peso: 700, interlinea: 26 }) + testo(56 + lv, y + 34, a, { size: 19, interlinea: 26 }) + testo(56 + lv + lc, y + 34, b, { size: 19, interlinea: 26 });
    y += h;
  });
  return svg(LARGHEZZA_SVG, y + 40, corpo, titolo);
}

// ───────────────────────── Infografica con cifre verificate ─────────────────────────
export function infografica(s: SpecificaInfografica, titolo: string, formato: FormatoSvg = "desktop"): string {
  if (formato === "mobile") {
    let y = M.margine;
    let corpo = "";
    for (const c of s.cifre) {
      const et = righe(c.etichetta, caratteri(LARGHEZZA_SVG_MOBILE - 2 * M.margine - 2 * M.interno, M.corpoTesto), 8);
      const h = M.interno * 2 + 56 + 14 + altezzaTesto(et.length, { size: M.corpoTesto });
      corpo += `<rect x="${M.margine}" y="${y}" width="${LARGHEZZA_SVG_MOBILE - 2 * M.margine}" height="${h}" rx="18" fill="${C.chiaro}" stroke="${C.bordo}"/>`;
      corpo += testo(M.margine + M.interno, y + M.interno + 52, [c.valore], { size: 56, peso: 800, colore: C.primario });
      corpo += testo(M.margine + M.interno, y + M.interno + 56 + 14 + M.corpoTesto, et, { size: M.corpoTesto });
      y += h + 16;
    }
    return svg(LARGHEZZA_SVG_MOBILE, y - 16 + M.margine, corpo, titolo);
  }
  const n = s.cifre.length;
  const l = (LARGHEZZA_SVG - 80 - (n - 1) * 30) / n;
  let corpo = "";
  s.cifre.forEach((c, i) => {
    const x = 40 + i * (l + 30);
    corpo += `<rect x="${x}" y="40" width="${l}" height="270" rx="20" fill="${C.chiaro}" stroke="${C.bordo}"/>`;
    corpo += testo(x + l / 2, 150, [c.valore], { size: 64, peso: 800, colore: C.primario, centro: true });
    corpo += testo(x + l / 2, 212, righe(c.etichetta, caratteri(l - 40, 21), 3), { size: 21, colore: C.testo, centro: true });
  });
  return svg(LARGHEZZA_SVG, 350, corpo, titolo);
}

/** SVG del componente per tipo e formato (null per i tipi del generatore di immagini). «schema» ha più forme (piano.ts). */
export function svgDi(tipo: TipoVisuale, specifica: unknown, titolo: string, formato: FormatoSvg = "desktop"): string | null {
  if (tipo === "schema") {
    const forma = (specifica as { forma?: string } | null)?.forma;
    if (forma === "timeline") return timeline(specifica as SpecificaTimeline, titolo, formato);
    if (forma === "decisione") return decisione(specifica as SpecificaDecisione, titolo, formato);
    if (forma === "matrice") return matrice(specifica as SpecificaMatrice, titolo, formato);
    return diagramma(specifica as SpecificaDiagramma, titolo, formato);
  }
  if (tipo === "diagramma") return diagramma(specifica as SpecificaDiagramma, titolo, formato);
  if (tipo === "checklist") return checklist(specifica as SpecificaChecklist, titolo, formato);
  if (tipo === "tabella") return tabella(specifica as SpecificaTabella, titolo, formato);
  if (tipo === "confronto") return confronto(specifica as SpecificaConfronto, titolo, formato);
  if (tipo === "infografica") return infografica(specifica as SpecificaInfografica, titolo, formato);
  return null;
}

/** Le due varianti di un componente: desktop (1200) e mobile verticale (640). */
export function svgDueFormati(tipo: TipoVisuale, specifica: unknown, titolo: string): { desktop: string; mobile: string } | null {
  const desktop = svgDi(tipo, specifica, titolo, "desktop");
  const mobile = svgDi(tipo, specifica, titolo, "mobile");
  return desktop && mobile ? { desktop, mobile } : null;
}

/** Dimensioni dichiarate da un SVG prodotto qui (width/height dell'elemento radice). */
export function dimensioniSvg(s: string): { larghezza: number; altezza: number } | null {
  const m = /^<svg [^>]*\bwidth="(\d+)" height="(\d+)"/.exec(s);
  return m ? { larghezza: Number(m[1]), altezza: Number(m[2]) } : null;
}

/** Controllo di sicurezza dell'SVG prodotto (difesa in profondità: nessuno script, evento, collegamento o risorsa esterna). */
export function svgSicuro(s: string): boolean {
  return s.startsWith("<svg ") && !/<script|<foreignObject|\son[a-z]+\s*=|href\s*=|url\(|<image|<iframe|<!ENTITY|<!DOCTYPE/i.test(s);
}
