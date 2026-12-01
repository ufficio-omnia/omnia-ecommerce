// Verifica della Fase 2, cantiere TuttoGare/AF, fase 1 (01/12/2026, via dell'utente; decisione D1 del coordinamento: proposta A):
//   - GIADA (AreaCom, Abruzzo): istanza del connettore AF Soluzioni di SOLA configurazione (feed PUBBLICATO con tutti i campi di SardegnaCAT),
//     identità «giada:<IdMsg>», reindirizzamento contato, suggerimenti per stesso IdMsg nei collegamenti di PVL e TED (mai unioni);
//   - ASMECOMM (ASMEL): FONTE PROPRIA «asmecomm», NASCOSTA, letta con il lettore di TuttoGare (stesse pagine: home disegnata dal server e
//     dettagli), chiave «asmecomm:<codice>», regione null (enti di molte regioni), tetto per giro con i dettagli rimandati ai giri seguenti,
//     suggerimenti per stesso codice nei collegamenti di PVL e TED; le istanze di TuttoGare restano IDENTICHE;
//   - collegamenti di produzione tutti spenti (variabili, interruttori dei cron), 0144 PROPOSTA (mai applicata).
// Tutti i dati sono [SINTETICI] (pagine e feed inventati con la FORMA vista nelle ricognizioni R-A e R-C del 01/12, enti e CIG di prova:
// «Comune di Provasintetica», «PRVGA00001»); nessuna rete (fetch vietato), database in memoria.
// Uso: npx tsx scripts/verifica-radar-giada-asmecomm.ts → codice 0 se passa.
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CAMPI_AFLINK_OBBLIGATORI, ISTANZE_AFLINK, NAMESPACE_AFLINK, idGiadaDaUrl, leggiElementoAflink, type BandoAflink, type ElementoAflink, type EsclusioneAflink } from "../src/lib/radar/fonti/aflink-calcoli";
import { LettoreAflink } from "../src/lib/radar/fonti/aflink";
import { SessioneFonte } from "../src/lib/radar/fonti/sessione-fonte";
import {
  ATTRIBUZIONE_ASMECOMM,
  ETICHETTE_TUTTOGARE,
  LIMITI_ASMECOMM_PREDEFINITI,
  istanzeAttiveAsmecomm,
  istanzeAttiveTuttoGare,
  leggiDettaglioTuttoGare,
  leggiGaraTuttoGare,
  leggiHomeTuttoGare,
  sembraPaginaTuttoGare,
  type BandoTuttoGare,
} from "../src/lib/radar/fonti/tuttogare-calcoli";
import { ISTANZE_ASMECOMM, ISTANZE_TUTTOGARE, chiaveGaraTuttoGare, codiceAsmecommDaUrl, idTuttoGareDaUrl, istanzaDaHost, type IstanzaTuttoGare } from "../src/lib/radar/fonti/tuttogare-istanze";
import { FONTI_RADAR, VARIABILI_PRODUZIONE, fonteAutorizzata } from "../src/lib/radar/ambiente";
import { FONTI_REGIONALI, bandoDaAflink, bandoDaTuttoGare, rigaDaBandoRegionale } from "../src/lib/radar/importa-regionali-calcoli";
import { FONTI_ESECUZIONI, FONTI_REGISTRO } from "../src/lib/radar/esecuzioni-calcoli";
import { FONTI_ACCENDIBILI } from "./c8/accendi-regionale-staging";
import { CRON_PROPOSTI, INTERRUTTORI_CRON, ORARI_GIRI, ROTTE_CRON } from "../src/lib/radar/programmazione-calcoli";
import { FONTI_CON_SOSPENSIONE, FONTI_UNITE, PRECEDENZA_FONTI, SEDE_DELL_ENTE, provenienzaDa, type VersioneFonte } from "../src/lib/radar/unione-calcoli";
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
const ADESSO = new Date("2026-12-01T10:00:00Z");
const OGGI = "2026-12-01";
const GIADA = ISTANZE_AFLINK.giada;
const ASMECOMM = ISTANZE_ASMECOMM[0];
const ENTE = "Comune di Provasintetica";

// ───── feed GIADA [SINTETICO] con la forma della ricognizione R-C (tutti i campi di SardegnaCAT; link «bando=<IdMsg>» sullo stesso host) ─────
type Voce = Partial<ElementoAflink> & { IdMsg: string; Oggetto: string };
const xml = (voci: readonly Voce[], totale: number | null) =>
  `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:afs="${NAMESPACE_AFLINK}"><channel><title>Feed di prova [SINTETICO]</title><ttl>15</ttl>${totale === null ? "" : `<afs:totRecord>${totale}</afs:totRecord>`}${voci
    .map((v) => `<item>${Object.entries(v).filter(([k]) => k !== "link").map(([k, x]) => `<afs:${k}><![CDATA[${x}]]></afs:${k}>`).join("")}${v.link ? `<link><![CDATA[${v.link}]]></link>` : ""}</item>`)
    .join("")}</channel></rss>`;
