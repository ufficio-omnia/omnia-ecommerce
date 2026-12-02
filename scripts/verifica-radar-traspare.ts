// Verifica del connettore Traspare «SOLO ELENCO» (Fase 2, decisione dell'utente del 01/12: PEC inviata, responsabilità assunta; fonte
// NASCOSTA, 0146). Tutti i dati sono [SINTETICI] (pagine HTML inventate con la forma della ricognizione T1 del 01/12: schede
// «article.tender-card», pagine «?page=N&status=2»; enti, CIG e persone di prova); nessuna rete (fetch vietato), database in memoria.
//   A. lettura dell'elenco: campi della scheda, pagine collegate, MAI il nome del RUP;
//   B. campi: scadenza con il fuso di Roma, opportunità dal tipo di procedura (mai indovinate), ente da «Indetta da»;
//   C. indirizzi ammessi: SOLO l'elenco «in corso» (mai dettagli, documenti, accesso);
//   D. lettore: pagine in ordine fino all'ultima, tetto dell'istanza e del giro, pagina ripetuta, rotazione;
//   E. fonte nascosta in ogni punto e migrazione 0146;
//   F. un giro col database in memoria: gare nuove nascoste, unione per CIG solo di provenienza, nessuna email.
// Uso: npx tsx scripts/verifica-radar-traspare.ts → codice 0 se passa.
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTRIBUZIONE_TRASPARE,
  ISTANZE_CANDIDATE_TRASPARE,
  ISTANZE_TRASPARE,
  LIMITI_TRASPARE_PREDEFINITI,
  enteTraspare,
  istanzaTrasparaDaHost,
  istanzeAttiveTraspare,
  leggiElencoTraspare,
  leggiGaraTraspare,
  opportunitaTraspare,
  percorsoAmmessoTraspare,
  scadenzaTraspare,
  sembraElencoTraspare,
  urlElencoTraspare,
  type BandoTraspare,
} from "../src/lib/radar/fonti/traspare-calcoli";
import { LettoreTraspare } from "../src/lib/radar/fonti/traspare";
import { SessioneFonte, ErroreFonte } from "../src/lib/radar/fonti/sessione-fonte";
import { ordinePerTurno, turniTuttoGare, aggiornaTurniTuttoGare } from "../src/lib/radar/fonti/tuttogare-calcoli";
import { idPiattaformaDaUrl } from "../src/lib/radar/fonti/piattaforme-calcoli";
import { FONTI_RADAR, VARIABILI_PRODUZIONE, fonteAutorizzata } from "../src/lib/radar/ambiente";
import { FONTI_REGIONALI, bandoDaTraspare, rigaDaBandoRegionale } from "../src/lib/radar/importa-regionali-calcoli";
import { FONTI_ESECUZIONI, FONTI_REGISTRO } from "../src/lib/radar/esecuzioni-calcoli";
import { FONTI_ACCENDIBILI } from "./c8/accendi-regionale-staging";
import { CRON_PROPOSTI, INTERRUTTORI_CRON, ORARI_GIRI, ROTTE_CRON } from "../src/lib/radar/programmazione-calcoli";
import { FONTI_UNITE, PRECEDENZA_FONTI, SEDE_DELL_ENTE, provenienzaDa, type VersioneFonte } from "../src/lib/radar/unione-calcoli";
import { ATTRIBUZIONE_FONTE, NOME_FONTE } from "../src/lib/radar/fonti-gara-calcoli";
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
const F = "traspare" as const;
const GAR = istanzaTrasparaDaHost("centralecommittenzagarlasco.traspare.com")!;
const MON = istanzaTrasparaDaHost("montedoro.traspare.com")!;

