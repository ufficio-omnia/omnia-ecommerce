// Verifica della fonte «tuttogare_anteprima» (Fase 2, sweep TuttoGare del 01/12; decisione D1 dell'utente: le istanze TuttoGare NUOVE in una
// fonte NASCOSTA propria, la quarantena, e la PROMOZIONE alla fonte «tuttogare» visibile una per una, con il via a ogni promozione).
// Tutti i dati delle prove sono [SINTETICI] (pagine HTML inventate con la forma confermata il 26/11, enti e CIG di prova); gli host sono
// quelli veri dell'anagrafica (ricognizioni S1–S2 del 01/12) ma nessuna richiesta parte: fetch vietato, database in memoria.
//   A. anagrafica: 27 istanze pulite con gare, 14 in attesa, nessun host in due fonti, niente codici fiscali, regioni solo se note;
//   B. identità «tuttogare_anteprima:<host>:<codice>», piattaforma_id vuoto, mai riconosciute dalle regole di PVL e TED;
//   C. fonte nascosta in ogni punto (ambiente, registro, unione, console, cron, script dello staging), mai «Mostra ai clienti»;
//   D. migrazione 0145;
//   E. un giro col database in memoria: gare nuove nascoste, unione per CIG solo di provenienza, nessuna email, TuttoGare intatta.
// Uso: npx tsx scripts/verifica-radar-tuttogare-anteprima.ts → codice 0 se passa.
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTRIBUZIONE_ANTEPRIMA,
  ETICHETTE_TUTTOGARE,
  LIMITI_ANTEPRIMA_PREDEFINITI,
  istanzeAttiveAnteprima,
  istanzeAttiveAsmecomm,
  istanzeAttiveTuttoGare,
  leggiDettaglioTuttoGare,
  leggiGaraTuttoGare,
  type BandoTuttoGare,
} from "../src/lib/radar/fonti/tuttogare-calcoli";
import {
  ISTANZE_ANTEPRIMA,
  ISTANZE_ANTEPRIMA_IN_ATTESA,
  ISTANZE_ASMECOMM,
  ISTANZE_CANDIDATE_TUTTOGARE,
  ISTANZE_LETTORE_TUTTOGARE,
  ISTANZE_TUTTOGARE,
  chiaveGaraTuttoGare,
  idTuttoGareDaUrl,
  istanzaDaHost,
} from "../src/lib/radar/fonti/tuttogare-istanze";
import { idPiattaformaDaUrl } from "../src/lib/radar/fonti/piattaforme-calcoli";
import { FONTI_RADAR, VARIABILI_PRODUZIONE, fonteAutorizzata } from "../src/lib/radar/ambiente";
import { FONTI_REGIONALI, bandoDaTuttoGare, rigaDaBandoRegionale } from "../src/lib/radar/importa-regionali-calcoli";
import { FONTI_ESECUZIONI, FONTI_REGISTRO } from "../src/lib/radar/esecuzioni-calcoli";
import { FONTI_ACCENDIBILI } from "./c8/accendi-regionale-staging";
import { CRON_PROPOSTI, INTERRUTTORI_CRON, ORARI_GIRI, ROTTE_CRON } from "../src/lib/radar/programmazione-calcoli";
import { FONTI_UNITE, PRECEDENZA_FONTI, SEDE_DELL_ENTE, provenienzaDa, type VersioneFonte } from "../src/lib/radar/unione-calcoli";
import { ATTRIBUZIONE_FONTE, FONTI_NASCOSTE_PREDEFINITE, NOME_FONTE, NOME_FONTE_ESTESO, fontiNascosteDa } from "../src/lib/radar/fonti-gara-calcoli";
import { descrizioneFonte } from "../src/lib/radar/fonti/tipi";
import { eseguiImportazioneRegionale } from "../src/lib/radar/importa-regionali";
import { DbFinto, type Riga } from "./lib/db-finto-motore";