const voceGiada = (id: number, oggetto: string, extra: Partial<ElementoAflink> = {}): Voce => ({
  IdMsg: String(id),
  Oggetto: oggetto,
  Tipo: "Bando",
  TipoProcedura: "Aperta",
  DenominazioneEnte: "ASL di prova [SINTETICA]",
  DtScadenzaBandoTecnical: "2026-12-15T12:00:00",
  DtPubblicazioneTecnical: "2026-11-20T09:00:00",
  dataUltimaModifica: "2026-11-25T10:00:00",
  statoFunzionale: "PresOfferte",
  Contratto: "Servizi",
  CPV: "90911200-8 - Servizi di pulizia di edifici",
  a_base_asta: "100.000,00",
  CIG: "",
  link: `https://giada.areacom.eu/portale/index.php/bandi?getdettaglio=yes&bando=${id}&tipobando=Bando&RicQ=NO&VisQ=SI&tipoDoc=BANDO_GARAPORTALE&xslt=XSLTBANDO_GARA_PORTALE&scadenzaBando=2026-12-15T12:00:00`,
  ...extra,
});

// ───── pagine ASMECOMM [SINTETICHE] con la forma della ricognizione R-A (schede della home come TuttoGare, «Ente: …», badge della procedura e
// della tipologia; dettaglio con coppie etichetta-valore) ─────
const pagina = (corpo: string) => `<!DOCTYPE html><html lang="it"><head><title>ASMECOMM - PIATTAFORMA E-PROCUREMENT (prova sintetica)</title><link rel="preload" href="/fonts/StudioAmica.woff2" as="font"></head><body><header>Gare · Indagini · Albo</header>${corpo}<footer>Piattaforma sintetica</footer></body></html>`;
const scheda = (codice: number, oggetto: string, procedura: string, tipologia: string, ente = ENTE) =>
  `<div class="col-md-6"><div class="card h-100"><div class="card-body"><p>Ente: ${ente}</p><p>Importo: &euro; 50.000,00</p><span class="badge badge-primary">${procedura}</span> <span class="badge badge-info">${tipologia}</span>` +
  `<h5 class="card-title"><a href="/gare/dettaglio.php?codice=${codice}">${oggetto}</a></h5><p class="card-text">15/12/2026 12:00 Scadenza</p>` +
  `<a class="btn btn-sm" href="/gare/dettaglio.php?codice=${codice}">Vedi dettagli</a></div></div></div>`;
const E = ETICHETTE_TUTTOGARE;
const dettaglio = (campi: Record<string, string>) =>
  pagina(`<h1>Gara (prova sintetica)</h1><table class="dettaglio">${Object.entries(campi).map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table><div class="referente">RUP: Persona Sintetica, rup@esempio.invalid</div>`);
const CODICI = [126401, 126402, 126403, 126404, 126405, 126406, 126407, 126408];
const OGGETTO_ASM = (c: number) => `Servizio di pulizia degli edifici comunali lotto ${c} (prova sintetica)`;
const HOME_ASM = pagina(`<div class="row">${CODICI.map((c) => scheda(c, OGGETTO_ASM(c), "Aperta", "Servizi")).join("")}${scheda(126409, "Fornitura di cancelleria (prova sintetica)", "Affidamento diretto / RDO", "Forniture")}</div>`);
const dettaglioAsm = (c: number, cig = "") =>
  dettaglio({
    [E.oggetto]: OGGETTO_ASM(c),
    [E.procedura]: "Procedura aperta",
    [E.tipologia]: "Servizi",
    [E.importo]: "€ 50.000,00",
    ...(cig ? { [E.cig]: cig } : {}),
    [E.pubblicazione]: "25/11/2026",
    [E.scadenza]: "15/12/2026 12:00",
    [E.categorie]: "<ul><li>90911200 - Servizi di pulizia di edifici</li></ul>",
    [E.beneficiario]: c === 126401 ? "Comune di Provasintetica" : "Unione dei comuni di prova [SINTETICA]",
  });