// ───── pagine [SINTETICHE] con la forma della ricognizione T1 ─────
const scheda = (id: number, procedura: string, scadenza: string, oggetto: string, extra: { cig?: string; indetta?: string; importo?: string; stato?: string } = {}) =>
  `<article class="tender-card panel-public"><div class="tender-card__top"><div class="tender-card__top-left"><span class="tender-card__label">
    ${procedura}
      -
      <span class="tender-card__deadline">
        SCADENZA: ${scadenza}
      </span>
  </span></div></div><div class="tender-card__body"><h2 class="card__title" style=""><a href="/announcements/${id}">
    ${oggetto}
  </a></h2><span class="tender-card__pill tender-card__pill--status ">${extra.stato ?? "Aperta"}</span>
  <div><b>Criterio di aggiudicazione:</b> Offerta Economica Più Vantaggiosa</div>
  ${extra.cig === undefined ? "" : `<div><b>CIG:</b> ${extra.cig}</div>`}
  <div><b>Indetta da:</b> ${extra.indetta ?? "Ufficio Gare -&gt; Comune di Provasintetica -&gt; Settore Tecnico"}</div>
  <div class="tender-card__meta row"><div class="col-md-6 col-sm-12"><div class="tender-card__box"><strong>Importo totale di gara</strong><br>
    ${extra.importo ?? "€ 179.233,93"}
  </div></div><div class="col-md-6 col-sm-12"><div class="tender-card__box"><strong>R.U.P.</strong><br>
    Dott. Persona Sintetica
  </div></div></div><a class="card__more" href="/announcements/${id}">LEGGI DI PIÙ <span>→</span></a></div></article>`;
const elenco = (schede: string, pagine: number[] = []) =>
  `<!DOCTYPE html><html lang="it"><head><title>Ente di prova - Bandi di Gara</title><link href="https://aws-assets1.traspare.com/assets/idea_application.css"></head><body>` +
  `<nav><a href="/announcements?status=2&reset=true">Gare e Procedure in Corso</a> <a href="/announcements/999">Notizia</a> <a href="/documents">Documenti</a> <a href="/users/sign_in">Accedi</a></nav>` +
  `<h1>Gare e Procedure in Corso</h1><div class="row"><div class="col-md-12">${schede}</div></div>` +
  `<ul class="pagination">${pagine.map((n) => `<li><a href="/announcements?page=${n}&amp;status=2">${n}</a></li>`).join("")}</ul><footer>Copyright © L&amp;G Solution</footer></body></html>`;

// ═════ A. lettura dell'elenco ═════
function provaLettura(): void {
  const h = elenco(scheda(101, "PROCEDURA APERTA", "14/01/2027 12:00 - Europe/Rome", "Servizio di pulizia degli edifici comunali (prova sintetica)", { cig: "PRVTR00001" }) + scheda(102, "PROCEDURA NEGOZIATA CON ALMENO 5 INVITI", "30/12/2026 12:00 - Europe/Rome", "Servizio di vigilanza (prova sintetica)"), [2, 3]);
  const { schede, pagine } = leggiElencoTraspare(h);
  const s = schede[0];
  controlla("elenco: 2 schede, pagine collegate [2, 3], riconosciuto come elenco Traspare", schede.length === 2 && JSON.stringify(pagine) === "[2,3]" && sembraElencoTraspare(h), { schede, pagine });
  controlla(
    "scheda: id, procedura, scadenza, oggetto, stato, criterio, CIG, «Indetta da», importo",
    s.id === "101" && s.procedura === "PROCEDURA APERTA" && s.scadenza === "14/01/2027 12:00 - Europe/Rome" && s.oggetto === "Servizio di pulizia degli edifici comunali (prova sintetica)" && s.stato === "Aperta" && s.criterio === "Offerta Economica Più Vantaggiosa" && s.cig === "PRVTR00001" && s.indettaDa === "Ufficio Gare -> Comune di Provasintetica -> Settore Tecnico" && s.importo === "€ 179.233,93",
    s,
  );
  controlla("MAI il nome del RUP (dato personale) nelle schede lette", !JSON.stringify(schede).includes("Persona Sintetica") && !JSON.stringify(schede).includes("R.U.P."));
  controlla("una pagina senza titolo dell'elenco o senza impronta non è un elenco Traspare", !sembraElencoTraspare("<html><body>Verifica di sicurezza</body></html>") && !sembraElencoTraspare(elenco("").replace("Gare e Procedure in Corso", "Accedi").replace("Gare e Procedure in Corso", "")));
}

