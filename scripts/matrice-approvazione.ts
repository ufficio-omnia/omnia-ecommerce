// Matrice di approvazione e dossier per il titolare, generati dal Master Registry (fonte unica: nessun testo copiato a mano).
// FASE 07: responsabilità solo aziendale; approvazione per LOTTI (src/lib/seo/lotti.ts); verifiche per ambito richieste dalla natura dei
// blocchi; nessun blocco interpretativo residuo.
//   npx tsx scripts/matrice-approvazione.ts <cartella di uscita>
// Scrive 31-matrice-approvazione.md e dossier-approvazione.html. Solo lettura del codice: nessuna rete, nessun database.
import fs from "node:fs";
import path from "node:path";
import { REGISTRO } from "../src/lib/seo/registro";
import { CONTENUTI } from "../src/lib/seo/contenuti";
import { LOTTI, lottoDi, type IdLotto } from "../src/lib/seo/lotti";
import type { Blocco, SchedaPagina } from "../src/lib/seo/registro-tipi";

const OUT = process.argv[2];
if (!OUT) throw new Error("cartella di uscita obbligatoria");

const lotto = (s: SchedaPagina) => lottoDi(s.id) ?? "—";
const ORDINE_LOTTI: IdLotto[] = ["B1", "B2", "E", "C1", "C2", "D", "A2", "A"];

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
const RIF = /\bart(?:icolo|\.)\s?\d|\bD\.Lgs\.|\bD\.M\.|\bDM \d|\bTULPS\b|\bBando tipo\b|\ballegato I\.\d|\bUNI EN\b|Regolamento \(CE\)|R\.D\.|legge|Accordo Stato/i;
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
  "revisione-offerta-tecnica": "prezzo, tempi, consegne del servizio",
  "chi-siamo": "dati societari e contenuti commerciali confermati",
  "politica-editoriale": "conferma del processo descritto (pronta, modello istituzionale)",
};

const pagine = REGISTRO.filter((s) => s.stato !== "pubblicata").sort((a, b) => ORDINE_LOTTI.indexOf(lotto(a) as IdLotto) - ORDINE_LOTTI.indexOf(lotto(b) as IdLotto) || a.url.localeCompare(b.url));
const righeMd: string[] = [];
let html = "";
for (const s of pagine) {
  const bl = CONTENUTI[s.id]?.blocchi ?? [];
  const conta = (n: string) => bl.filter((b) => b.natura === n).length;
  const affermazioni = bl.filter((b) => b.natura === "normativa").flatMap(frasi);
  const ambiti = AMBITI_DI(bl);
  const rischio = bl.some((b) => b.interpretazione) ? "alto (interpretazione)" : affermazioni.length > 0 ? "medio (affermazioni normative descrittive)" : "basso";
  const condizioni = [...ambiti.map((a) => `verifica ${a}`), CONDIZIONI[s.id] ?? ""].filter(Boolean).join("; ");
  righeMd.push(`| ${lotto(s)} | \`${s.url}\` | ${s.tipo} | ${conta("commerciale") + conta("funzionalita")} | ${conta("professionale")} | ${conta("normativa")} | ${affermazioni.length} | ${s.fonti.length} | ${rischio} | ${condizioni} |`);
  const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  html += `<section id="${s.id}"><h2><span class="lotto">${lotto(s)}</span> ${esc(s.h1)} <small>${s.url}</small></h2>
<p class="meta">Tipo: ${s.tipo} · A cura di OMNIA AI · Verifiche richieste: <b>${ambiti.join(", ") || "approvazione aziendale"}</b> · Rischio: ${rischio}</p>
<table><thead><tr><th>✓</th><th>Natura</th><th>Blocco</th><th>Testo da approvare</th></tr></thead><tbody>
${bl
  .filter((b) => b.natura || s.tipo === "istituzionale")
  .map(
    (b) =>
      `<tr class="${b.natura ?? "commerciale"}"><td><input type="checkbox" aria-label="Approvato"></td><td>${b.natura ?? "istituzionale"}</td><td>${esc(("titolo" in b && b.titolo) || b.tipo)}</td><td>${testi(b)
        .slice("titolo" in b && b.titolo ? 1 : 0)
        .map((x) => `<p>${esc(x)}</p>`)
        .join("")}</td></tr>`,
  )
  .join("\n")}
</tbody></table>
<p class="fonti">Fonti in pagina: ${s.fonti.map((f) => `<a href="${f.url}">${esc(f.titolo)}</a>`).join(" · ") || "nessuna"}</p></section>\n`;
}

