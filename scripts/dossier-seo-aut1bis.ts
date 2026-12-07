// Dossier visivo di AUT-1 BIS: una pagina HTML con l'uscita VERA delle funzioni su FIXTURE DICHIARATE (nessuna rete, nessun database).
// Prima/dopo per: baseline, funzionalità con livelli, entità HTML, perimetro di Bluenext, livello 1, vincolo strategico.
// Uso: npx tsx scripts/dossier-seo-aut1bis.ts <cartella di uscita> → scrive dossier-aut1bis.html
import fs from "node:fs";
import path from "node:path";
import { differenzeLette, FUNZIONALITA_NOTE, leggiPaginaEstesa, testoVisibile, type RiepilogoEsplorazione } from "../src/lib/seo-console/concorrenti/esplorazione";
import { decodificaEntita, ETICHETTA_LIVELLO_EVIDENZA, evidenzeFunzionalita } from "../src/lib/seo-console/concorrenti/contenuto";
import { nelPerimetro, perimetroDi, descriviPerimetro } from "../src/lib/seo-console/concorrenti/perimetro";
import { ingressoDaEsplorazione } from "../src/lib/seo-console/concorrenti/ingresso-crescita";
import { rilevaOpportunita } from "../src/lib/seo-console/crescita";
import { violaVincoliStrategici, motivoVincolo } from "../src/lib/seo-console/vincoli-strategici";
import { datoEsterno } from "../src/lib/seo-console/rete-sicura";

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ADESSO = "2026-12-07T10:00:00Z";
const sezioni: string[] = [];
const sezione = (titolo: string, corpo: string) => sezioni.push(`<section><h2>${esc(titolo)}</h2>${corpo}</section>`);
const tabella = (intest: string[], righe: unknown[][]) => `<table><thead><tr>${intest.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${righe.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

// 1. baseline: riepilogo con la FORMA di quello di CATO (200 «nuove» per l'errore di calcolo; numeri di prova)
const cato = { urlElencati: 5000, urlTroncati: true, sitemapLette: 10, sitemapNonLette: 32, pagineLette: 20, richieste: 31, famiglie: [], frequenza: { ultimi30: 0, ultimi90: 0, senzaLastmod: 0, nota: "" }, differenze: { nuove: Array.from({ length: 200 }, (_, i) => `u${i}`), aggiornate: [], rimosse: [], rimozioniAffidabili: false }, funzionalita: [], pagineSegnalate: 0, errori: 1, avvertenze: [] } as RiepilogoEsplorazione;
const d = differenzeLette(cato, true);
sezione(
  "1. Prima esplorazione = baseline iniziale",
  tabella(
    ["", "Prima di AUT-1 BIS (riepilogo salvato)", "Dopo AUT-1 BIS (lettura corretta)"],
    [
      ["Differenze", `<span class="ko">${cato.differenze.nuove.length} nuove · 0 aggiornate · rimozioni non dichiarabili</span>`, `<span class="ok">${d.baseline ? "Prima rilevazione — 5000 URL acquisiti come baseline iniziale; differenze non ancora disponibili" : "?"}</span>`],
      ["Dato nel database", "invariato", "invariato (correzione solo in lettura)"],
    ],
  ) + `<p class="nota">Causa: le pagine lette nei turni entravano in cache come «attive» e la chiusura non riconosceva più la prima esplorazione. Ora la baseline è fotografata al primo turno e i turni non scrivono il lastmod.</p>`,
);

// 2. funzionalità: pagina con menu, footer e banner dei cookie
const html = `<html><head><title>Offerta tecnica</title></head><body><header class="site-header"><nav><a>Prezzi</a> <a>Chat AI</a> <a>Webinar</a> <a>Richiedi una demo</a></nav></header>
<main><h1>Relazione tecnica con l&#x27;AI</h1><h2>Analisi del bando e del disciplinare</h2><p>Il software legge il disciplinare e prepara la relazione tecnica con l&rsquo;indice conforme ai criteri di valutazione.</p><p>Siamo anche un agente di commercio.</p></main>
<footer class="footer">Assistente AI sempre disponibile · Formazione e webinar · Prezzi</footer><div class="cookie-banner">Usiamo i cookie. Listino prezzi.</div></body></html>`;
const prima = FUNZIONALITA_NOTE.filter(([, re]) => re.test(testoVisibile(html))).map(([n]) => n);
const dopo = evidenzeFunzionalita(html, "https://concorrente.example/offerta", ADESSO);
sezione(
  "2. Funzionalità: contenuto principale e livelli di evidenza",
  tabella(
    ["Funzionalità", "Prima (testo integrale, menu compresi)", "Dopo: livello", "Estratto e provenienza"],
    [...new Set([...prima, ...dopo.map((e) => e.nome)])].map((n) => {
      const e = dopo.find((x) => x.nome === n);
      return [esc(n), prima.includes(n) ? "contata" : "—", e ? `<b class="l-${e.livello}">${esc(ETICHETTA_LIVELLO_EVIDENZA[e.livello])}</b>` : "non rilevata", e ? `«${esc(e.estratto)}» <i>(${esc(e.provenienza)})</i>` : ""];
    }),
  ) + `<p class="nota">«Chat AI», «Webinar» e «Prezzi» del menu o del piè di pagina non sono più funzionalità descritte; «agente di commercio» non è un assistente AI; la parola «prezzi» senza importi non è un listino.</p>`,
);

// 3. entità HTML
const esempi = ["Gare d&#x27;appalto", "L&rsquo;offerta tecnica", "Cos&#39;&egrave; il DGUE", "&quot;Busta&quot; &amp; allegati", "Titolo &lt;script&gt;alert(1)&lt;/script&gt;"];
sezione(
  "3. Entità HTML: decodifica, poi ripulitura, poi render",
  tabella(
    ["Testo nella pagina del concorrente", "Prima (salvato in AUT-1)", "Dopo"],
    esempi.map((x) => [`<code>${esc(x)}</code>`, esc(datoEsterno(x, 200)), `<b>${esc(datoEsterno(decodificaEntita(x), 200))}</b>`]),
  ) + `<p class="nota">Il tag codificato dell'ultima riga viene decodificato e poi rimosso dalla ripulitura: nessuna via di XSS o di iniezione nei prompt.</p>`,
);
const pl = leggiPaginaEstesa(`<html><head><title>Gare d&#x27;appalto</title><meta name="description" content="L'analisi dell&rsquo;offerta"></head><body><main><h1>Cos&#39;&egrave;</h1></main></body></html>`, "https://x.example/", ["x.example"], null, ADESSO);
sezione("3b. Lettura di una pagina (fixture)", tabella(["Campo", "Valore"], [["title", esc(pl.title)], ["description (apostrofo dentro virgolette doppie)", esc(pl.description)], ["H1", esc(pl.h1[0])]]));