// ═════ A. configurazione ═════
function provaConfigurazione(): void {
  controlla(
    "GIADA: istanza AF di sola configurazione con l'indirizzo PUBBLICATO esatto (stesso filtro di SardegnaCAT), la pagina «Feed rss», tutti i campi obbligatori di SardegnaCAT, IdMsg = identificativo, reindirizzamento contato, Abruzzo",
    GIADA.urlFeed === "https://giada.areacom.eu/portale/rss_bandi.asp?FilterHide=bScaduto%3D0+and+tipo%3C%3E%27Esito%27+&sort=DtScadenzaBandoTecnical&sortorder=asc" &&
      GIADA.urlFeed.slice(GIADA.urlFeed.indexOf("?")) === (ISTANZE_AFLINK.sardegnacat.urlFeed as string).slice((ISTANZE_AFLINK.sardegnacat.urlFeed as string).indexOf("?")) &&
      GIADA.paginaFeed === "https://giada.areacom.eu/portalegare/index.php/feed-rss" && GIADA.campiObbligatori === CAMPI_AFLINK_OBBLIGATORI && !GIADA.proceduraFacoltativa && !GIADA.collegamentiHttp &&
      GIADA.idMsgEIdPiattaforma && GIADA.contaReindirizzamenti === true && !GIADA.paginazione && !GIADA.regoleEstese && GIADA.regione === "abruzzo" && GIADA.piattaforma === "giada",
  );
  controlla("GIADA: attribuzione uguale a quella della fonte per il cliente", GIADA.attribuzione === ATTRIBUZIONE_FONTE.giada);
  controlla(
    "ASMECOMM: una sola istanza, fonte propria «asmecomm», host dai collegamenti ufficiali, a più enti, regione null (mai presunta), tetto 25, beneficiari vuoti",
    ISTANZE_ASMECOMM.length === 1 && ASMECOMM.fonte === "asmecomm" && ASMECOMM.host === "piattaforma.asmecomm.it" && ASMECOMM.multiEnte && ASMECOMM.regione === null && ASMECOMM.richiesteMassime === 25 && Object.keys(ASMECOMM.beneficiari).length === 0,
  );
  controlla(
    "le istanze di TuttoGare restano IDENTICHE: nessuna con «fonte», ASMECOMM non è tra quelle del giro di TuttoGare, è tra quelle di ASMECOMM",
    ISTANZE_TUTTOGARE.every((i) => i.fonte === undefined) && !istanzeAttiveTuttoGare().some((i) => i.host === ASMECOMM.host) && JSON.stringify(istanzeAttiveAsmecomm().map((i) => i.host)) === JSON.stringify([ASMECOMM.host]),
  );
  controlla("ASMECOMM: limiti (25 richieste a giro, pausa 3 s) e attribuzione uguale a quella della fonte per il cliente", LIMITI_ASMECOMM_PREDEFINITI.richiesteMassime === 25 && LIMITI_ASMECOMM_PREDEFINITI.pausaMs === 3_000 && ATTRIBUZIONE_ASMECOMM === ATTRIBUZIONE_FONTE.asmecomm);
}

// ═════ B. identità e collegamenti (solo per i suggerimenti) ═════
function provaIdentita(): void {
  const roma = istanzaDaHost("appalti.comune.roma.it") as IstanzaTuttoGare;
  controlla(
    "chiave: «asmecomm:<codice>» per ASMECOMM; TuttoGare invariata «tuttogare:<host>:<codice>»",
    chiaveGaraTuttoGare(ASMECOMM, "126411") === "asmecomm:126411" && chiaveGaraTuttoGare(roma, "4321") === "tuttogare:appalti.comune.roma.it:4321" &&
      idTuttoGareDaUrl("https://piattaforma.asmecomm.it/gare/dettaglio.php?codice=126411") === "asmecomm:126411" &&
      idTuttoGareDaUrl("https://romacapitale.tuttogare.it/gare/dettaglio.php?codice=4321") === "tuttogare:appalti.comune.roma.it:4321",
  );
  const casiAsm: [string, string | null][] = [
    ["https://piattaforma.asmecomm.it/gare/dettaglio.php?codice=118528", "118528"],
    ["http://piattaforma.asmecomm.it/gare/dettaglio.php?codice=118528&amp;lang=it", "118528"],
    ["https://piattaforma.asmecomm.it/avvisi/dettaglio.php?codice=118528", null],
    ["https://piattaforma.asmecomm.it/gare/dettaglio.php?codice=1&codice=2", null],
    ["https://appalti.comune.roma.it/gare/dettaglio.php?codice=118528", null],
    ["https://altro.esempio.invalid/gare/dettaglio.php?codice=118528", null],
  ];
  controlla("codice ASMECOMM SOLO dal dettaglio delle gare di ASMECOMM (mai avvisi, altre istanze, altri host)", casiAsm.every(([u, c]) => codiceAsmecommDaUrl(u) === c), casiAsm.filter(([u, c]) => codiceAsmecommDaUrl(u) !== c));
  const casiGiada: [string, string | null][] = [
    ["https://giada.areacom.eu/Application/CustomDoc/DettaglioProcedura.asp?ID=249702", "249702"],
    ["https://giada.areacom.eu/portale/index.php/bandi?getdettaglio=yes&bando=366080&tipobando=Bando", "366080"],
    ["https://giada.areacom.eu/portale/index.php/bandi?getdettaglio=yes&amp;bando=366080", "366080"],
    ["https://giada.areacom.eu/Application/CustomDoc/DettaglioProcedura.asp?ID=1&ID=2", null],
    ["https://giada.areacom.eu/portalegare/index.php/feed-rss", null],
    ["https://sardegnacat.regione.sardegna.it/Application/CustomDoc/DettaglioProcedura.asp?ID=249702", null],
  ];
  controlla("IdMsg GIADA SOLO nelle due forme ufficiali sull'host di GIADA", casiGiada.every(([u, id]) => idGiadaDaUrl(u) === id), casiGiada.filter(([u, id]) => idGiadaDaUrl(u) !== id));
}

