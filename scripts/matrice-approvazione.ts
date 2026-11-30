// FASE 06 — Matrice di approvazione e dossier per il titolare, generati dal Master Registry (fonte unica: nessun testo copiato a mano).
//   npx tsx scripts/matrice-approvazione.ts <cartella di uscita>
// Scrive 24-matrice-approvazione.md e dossier-approvazione.html. Solo lettura del codice: nessuna rete, nessun database.
import fs from "node:fs";
import path from "node:path";
import { REGISTRO } from "../src/lib/seo/registro";
import { CONTENUTI } from "../src/lib/seo/contenuti";
import type { Blocco, SchedaPagina } from "../src/lib/seo/registro-tipi";

const OUT = process.argv[2];
if (!OUT) throw new Error("cartella di uscita obbligatoria");

const LOTTO: Record<string, string> = {
  settori: "B1",
  "settore-pulizie-sanificazione": "B1",
  "settore-facility-management": "B1",
  "settore-facchinaggio": "B1",
  "settore-ausiliariato": "B1",
  "settore-portierato-vigilanza": "B2",
  guide: "C1",
  "guida-offerta-tecnica": "C1",
  "guida-esempio-offerta-tecnica": "C1",
  "guida-ufficio-gare": "C1",
  "guida-disciplinare": "C1",
  "guida-capitolato": "C1",
  "guida-oepv": "C2",
  "guida-criteri-valutazione": "C2",
  "guida-riparametrazione": "C2",
  "guida-cam-pulizie": "C2",
  "guida-clausola-sociale": "C2",
  glossario: "D",
  strumenti: "E",
  "strumento-codici-cpv": "E",
  "revisione-offerta-tecnica": "A2",
  "piano-di-lavoro-pulizie": "A2",
  "chi-siamo": "A2",
  "politica-editoriale": "A2",
};
const lotto = (s: SchedaPagina) => LOTTO[s.id] ?? (s.genitore === "glossario" ? "D" : "—");