// ═════ B. campi ═════
function provaCampi(): void {
  const s1 = scadenzaTraspare("14/01/2027 12:00 - Europe/Rome");
  const s2 = scadenzaTraspare("14/01/2027 12:00 - Europe/London");
  const s3 = scadenzaTraspare("14/01/2027");
  controlla("scadenza: fuso di Roma → istante (11:00 UTC d'inverno); altro fuso → solo il giorno; senza ora → solo il giorno (mai presunta)", s1?.iso === "2027-01-14T11:00:00.000Z" && s1.oraIndicata && s2?.iso === null && s2.giorno === "2027-01-14" && !s2.oraIndicata && s3?.iso === null && s3?.giorno === "2027-01-14", { s1, s2, s3 });
  const o = (p: string, ogg = "Servizio di pulizia") => opportunitaTraspare(p, ogg)?.tipo ?? null;
  controlla(
    "opportunità: aperta, ristretta, negoziata con bando o da avviso → bando; negoziate senza bando o con inviti, RdO, confronto competitivo → riservata; affidamenti → affidamento; sistema dinamico → qualificazione; sconosciuta → null",
    o("PROCEDURA APERTA") === "bando" && o("Procedura Ristretta") === "bando" && o("Negoziata con previa pubblicazione del bando") === "bando" && o("Procedura negoziata derivante da avvisi con cui si indice la gara") === "bando" &&
      o("PROCEDURA NEGOZIATA SENZA PUBBLICAZIONE DI UN BANDO") === "riservata" && o("Procedura Negoziata con almeno 10 inviti (previa indagine di mercato)") === "riservata" && o("RdO - Per indagine di mercato / richiesta di preventivo") === "riservata" &&
      o("Confronto competitivo in adesione ad accordo quadro/convenzione") === "riservata" && o("Affidamento Diretto") === "affidamento_diretto" && o("Affidamento diretto a società in house") === "affidamento_diretto" &&
      o("Sistema dinamico di acquisizione") === "sistema_qualificazione" && o("Procedura ai sensi dei regolamenti degli organi costituzionali") === null && o("Procedura selettiva ex art 238 c.7, d.lgs. 163/2006") === null,
  );
  controlla("candidatura dichiarata nell'oggetto di una negoziata, RdO o affidamento → la candidatura (come le altre fonti)", o("Procedura negoziata senza pubblicazione di un bando", "Avviso di indagine di mercato per il servizio di pulizia") === "indagine_mercato" && o("RdO - Per manifestazione di interesse", "Manifestazione di interesse per il servizio di pulizia") === "manifestazione_interesse" && o("Affidamento Diretto", "Avviso esplorativo per il servizio di pulizia") === "manifestazione_interesse");
  controlla(
    "ente da «Indetta da»: il primo anello che è un ente; senza, l'ente titolare; nomi tutti maiuscoli resi leggibili; mai un codice fiscale",
    enteTraspare(GAR, "Ufficio Protocollo -> Comune di Lauro -> Ufficio Tecnico").denominazione === "Comune di Lauro" && enteTraspare(GAR, "Ufficio Protocollo -> Comune di Lauro -> Ufficio Tecnico").comune === "Lauro" &&
      enteTraspare(GAR, "CUC - Centrale di Committenza").denominazione === GAR.nome && enteTraspare(GAR, "COMUNE DI GARLASCO").denominazione === "Comune di Garlasco" && enteTraspare(GAR, "COMUNE DI GARLASCO").comune === "Garlasco" && enteTraspare(GAR, null).denominazione === GAR.nome,
    [enteTraspare(GAR, "COMUNE DI GARLASCO")],
  );
}