// ═════ C. GIADA: elementi del feed ═════
function provaGiada(): void {
  const b = leggiElementoAflink("giada", voceGiada(366080, "Procedura aperta per il servizio di pulizia dei presidi ospedalieri", { CIG: "PRVGA00001" }) as ElementoAflink, ADESSO);
  const bando = b.tipo === "bando" ? bandoDaAflink(b as BandoAflink, OGGI) : null;
  controlla(
    "GIADA: un bando aperto nei settori → «giada:<IdMsg>» (chiave e piattaforma_id), regione Abruzzo, collegamento https del feed, CIG",
    b.tipo === "bando" && !!bando && bando.record.chiaveProcedura === "giada:366080" && bando.piattaformaId === "giada:366080" && bando.regioni.join() === "abruzzo" &&
      bando.record.urlDocumenti?.startsWith("https://giada.areacom.eu/portale/index.php/bandi?") === true && bando.record.lotti.map((l) => l.cig).join() === "PRVGA00001",
    b.tipo === "bando" ? { chiave: bando?.record.chiaveProcedura, pid: bando?.piattaformaId } : b,
  );
  const prev = leggiElementoAflink("giada", voceGiada(366081, "Fornitura di servizi di pulizia straordinaria", { TipoProcedura: "Richiesta Preventivo" }) as ElementoAflink, ADESSO);
  controlla("GIADA: richiesta di preventivo non dichiarata aperta → esclusa (regole AF di sempre, come SardegnaCAT)", prev.tipo === "esclusione" && (prev as EsclusioneAflink).motivo === "tipo_sconosciuto", prev);
  const sosp = leggiElementoAflink("giada", voceGiada(366082, "Procedura aperta per il servizio di pulizia", { statoFunzionale: "Sospeso" }) as ElementoAflink, ADESSO);
  controlla("GIADA: «Sospeso» → gara sospesa (fonte con sospensione, come SardegnaCAT)", FONTI_CON_SOSPENSIONE.has("giada") && !FONTI_CON_SOSPENSIONE.has("asmecomm") && sosp.tipo === "bando" && (sosp as BandoAflink).record.sospesa === true);
  const senzaObbligatori = leggiElementoAflink("giada", { ...voceGiada(366083, "Procedura aperta per il servizio di pulizia"), TipoProcedura: "" } as ElementoAflink, ADESSO);
  controlla("GIADA: TipoProcedura obbligatorio come su SardegnaCAT (senza → elemento non letto)", senzaObbligatori.tipo === "esclusione", senzaObbligatori);
}

// ═════ D. ASMECOMM: home e dettaglio col lettore di TuttoGare ═════
function provaAsmecomm(): void {
  const righe = leggiHomeTuttoGare(HOME_ASM, ASMECOMM);
  controlla("home ASMECOMM sintetica: riconosciuta come pagina della piattaforma, 9 schede lette dal parser di TuttoGare così com'è", sembraPaginaTuttoGare(HOME_ASM) && righe.length === 9 && righe.every((r) => !!r.oggetto) && righe.filter((r) => r.procedura === "Aperta").length === 8, righe.map((r) => [r.codice, r.procedura]));
  const g = leggiGaraTuttoGare(ASMECOMM, "126401", leggiDettaglioTuttoGare(dettaglioAsm(126401, "PRVAS00001")), ADESSO);
  const b = g.tipo === "bando" ? (g as BandoTuttoGare) : null;
  const bando = b ? bandoDaTuttoGare(b, OGGI, "asmecomm") : null;
  controlla(
    "gara ASMECOMM: chiave «asmecomm:<codice>», id_fonte = codice, piattaforma_id VUOTO, fonte e versione «asmecomm», regione null (mancante «regione»), ente dal beneficiario senza codice fiscale e senza «da verificare» (istanza a più enti)",
    !!b && !!bando && b.record.chiaveProcedura === "asmecomm:126401" && b.record.idFonte === "126401" && bando.fonte === "asmecomm" && bando.versione.fonte === "asmecomm" && bando.piattaformaId === null &&
      b.record.ente.regione === null && b.regioni.length === 0 && b.mancanti.includes("regione") && b.mancanti.includes("codice_fiscale_ente") && !b.mancanti.includes("ente_da_verificare") &&
      b.record.ente.denominazione === "Comune di Provasintetica" && b.record.ente.comune === "Provasintetica" && b.record.ente.codiceFiscale === null,
    b ? { chiave: b.record.chiaveProcedura, id: b.record.idFonte, ente: b.record.ente, mancanti: b.mancanti } : g,
  );
  controlla("la riga del registro viene dalla gara: regione vuota, nessun dato dei referenti", !!bando && rigaDaBandoRegionale(bando, ADESSO).sa_regione === null && !JSON.stringify(bando).includes("esempio.invalid"));
}