function testi(b: Blocco): string[] {
  const t: string[] = [];
  const raccogli = (v: unknown) => {
    if (typeof v === "string") t.push(v);
    else if (Array.isArray(v)) v.forEach(raccogli);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!["tipo", "natura", "ancora", "variante", "azioni", "schermata", "dettagli", "rif", "tappe", "strumento", "azione"].includes(k)) raccogli(x);
  };
  raccogli(b);
  return t;
}
const RIF = /\bart(?:icolo|\.)\s?\d|\bD\.Lgs\.|\bD\.M\.|\bDM \d|\bTULPS\b|\bBando tipo\b|\ballegato I\.\d|\bUNI EN\b|Regolamento \(CE\)|legge|Consiglio di Stato|Accordo Stato/i;
const frasi = (b: Blocco) =>
  testi(b)
    .flatMap((x) => x.split(/(?<=[.!?»])\s+(?=[A-ZÀ-Ü«(])/))
    .map((x) => x.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"))
    .filter((x) => RIF.test(x));

const AMBITI_DI = (bl: Blocco[]) => {
  const a = new Set<string>();
  for (const b of bl) {
    if (b.natura === "commerciale" || b.natura === "funzionalita") a.add("commerciale");
    if (b.natura === "professionale") a.add("tecnica");
    if (b.natura === "normativa") a.add("normativa");
    if (b.interpretazione) a.add("legale");
  }
  return [...a];
};

const CONDIZIONI: Record<string, string> = {
  "piano-di-lavoro-pulizie": "vendita del piano di lavoro confermata; schermata del file vero",
  "revisione-offerta-tecnica": "prezzo, tempi, consegne e revisori del servizio",
  "chi-siamo": "dati societari e persone reali",
  "politica-editoriale": "profilo del responsabile editoriale; indirizzo per le segnalazioni",
  settori: "almeno un settore pubblicato insieme",
  guide: "almeno tre guide pubblicate insieme",
  glossario: "almeno dieci voci pubblicate insieme",
  strumenti: "pubblicazione dello strumento CPV",
  "strumento-codici-cpv": "dataset ufficiale (fatto), condizioni di riutilizzo (documentate), collaudo (fatto)",
};

const pagine = REGISTRO.filter((s) => s.stato !== "pubblicata").sort((a, b) => lotto(a).localeCompare(lotto(b)) || a.url.localeCompare(b.url));
const righeMd: string[] = [];
let html = "";
for (const s of pagine) {
  const c = CONTENUTI[s.id];
  const bl = c?.blocchi ?? [];
  const conta = (n: string) => bl.filter((b) => b.natura === n).length;
  const norm = bl.filter((b) => b.natura === "normativa");
  const affermazioni = norm.flatMap(frasi);
  const interpretative = bl.filter((b) => b.interpretazione).flatMap((b) => testi(b).slice(0, 1));
  const ambiti = AMBITI_DI(bl);
  const rischio = bl.some((b) => b.interpretazione) ? "alto (interpretazione giuridica)" : affermazioni.length > 0 ? "medio (affermazioni normative descrittive)" : "basso";
  const revisore = ambiti
    .map((a) => (a === "legale" ? "legale abilitato" : a === "normativa" ? "responsabile (fedeltà alle fonti)" : a === "tecnica" ? "responsabile tecnico" : "titolare"))
    .filter((x, i, arr) => arr.indexOf(x) === i)
    .join(" + ");
  const condizioni = [s.responsabilita !== "aziendale" ? "autore reale con consenso" : "", ...ambiti.map((a) => `revisione ${a}`), CONDIZIONI[s.id] ?? ""].filter(Boolean).join("; ");
  righeMd.push(
    `| ${lotto(s)} | \`${s.url}\` | ${s.tipo} | ${s.responsabilita} | ${conta("commerciale") + conta("funzionalita")} | ${conta("professionale")} | ${conta("normativa")} | ${affermazioni.length}${interpretative.length ? ` (di cui ${bl.filter((b) => b.interpretazione).length} blocchi interpretativi)` : ""} | ${s.fonti.length} | ${rischio} | ${revisore} | ${condizioni} |`,
  );
  const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  html += `<section id="${s.id}"><h2><span class="lotto">${lotto(s)}</span> ${esc(s.h1)} <small>${s.url}</small></h2>
<p class="meta">Tipo: ${s.tipo} · Responsabilità: ${s.responsabilita} · Revisioni richieste: <b>${ambiti.join(", ") || "nessuna"}</b> · Rischio: ${rischio}</p>
<table><thead><tr><th>✓</th><th>Natura</th><th>Blocco</th><th>Testo da approvare</th></tr></thead><tbody>
${bl
  .filter((b) => b.natura)
  .map(
    (b) =>
      `<tr class="${b.interpretazione ? "legale" : b.natura}"><td><input type="checkbox" aria-label="Approvato"></td><td>${b.natura}${b.interpretazione ? "<br><b>legale</b>" : ""}</td><td>${esc(("titolo" in b && b.titolo) || b.tipo)}</td><td>${testi(b)
        .slice("titolo" in b && b.titolo ? 1 : 0)
        .map((x) => `<p>${esc(x)}</p>`)
        .join("")}</td></tr>`,
  )
  .join("\n")}
</tbody></table>
<p class="fonti">Fonti in pagina: ${s.fonti.map((f) => `<a href="${f.url}">${esc(f.titolo)}</a>`).join(" · ") || "nessuna"}</p></section>\n`;
}

const md = `# 24 – Matrice di approvazione delle pagine in revisione (FASE 06)

Generata da \`scripts/matrice-approvazione.ts\` sul Master Registry: si rigenera dopo ogni modifica, nessun dato scritto a mano. ${pagine.length} pagine in revisione.

Legenda:

- **Commerciali**: blocchi commerciali e di descrizione del prodotto, coperti dall'approvazione aziendale o da una revisione commerciale.
- **Professionali**: blocchi che richiedono la revisione tecnica.
- **Normativi**: blocchi che richiedono la revisione normativa, cioè il controllo di fedeltà alla fonte (vedi il registro delle verifiche in 17).
- **Affermazioni**: frasi con riferimenti normativi da spuntare nel dossier.
- **Blocchi interpretativi**: richiedono il parere legale (vedi 25).

| Lotto | URL | Tipo | Responsabilità | Commerciali | Professionali | Normativi | Affermazioni normative | Fonti | Rischio residuo | Revisore necessario | Condizioni per pubblicare |
|---|---|---|---|---|---|---|---|---|---|---|---|
${righeMd.join("\n")}

Il dossier da spuntare, pagina per pagina e blocco per blocco, è \`dossier-approvazione.html\`.
`;
fs.writeFileSync(path.join(OUT, "24-matrice-approvazione.md"), md);
fs.writeFileSync(
  path.join(OUT, "dossier-approvazione.html"),
  `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dossier di approvazione</title>
<style>body{font:15px/1.5 system-ui;max-width:1200px;margin:0 auto;padding:16px;color:#111;background:#fff}h1{font-size:24px}h2{font-size:18px;margin-top:40px;border-top:2px solid #ddd;padding-top:16px}h2 small{color:#666;font-weight:400}.lotto{background:#5b4bd5;color:#fff;border-radius:6px;padding:2px 8px;margin-right:6px}.meta{color:#444}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ddd;padding:6px 8px;vertical-align:top;text-align:left}td p{margin:0 0 6px}tr.normativa td:nth-child(2){color:#8a5300}tr.professionale td:nth-child(2){color:#1a5d1a}tr.legale{background:#fff3f3}tr.commerciale td:nth-child(2),tr.funzionalita td:nth-child(2){color:#555}.fonti{font-size:13px;color:#444}nav a{margin-right:8px;font-size:13px}@media print{nav{display:none}}</style>
<h1>Dossier di approvazione dei contenuti – FASE 06</h1>
<p>Per ogni pagina: i blocchi con la loro natura e il testo esatto. Spunta ciò che approvi; i blocchi in rosso richiedono il parere legale (documento 25). Le affermazioni normative sono già state confrontate con le fonti ufficiali (registro delle verifiche, documento 17): la revisione normativa conferma la corrispondenza, non è un parere giuridico.</p>
<nav>${pagine.map((s) => `<a href="#${s.id}">${lotto(s)} ${s.url}</a>`).join(" ")}</nav>
${html}</html>`,
);
console.log(`${pagine.length} pagine nella matrice`);
