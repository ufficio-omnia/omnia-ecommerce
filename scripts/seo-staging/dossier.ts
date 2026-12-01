// Dossier visivo e flusso DALLA CONSOLE sullo STAGING (FASE 08 TER): build di produzione LOCALE collegata allo staging
// (scripts/seo-staging/server.ts start, porta 3150) + sessione amministratore VERA di collaudo (password casuale, nessun bypass).
//   node …/esegui-autorizzato.mjs <AUT> <sessione> -- npx tsx scripts/seo-staging/dossier.ts --staging --pup=<cartella node_modules con puppeteer-core> --uscita=<cartella>
// Proxy: console.localhost:3151 → Host console.omniaitalia.com; omnia.localhost:3151 → omnia-ai.it (Origin riscritto come in produzione).
// Il browser può parlare SOLO con il proxy locale e con lo staging: Google (GA4, GTM, Ads, font) e ogni altro dominio sono BLOCCATI e
// registrati. Il CSV caricato è interamente SINTETICO (keyword «collaudo sintetica NN», numeri inventati, intestazione delle esportazioni).
// Flusso keyword: filtri, ricerca, paginazione, esportazione, caricamento, anteprima, approvazione, rigenerazione, confronto, ATTIVAZIONE
// della candidata e ROLLBACK alla versione autentica; CMS: editor, anteprima, pubblicazione verificata, ripubblicazione (rollback).
// Alla fine controlla che la versione attiva sia di nuovo quella di partenza (953 voci). La pulizia è un passo separato (pulizia.ts).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { destinazione, sessioneCollaudo } from "./destinazione";

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const PUP = arg("pup") ?? "";
const OUT = arg("uscita") ?? "";
const SERVER = Number(arg("server") ?? "3150");
const PROXY = SERVER + 1;
const ARCHIVIO = "C:/Users/Dell/Desktop/OMNIA-PROGETTO1/SEO_GEO_GROWTH_ENGINE/keyword-intelligence";

/** CSV sintetico con la struttura delle esportazioni di Keyword Planner (UTF-16LE, tabulazioni): intestazione dall'originale più piccolo. */
function csvSintetico(dest: string): string {
  const m = JSON.parse(fs.readFileSync(path.join(ARCHIVIO, "fonti", "manifest.json"), "utf8")) as { fonti: { fileArchivio: string; righeDati: number }[] };
  const piccola = [...m.fonti].sort((a, b) => a.righeDati - b.righeDati)[0];
  const righe = fs.readFileSync(path.join(ARCHIVIO, piccola.fileArchivio)).toString("utf16le").replace(/^\uFEFF/, "").split(/\r?\n/);
  const iIntestazione = righe.findIndex((l) => l.startsWith("Keyword\t"));
  const colonne = righe[iIntestazione].split("\t").length;
  const dati = Array.from({ length: 12 }, (_, i) => {
    const v = 10 * (i + 1);
    const celle = [`keyword collaudo sintetica ${String(i + 1).padStart(2, "0")}`, "EUR", String(v), "0%", "0%", "Bassa", "0"];
    while (celle.length < colonne) celle.push(celle.length >= colonne - 12 ? String(v) : "");
    return celle.join("\t");
  });
  const testo = `\uFEFF${["Keyword Stats 2026-12-01 at 10_00_00 (COLLAUDO SINTETICO)", righe[1], righe[iIntestazione], ...dati].join("\r\n")}\r\n`;
  const file = path.join(dest, "collaudo-sintetico-keyword-planner.csv");
  fs.writeFileSync(file, Buffer.from(testo, "utf16le"));
  return file;
}

