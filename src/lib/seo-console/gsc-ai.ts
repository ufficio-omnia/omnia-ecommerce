// Google Search Console · «Funzionalità di AI generativa» (FASE 09 M3). Modulo PURO.
// Stato documentale al 03/12/2026 (fonti in SEO_GEO_GROWTH_ENGINE/competitor-intelligence/raw/fornitori-e-google.md, parte C):
//   - il report esiste (AI Overviews + AI Mode; Discover a parte), metriche clic, impressioni, CTR; posizione media NON citata;
//   - NESSUNA API documentata (nessun «type» né «searchAppearance» per l'AI in searchanalytics.query): niente chiamate non documentate;
//   - i dati sono GIÀ INCLUSI nel Rendimento «Web»: si mostrano come sottoinsieme («di cui»), MAI sommati;
//   - formati e nomi dei file dell'esportazione NON documentati: le tabelle si riconoscono dalle intestazioni (it/en) e ciò che non si
//     riconosce si rifiuta, senza indovinare. La query/prompt non è una dimensione del report.
export type DimensioneAi = "data" | "pagina" | "paese" | "dispositivo";
export type RigaAi = { dimensione: DimensioneAi; chiave: string; clic: number; impressioni: number; ctr: number | null; posizione: number | null };
export type FileEsportato = { nome: string; testo: string };
export type MetaImportazione = { proprieta: string; periodoDa: string; periodoA: string; ambito: string };
export type EsitoAnalisi = { righe: RigaAi[]; filtri: { filtro: string; valore: string }[]; totali: { clic: number | null; impressioni: number | null; fonte: string }; avvisi: string[]; errori: string[]; tabelle: { file: string; tipo: string; righe: number }[] };

const PRIMA_COLONNA: Record<string, DimensioneAi | "filtri" | "query" | "aspetto"> = {
  data: "data", date: "data", giorno: "data", day: "data",
  "pagine principali": "pagina", pagina: "pagina", pagine: "pagina", "top pages": "pagina", page: "pagina", pages: "pagina",
  paese: "paese", paesi: "paese", country: "paese", countries: "paese",
  dispositivo: "dispositivo", dispositivi: "dispositivo", device: "dispositivo", devices: "dispositivo",
  filtro: "filtri", filter: "filtri",
  "query principali": "query", query: "query", "top queries": "query", queries: "query",
  "aspetto nella ricerca": "aspetto", "search appearance": "aspetto",
};