// ═════ E. guardie, nomi, programmazione, 0144 ═════
function provaGuardie(): void {
  const tutte = Object.fromEntries(Object.values(VARIABILI_PRODUZIONE).map((v) => [v as string, "autorizzata"]));
  for (const f of ["giada", "asmecomm"] as const) {
    const sua = `RADAR_${f.toUpperCase()}_PRODUZIONE`;
    const altre = Object.fromEntries(Object.entries(tutte).filter(([k]) => k !== sua));
    controlla(
      `${f}: la SUA variabile ${sua}: staging sì; produzione solo dal deploy di produzione con «autorizzata»; senza (anche con tutte le altre), con un altro valore o in anteprima mai`,
      (FONTI_RADAR as readonly string[]).includes(f) && VARIABILI_PRODUZIONE[f] === sua && fonteAutorizzata(f, "importazione", STAGING).ok && fonteAutorizzata(f, "importazione", { ...PROD_DEPLOY, [sua]: "autorizzata" }).ok &&
        !fonteAutorizzata(f, "importazione", { ...PROD_DEPLOY, ...altre }).ok && !fonteAutorizzata(f, "notifiche", { ...PROD_DEPLOY, ...altre }).ok && !fonteAutorizzata(f, "importazione", { ...PROD_DEPLOY, [sua]: "si" }).ok &&
        !fonteAutorizzata(f, "importazione", { ...PROD_DEPLOY, VERCEL_ENV: "preview", ...tutte }).ok,
    );
  }
  const cron = (JSON.parse(leggi("vercel.json")) as { crons: { path: string; schedule: string }[] }).crons;
  controlla(
    "in console, allarmi, registro, cron e script dello staging come EmPULIA e SIAPS: orari :55 (GIADA) e :45 (ASMECOMM), una riga cron ciascuna, rotte e interruttori propri (spenti di base)",
    ["giada", "asmecomm"].every((f) => (FONTI_REGIONALI as readonly string[]).includes(f) && (FONTI_ESECUZIONI as readonly string[]).includes(f) && (FONTI_REGISTRO as readonly string[]).includes(f) && (FONTI_ACCENDIBILI as readonly string[]).includes(f) &&
      ORARI_GIRI[f as "giada"].length === 4 && CRON_PROPOSTI[f as "giada"].length === 1 && ROTTE_CRON[f as "giada"] === `/api/cron/radar-${f}` && INTERRUTTORI_CRON[f as "giada"] === `RADAR_${f.toUpperCase()}_CRON` &&
      JSON.stringify(cron.filter((c) => c.path === `/api/cron/radar-${f}`).map((c) => c.schedule)) === JSON.stringify([...CRON_PROPOSTI[f as "giada"]])) &&
      ORARI_GIRI.giada.every((o) => o.ora.endsWith(":55")) && ORARI_GIRI.asmecomm.every((o) => o.ora.endsWith(":45")),
  );
  controlla("rotte cron: segreto, porta della SUA fonte, poi l'importatore con la sua fonte", ["giada", "asmecomm"].every((f) => {
    const t = leggi(`src/app/api/cron/radar-${f}/route.ts`);
    return t.indexOf("cronAutorizzato(") > 0 && t.indexOf("cronAutorizzato(") < t.indexOf(`portaGiroProgrammato("${f}"`) && t.indexOf(`portaGiroProgrammato("${f}"`) < t.indexOf(`eseguiImportazioneRegionale(createAdminClient(), "${f}"`);
  }));
  controlla(
    "motore di unione: tra le fonti unite, precedenza delle piattaforme; GIADA indica la sede (come SardegnaCAT), ASMECOMM no (enti di molte regioni); nomi per il cliente",
    FONTI_UNITE.includes("giada") && FONTI_UNITE.includes("asmecomm") && PRECEDENZA_FONTI.giada === PRECEDENZA_FONTI.sardegnacat && PRECEDENZA_FONTI.asmecomm === PRECEDENZA_FONTI.tuttogare && SEDE_DELL_ENTE.giada === true && SEDE_DELL_ENTE.asmecomm === false && NOME_FONTE.giada === "GIADA" && NOME_FONTE.asmecomm === "ASMECOMM",
  );
  controlla("descrizioni delle fonti (BOZZA) con gli orari veri, frase neutra «giri previsti»", ["giada", "asmecomm"].every((f) => descrizioneFonte(f as "giada").aggiornamento.startsWith("Giri previsti ") && descrizioneFonte(f as "giada").limiti.length >= 4));
  const sql = leggi("supabase/migrations/0144_radar_fonti_giada_asmecomm.sql");
  const istruzioni = sql.split("\n").filter((r) => !/^\s*--/.test(r)).join("\n");
  controlla(
    "0144 PROPOSTA: vincolo del registro ricavato da quello CORRENTE più «giada» e «asmecomm», righe spente, NASCOSTE, semaforo 2099, «on conflict do nothing», transazione, controllo finale; nessuna istruzione distruttiva su dati; niente su radar_procedure",
    /nuovi text\[\] := array\['giada', 'asmecomm'\]/.test(istruzioni) && istruzioni.includes("values ('giada', false, true, '2099-01-01T00:00:00Z'),") && istruzioni.includes("('asmecomm', false, true, '2099-01-01T00:00:00Z')") &&
      /on conflict \(fonte\) do nothing/.test(istruzioni) && /^begin;$/m.test(istruzioni) && /^commit;$/m.test(istruzioni) && /raise exception '0144: il vincolo ricreato non ammette/.test(istruzioni) &&
      !/\bdrop table\b|\bdelete\b|\btruncate\b|\bupdate\b/i.test(istruzioni) && !/radar_procedure\b|piattaforma_id/.test(istruzioni),
  );
  const conNuove = fs.readdirSync(path.join(radice, "supabase/migrations")).filter((f) => /'giada'|'asmecomm'/.test(fs.readFileSync(path.join(radice, "supabase/migrations", f), "utf8")));
  controlla("nessun'altra migrazione nomina «giada» o «asmecomm»", JSON.stringify(conNuove) === JSON.stringify(["0144_radar_fonti_giada_asmecomm.sql"]), conNuove);
}