let ok = 0;
const falliti: string[] = [];
function controlla(nome: string, condizione: boolean, dettaglio?: unknown): void {
  if (condizione) ok++;
  else falliti.push(`${nome}${dettaglio === undefined ? "" : ` → ${JSON.stringify(dettaglio).slice(0, 700)}`}`);
}
let richiesteDiRete = 0;
globalThis.fetch = (async () => {
  richiesteDiRete++;
  throw new Error("rete vietata nella verifica");
}) as typeof fetch;

const radice = path.join(__dirname, "..");
const leggi = (f: string) => fs.readFileSync(path.join(radice, f), "utf8");
const STAGING = { NEXT_PUBLIC_SUPABASE_URL: "https://ryawdldqiumqsskrnyps.supabase.co" };
const PROD_DEPLOY = { NEXT_PUBLIC_SUPABASE_URL: "https://bihfrzspqxsrzlbqqvqa.supabase.co", VERCEL_ENV: "production" };
const ADESSO = new Date("2026-12-02T09:00:00Z");
const OGGI = "2026-12-02";
const F = "tuttogare_anteprima" as const;
const FCC = istanzaDaHost("fcc.tuttogare.it")!;
const ATM = istanzaDaHost("atmspa.tuttogare.it")!;

// ═════ A. anagrafica ═════
function provaAnagrafica(): void {
  const host = ISTANZE_ANTEPRIMA.map((i) => i.host);
  controlla("anteprima: 27 istanze (le pulite con gare oggi delle ricognizioni S1–S2), host unici, minuscoli, tutti «*.tuttogare.it»", ISTANZE_ANTEPRIMA.length === 27 && new Set(host).size === 27 && host.every((h) => h === h.toLowerCase() && h.endsWith(".tuttogare.it")), host);
  controlla("anteprima: tutte della fonte «tuttogare_anteprima», attive, scoperta «S2», tetto 6 a istanza, nessun alias", ISTANZE_ANTEPRIMA.every((i) => i.fonte === F && i.attiva && i.scoperta === "S2" && i.richiesteMassime === 6 && i.alias.length === 0));
  controlla("anteprima: NESSUN codice fiscale (mai indovinato), beneficiari vuoti, regione solo dove l'archivio la dà (altrimenti vuota)", ISTANZE_ANTEPRIMA.every((i) => i.ente.codiceFiscale === null && Object.keys(i.beneficiari).length === 0) && FCC.regione === "veneto" && ATM.regione === "lombardia" && istanzaDaHost("provinciaoristano.tuttogare.it")?.regione === null);
  const altre = [...ISTANZE_TUTTOGARE, ...ISTANZE_ASMECOMM].map((i) => i.host);
  controlla("nessun host in due fonti: l'anteprima non contiene istanze di TuttoGare né di ASMECOMM", !host.some((h) => altre.includes(h)));
  controlla("TuttoGare e ASMECOMM IDENTICHE: il giro di TuttoGare non legge l'anteprima, quello dell'anteprima solo le sue", istanzeAttiveTuttoGare().length === 5 && istanzeAttiveTuttoGare().every((i) => i.fonte === undefined) && istanzeAttiveAsmecomm().length === 1 && JSON.stringify(istanzeAttiveAnteprima().map((i) => i.host)) === JSON.stringify(host));
  controlla("lettore: riconosce le istanze di tutte e tre le fonti", ISTANZE_LETTORE_TUTTOGARE.length === 5 + 1 + 27);
  controlla("in attesa: le 14 vuote oggi (da ricontrollare), fuori da ogni fonte; le candidate D3 sono entrate nell'anteprima", ISTANZE_ANTEPRIMA_IN_ATTESA.length === 14 && ISTANZE_ANTEPRIMA_IN_ATTESA.every((h) => istanzaDaHost(h) === null) && ISTANZE_CANDIDATE_TUTTOGARE.length === 0 && ["atmspa", "usrc", "cucunion3", "cucentroterraidruntino", "cuccasarano"].every((h) => istanzaDaHost(`${h}.tuttogare.it`)?.fonte === F));
  controlla("limiti: 30 richieste a giro, pausa 3 s (server condiviso con le istanze visibili)", LIMITI_ANTEPRIMA_PREDEFINITI.richiesteMassime === 30 && LIMITI_ANTEPRIMA_PREDEFINITI.pausaMs === 3_000);
}

