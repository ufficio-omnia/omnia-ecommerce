// Dossier visivo AUT-SERP BIS (report 73): console LOCALE (localhost:3100) collegata allo stack Supabase ISOLATO (127.0.0.1:55421).
// Chrome installato, pilotato con un client CDP minimo (WebSocket integrato in Node): nessun pacchetto scaricato.
// Sessione dell'amministratore di prova con il flusso vero della console (link monouso generato dallo stack locale, mai stampato).
// Il browser parla SOLO con localhost: ogni altra richiesta è bloccata e contata. Dati sintetici; risposte DataForSEO simulate e dichiarate.
// Uso: node scripts/prova-isolata/autserp-bis/dossier-ui.mjs --stack=<cartella stack> --uscita=<cartella>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync, spawn } from "node:child_process";
import { createRequire } from "node:module";

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const OUT = arg("uscita");
const STACK = arg("stack");
const { createClient } = createRequire(path.resolve("package.json"))("@supabase/supabase-js");
fs.mkdirSync(OUT, { recursive: true });
const BASE = "http://localhost:3100";
const attesa = (ms) => new Promise((r) => setTimeout(r, ms));

const out = execSync(`npx --yes supabase status -o env --workdir "${STACK}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const st = Object.fromEntries(out.split(/\r?\n/).filter((r) => r.includes("=")).map((r) => [r.slice(0, r.indexOf("=")), r.slice(r.indexOf("=") + 1).replace(/^"|"$/g, "")]));
if (st.API_URL !== "http://127.0.0.1:55421") throw new Error("GUARDIA: non è lo stack isolato");
const servizio = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const sql = (q) => execSync(`docker exec -i supabase_db_autserp-bis-collaudo psql -U postgres -tAq -v ON_ERROR_STOP=1`, { input: q, encoding: "utf8" }).trim();

// ───── Chrome + CDP minimo ─────
const profilo = fs.mkdtempSync(path.join(os.tmpdir(), "autserp-dossier-"));
const PORTA = 9333;
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${PORTA}`, `--user-data-dir=${profilo}`, "--no-first-run", "--lang=it-IT", "--window-size=1440,1000", "about:blank"], { stdio: "ignore" });
let info;
for (let i = 0; i < 60 && !info; i++) {
  await attesa(500);
  info = await fetch(`http://127.0.0.1:${PORTA}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => undefined);
}
if (!info) throw new Error("Chrome non risponde");
const ws = new WebSocket(info.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const attese = new Map();
const ascoltatori = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && attese.has(m.id)) {
    const { ok, ko } = attese.get(m.id);
    attese.delete(m.id);
    if (m.error) ko(new Error(m.error.message));
    else ok(m.result);
  } else if (m.method) for (const a of ascoltatori) a(m);
});
const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++seq; attese.set(id, { ok, ko }); ws.send(JSON.stringify({ id, method, params })); });
const bloccate = new Set();
ascoltatori.push((m) => {
  if (m.method !== "Fetch.requestPaused") return;
  const u = new URL(m.params.request.url);
  if (u.hostname === "localhost" || u.protocol === "data:") cdp("Fetch.continueRequest", { requestId: m.params.requestId }).catch(() => {});
  else { bloccate.add(u.hostname); cdp("Fetch.failRequest", { requestId: m.params.requestId, errorReason: "BlockedByClient" }).catch(() => {}); }
});
await cdp("Page.enable");
await cdp("Runtime.enable");
await cdp("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

const valuta = async (espr) => {
  const r = await cdp("Runtime.evaluate", { expression: espr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ""}`);
  return r.result.value;
};
async function pronta(maxMs = 240000) {
  const t0 = Date.now();
  await attesa(800);
  while (Date.now() - t0 < maxMs) {
    if (await valuta("document.readyState === 'complete' && !!document.body && document.body.innerText.length > 50").catch(() => false)) return attesa(1500);
    await attesa(500);
  }
  throw new Error("pagina non pronta");
}
const vai = async (p) => { await cdp("Page.navigate", { url: BASE + p }); await pronta(); };
const log = [];
const TESSERA_SPESA = () => valuta(`(() => { const t = document.body.innerText; const i = t.indexOf("SPESA DEL MESE"); return i < 0 ? "?" : t.slice(i + 15, i + 30).split(String.fromCharCode(10))[0]; })()`);
// fotografia: intera finestra o un elemento scelto con un'espressione JS che restituisce l'elemento
async function foto(nome, esprElemento) {
  let clip;
  if (esprElemento) {
    const r = await valuta(`(() => { const e = (${esprElemento}); if (!e) return null; e.scrollIntoView({ block: "start" }); const b = e.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    if (!r) throw new Error(`elemento assente per ${nome}`);
    await attesa(400);
    clip = { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(1440, r.w + 16), height: Math.min(r.h + 16, 6000), scale: 1 };
  }
  const img = await cdp("Page.captureScreenshot", clip ? { format: "png", clip, captureBeyondViewport: true } : { format: "png" });
  fs.writeFileSync(path.join(OUT, `${nome}.png`), Buffer.from(img.data, "base64"));
  log.push(nome);
  console.log(`foto ${nome}`);
}
const PANNELLO = (t) => `[...document.querySelectorAll("section.cn-pannello")].find((s) => s.textContent.trim().toLowerCase().startsWith(${JSON.stringify(t.toLowerCase())}))`;
const RIGA = (t) => `[...document.querySelectorAll("table.cn-tab tr")].find((tr) => tr.textContent.includes(${JSON.stringify(t)}))`;
// scrittura in un campo controllato da React
const scrivi = (esprCampo, testo) => valuta(`(() => { const i = (${esprCampo}); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value").set; set.call(i, ${JSON.stringify(testo)}); i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
async function inviaEAspetta(esprBottone, ms = 6000) {
  await valuta(`(${esprBottone}).click()`);
  await attesa(ms);
}

try {
  // accesso con il flusso vero (link monouso dallo stack locale); un secondo tentativo se la prima compilazione è lenta
  for (let tentativo = 1; tentativo <= 3; tentativo++) {
    const { data: link, error } = await servizio.auth.admin.generateLink({ type: "magiclink", email: "admin-collaudo@example.invalid" });
    if (error) throw error;
    await vai("/login?__zone=console");
    await vai(`/auth/conferma?token_hash=${link.properties.hashed_token}`);
    await inviaEAspetta(`document.querySelector("button[type=submit]")`, 10000);
    await vai("/seo-geo/concorrenti/rank");
    if (await valuta("document.body.innerText.includes('SEO Rank Tracker')")) break;
    if (tentativo === 3) throw new Error("accesso non riuscito");
  }
  await foto("01-tessere-spesa-riserve-rilevazioni-ferme");
  await foto("02-keyword-posizioni-e-tentativi-esclusi", `document.querySelector("table.cn-tab")`);
  await foto("03-quadro-competitivo-solo-attendibili", PANNELLO("Quadro competitivo"));
  await valuta(`(${PANNELLO("Operazioni da riconciliare")}).querySelectorAll("details").forEach((d) => (d.open = true))`);
  await foto("04-operazioni-da-riconciliare", PANNELLO("Operazioni da riconciliare"));
  await valuta(`document.querySelectorAll("table.cn-tab details").forEach((d) => (d.open = true))`);
  await foto("05-storico-dettaglio-tracciabilita", PANNELLO("Storico delle rilevazioni"));

  // 06 invalidazione dalla console della riga storica senza tracciabilità (forma della 0149)
  await foto("06a-riga-storica-non-attendibile-prima", RIGA("00000000-0000-4000-8000-000000000171"));
  await scrivi(`(${RIGA("00000000-0000-4000-8000-000000000171")}).querySelector("input[name=motivo]")`, "SERP avvelenata del 09/12/2026 (report 71): 49 link google.it/goto — collaudo locale");
  await scrivi(`(${RIGA("00000000-0000-4000-8000-000000000171")}).querySelector("input[name=conferma]")`, "INVALIDA");
  await inviaEAspetta(`(${RIGA("00000000-0000-4000-8000-000000000171")}).querySelector("button[type=submit]")`);
  await vai("/seo-geo/concorrenti/rank");
  await valuta(`document.querySelectorAll("table.cn-tab details").forEach((d) => (d.open = true))`);
  await foto("06b-riga-storica-invalidata-dopo", RIGA("00000000-0000-4000-8000-000000000171"));
  console.log("invalidazione (DB):", sql("select stato || '|' || costo_usd || '|' || rilevata_il || '|' || coalesce(invalidata_da, '-') || '|' || left(coalesce(motivo_invalidazione, '-'), 30) || '|' || (select count(*) from public.seo_rank_risultati where rilevazione_id = r.id) from public.seo_rank_rilevazioni r where id = '00000000-0000-4000-8000-000000000171'"));

  // 07 con l'operazione incerta aperta una nuova rilevazione della stessa keyword è BLOCCATA (fornitore simulato acceso)
  sql(`update public.seo_configurazione set valore = '{"fornitore":"simulato","attivo":true,"tettoMensileUsd":2,"sogliaAvviso":1}' where chiave = 'rank_tracker'`);
  const BOTTONE = `[...document.querySelectorAll("button")].find((b) => b.textContent.includes("Rileva le keyword selezionate"))`;
  await vai("/seo-geo/concorrenti/rank");
  await valuta(`(${RIGA("piattaforma gare telematiche")}).querySelector("input[type=checkbox]").click()`);
  await inviaEAspetta(BOTTONE, 12000);
  await foto("07-ripetizione-bloccata-da-operazione-incerta", `(${BOTTONE}).closest("form")`);

  // 08 riconciliazione dalla console: addebitata 0,022
  const spesaPrima = await TESSERA_SPESA();
  const DET = `[...document.querySelectorAll("details")].find((d) => d.querySelector("select[name=esito]"))`;
  await vai("/seo-geo/concorrenti/rank");
  await valuta(`(${DET}).open = true`);
  await scrivi(`(${DET}).querySelector("input[name=costo]")`, "0.022");
  await scrivi(`(${DET}).querySelector("input[name=nota]")`, "task trovato in Usage, addebitato 0,022 USD (collaudo locale simulato)");
  await scrivi(`(${DET}).querySelector("input[name=conferma]")`, "RICONCILIA");
  await foto("08a-riconciliazione-compilata", DET);
  await inviaEAspetta(`(${DET}).querySelector("button[type=submit]")`);
  await vai("/seo-geo/concorrenti/rank");
  await foto("08b-dopo-riconciliazione-tessere");
  console.log("riconciliazione (DB):", sql("select stato || '|' || costo_effettivo || '|' || coalesce(chiusa_da, '-') from public.seo_rank_operazioni where stato = 'riconciliata'"), "· spesa del mese in console prima/dopo:", spesaPrima, await TESSERA_SPESA());

  // 09 dopo la riconciliazione la rilevazione (simulata) parte: azione vera riserva → invia → registra
  await valuta(`(${RIGA("piattaforma gare telematiche")}).querySelector("input[type=checkbox]").click()`);
  await inviaEAspetta(BOTTONE, 12000);
  await foto("09a-esito-rilevazione-simulata", `(${BOTTONE}).closest("form")`);
  await vai("/seo-geo/concorrenti/rank");
  await foto("09b-keyword-con-rilevazione-simulata", `document.querySelector("table.cn-tab")`);
  console.log("operazione simulata (DB):", sql("select stato || '|' || fornitore || '|' || costo_riservato || '|' || coalesce(costo_effettivo::text, '-') from public.seo_rank_operazioni where fornitore = 'simulato'"));

  // 10 di nuovo spento
  sql(`update public.seo_configurazione set valore = '{"fornitore":"dataforseo","attivo":false,"tettoMensileUsd":2,"sogliaAvviso":1}' where chiave = 'rank_tracker'`);
  await vai("/seo-geo/concorrenti/rank");
  await foto("10-monitoraggio-spento");
  await vai("/seo-geo/concorrenti");
  await foto("11-competitor-intelligence");
  await vai("/seo-geo/piano/opportunita");
  await foto("12-growth-engine-opportunita");
} finally {
  fs.writeFileSync(path.join(OUT, "indice.json"), JSON.stringify({ foto: log, richiesteEsterneBloccate: [...bloccate], quando: new Date().toISOString() }, null, 2));
  console.log(`richieste esterne bloccate: ${[...bloccate].join(", ") || "nessuna"}`);
  ws.close();
  chrome.kill();
}