async function main() {
  if (!PUP || !OUT) throw new Error("uso: dossier.ts [--staging] --pup=<node_modules con puppeteer-core> --uscita=<cartella>");
  const d = await destinazione("dossier.ts", { scrive: true });
  fs.mkdirSync(OUT, { recursive: true });
  const CSV = csvSintetico(OUT);
  const adm = await sessioneCollaudo(d, "admin");
  const service = createClient(d.url, d.service, { auth: { persistSession: false, autoRefreshToken: false } });
  const attivaPrima = (await service.from("seo_keyword_master_versioni").select("id, conteggi").eq("stato", "attiva").single()).data as { id: number; conteggi: { voci: number } };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const puppeteer = require(path.join(PUP, "puppeteer-core"));
  const supabaseHost = new URL(d.url).host;

  const HOST: Record<string, string> = { "console.localhost": "console.omniaitalia.com", "omnia.localhost": "omnia-ai.it" };
  const proxy = http.createServer((q, s) => {
    const h = (q.headers.host || "").split(":")[0];
    const r = http.request({ host: "localhost", port: SERVER, path: q.url, method: q.method, headers: { ...q.headers, host: HOST[h] || "omnia-ai.it", ...(q.headers.origin ? { origin: `https://${HOST[h] || "omnia-ai.it"}` } : {}) } }, (x) => {
      const headers = { ...x.headers };
      if (headers.location) headers.location = String(headers.location).replace("https://console.omniaitalia.com", `http://console.localhost:${PROXY}`).replace("https://omnia-ai.it", `http://omnia.localhost:${PROXY}`);
      s.writeHead(x.statusCode ?? 500, headers);
      x.pipe(s);
    });
    q.pipe(r);
  });
  await new Promise<void>((r) => proxy.listen(PROXY, "localhost", () => r()));

  const jar = new Map<string, string>();
  const sb = createServerClient(d.url, d.anon, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) } });
  const acc = await sb.auth.signInWithPassword({ email: adm.email, password: adm.password });
  if (acc.error) throw new Error(d.pulisci(acc.error.message));

  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-first-run"] });
  const page = await browser.newPage();
  const bloccate: string[] = [];
  await page.setRequestInterception(true);
  page.on("request", (r: { url: () => string; abort: () => void; continue: () => void }) => {
    const h = new URL(r.url()).host;
    if (r.url().startsWith("data:") || h === `console.localhost:${PROXY}` || h === `omnia.localhost:${PROXY}` || h === supabaseHost) return r.continue();
    bloccate.push(h);
    r.abort();
  });
  await page.setCookie(...[...jar].map(([name, value]) => ({ name, value, domain: "console.localhost", path: "/" })));
  const fatte: unknown[] = [];
  const C = `http://console.localhost:${PROXY}`;
  const S = `http://omnia.localhost:${PROXY}`;
  async function scatta(nome: string, url: string | null, o: { larghezza?: number; prima?: () => Promise<unknown>; nota?: string } = {}) {
    await page.setViewport({ width: o.larghezza ?? 1440, height: 900, deviceScaleFactor: 1 });
    let stato = null;
    if (url) stato = (await page.goto(url, { waitUntil: url.includes("/anteprima-seo/") ? "load" : "networkidle0", timeout: 180000 })).status();
    if (url && url.includes("/anteprima-seo/")) await new Promise((r) => setTimeout(r, 2500));
    if (o.prima) await o.prima();
    await new Promise((r) => setTimeout(r, 400));
    const file = `${String(fatte.length + 1).padStart(2, "0")}-${nome}.png`;
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    const titolo = await page.$eval("h1", (h: Element) => h.textContent).catch(() => "");
    fatte.push({ nome, url: url || page.url(), stato, file, titolo, nota: o.nota ?? "" });
    console.log(stato, url || "(stessa pagina)", "→", file, "|", titolo, o.nota ? `| ${o.nota}` : "");
  }
  /** Compila e invia il modulo con il pulsante indicato (e, se dato, con l'id nascosto indicato); restituisce l'esito. */
  async function invia(pulsante: string, campi: Record<string, string> = {}, file: string | null = null, idNascosto?: string) {
    for (const f of await page.$$("form")) {
      if (idNascosto !== undefined && !(await f.$(`input[type=hidden][name=id][value="${idNascosto}"]`))) continue;
      const btn = await f.$$eval("button[type=submit]", (bs: HTMLButtonElement[], t: string) => bs.findIndex((b) => (b.textContent ?? "").trim().startsWith(t)), pulsante);
      if (btn < 0) continue;
      for (const [ph, v] of Object.entries(campi)) {
        const el = await f.$(`input[placeholder="${ph}"], input[name="${ph}"]`);
        await el.click({ clickCount: 3 });
        await el.type(v);
      }
      if (file) await (await f.$("input[type=file]")).uploadFile(file);
      await (await f.$$("button[type=submit]"))[btn].click();
      await page.waitForFunction((el: Element) => !el.isConnected || el.querySelector("[role=status]"), { timeout: 120000 }, f);
      await new Promise((r) => setTimeout(r, 800));
      return (await f.evaluate((el: Element) => el.isConnected)) ? f.$eval("[role=status]", (s: Element) => s.textContent) : "azione eseguita (riga aggiornata)";
    }
    throw new Error(`modulo non trovato: ${pulsante}${idNascosto ? ` (id ${idNascosto})` : ""}`);
  }
  const vai = (u: string) => page.goto(u, { waitUntil: "networkidle0", timeout: 180000 });

  // ── Keyword Master dalla console ──
  await scatta("console-seo-geo-panoramica", `${C}/seo-geo`);
  await scatta("keyword-master-attivo-staging", `${C}/seo-geo/keyword`, { nota: `versione attiva ${attivaPrima.id} (${attivaPrima.conteggi.voci} voci) dallo staging` });
  await scatta("keyword-filtro-p1", `${C}/seo-geo/keyword?priorita=P1&ordina=volume`);
  await scatta("keyword-ricerca", `${C}/seo-geo/keyword?q=offerta%20tecnica`);
  await scatta("keyword-pagina-2", `${C}/seo-geo/keyword?pagina=2`);
  const esportazione = await page.evaluate(async (u: string) => {
    const r = await fetch(u);
    const t = await r.text();
    return { stato: r.status, tipo: r.headers.get("content-type"), righe: t.split(/\r?\n/).filter(Boolean).length };
  }, `${C}/seo-geo/keyword/esporta`);
  console.log(`esportazione: ${JSON.stringify(esportazione)}`);
  fatte.push({ nome: "keyword-esportazione", url: `${C}/seo-geo/keyword/esporta`, stato: esportazione.stato, nota: JSON.stringify(esportazione) });
  await scatta("importazione-prima", `${C}/seo-geo/keyword/importa`);
  const e1 = await invia("Controlla e metti in attesa", { gruppo: "Collaudo FASE 08 TER (sintetico)" }, CSV);
  await scatta("importazione-anteprima-in-attesa", null, { nota: String(e1) });
  await vai(`${C}/seo-geo/keyword/importa`);
  const e2 = await invia("Approva", { "scrivi APPROVO": "APPROVO" });
  await vai(`${C}/seo-geo/keyword/importa`);
  const e3 = await invia("Rigenera");
  await vai(`${C}/seo-geo/keyword/importa`);
  await scatta("rigenerazione-confronto-prima-dopo", null, { prima: async () => page.$$eval("details", (x: HTMLDetailsElement[]) => x.forEach((y) => (y.open = true))), nota: `${e2} · ${e3}` });
  const candidata = (await service.from("seo_keyword_master_versioni").select("id").eq("stato", "candidata").like("generata_da", `%${adm.email}`).order("id", { ascending: false }).limit(1).single()).data as { id: number };
  const e4 = await invia(`7. Attiva la versione ${candidata.id}`, { "scrivi ATTIVA": "ATTIVA" }, null, String(candidata.id));
  await vai(`${C}/seo-geo/keyword/importa`);
  await scatta("attivazione-candidata", null, { nota: String(e4) });
  const e5 = await invia("Rollback: riattiva", { "scrivi ATTIVA": "ATTIVA" }, null, String(attivaPrima.id));
  await vai(`${C}/seo-geo/keyword/importa`);
  await scatta("rollback-versione-autentica", null, { nota: String(e5) });
  const attivaDopo = (await service.from("seo_keyword_master_versioni").select("id, conteggi").eq("stato", "attiva").single()).data as { id: number; conteggi: { voci: number } };
  console.log(`versione attiva: prima ${attivaPrima.id} (${attivaPrima.conteggi.voci}) → dopo ${attivaDopo.id} (${attivaDopo.conteggi.voci})`);

  // ── CMS dalla console ──
  const { data: righe } = await service.from("seo_contenuti").select("id, url").eq("collaudo", true);
  const id = (u: string) => (righe as { id: string; url: string }[]).find((r) => r.url === u)!.id;
  const bozza = id("/guide/collaudo-bozza");
  await scatta("editor-visuale", `${C}/seo-geo/contenuti/${bozza}`);
  await scatta("editor-seo", null, { prima: async () => (await page.$$("button[role=tab]"))[1].click() });
  await scatta("anteprima-desktop", `${C}/anteprima-seo/${bozza}`);
  await scatta("anteprima-mobile", `${C}/anteprima-seo/${bozza}`, { larghezza: 390 });
  await scatta("inventario-contenuti", `${C}/seo-geo/contenuti?origine=cms`);
  const appr = id("/guide/collaudo-approvata");
  await scatta("workflow-approvato-pronto-da-pubblicare", `${C}/seo-geo/contenuti/${appr}`);
  if (process.argv.includes("--cms-spento")) {
    // FASE 08 RELEASE: con il CMS pubblico spento la console NON offre la pubblicazione e non dichiara «online» nessun contenuto del CMS
    const testo = await page.evaluate(() => document.body.innerText);
    const bloccata = testo.includes("Pubblicazione sul sito disattivata") && !(await page.$$eval("button[type=submit]", (bs: HTMLButtonElement[]) => bs.some((b) => (b.textContent ?? "").startsWith("Pubblica la versione"))));
    const inventario = await (async () => {
      await vai(`${C}/seo-geo/contenuti?origine=cms`);
      return page.evaluate(() => [...document.querySelectorAll("table tr")].filter((r) => r.textContent?.includes("collaudo")).map((r) => r.textContent ?? ""));
    })();
    await scatta("inventario-cms-spento", null, { nota: `righe CMS: ${inventario.length}` });
    const sito = (await page.goto(`${S}/guide/collaudo-guida-01`, { waitUntil: "load" })).status();
    await scatta("sito-pubblico-contenuto-cms-404", null, { nota: `stato ${sito}` });
    await scatta("configurazione-stato-installazione", `${C}/seo-geo/costi`);
    await scatta("search-console-non-configurata", `${C}/seo-geo/search-console`);
    await scatta("hub-guide-categoria", `${S}/guide/categoria/offerta-tecnica`);
    const esitoSpento = { staging: d.staging, cmsSpento: { pubblicazioneBloccata: bloccata, contenutoCmsSulSito: sito }, attivaPrima, attivaDopo, esportazione, bloccate: [...new Set(bloccate)], schermate: fatte };
    fs.writeFileSync(path.join(OUT, "indice.json"), JSON.stringify(esitoSpento, null, 2));
    await browser.close();
    proxy.close();
    const buono = bloccata && sito === 404 && attivaDopo.id === attivaPrima.id;
    console.log(`CMS spento: pubblicazione bloccata ${bloccata}, contenuto CMS sul sito → ${sito}; versione attiva ${attivaDopo.id} (${attivaDopo.conteggi.voci})`);
    console.log(buono ? "dossier completato (CMS pubblico spento)" : "ERRORE nel dossier a CMS spento");
    if (!buono) process.exit(1);
    return;
  }
  const e6 = await invia("Pubblica la versione", { "scrivi PUBBLICA": "PUBBLICA" });
  await vai(`${C}/seo-geo/contenuti/${appr}`);
  await page.waitForFunction(() => !document.body.innerText.includes("verifica dell'URL in corso"), { timeout: 60000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  await page.reload({ waitUntil: "networkidle0" });
  await scatta("pubblicazione-esito-verificato", null, { nota: String(e6) });
  await scatta("cronologia-versioni-e-registro", null, { prima: async () => page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)) });
  await scatta("pagina-pubblica-dopo-la-pubblicazione", `${S}/guide/collaudo-approvata`);
  const arch = id("/guide/collaudo-archiviata-redirect");
  await vai(`${C}/seo-geo/contenuti/${arch}`);
  const e7 = await invia("Rimetti online la v", { "scrivi RIPUBBLICA": "RIPUBBLICA" });
  await vai(`${C}/seo-geo/contenuti/${arch}`);
  await page.waitForFunction(() => !document.body.innerText.includes("verifica dell'URL in corso"), { timeout: 60000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  await page.reload({ waitUntil: "networkidle0" });
  await scatta("rollback-ripubblicazione-esito-verificato", null, { nota: String(e7) });
  await scatta("search-console-non-configurata", `${C}/seo-geo/search-console`);
  await scatta("hub-guide-pagina-1", `${S}/guide`);
  await scatta("hub-guide-pagina-2", `${S}/guide/pagina/2`);
  await scatta("hub-guide-categoria", `${S}/guide/categoria/offerta-tecnica`);
  await scatta("hub-guide-mobile", `${S}/guide/pagina/2`, { larghezza: 390 });

  const esito = { staging: d.staging, attivaPrima, attivaDopo, esportazione, bloccate: [...new Set(bloccate)], schermate: fatte };
  fs.writeFileSync(path.join(OUT, "indice.json"), JSON.stringify(esito, null, 2));
  await browser.close();
  proxy.close();
  const ok = attivaDopo.id === attivaPrima.id && attivaDopo.conteggi.voci === attivaPrima.conteggi.voci;
  console.log(`domini esterni bloccati: ${[...new Set(bloccate)].join(", ") || "nessuno"}`);
  console.log(ok ? "dossier completato: versione attiva di nuovo quella di partenza" : "ERRORE: la versione attiva non è quella di partenza");
  if (!ok) process.exit(1);
}

main().catch((e) => {
  console.error(`ERRORE: ${String((e as Error).message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[nascosto]").replace(/sb_(secret|publishable)_\S+/g, "[chiave]")}`);
  process.exit(1);
});