// ═════ B. identità ═════
function provaIdentita(): void {
  controlla("chiave «tuttogare_anteprima:<host>:<codice>»", chiaveGaraTuttoGare(ATM, "5188") === "tuttogare_anteprima:atmspa.tuttogare.it:5188" && idTuttoGareDaUrl("https://atmspa.tuttogare.it/gare/dettaglio.php?codice=5188") === "tuttogare_anteprima:atmspa.tuttogare.it:5188");
  controlla("le regole di PVL e TED non riconoscono i collegamenti dell'anteprima (nessun piattaforma_id fuori dai connettori)", idPiattaformaDaUrl("https://atmspa.tuttogare.it/gare/dettaglio.php?codice=5188") === null);
  controlla("TuttoGare visibile: la chiave non cambia («tuttogare:<host>:<codice>»)", idTuttoGareDaUrl("https://appalti.comune.roma.it/gare/dettaglio.php?codice=4321") === "tuttogare:appalti.comune.roma.it:4321");
}

// ═════ C. fonte nascosta in ogni punto ═════
function provaGuardie(): void {
  const tutte = Object.fromEntries(Object.values(VARIABILI_PRODUZIONE).map((v) => [v as string, "autorizzata"]));
  const sua = "RADAR_TUTTOGARE_ANTEPRIMA_PRODUZIONE";
  const altre = Object.fromEntries(Object.entries(tutte).filter(([k]) => k !== sua));
  controlla(
    `la SUA variabile ${sua}: staging sì; produzione solo dal deploy di produzione con «autorizzata»; senza (anche con tutte le altre) o in anteprima Vercel mai`,
    (FONTI_RADAR as readonly string[]).includes(F) && VARIABILI_PRODUZIONE[F] === sua && fonteAutorizzata(F, "importazione", STAGING).ok && fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, [sua]: "autorizzata" }).ok &&
      !fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, ...altre }).ok && !fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, VERCEL_ENV: "preview", ...tutte }).ok,
  );
  controlla("NASCOSTA dalla sua riga (0145: nascosta_ai_clienti = true); la regola delle fonti nascoste di base resta quella di 48A/48E (nessuna)", FONTI_NASCOSTE_PREDEFINITE.length === 0 && fontiNascosteDa([{ fonte: F, nascosta_ai_clienti: true }]).includes(F));
  const cron = (JSON.parse(leggi("vercel.json")) as { crons: { path: string; schedule: string }[] }).crons;
  controlla(
    "console, registro, cron e script dello staging: orari :15 (09:15, 13:15, 17:15 e 13:15 nel fine settimana), una riga cron, rotta e interruttore propri (spenti di base)",
    (FONTI_REGIONALI as readonly string[]).includes(F) && (FONTI_ESECUZIONI as readonly string[]).includes(F) && (FONTI_REGISTRO as readonly string[]).includes(F) && (FONTI_ACCENDIBILI as readonly string[]).includes(F) &&
      ORARI_GIRI[F].map((o) => `${o.ora}/${o.giorni}`).join() === "09:15/feriali,13:15/feriali,17:15/feriali,13:15/fine_settimana" && JSON.stringify(CRON_PROPOSTI[F]) === '["15 7,8,11,12,15,16 * * *"]' &&
      ROTTE_CRON[F] === "/api/cron/radar-tuttogare-anteprima" && INTERRUTTORI_CRON[F] === "RADAR_TUTTOGARE_ANTEPRIMA_CRON" && JSON.stringify(cron.filter((c) => c.path === ROTTE_CRON[F]).map((c) => c.schedule)) === JSON.stringify(CRON_PROPOSTI[F]),
  );
  const rotta = leggi("src/app/api/cron/radar-tuttogare-anteprima/route.ts");
  controlla("rotta cron: segreto, porta della SUA fonte, poi l'importatore con la sua fonte", rotta.indexOf("cronAutorizzato(") > 0 && rotta.indexOf("cronAutorizzato(") < rotta.indexOf(`portaGiroProgrammato("${F}"`) && rotta.indexOf(`portaGiroProgrammato("${F}"`) < rotta.indexOf(`eseguiImportazioneRegionale(createAdminClient(), "${F}"`));
  controlla("unione: come TuttoGare (precedenza delle piattaforme, sede dell'ente)", FONTI_UNITE.includes(F) && PRECEDENZA_FONTI[F] === PRECEDENZA_FONTI.tuttogare && SEDE_DELL_ENTE[F] === SEDE_DELL_ENTE.tuttogare);
  controlla("nomi e attribuzione per il cliente UGUALI a TuttoGare (mai il nome del software): la gara promossa non cambia testo", NOME_FONTE[F] === NOME_FONTE.tuttogare && NOME_FONTE_ESTESO[F] === NOME_FONTE_ESTESO.tuttogare && ATTRIBUZIONE_FONTE[F] === ATTRIBUZIONE_FONTE.tuttogare && ATTRIBUZIONE_ANTEPRIMA === ATTRIBUZIONE_FONTE.tuttogare && !/tuttogare/i.test(`${NOME_FONTE[F]} ${ATTRIBUZIONE_FONTE[F]}`));
  controlla("descrizione (BOZZA) con gli orari veri", descrizioneFonte(F).aggiornamento.startsWith("Giri previsti ") && descrizioneFonte(F).stato === "in_costruzione");
  const azioni = leggi("src/app/site-console/azioni/tender-intelligence.ts");
  const i = azioni.indexOf("export async function impostaVisibilitaFonte");
  const corpo = azioni.slice(i, azioni.indexOf("\n}\n", i));
  controlla(
    "console: «Mostra ai clienti» RIFIUTATO per l'anteprima PRIMA di leggere o scrivere il database («nascondi» sempre ammesso); la promozione è per istanza, nel codice",
    i > 0 && /fonte === "tuttogare_anteprima" && !nascosta/.test(corpo) && corpo.indexOf('fonte === "tuttogare_anteprima"') < corpo.indexOf("createAdminClient()"),
  );
}