// 4. perimetro Bluenext
const BL = "https://www.bluenext.it/it/software/bluenext-gare-ai/";
const p = perimetroDi(BL);
const prove = [BL, `${BL}funzionalita/`, "https://bluenext.it/it/software/bluenext-gare-ai/prezzi", "https://www.bluenext.it/it/software/bluenext-gare-ai-old/", "https://www.bluenext.it/it/software/contabilita/", `${BL}../paghe/`, `${BL}%2e%2e/paghe/`, "https://www.bluenext.it/it/software%2Fbluenext-gare-ai/x"];
sezione(
  `4. Perimetro: ${descriviPerimetro(p)}`,
  tabella(
    ["URL", "Esito"],
    prove.map((u) => {
      const e = nelPerimetro(p, u);
      return [`<code>${esc(u)}</code>`, e.dentro ? '<b class="ok">dentro</b>' : `<span class="ko">fuori: ${esc(e.motivo)}</span>`];
    }),
  ) + `<p class="nota">Il perimetro restringe soltanto: domini, rete sicura (SSRF, DNS, redirect) e robots.txt restano applicati prima e comunque.</p>`,
);

// 5. livello 1
const ril: RiepilogoEsplorazione = { ...cato, versione: "aut1bis-1", famiglie: [{ famiglia: "/glossario/", url: 300, ultimi90: 20 }, { famiglia: "/guide/", url: 120, ultimi90: 30 }, { famiglia: "/gare/", url: 4000, ultimi90: 100 }], differenze: { baseline: true, nuove: [], aggiornate: [], rimosse: [], rimozioniAffidabili: false }, funzionalita: [{ nome: "Relazione / offerta tecnica", pagine: 3, esempio: "https://a.example/rt", livello: "descritta", evidenze: [{ nome: "Relazione / offerta tecnica", livello: "descritta", url: "https://a.example/rt", estratto: "Genera la relazione tecnica dal disciplinare", data: "2026-12-07", provenienza: "titolo" }] }] };
const pag = (u: string, h1: string) => ({ url: u, famiglia: "/guide/", lastmod: null, title: h1, h1: [h1], h2: [], description: null, canonical: null, jsonLd: [], lingua: "it", parole: 100, linkInterni: 1, linkEsterni: [], funzionalita: [], iniezione: [], impronta: "", lettaIl: ADESSO });
const e = ingressoDaEsplorazione({ id: "a", nome: "Concorrente A (fixture)" }, ADESSO, ril, [pag("https://a.example/guide/sopralluogo", "Sopralluogo obbligatorio nelle gare"), pag("https://a.example/guide/verbale", "Verbale di sopralluogo obbligatorio")]);
const o = rilevaOpportunita({ oggi: ADESSO, esistenti: ["/guide", "/offerta-tecnica"], pagine: [{ url: "/guide", titolo: "Guide", aggiornataIl: ADESSO, magazine: false }, { url: "/offerta-tecnica", titolo: "Offerta tecnica", aggiornataIl: ADESSO, magazine: false }], rank: [], keyword: [{ keyword: "sopralluogo obbligatorio gara", priorita: "P1", intento: "informazionale", cluster: "sopralluogo", opportunitaEditoriale: "guida", paginaAssociata: null, punteggio: 80 }], vociPerPagina: [], geo: [], categorieMagazine: {}, funzionalita: [{ id: "relazione-tecnica", nome: "Relazione tecnica in Word", pagina: "/offerta-tecnica", temi: ["relazione tecnica"], fonte: "piani" }], esplorazioni: [e] }).filter((x) => x.chiave.startsWith("conc:"));
sezione("5. Growth Engine livello 1 dalle esplorazioni (aggregato, mai una proposta per pagina)", tabella(["Chiave", "Tipo", "Titolo", "Evidenze"], o.map((x) => [`<code>${esc(x.chiave)}</code>`, esc(x.tipo), esc(x.titolo), x.evidenze.map((v) => `• ${esc(v.testo)}`).join("<br>")])) + `<p class="nota">La sezione «/gare/» (4000 URL nella fixture) non diventa un formato da replicare: vincolo strategico permanente.</p>`);