// ═════ F. giri col database in memoria (staging simulato, pagine sintetiche) ═════
type Risposta = { stato?: number; testo: string; reindirizzato?: boolean };
function reteFinta(risposte: Record<string, Risposta>, richieste: string[]): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = String(url);
    richieste.push(u);
    const r = risposte[u] ?? { stato: 404, testo: "non trovata" };
    return { status: r.stato ?? 200, url: u, redirected: r.reindirizzato === true, headers: new Headers({ "content-type": "text/html" }), text: async () => r.testo } as unknown as Response;
  }) as typeof fetch;
}
function mondo(fonte: "giada" | "asmecomm", stato: "assente" | "accesa" | "accesa_0144"): DbFinto {
  const db = new DbFinto();
  const altre = FONTI_ESECUZIONI.filter((f) => f !== fonte).map((f) => ({ fonte: f, attiva: false, ultimo_successo_il: null, cursore: null, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: false, dati_aggiornati_al: null }));
  db.tabelle.radar_fonti_stato = stato === "assente" ? altre : [...altre, { fonte, attiva: true, ultimo_successo_il: null, cursore: null, blocco_fino_a: stato === "accesa_0144" ? "2099-01-01T00:00:00.000Z" : null, conteggi: {}, nascosta_ai_clienti: true, dati_aggiornati_al: null }];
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
  return db;
}
// l'archivio: una gara PVL col CIG «cig» (codice fiscale) e una gara TED senza CIG col collegamento ufficiale «url»
function archivio(db: DbFinto, cig: string, url: string): void {
  const b = leggiElementoAflink("giada", voceGiada(399999, "Procedura aperta per il servizio di pulizia di prova", { CIG: cig }) as ElementoAflink, ADESSO) as BandoAflink;
  const base = rigaDaBandoRegionale(bandoDaAflink(b, OGGI)!, ADESSO);
  const v: VersioneFonte = { fonte: "pvl", id: "PVL-SINTETICO-GA", giorno: "2026-11-20", istante: "2026-11-20T10:00:00.000Z", ted: null };
  const prov = Object.fromEntries(["scadenza", "oggetto", "ente", "url_documenti"].map((g) => [g, provenienzaDa(v)]));
  db.tabelle.radar_procedure = [
    { ...base, id: "G-PVL", chiave: "pvl:PRV-GA-0001", piattaforma_id: null, sa_codice_fiscale: "00000000004", sa_regione: "abruzzo", oggetto: "Servizio di pulizia (avviso PVL sintetico)", url_documenti: "https://pvl.example.invalid/avviso", provenienza_campi: prov, unita_a: null, fonti: ["pvl"] } as Riga,
    { ...base, id: "G-TED", chiave: "ted:700003-2026", piattaforma_id: null, sa_codice_fiscale: "00000000005", oggetto: "Servizio di pulizia (bando TED sintetico senza CIG)", url_documenti: url, provenienza_campi: {}, unita_a: null, fonti: ["ted"] } as Riga,
  ];
  db.tabelle.radar_lotti = [{ id: "L-PVL", procedura_id: "G-PVL", numero_lotto: "LOT-0001", cig, oggetto: null, cpv_principale: null, cpv_tutti: [], valore_stimato: null, durata_mesi: null, scadenza_giorno: "2026-12-15", scadenza_offerte: "2026-12-15T11:00:00.000Z", scadenza_ora_indicata: true, scadenza_fonte: "PVL sintetica", url_documenti: "https://pvl.example.invalid/avviso" }];
  db.tabelle.radar_procedure_fonti = [
    { id: "F-PVL", procedura_id: "G-PVL", fonte: "pvl", id_fonte: "PVL-SINTETICO-GA", id_procedura_fonte: "PVL-PROC-GA", url: "https://pvl.example.invalid/avviso", impronta: "pvl", rilevato_il: "2026-11-20T10:00:00Z" },
    { id: "F-TED", procedura_id: "G-TED", fonte: "ted", id_fonte: "700003-2026", id_procedura_fonte: "700003-2026", url: "https://ted.example.invalid/700003-2026", impronta: "ted", rilevato_il: "2026-11-19T10:00:00Z" },
  ];
}