// ═════ D. migrazione 0145 ═════
function provaMigrazione(): void {
  const sql = leggi("supabase/migrations/0145_radar_fonte_tuttogare_anteprima.sql");
  const istruzioni = sql.split("\n").filter((r) => !/^\s*--/.test(r)).join("\n");
  controlla(
    "0145 PROPOSTA: vincolo del registro ricavato da quello CORRENTE più «tuttogare_anteprima», riga spenta, NASCOSTA, semaforo 2099, «on conflict do nothing», transazione, controllo finale; nessuna istruzione distruttiva; niente su radar_procedure",
    /nuovi text\[\] := array\['tuttogare_anteprima'\]/.test(istruzioni) && istruzioni.includes("values ('tuttogare_anteprima', false, true, '2099-01-01T00:00:00Z')") && /on conflict \(fonte\) do nothing/.test(istruzioni) &&
      /^begin;$/m.test(istruzioni) && /^commit;$/m.test(istruzioni) && /raise exception '0145: il vincolo ricreato non ammette/.test(istruzioni) && /'''\(\[a-z0-9_\]\+\)'''/.test(istruzioni) &&
      !/\bdrop table\b|\bdelete\b|\btruncate\b|\bupdate\b/i.test(istruzioni) && !/radar_procedure\b|piattaforma_id/.test(istruzioni),
  );
  const conNuova = fs.readdirSync(path.join(radice, "supabase/migrations")).filter((f) => /tuttogare_anteprima/.test(fs.readFileSync(path.join(radice, "supabase/migrations", f), "utf8")));
  controlla("nessun'altra migrazione nomina «tuttogare_anteprima»", JSON.stringify(conNuova) === JSON.stringify(["0145_radar_fonte_tuttogare_anteprima.sql"]), conNuova);
}

// ═════ E. un giro col database in memoria (staging simulato, pagine sintetiche) ═════
const pagina = (corpo: string) => `<!DOCTYPE html><html lang="it"><head><title>Gare (prova sintetica)</title><link rel="preload" href="/font/StudioAmica.woff2" as="font"></head><body><header>Gare</header>${corpo}<footer>Ente sintetico</footer></body></html>`;
const scheda = (codice: number, oggetto: string, procedura: string) =>
  `<div class="col-md-6"><div class="card h-100"><div class="card-body"><span class="badge badge-primary">${procedura}</span> <span class="badge badge-info">Servizi</span>` +
  `<h5 class="card-title"><a href="/gare/dettaglio.php?codice=${codice}">${oggetto}</a></h5><p class="card-text">Scadenza: 15/12/2026 12:00</p>` +
  `<a class="btn btn-sm" href="/gare/dettaglio.php?codice=${codice}">Vedi dettagli</a></div></div></div>`;
const E = ETICHETTE_TUTTOGARE;
const dettaglio = (oggetto: string, cig = "") =>
  pagina(
    `<table class="dettaglio">${Object.entries({
      [E.oggetto]: oggetto,
      [E.procedura]: "Procedura aperta",
      [E.tipologia]: "Servizi",
      [E.importo]: "€ 80.000,00",
      ...(cig ? { [E.cig]: cig } : {}),
      [E.pubblicazione]: "25/11/2026",
      [E.scadenza]: "15/12/2026 12:00",
      [E.categorie]: "<ul><li>90911200 - Servizi di pulizia di edifici</li></ul>",
    })
      .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`)
      .join("")}</table><div class="referente">RUP: Persona Sintetica, rup@esempio.invalid</div>`,
  );
type Risposta = { stato?: number; testo: string };
function reteFinta(risposte: Record<string, Risposta>, richieste: string[]): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = String(url);
    richieste.push(u);
    const r = risposte[u] ?? { stato: 404, testo: "non trovata" };
    return { status: r.stato ?? 200, url: u, redirected: false, headers: new Headers({ "content-type": "text/html" }), text: async () => r.testo } as unknown as Response;
  }) as typeof fetch;
}
function mondo(): DbFinto {
  const db = new DbFinto();
  const altre = FONTI_ESECUZIONI.filter((f) => f !== F).map((f) => ({ fonte: f, attiva: f === "tuttogare", ultimo_successo_il: null, cursore: null, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: false, dati_aggiornati_al: null }));
  db.tabelle.radar_fonti_stato = [...altre, { fonte: F, attiva: true, ultimo_successo_il: null, cursore: null, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: true, dati_aggiornati_al: null }];
  // il trigger della 0120: radar_procedure.fonti = le fonti della provenienza
  db.dopoScrittura = (tabella) => {
    if (tabella !== "radar_procedure_fonti" && tabella !== "radar_procedure") return;
    for (const p of db.t("radar_procedure")) {
      const da = db.t("radar_procedure_fonti").filter((f) => f.procedura_id === p.id).map((f) => String(f.fonte));
      const prima = Array.isArray(p.fonti) ? (p.fonti as string[]) : [];
      const tutte = [...new Set([...prima, ...da])];
      if (tutte.length !== prima.length) p.fonti = tutte;
    }
  };
  // l'archivio: una gara PVL VISIBILE col CIG «PRVAN00001» (codice fiscale e regione della PVL)
  const g = leggiGaraTuttoGare(FCC, "999", leggiDettaglioTuttoGare(dettaglio("Servizio di pulizia (prova sintetica)", "PRVAN00001")), ADESSO);
  const base = rigaDaBandoRegionale(bandoDaTuttoGare(g as BandoTuttoGare, OGGI, F)!, ADESSO);
  const v: VersioneFonte = { fonte: "pvl", id: "PVL-SINTETICO-AN", giorno: "2026-11-20", istante: "2026-11-20T10:00:00.000Z", ted: null };
  const prov = Object.fromEntries(["scadenza", "oggetto", "ente", "url_documenti"].map((x) => [x, provenienzaDa(v)]));
  db.tabelle.radar_procedure = [{ ...base, id: "G-PVL", chiave: "pvl:PRV-AN-0001", piattaforma_id: null, sa_codice_fiscale: "00000000006", sa_regione: "veneto", oggetto: "Servizio di pulizia (avviso PVL sintetico)", url_documenti: "https://pvl.example.invalid/avviso", provenienza_campi: prov, unita_a: null, fonti: ["pvl"] } as Riga];
  db.tabelle.radar_lotti = [{ id: "L-PVL", procedura_id: "G-PVL", numero_lotto: "LOT-0001", cig: "PRVAN00001", oggetto: null, cpv_principale: null, cpv_tutti: [], valore_stimato: null, durata_mesi: null, scadenza_giorno: "2026-12-15", scadenza_offerte: "2026-12-15T11:00:00.000Z", scadenza_ora_indicata: true, scadenza_fonte: "PVL sintetica", url_documenti: "https://pvl.example.invalid/avviso" }];
  db.tabelle.radar_procedure_fonti = [{ id: "F-PVL", procedura_id: "G-PVL", fonte: "pvl", id_fonte: "PVL-SINTETICO-AN", id_procedura_fonte: "PVL-PROC-AN", url: "https://pvl.example.invalid/avviso", impronta: "pvl", rilevato_il: "2026-11-20T10:00:00Z" }];
  return db;
}
async function provaGiro(): Promise<void> {
  const db = mondo();
  const prima = JSON.stringify(db.t("radar_procedure").find((x) => x.id === "G-PVL"));
  // due istanze con gare, le altre 25 con la home vuota
  const risposte: Record<string, Risposta> = Object.fromEntries(ISTANZE_ANTEPRIMA.map((i) => [`https://${i.host}/`, { testo: pagina(`<div class="row"><p>Nessuna attività in corso</p></div>`) }]));
  risposte[`https://${FCC.host}/`] = { testo: pagina(`<div class="row">${scheda(2532, "Servizio di pulizia degli edifici comunali (prova sintetica)", "Aperta")}${scheda(2533, "Servizio di pulizia delle palestre (prova sintetica)", "Aperta")}${scheda(2534, "Fornitura di cancelleria (prova sintetica)", "Affidamento diretto / RDO")}</div>`) };
  risposte[`https://${FCC.host}/gare/dettaglio.php?codice=2532`] = { testo: dettaglio("Servizio di pulizia degli edifici comunali (prova sintetica)", "PRVAN00001") };
  risposte[`https://${FCC.host}/gare/dettaglio.php?codice=2533`] = { testo: dettaglio("Servizio di pulizia delle palestre (prova sintetica)") };
  risposte[`https://${ATM.host}/`] = { testo: pagina(`<div class="row">${scheda(5188, "Servizio di portierato (prova sintetica)", "Aperta")}</div>`) };
  risposte[`https://${ATM.host}/gare/dettaglio.php?codice=5188`] = { testo: dettaglio("Servizio di portierato e pulizia (prova sintetica)") };
  const r1: string[] = [];
  const g1 = await eseguiImportazioneRegionale(db as unknown as SupabaseClient, F, { env: STAGING, adesso: () => ADESSO, fetchFn: reteFinta(risposte, r1), origine: "script", limiti: { pausaMs: 2_000, tentativi: 1, richiesteMassime: 30 } });
  const gare = db.t("radar_procedure");
  const nuove = gare.filter((x) => String(x.chiave).startsWith(`${F}:`));
  const pvl = gare.find((x) => x.id === "G-PVL")!;
  controlla(
    "giro (tetto 30, 27 istanze): home in ordine dell'anagrafica fino al tetto, dettagli delle gare nuove; l'affidamento escluso dalla riga; mai documenti o allegati",
    g1.eseguita && !g1.errore && r1.length === 30 && r1.filter((u) => /dettaglio/.test(u)).length === 3 && (g1.statistiche.esclusi.affidamento ?? 0) === 1 && !r1.some((u) => /documenti|allegati/.test(u)),
    g1.eseguita ? { errore: g1.errore, richieste: r1.length, esclusi: g1.statistiche.esclusi } : g1,
  );
  controlla(
    "2 gare nuove «tuttogare_anteprima:<host>:<codice>» con piattaforma_id vuoto e la regione dell'istanza; la gara col CIG della PVL UNITA alla gara PVL",
    nuove.length === 2 && nuove.every((x) => x.piattaforma_id === null) && nuove.some((x) => x.chiave === `${F}:${FCC.host}:2533` && x.sa_regione === "veneto") && nuove.some((x) => x.chiave === `${F}:${ATM.host}:5188` && x.sa_regione === "lombardia") && (pvl.fonti as string[]).includes(F),
    nuove.map((x) => [x.chiave, x.sa_regione]),
  );
  const dopoPvl = { ...pvl } as Record<string, unknown>;
  delete dopoPvl.fonti;
  const primaPvl = JSON.parse(prima) as Record<string, unknown>;
  delete primaPvl.fonti;
  controlla("unione con la gara VISIBILE: SOLO provenienza (fonte nascosta): nessun campo della gara PVL cambia", JSON.stringify(dopoPvl) === JSON.stringify(primaPvl) && g1.eseguita && g1.statistiche.nonApplicateNascosta === 1, g1.eseguita ? { nonApplicate: g1.statistiche.nonApplicateNascosta, prima: primaPvl, dopo: dopoPvl } : g1);
  controlla("nessuna email, nessuna riga notificabile, nessun dato dei referenti", db.t("omnia_ai_radar_eventi").length === 0 && !db.t("radar_aggiornamenti").some((x) => x.notificabile === true) && !JSON.stringify(db.tabelle.radar_procedure).includes("esempio.invalid"));
  const riga = (f: string) => db.t("radar_fonti_stato").find((x) => x.fonte === f) as { cursore: Record<string, unknown> | null };
  controlla("cursore e turni nella riga dell'anteprima; la riga di TuttoGare (visibile) non si tocca; nessuna provenienza «tuttogare»", !!riga(F).cursore?.tuttogare && !!riga(F).cursore?.tuttogare_turni && riga("tuttogare").cursore === null && !db.t("radar_procedure_fonti").some((x) => x.fonte === "tuttogare"));
  controlla("nessuna richiesta alla rete vera in tutta la verifica", richiesteDiRete === 0, richiesteDiRete);
}

async function principale(): Promise<void> {
  provaAnagrafica();
  provaIdentita();
  provaGuardie();
  provaMigrazione();
  await provaGiro();
}
principale()
  .catch((e) => falliti.push(`eccezione: ${e instanceof Error ? e.stack ?? e.message : String(e)}`))
  .finally(() => {
    console.log(`Verifica della fonte «tuttogare_anteprima» (quarantena delle istanze TuttoGare nuove): ${ok} ok, ${falliti.length} falliti`);
    for (const f of falliti) console.log(`  FALLITO: ${f}`);
    process.exit(falliti.length ? 1 : 0);
  });