// 6. vincolo
const casi = ["Pagine pubbliche per ogni gara d'appalto pubblicata", "Archivio pubblico delle gare di pulizia", "Creare in automatico pagine SEO dai bandi acquisiti", "Guida al sopralluogo obbligatorio nelle gare d'appalto", "Strumento gratuito: calcolo dei punteggi dell'offerta tecnica"];
sezione("6. Vincolo strategico permanente: niente Programmatic SEO sulle singole gare", tabella(["Proposta", "Esito del codice"], casi.map((t) => { const v = violaVincoliStrategici({ titolo: t }); return [esc(t), v ? `<span class="ko">scartata — ${esc(motivoVincolo(v))}</span>` : '<b class="ok">ammessa</b>']; })));

const out = process.argv[2] ?? ".";
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(
  path.join(out, "dossier-aut1bis.html"),
  `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>AUT-1 BIS · dossier visivo (fixture)</title><style>
body{font:14px/1.45 system-ui,Segoe UI,Arial;margin:24px;color:#1b2430;max-width:1180px}h1{font-size:22px}h2{font-size:16px;margin-top:28px;border-bottom:2px solid #0b5;padding-bottom:4px}
table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #cfd6de;padding:6px 8px;vertical-align:top;text-align:left}th{background:#eef2f6}
code{font:12px Consolas,monospace;word-break:break-all}.ok{color:#08703f}.ko{color:#b42318}.nota{color:#55606e;font-size:13px}.l-menu{color:#777}.l-dichiarata{color:#9a6700}.l-descritta{color:#0b5cad}.l-verificabile{color:#08703f}
</style></head><body><h1>AUT-1 BIS — dossier visivo</h1><p class="nota">Uscita reale delle funzioni del candidato su fixture dichiarate (nessuna rete, nessun database, nessuna richiesta ai concorrenti). Generato il ${new Date().toISOString().slice(0, 16)}Z.</p>${sezioni.join("\n")}</body></html>`,
);
console.log(path.join(out, "dossier-aut1bis.html"));