function campi(riga: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < riga.length; i++) {
    const c = riga[i];
    if (q) {
      if (c === '"' && riga[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Numero da esportazione (it/en): «1.234», «1,234», «12,5%», «0.125», «~»/«-» → 0 (documentato: diventano zero). */
export function numero(v: string | undefined, percentuale = false): number | null {
  if (v === undefined) return null;
  let s = v.trim().replace(/\s/g, "");
  if (s === "" ) return null;
  if (s === "~" || s === "-" || s === "—") return 0;
  const perc = s.endsWith("%");
  s = s.replace(/%$/, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else s = s.replace(",", ".");
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return perc || (percentuale && n > 1) ? n / 100 : n;
}

const colonna = (intest: string[], re: RegExp) => intest.findIndex((h) => re.test(h));

/** Data dell'esportazione → ISO (aaaa-mm-gg), anche gg/mm/aaaa. */
export function dataIso(s: string): string | null {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

/** Analizza i file di UNA esportazione (zip già aperto o CSV singoli). Nessuna riga se c'è anche un solo errore bloccante. */
export function analizzaEsportazione(files: FileEsportato[], meta: MetaImportazione): EsitoAnalisi {
  const righe: RigaAi[] = [];
  const filtri: { filtro: string; valore: string }[] = [];
  const avvisi: string[] = [];
  const errori: string[] = [];
  const tabelle: EsitoAnalisi["tabelle"] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.periodoDa) || !/^\d{4}-\d{2}-\d{2}$/.test(meta.periodoA) || meta.periodoA < meta.periodoDa) errori.push("periodo non valido");
  if (meta.periodoA > new Date().toISOString().slice(0, 10)) errori.push("periodo che termina nel futuro");
  for (const f of files) {
    if (!/\.csv$/i.test(f.nome)) {
      avvisi.push(`«${f.nome}» ignorato: non è un CSV`);
      continue;
    }
    const linee = f.testo.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
    if (!linee.length) continue;
    const sep = (linee[0].match(/;/g)?.length ?? 0) > (linee[0].match(/,/g)?.length ?? 0) ? ";" : linee[0].includes("\t") ? "\t" : ",";
    const intest = campi(linee[0], sep).map((h) => h.toLowerCase());
    const tipo = PRIMA_COLONNA[intest[0]];
    if (!tipo) {
      errori.push(`«${f.nome}»: intestazione non riconosciuta («${intest.join(", ").slice(0, 100)}»). Il formato non è documentato da Google: serve un esempio reale per aggiungerlo.`);
      continue;
    }
    tabelle.push({ file: f.nome, tipo, righe: linee.length - 1 });
    if (tipo === "query" || tipo === "aspetto") {
      avvisi.push(`«${f.nome}»: tabella «${tipo}» non prevista dal report AI documentato: NON importata (se è un'esportazione del Rendimento classico, il file è sbagliato)`);
      continue;
    }
    if (tipo === "filtri") {
      for (const l of linee.slice(1)) {
        const c = campi(l, sep);
        if (c[0]) filtri.push({ filtro: c[0].slice(0, 120), valore: (c[1] ?? "").slice(0, 300) });
      }
      continue;
    }
    const iClic = colonna(intest, /^(clic|clicks)$/);
    const iImpr = colonna(intest, /^(impressioni|impressions)$/);
    const iCtr = colonna(intest, /^ctr$/);
    const iPos = colonna(intest, /^(posizione|position)$/);
    if (iImpr < 0) {
      errori.push(`«${f.nome}»: manca la colonna delle impressioni`);
      continue;
    }
    if (iPos >= 0) avvisi.push(`«${f.nome}»: colonna «posizione» presente ma non documentata per il report AI: salvata così com'è, da non confrontare con il Rendimento`);
    if (iClic < 0) avvisi.push(`«${f.nome}»: nessuna colonna «clic» (prima di dicembre 2026 il report aveva solo le impressioni): clic non disponibili`);
    const viste = new Set<string>();
    for (const [n, l] of linee.slice(1).entries()) {
      const c = campi(l, sep);
      let chiave = (c[0] ?? "").slice(0, 600);
      if (tipo === "data") {
        const d = dataIso(chiave);
        if (!d) {
          errori.push(`«${f.nome}» riga ${n + 2}: data non valida «${chiave.slice(0, 20)}»`);
          continue;
        }
        if (d < meta.periodoDa || d > meta.periodoA) errori.push(`«${f.nome}»: la data ${d} è fuori dal periodo dichiarato ${meta.periodoDa} → ${meta.periodoA}`);
        chiave = d;
      }
      if (!chiave) continue;
      if (viste.has(chiave)) {
        errori.push(`«${f.nome}»: chiave ripetuta «${chiave.slice(0, 60)}»`);
        continue;
      }
      viste.add(chiave);
      const impressioni = numero(c[iImpr]) ?? 0;
      const clic = iClic >= 0 ? (numero(c[iClic]) ?? 0) : 0;
      const ctr = iCtr >= 0 ? numero(c[iCtr], true) : null;
      if (!Number.isInteger(impressioni) || !Number.isInteger(clic) || impressioni < 0 || clic < 0) {
        errori.push(`«${f.nome}» riga ${n + 2}: clic o impressioni non interi`);
        continue;
      }
      if (clic > impressioni) {
        errori.push(`«${f.nome}» riga ${n + 2}: più clic (${clic}) che impressioni (${impressioni})`);
        continue;
      }
      if (ctr !== null && impressioni > 0 && Math.abs(ctr - clic / impressioni) > 0.011) avvisi.push(`«${f.nome}» riga ${n + 2}: CTR ${ctr} diverso da clic/impressioni (${(clic / impressioni).toFixed(4)})`);
      righe.push({ dimensione: tipo, chiave, clic, impressioni, ctr: ctr !== null && ctr <= 1 ? Math.round(ctr * 10_000) / 10_000 : null, posizione: iPos >= 0 ? numero(c[iPos]) : null });
    }
    if (linee.length - 1 >= 1000) avvisi.push(`«${f.nome}»: 1.000 righe, il limite della tabella in Search Console: elenco probabilmente troncato`);
  }
  if (!righe.length && !errori.length) errori.push("nessuna riga di dati riconosciuta");
  const somma = (d: DimensioneAi, k: "clic" | "impressioni") => righe.filter((r) => r.dimensione === d).reduce((s, r) => s + r[k], 0);
  const haDate = righe.some((r) => r.dimensione === "data");
  const totali = haDate
    ? { clic: somma("data", "clic"), impressioni: somma("data", "impressioni"), fonte: "somma della tabella per data (grafico)" }
    : { clic: null, impressioni: null, fonte: "non disponibile: manca la tabella per data" };
  if (haDate) {
    for (const d of ["pagina", "paese", "dispositivo"] as const)
      if (righe.some((r) => r.dimensione === d) && somma(d, "impressioni") > (totali.impressioni ?? 0)) avvisi.push(`la tabella «${d}» somma più impressioni del grafico: possibile esportazione mista o periodo diverso`);
  } else avvisi.push("manca la tabella per data: totali del periodo non disponibili");
  if (filtri.length && !filtri.some((x) => /ai|generativ|overview/i.test(`${x.filtro} ${x.valore}`))) avvisi.push("i filtri dell'esportazione non citano l'AI generativa: verificare che sia il report giusto e non il Rendimento classico");
  return { righe: errori.length ? [] : righe, filtri, totali, avvisi: avvisi.slice(0, 40), errori: errori.slice(0, 40), tabelle };
}

/** Quota AI sul totale Web dello STESSO periodo e ambito: sottoinsieme, mai somma. null se un dato manca o è incoerente. */
export function quotaSuWeb(ai: number | null, web: number | null): { quota: number | null; nota: string } {
  if (ai === null || web === null) return { quota: null, nota: "non disponibile" };
  if (web === 0) return { quota: null, nota: "nessuna impressione Web nel periodo" };
  if (ai > web) return { quota: null, nota: "incoerente: AI maggiore del totale Web (periodo o ambito diversi?)" };
  return { quota: ai / web, nota: "di cui in funzionalità AI (già incluse nel totale Web)" };
}

/** Adattatore API futuro: spento finché Google non documenta un accesso ufficiale. Nessuna chiamata a valori non documentati. */
export const ADATTATORE_API_GEN_AI = {
  disponibile: false,
  verificatoIl: "2026-12-03",
  motivo: "Search Console API: nessun «type» né valore «searchAppearance» documentato per AI Overviews / AI Mode (riferimento searchanalytics.query letto il 03/12/2026).",
  daFare: "Quando sarà documentato: una prova autorizzata sulla proprietà reale, poi la conversione delle righe API nello stesso formato RigaAi (dimensioni data/pagina/paese/dispositivo) e lo stesso storico versionato.",
} as const;

/** Conversione futura delle righe API (forma documentata di searchanalytics.query) nel formato interno. Non usata finché l'API non esiste. */
export function daRigheApi(rows: { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }[], dimensione: DimensioneAi): RigaAi[] {
  return rows.filter((r) => r.keys?.[0]).map((r) => ({ dimensione, chiave: r.keys![0].slice(0, 600), clic: Math.round(r.clicks ?? 0), impressioni: Math.round(r.impressions ?? 0), ctr: r.ctr ?? null, posizione: r.position ?? null }));
}

export type FonteGeo = "google_ufficiale" | "api_modello" | "app_manuale" | "non_disponibile";
export const FONTI_GEO: Record<FonteGeo, string> = {
  google_ufficiale: "Dato ufficiale Google (esportazione Search Console)",
  api_modello: "Osservazione tramite API documentata di un modello",
  app_manuale: "Osservazione manuale di un'applicazione pubblica",
  non_disponibile: "Dato non disponibile",
};