async function provaGiri(): Promise<void> {
  const primaRete = richiesteDiRete;
  const tutte = Object.fromEntries(Object.values(VARIABILI_PRODUZIONE).map((v) => [v as string, "autorizzata"]));
  for (const fonte of ["giada", "asmecomm"] as const) {
    const a = mondo(fonte, "assente");
    const ra = await eseguiImportazioneRegionale(a as unknown as SupabaseClient, fonte, { env: STAGING, adesso: () => ADESSO });
    controlla(`${fonte}: staging SENZA la sua riga (0144 non applicata): «fonte_spenta», nessuna gara, nessuna richiesta`, !ra.eseguita && ra.motivo === "fonte_spenta" && a.t("radar_procedure").length === 0);
    const b = mondo(fonte, "accesa");
    const senzaLaSua = Object.fromEntries(Object.entries(tutte).filter(([k]) => k !== `RADAR_${fonte.toUpperCase()}_PRODUZIONE`));
    const rb = await eseguiImportazioneRegionale(b as unknown as SupabaseClient, fonte, { env: { ...PROD_DEPLOY, ...senzaLaSua, RADAR_CONTATTO_FONTI: "contatto@esempio.invalid" }, adesso: () => ADESSO });
    controlla(`${fonte}: produzione SENZA la sua variabile (anche con tutte le altre): «ambiente_non_consentito», zero accessi al database`, !rb.eseguita && rb.motivo === "ambiente_non_consentito" && b.richieste.length === 0);
    const o = mondo(fonte, "accesa_0144");
    const ro = await eseguiImportazioneRegionale(o as unknown as SupabaseClient, fonte, { env: STAGING, adesso: () => ADESSO });
    controlla(`${fonte}: accesa col semaforo 2099 della 0144: «occupata»`, !ro.eseguita && ro.motivo === "occupata");
  }

  // GIADA: un bando col CIG della gara PVL (unione, solo provenienza: fonte nascosta), uno senza CIG con l'IdMsg della gara TED
  // (gara nuova + SUGGERIMENTO), una richiesta di preventivo (esclusa)
  const g = mondo("giada", "accesa");
  archivio(g, "PRVGA00001", "https://giada.areacom.eu/Application/CustomDoc/DettaglioProcedura.asp?ID=366090");
  const feed = xml([
    voceGiada(366080, "Procedura aperta per il servizio di pulizia dei presidi ospedalieri", { CIG: "PRVGA00001" }),
    voceGiada(366090, "Procedura aperta per il servizio di sanificazione delle sedi aziendali"),
    voceGiada(366091, "Servizio di pulizia straordinaria", { TipoProcedura: "Richiesta Preventivo" }),
  ], 3);
  const rg: string[] = [];
  const r1 = await eseguiImportazioneRegionale(g as unknown as SupabaseClient, "giada", { env: STAGING, adesso: () => ADESSO, fetchFn: reteFinta({ [GIADA.urlFeed as string]: { testo: feed, reindirizzato: true } }, rg), origine: "script" });
  const gareG = g.t("radar_procedure");
  const gp = gareG.find((x) => x.id === "G-PVL");
  const nuova = gareG.find((x) => x.chiave === "giada:366090");
  const proposteG = g.t("radar_aggiornamenti").filter((x) => x.campo === "collegamento_proposto");
  controlla(
    "GIADA, giro (staging simulato): UNA lettura dell'indirizzo pubblicato, il reindirizzamento contato (2 richieste), nessun errore",
    r1.eseguita && !r1.errore && JSON.stringify(rg) === JSON.stringify([GIADA.urlFeed]) && r1.statistiche.fonte.richieste === 2,
    r1.eseguita ? { errore: r1.errore, richieste: r1.statistiche.fonte.richieste } : r1,
  );
  controlla("GIADA: il bando col CIG della PVL si unisce alla gara PVL (nessuna gara «giada:366080»), il codice fiscale della PVL resta", !gareG.some((x) => x.chiave === "giada:366080") && (gp?.fonti as string[] | undefined)?.includes("giada") === true && gp?.sa_codice_fiscale === "00000000004", { fonti: gp?.fonti });
  controlla(
    "GIADA: il bando senza CIG è una gara nuova «giada:366090» (piattaforma_id, Abruzzo) e c'è il SUGGERIMENTO con la gara TED dello stesso IdMsg; nessuna unione automatica",
    nuova?.piattaforma_id === "giada:366090" && nuova?.sa_regione === "abruzzo" && proposteG.length === 2 && proposteG.every((x) => x.fonte === "giada" && x.notificabile === false) && proposteG.some((x) => x.procedura_id === nuova?.id && x.valore_nuovo === "G-TED") && !gareG.some((x) => x.unita_a) && r1.eseguita && r1.statistiche.proposte === 1,
    { proposte: proposteG, nuova: nuova?.chiave },
  );
  controlla("GIADA: richiesta di preventivo esclusa; nessuna email né riga notificabile (fonte nascosta)", r1.eseguita && r1.statistiche.esclusi.tipo_sconosciuto === 1 && g.t("omnia_ai_radar_eventi").length === 0 && g.t("omnia_ai_radar_email_consegne").length === 0 && !g.t("radar_aggiornamenti").some((x) => x.notificabile === true));

  // ASMECOMM: home con 8 gare nei settori + 1 affidamento; tetto 5 → giro 1: home + 4 dettagli (gli altri RIMANDATI), giro 2: home + 4
  const m = mondo("asmecomm", "accesa");
  archivio(m, "PRVAS00001", "https://piattaforma.asmecomm.it/gare/dettaglio.php?codice=126402");
  const risposte: Record<string, Risposta> = {
    "https://piattaforma.asmecomm.it/": { testo: HOME_ASM },
    ...Object.fromEntries(CODICI.map((c) => [`https://piattaforma.asmecomm.it/gare/dettaglio.php?codice=${c}`, { testo: dettaglioAsm(c, c === 126401 ? "PRVAS00001" : "") }])),
  };
  const ra1: string[] = [];
  const limiti = { pausaMs: 2_000, tentativi: 1, richiesteMassime: 5 };
  const a1 = await eseguiImportazioneRegionale(m as unknown as SupabaseClient, "asmecomm", { env: STAGING, adesso: () => ADESSO, fetchFn: reteFinta(risposte, ra1), origine: "script", limiti });
  controlla(
    "ASMECOMM, giro 1 (staging simulato, tetto 5): la home e 4 dettagli; allarme «dettagli_rimandati»; affidamento escluso dalla riga; mai documenti o allegati",
    a1.eseguita && !a1.errore && ra1.length === 5 && ra1[0] === "https://piattaforma.asmecomm.it/" && ra1.slice(1).every((u) => /\/gare\/dettaglio\.php\?codice=\d+$/.test(u)) && a1.allarmi.includes("dettagli_rimandati") && (a1.statistiche.esclusi.affidamento ?? 0) === 1,
    a1.eseguita ? { errore: a1.errore, richieste: ra1, allarmi: a1.allarmi, esclusi: a1.statistiche.esclusi } : a1,
  );
  const ra2: string[] = [];
  const a2 = await eseguiImportazioneRegionale(m as unknown as SupabaseClient, "asmecomm", { env: STAGING, adesso: () => new Date(ADESSO.getTime() + 4 * 3600_000), fetchFn: reteFinta(risposte, ra2), origine: "script", limiti });
  const gareA = m.t("radar_procedure");
  const asm = gareA.filter((x) => String(x.chiave).startsWith("asmecomm:"));
  const gpA = gareA.find((x) => x.id === "G-PVL");
  controlla("ASMECOMM, giro 2: la home e i 4 dettagli rimasti; nessun dettaglio letto due volte", a2.eseguita && !a2.errore && ra2.length === 5 && new Set([...ra1.slice(1), ...ra2.slice(1)]).size === 8, { r1: ra1, r2: ra2 });
  controlla(
    "ASMECOMM: 7 gare nuove «asmecomm:<codice>» (piattaforma_id vuoto, regione vuota) e la gara col CIG della PVL UNITA alla gara PVL (solo provenienza: il codice fiscale e la regione della PVL restano)",
    asm.length === 7 && asm.every((x) => x.piattaforma_id === null && x.sa_regione === null) && !gareA.some((x) => x.chiave === "asmecomm:126401") && (gpA?.fonti as string[] | undefined)?.includes("asmecomm") === true && gpA?.sa_codice_fiscale === "00000000004" && gpA?.sa_regione === "abruzzo",
    { asm: asm.map((x) => [x.chiave, x.sa_regione]), pvl: gpA?.fonti },
  );
  const proposteA = m.t("radar_aggiornamenti").filter((x) => x.campo === "collegamento_proposto");
  controlla("ASMECOMM: SUGGERIMENTO tra la gara «asmecomm:126402» e la gara TED con lo stesso codice nel collegamento; nessuna unione automatica", proposteA.some((x) => x.fonte === "asmecomm" && x.valore_nuovo === "G-TED") && !gareA.some((x) => x.unita_a), proposteA);
  controlla(
    "ASMECOMM: provenienze della fonte «asmecomm»; la riga e il cursore di TuttoGare non si toccano; nessuna email né riga notificabile; nessun dato dei referenti",
    m.t("radar_procedure_fonti").filter((f) => f.fonte === "asmecomm").length === 8 && !m.t("radar_procedure_fonti").some((f) => f.fonte === "tuttogare") &&
      (m.t("radar_fonti_stato").find((x) => x.fonte === "tuttogare") as { cursore: unknown }).cursore === null && m.t("omnia_ai_radar_eventi").length === 0 && !m.t("radar_aggiornamenti").some((x) => x.notificabile === true) && !JSON.stringify(m.tabelle.radar_procedure).includes("esempio.invalid"),
  );
  controlla("nessuna richiesta alla rete vera in tutta la verifica", richiesteDiRete === primaRete, richiesteDiRete - primaRete);
}

async function principale(): Promise<void> {
  provaConfigurazione();
  provaIdentita();
  provaGiada();
  provaAsmecomm();
  provaGuardie();
  await provaGiri();
}
principale()
  .catch((e) => falliti.push(`eccezione: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`))
  .finally(() => {
    console.log(`Verifica GIADA e ASMECOMM (Fase 2, cantiere TuttoGare/AF): ${ok} ok, ${falliti.length} falliti`);
    for (const f of falliti) console.log(`  FALLITO: ${f}`);
    process.exit(falliti.length ? 1 : 0);
  });