// ═════ C. indirizzi ═════
function provaIndirizzi(): void {
  controlla("elenco: pagina 1 «/announcements?status=2» (senza reset), pagina N «?page=N&status=2»", urlElencoTraspare(GAR) === "https://centralecommittenzagarlasco.traspare.com/announcements?status=2" && urlElencoTraspare(GAR, 3) === "https://centralecommittenzagarlasco.traspare.com/announcements?page=3&status=2" && urlElencoTraspare(GAR, 0) === null);
  controlla(
    "ammessi SOLO gli elenchi «in corso» dell'istanza: mai dettagli, documenti, accesso, reset, altri host, http",
    percorsoAmmessoTraspare(urlElencoTraspare(GAR)!, GAR) && percorsoAmmessoTraspare(urlElencoTraspare(GAR, 7)!, GAR) &&
      ["https://centralecommittenzagarlasco.traspare.com/announcements/47", "https://centralecommittenzagarlasco.traspare.com/documents", "https://centralecommittenzagarlasco.traspare.com/users/sign_in", "https://centralecommittenzagarlasco.traspare.com/announcements?status=2&reset=true", "https://centralecommittenzagarlasco.traspare.com/announcements?status=3", "https://montedoro.traspare.com/announcements?status=2", "http://centralecommittenzagarlasco.traspare.com/announcements?status=2", "https://centralecommittenzagarlasco.traspare.com/market_surveys"].every((u) => !percorsoAmmessoTraspare(u, GAR)),
  );
  controlla("le regole di PVL e TED non riconoscono i collegamenti Traspare (nessun piattaforma_id)", idPiattaformaDaUrl("https://centralecommittenzagarlasco.traspare.com/announcements/47") === null);
  controlla(
    "anagrafica: 3 istanze di T1 e 30 di T3 (02/12), host *.traspare.com unici, regioni solo dall'archivio, 20 host in attesa FUORI, nessun host fuori elenco riconosciuto",
    ISTANZE_TRASPARE.length === 33 && istanzeAttiveTraspare().length === 33 && new Set(ISTANZE_TRASPARE.map((i) => i.host)).size === 33 && ISTANZE_TRASPARE.every((i) => /^[a-z0-9-]+.traspare.com$/.test(i.host)) &&
      ISTANZE_TRASPARE.filter((i) => i.scoperta === "T1").length === 3 && ISTANZE_TRASPARE.filter((i) => i.scoperta === "T3").length === 30 && ISTANZE_TRASPARE.slice(0, 3).every((i) => i.scoperta === "T1" && i.multiEnte) &&
      GAR.regione === "lombardia" && MON.regione === "puglia" && istanzaTrasparaDaHost("maeci.traspare.com")?.regione === "lazio" && istanzaTrasparaDaHost("maeci.traspare.com")?.multiEnte === false &&
      ISTANZE_CANDIDATE_TRASPARE.length === 20 && ISTANZE_CANDIDATE_TRASPARE.every((h) => istanzaTrasparaDaHost(h) === null) && istanzaTrasparaDaHost("traspare.com.esempio.invalid") === null && !ISTANZE_TRASPARE.some((i) => /&#|&amp;/.test(i.nome)),
  );
  controlla("limiti (02/12): 30 richieste a giro, pausa 4 s; 10 pagine per istanza (la CUC Montedoro ne aveva 7)", LIMITI_TRASPARE_PREDEFINITI.richiesteMassime === 30 && LIMITI_TRASPARE_PREDEFINITI.pausaMs === 4_000 && ISTANZE_TRASPARE.every((i) => i.pagineMassime === 10));
}

// ═════ D. lettore ═════
type Risposta = { stato?: number; testo: string; url?: string };
function reteFinta(risposte: Record<string, Risposta>, richieste: string[]): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = String(url);
    richieste.push(u);
    const r = risposte[u] ?? { stato: 404, testo: "non trovata" };
    return { status: r.stato ?? 200, url: r.url ?? u, redirected: false, headers: new Headers({ "content-type": "text/html" }), text: async () => r.testo } as unknown as Response;
  }) as typeof fetch;
}
const sessione = (fetchFn: typeof fetch, richiesteMassime = 20) => new SessioneFonte("Traspare", { pausaMs: 0, timeoutMs: 5_000, tentativi: 1, richiesteMassime }, fetchFn);
const pag = (i: { host: string }, n: number) => (n === 1 ? `https://${i.host}/announcements?status=2` : `https://${i.host}/announcements?page=${n}&status=2`);
function risposteMontedoro(pagine: number): Record<string, Risposta> {
  const tutte = Array.from({ length: pagine }, (_, k) => k + 2).filter((n) => n <= pagine);
  return Object.fromEntries(Array.from({ length: pagine }, (_, k) => [pag(MON, k + 1), { testo: elenco(scheda(500 + k, "PROCEDURA APERTA", "14/01/2027 12:00 - Europe/Rome", `Servizio di pulizia lotto ${k + 1} (prova sintetica)`), tutte) }]));
}
async function provaLettore(): Promise<void> {
  const r1: string[] = [];
  const l1 = await new LettoreTraspare(sessione(reteFinta(risposteMontedoro(3), r1))).leggiIstanze([MON]);
  controlla("lettore: pagine 1, 2, 3 in ordine, poi basta (ultima pagina); istanza completa; 3 schede", JSON.stringify(r1) === JSON.stringify([pag(MON, 1), pag(MON, 2), pag(MON, 3)]) && l1.istanze[0].completa && l1.istanze[0].schede.length === 3 && l1.errori.length === 0, r1);
  const r2: string[] = [];
  const l2 = await new LettoreTraspare(sessione(reteFinta(risposteMontedoro(12), r2))).leggiIstanze([MON]);
  const r7: string[] = [];
  const l7 = await new LettoreTraspare(sessione(reteFinta(risposteMontedoro(7), r7))).leggiIstanze([MON]);
  controlla("7 pagine (come Montedoro in T1): tutte lette, istanza completa", r7.length === 7 && l7.istanze[0].completa && l7.istanze[0].schede.length === 7, r7.length);
  controlla("tetto dell'istanza (10 pagine): si ferma alla decima, istanza NON completa (resta davanti al giro dopo)", r2.length === 10 && !l2.istanze[0].completa && l2.incomplete === 1, r2.length);
  const r3: string[] = [];
  const l3 = await new LettoreTraspare(sessione(reteFinta({ ...risposteMontedoro(3), [pag(GAR, 1)]: { testo: elenco(scheda(47, "PROCEDURA APERTA", "14/01/2027 12:00 - Europe/Rome", "Servizio di pulizia (prova sintetica)")) } }, r3), 2)).leggiIstanze([MON, GAR]);
  controlla("tetto del giro (2): la seconda istanza aspetta il turno, NON è un errore", r3.length === 2 && l3.inAttesa.join() === GAR.host && l3.errori.length === 0, { r3, attesa: l3.inAttesa });
  const ripetuta: Record<string, Risposta> = { [pag(MON, 1)]: { testo: elenco(scheda(500, "PROCEDURA APERTA", "14/01/2027 12:00 - Europe/Rome", "Servizio di pulizia (prova sintetica)"), [2]) }, [pag(MON, 2)]: { testo: elenco(scheda(500, "PROCEDURA APERTA", "14/01/2027 12:00 - Europe/Rome", "Servizio di pulizia (prova sintetica)"), [2, 3]) } };
  const l4 = await new LettoreTraspare(sessione(reteFinta(ripetuta, []))).leggiIstanze([MON]);
  controlla("pagina uguale alla precedente: ci si ferma (paginazione non riconosciuta), istanza non completa", l4.istanze[0].paginaRipetuta && !l4.istanze[0].completa);
  const sospende = async (r: Risposta) => {
    try {
      await new LettoreTraspare(sessione(reteFinta({ [pag(MON, 1)]: r }, []))).leggiIstanze([MON]);
      return false;
    } catch (e) {
      return e instanceof ErroreFonte && e.sospendi;
    }
  };
  controlla("sospensione di tutta la fonte: pagina senza l'elenco (verifica anti-robot), 403, 429", (await sospende({ testo: "<html><body>Verifica di sicurezza traspare</body></html>" })) && (await sospende({ stato: 403, testo: "vietato" })) && (await sospende({ stato: 429, testo: "troppe" })));
  const r5: string[] = [];
  const l5 = await new LettoreTraspare(sessione(reteFinta({ [pag(MON, 1)]: { testo: elenco(""), url: "https://altro.esempio.invalid/" }, [pag(GAR, 1)]: { testo: elenco("") } }, r5))).leggiIstanze([MON, GAR]);
  controlla("reindirizzamento verso un altro host: quell'istanza non si legge (errore), le altre sì", l5.errori.length === 1 && l5.errori[0].host === MON.host && l5.istanze.length === 1 && l5.istanze[0].istanza.host === GAR.host);
  const t0 = turniTuttoGare(null, ISTANZE_TRASPARE, ADESSO);
  const t1 = aggiornaTurniTuttoGare(t0, [GAR.host], ISTANZE_TRASPARE, ADESSO);
  controlla("rotazione condivisa con TuttoGare: le istanze servite vanno in fondo", ordinePerTurno(ISTANZE_TRASPARE, t1).map((i) => i.host).join() === ISTANZE_TRASPARE.filter((i) => i !== GAR).map((i) => i.host).concat(GAR.host).join());
  controlla("in tutta la prova del lettore solo elenchi «in corso», mai dettagli né documenti", [...r1, ...r2, ...r3, ...r5].every((u) => /\/announcements\?(page=\d+&)?status=2$/.test(u)));
}