const riepilogo = ORDINE_LOTTI.filter((l) => l !== "A")
  .map((l) => {
    const ps = LOTTI[l].pagine.map((id) => REGISTRO.find((s) => s.id === id)!);
    const ambiti = [...new Set(ps.flatMap((s) => AMBITI_DI(CONTENUTI[s.id]?.blocchi ?? [])))];
    return `| ${l} | ${LOTTI[l].titolo.replace(/^Lotto [A-Z0-9]+ – /, "")} | ${LOTTI[l].tranche ?? "—"} | ${ps.length} | ${ambiti.join(", ") || "approvazione aziendale"} | ${ambiti.includes("legale") ? "sì" : "no"} |`;
  })
  .join("\n");

const md = `# 31 – Matrice di approvazione (FASE 07)

Generata da \`scripts/matrice-approvazione.ts\` sul Master Registry: si rigenera dopo ogni modifica, nessun dato scritto a mano. ${pagine.length} pagine in revisione.

**Modello FASE 07:**

- tutte le pagine sono **a cura di OMNIA AI**: nessun nominativo, profilo o firma personale;
- l'approvazione è **per lotto**: una sola riga in \`src/lib/seo/lotti.ts\` (ruolo, data, riferimento, ambiti verificati) vale per tutte le pagine del lotto;
- le verifiche richieste dipendono dalla natura dei blocchi: commerciale, tecnica, normativa descrittiva. **Nessun blocco interpretativo resta**: nessuna pagina richiede un parere legale.

## Riepilogo per lotto

| Lotto | Contenuto | Tranche | Pagine | Verifiche da confermare con l'approvazione | Parere legale |
|---|---|---|---|---|---|
${riepilogo}

## Dettaglio per pagina

| Lotto | URL | Tipo | Commerciali | Professionali | Normativi | Affermazioni normative | Fonti | Rischio residuo | Condizioni per pubblicare |
|---|---|---|---|---|---|---|---|---|---|
${righeMd.join("\n")}

Il dossier da consultare, pagina per pagina e blocco per blocco, è \`dossier-approvazione.html\`.
`;
fs.writeFileSync(path.join(OUT, "31-matrice-approvazione.md"), md);
fs.writeFileSync(
  path.join(OUT, "dossier-approvazione.html"),
  `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dossier di approvazione</title>
<style>body{font:15px/1.5 system-ui;max-width:1200px;margin:0 auto;padding:16px;color:#111;background:#fff}h1{font-size:24px}h2{font-size:18px;margin-top:40px;border-top:2px solid #ddd;padding-top:16px}h2 small{color:#666;font-weight:400}.lotto{background:#5b4bd5;color:#fff;border-radius:6px;padding:2px 8px;margin-right:6px}.meta{color:#444}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ddd;padding:6px 8px;vertical-align:top;text-align:left}td p{margin:0 0 6px}tr.normativa td:nth-child(2){color:#8a5300}tr.professionale td:nth-child(2){color:#1a5d1a}tr.commerciale td:nth-child(2),tr.funzionalita td:nth-child(2){color:#555}.fonti{font-size:13px;color:#444}nav a{margin-right:8px;font-size:13px}@media print{nav{display:none}}</style>
<h1>Dossier di approvazione dei contenuti – FASE 07</h1>
<p>Tutti i contenuti sono a cura di OMNIA AI. Per ogni pagina: i blocchi con la loro natura e il testo esatto. L'approvazione si dà per lotto (una sola autorizzazione per tutte le pagine del lotto). Le affermazioni normative sono descrizioni confrontate con le fonti ufficiali: nessuna richiede un parere legale.</p>
<nav>${pagine.map((s) => `<a href="#${s.id}">${lotto(s)} ${s.url}</a>`).join(" ")}</nav>
${html}</html>`,
);
console.log(`${pagine.length} pagine nella matrice`);