// ═════ E. fonte nascosta e migrazione 0146 ═════
function provaGuardie(): void {
  const tutte = Object.fromEntries(Object.values(VARIABILI_PRODUZIONE).map((v) => [v as string, "autorizzata"]));
  const sua = "RADAR_TRASPARE_PRODUZIONE";
  const altre = Object.fromEntries(Object.entries(tutte).filter(([k]) => k !== sua));
  controlla(
    `la SUA variabile ${sua}: staging sì; produzione solo dal deploy di produzione con «autorizzata»; senza o in anteprima Vercel mai`,
    (FONTI_RADAR as readonly string[]).includes(F) && VARIABILI_PRODUZIONE[F] === sua && fonteAutorizzata(F, "importazione", STAGING).ok && fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, [sua]: "autorizzata" }).ok && !fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, ...altre }).ok && !fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, VERCEL_ENV: "preview", ...tutte }).ok,
  );
  const cron = (JSON.parse(leggi("vercel.json")) as { crons: { path: string; schedule: string }[] }).crons;
  controlla(
    "console, registro, cron e script dello staging: orari 10:40, 14:40, 18:40 (feriali) e 14:40 (fine settimana), una riga cron, rotta e interruttore propri",
    (FONTI_REGIONALI as readonly string[]).includes(F) && (FONTI_ESECUZIONI as readonly string[]).includes(F) && (FONTI_REGISTRO as readonly string[]).includes(F) && (FONTI_ACCENDIBILI as readonly string[]).includes(F) &&
      ORARI_GIRI[F].map((o) => `${o.ora}/${o.giorni}`).join() === "10:40/feriali,14:40/feriali,18:40/feriali,14:40/fine_settimana" && JSON.stringify(CRON_PROPOSTI[F]) === '["40 8,9,12,13,16,17 * * *"]' &&
      ROTTE_CRON[F] === "/api/cron/radar-traspare" && INTERRUTTORI_CRON[F] === "RADAR_TRASPARE_CRON" && JSON.stringify(cron.filter((c) => c.path === ROTTE_CRON[F]).map((c) => c.schedule)) === JSON.stringify(CRON_PROPOSTI[F]),
  );
  const rotta = leggi("src/app/api/cron/radar-traspare/route.ts");
  controlla("rotta cron: segreto, porta della SUA fonte, poi l'importatore", rotta.indexOf("cronAutorizzato(") > 0 && rotta.indexOf("cronAutorizzato(") < rotta.indexOf(`portaGiroProgrammato("${F}"`) && rotta.indexOf(`portaGiroProgrammato("${F}"`) < rotta.indexOf(`eseguiImportazioneRegionale(createAdminClient(), "${F}"`));
  controlla("unione: come le altre piattaforme; nomi e attribuzione per il cliente SENZA il nome del software", FONTI_UNITE.includes(F) && PRECEDENZA_FONTI[F] === PRECEDENZA_FONTI.tuttogare && SEDE_DELL_ENTE[F] === true && NOME_FONTE[F] === "Piattaforma dell'ente" && ATTRIBUZIONE_FONTE[F] === ATTRIBUZIONE_TRASPARE && !/traspare/i.test(`${NOME_FONTE[F]} ${ATTRIBUZIONE_FONTE[F]}`));
  controlla("descrizione (BOZZA) con gli orari veri", descrizioneFonte(F).aggiornamento.startsWith("Giri previsti ") && descrizioneFonte(F).stato === "in_costruzione");
  const sql = leggi("supabase/migrations/0146_radar_fonte_traspare.sql");
  const istruzioni = sql.split("\n").filter((r) => !/^\s*--/.test(r)).join("\n");
  controlla(
    "0146 PROPOSTA: vincolo ricavato da quello CORRENTE più «traspare», riga spenta, NASCOSTA, semaforo 2099, idempotente, transazione, controllo finale; nulla di distruttivo",
    /nuovi text\[\] := array\['traspare'\]/.test(istruzioni) && istruzioni.includes("values ('traspare', false, true, '2099-01-01T00:00:00Z')") && /on conflict \(fonte\) do nothing/.test(istruzioni) && /^begin;$/m.test(istruzioni) && /^commit;$/m.test(istruzioni) &&
      /raise exception '0146: il vincolo ricreato non ammette/.test(istruzioni) && !/\bdrop table\b|\bdelete\b|\btruncate\b|\bupdate\b/i.test(istruzioni) && !/radar_procedure\b|piattaforma_id/.test(istruzioni),
  );
}

// ═════ F. un giro col database in memoria ═════
function mondo(): DbFinto {
  const db = new DbFinto();
  const altre = FONTI_ESECUZIONI.filter((f) => f !== F).map((f) => ({ fonte: f, attiva: false, ultimo_successo_il: null, cursore: null, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: false, dati_aggiornati_al: null }));
  db.tabelle.radar_fonti_stato = [...altre, { fonte: F, attiva: true, ultimo_successo_il: null, cursore: null, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: true, dati_aggiornati_al: null }];
  db.dopoScrittura = (tabella) => {
    if (tabella !== "radar_procedure_fonti" && tabella !== "radar_procedure") return;
    for (const p of db.t("radar_procedure")) {
      const da = db.t("radar_procedure_fonti").filter((f) => f.procedura_id === p.id).map((f) => String(f.fonte));
      const prima = Array.isArray(p.fonti) ? (p.fonti as string[]) : [];
      const tutte = [...new Set([...prima, ...da])];
      if (tutte.length !== prima.length) p.fonti = tutte;
    }
  };
  const s = leggiElencoTraspare(elenco(scheda(9, "PROCEDURA APERTA", "15/12/2026 12:00 - Europe/Rome", "Servizio di pulizia (prova sintetica)", { cig: "PRVTR00009" }))).schede[0];
  const base = rigaDaBandoRegionale(bandoDaTraspare(leggiGaraTraspare(GAR, s, ADESSO) as BandoTraspare, OGGI)!, ADESSO);
  const v: VersioneFonte = { fonte: "pvl", id: "PVL-SINTETICO-TR", giorno: "2026-11-20", istante: "2026-11-20T10:00:00.000Z", ted: null };
  const prov = Object.fromEntries(["scadenza", "oggetto", "ente", "url_documenti"].map((x) => [x, provenienzaDa(v)]));
  db.tabelle.radar_procedure = [{ ...base, id: "G-PVL", chiave: "pvl:PRV-TR-0001", piattaforma_id: null, sa_codice_fiscale: "00000000007", sa_regione: "lombardia", oggetto: "Servizio di pulizia (avviso PVL sintetico)", url_documenti: "https://pvl.example.invalid/avviso", provenienza_campi: prov, unita_a: null, fonti: ["pvl"] } as Riga];
  db.tabelle.radar_lotti = [{ id: "L-PVL", procedura_id: "G-PVL", numero_lotto: "LOT-0001", cig: "PRVTR00001", oggetto: null, cpv_principale: null, cpv_tutti: [], valore_stimato: null, durata_mesi: null, scadenza_giorno: "2027-01-14", scadenza_offerte: "2027-01-14T11:00:00.000Z", scadenza_ora_indicata: true, scadenza_fonte: "PVL sintetica", url_documenti: "https://pvl.example.invalid/avviso" }];
  db.tabelle.radar_procedure_fonti = [{ id: "F-PVL", procedura_id: "G-PVL", fonte: "pvl", id_fonte: "PVL-SINTETICO-TR", id_procedura_fonte: "PVL-PROC-TR", url: "https://pvl.example.invalid/avviso", impronta: "pvl", rilevato_il: "2026-11-20T10:00:00Z" }];
  return db;
}
async function provaGiro(): Promise<void> {
  const db = mondo();
  const prima = JSON.parse(JSON.stringify(db.t("radar_procedure").find((x) => x.id === "G-PVL"))) as Record<string, unknown>;
  const risposte: Record<string, Risposta> = {
    [pag(GAR, 1)]: { testo: elenco(scheda(47, "PROCEDURA APERTA", "14/01/2027 12:00 - Europe/Rome", "Servizio di pulizia degli edifici comunali (prova sintetica)", { cig: "PRVTR00001" }) + scheda(48, "PROCEDURA NEGOZIATA SENZA PUBBLICAZIONE DI UN BANDO", "30/12/2026 12:00 - Europe/Rome", "Servizio di vigilanza (prova sintetica)")) },
    [pag(MON, 1)]: { testo: elenco(scheda(31394, "PROCEDURA APERTA", "11/01/2027 12:00 - Europe/Rome", "Servizio di pulizia e custodia degli immobili comunali (prova sintetica)", { indetta: "Comune di Provasintetica -&gt; Settore VI" }), [2]) },
    [pag(MON, 2)]: { testo: elenco(scheda(31234, "Affidamento Diretto", "30/12/2026 12:00 - Europe/Rome", "Fornitura di cancelleria (prova sintetica)"), [2]) },
    [`https://suaprovinciaavellino.traspare.com/announcements?status=2`]: { testo: elenco(scheda(1280, "PROCEDURA APERTA", "29/12/2026 09:00 - Europe/Rome", "Lavori di rifacimento della strada provinciale (prova sintetica)")) },
  };
  // le altre 30 istanze (T3) con l'elenco valido e vuoto
  for (const i of ISTANZE_TRASPARE.slice(3)) risposte[pag(i, 1)] = { testo: elenco("") };
  const r1: string[] = [];
  const g1 = await eseguiImportazioneRegionale(db as unknown as SupabaseClient, F, { env: STAGING, adesso: () => ADESSO, fetchFn: reteFinta(risposte, r1), origine: "script", limiti: { pausaMs: 2_000, tentativi: 1, richiesteMassime: 30 } });
  const gare = db.t("radar_procedure");
  const nuove = gare.filter((x) => String(x.chiave).startsWith("traspare:"));
  const pvl = gare.find((x) => x.id === "G-PVL")!;
  controlla(
    "giro (tetto 30, 33 istanze a turno): le 4 pagine delle istanze di T1 e le prime 26 delle altre, le ultime 4 al turno dopo SENZA errore; nessun dettaglio; esclusi negoziata (riservata), affidamento e lavori fuori settore",
    g1.eseguita && !g1.errore && r1.length === 30 && r1.slice(0, 4).every((u) => ISTANZE_TRASPARE.slice(0, 3).some((i) => u.includes(i.host))) && !g1.allarmi.includes("istanza_non_letta") && r1.every((u) => /announcements\?(page=\d+&)?status=2$/.test(u)) && g1.statistiche.esclusi.riservata === 1 && g1.statistiche.esclusi.affidamento === 1 && (g1.statistiche.esclusi.fuori_settore ?? 0) + (Object.entries(g1.statistiche.esclusi).filter(([k]) => k.startsWith("esclusa_per_oggetto")).reduce((n, [, v]) => n + Number(v), 0)) === 1,
    g1.eseguita ? { r1, esclusi: g1.statistiche.esclusi, errore: g1.errore } : g1,
  );
  controlla(
    "1 gara nuova «traspare:<host>:<id>» (piattaforma_id vuoto, regione dell'istanza, ente da «Indetta da», collegamento al dettaglio pubblico) e la gara col CIG della PVL UNITA alla gara PVL",
    nuove.length === 1 && nuove[0].chiave === `traspare:${MON.host}:31394` && nuove[0].piattaforma_id === null && nuove[0].sa_regione === "puglia" && nuove[0].sa_denominazione === "Comune di Provasintetica" && nuove[0].url_documenti === `https://${MON.host}/announcements/31394` && (pvl.fonti as string[]).includes(F),
    nuove.map((x) => [x.chiave, x.sa_regione, x.sa_denominazione, x.url_documenti]),
  );
  const dopo = { ...pvl } as Record<string, unknown>;
  delete dopo.fonti;
  delete prima.fonti;
  controlla("unione con la gara VISIBILE: SOLO provenienza (fonte nascosta)", JSON.stringify(dopo) === JSON.stringify(prima) && g1.eseguita && g1.statistiche.nonApplicateNascosta === 1);
  controlla("nessuna email, nessuna riga notificabile, nessun nome di persona salvato", db.t("omnia_ai_radar_eventi").length === 0 && !db.t("radar_aggiornamenti").some((x) => x.notificabile === true) && !JSON.stringify(db.tabelle).includes("Persona Sintetica"));
  const riga = db.t("radar_fonti_stato").find((x) => x.fonte === F) as { cursore: Record<string, unknown> | null };
  controlla("turni nella riga di Traspare (rotazione)", !!riga.cursore?.traspare_turni);
  controlla("nessuna richiesta alla rete vera in tutta la verifica", richiesteDiRete === 0, richiesteDiRete);
}

async function principale(): Promise<void> {
  provaLettura();
  provaCampi();
  provaIndirizzi();
  await provaLettore();
  provaGuardie();
  await provaGiro();
}
principale()
  .catch((e) => falliti.push(`eccezione: ${e instanceof Error ? e.stack ?? e.message : String(e)}`))
  .finally(() => {
    console.log(`Verifica del connettore Traspare «solo elenco» (Fase 2): ${ok} ok, ${falliti.length} falliti`);
    for (const f of falliti) console.log(`  FALLITO: ${f}`);
    process.exit(falliti.length ? 1 : 0);
  });
