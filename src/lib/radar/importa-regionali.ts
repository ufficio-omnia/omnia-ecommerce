// Un giro di importazione di una fonte regionale o di una piattaforma (fase B2a: Sintel, SardegnaCAT), con le stesse regole del giro PVL:
// stessa riga di stato (radar_fonti_stato), stesso blocco contro i giri in parallelo (rispetta il semaforo del coordinamento: un blocco
// attivo = «occupata», nessuna scrittura), stessa sospensione automatica, stesse misure. Solo server, chiave di servizio.
//
// Non fa nulla se: il database non è lo staging (ambiente.ts), la fonte è spenta o sospesa (console), il blocco è attivo.
//   - Sintel: prima i metadati (data dell'ultimo caricamento): se è quella già importata il giro finisce lì; altrimenti le righe con scadenza
//     da oggi in poi, normalizzate e scritte con il motore di unione unico; la data letta diventa il punto di ripresa;
//   - SardegnaCAT: una lettura del feed pubblicato; le procedure con lo stesso contenuto non scrivono nulla (impronta).
// Le procedure che spariscono dalla fonte NON si cancellano mai (nessuna cancellazione automatica dall'archivio).
import type { SupabaseClient } from "@supabase/supabase-js";
import { classificazioniAttive, scrittureRadarConsentite } from "./ambiente";
import { registroConEvidenza } from "./importa-evidenza";
import { ErroreFonte, SessioneFonte, limitiValidi, type LimitiFonte } from "./fonti/sessione-fonte";
import { LIMITI_SINTEL_INTERVALLI, LIMITI_SINTEL_PREDEFINITI, leggiRigheSintel } from "./fonti/sintel-calcoli";
import { LettoreSintel } from "./fonti/sintel";
import { ISTANZE_AFLINK, LIMITI_AFLINK_INTERVALLI, LIMITI_AFLINK_PAGINATI_INTERVALLI, LIMITI_AFLINK_PAGINATI_PREDEFINITI, LIMITI_AFLINK_PREDEFINITI, bucoPossibileFeed, idGiadaDaUrl, idSiapsDaUrl, leggiElementiAflink, pubblicazionePiuVecchiaAflink } from "./fonti/aflink-calcoli";
import { LettoreAflink } from "./fonti/aflink";
import { LIMITI_INTERCENTER_INTERVALLI, LIMITI_INTERCENTER_PREDEFINITI, leggiElementiIntercenter } from "./fonti/intercenter-calcoli";
import { LettoreIntercenter } from "./fonti/intercenter";
import { LIMITI_ANTEPRIMA_PREDEFINITI, LIMITI_ASMECOMM_PREDEFINITI, LIMITI_TUTTOGARE_INTERVALLI, LIMITI_TUTTOGARE_PREDEFINITI, aggiornaCursoreTuttoGare, aggiornaTurniTuttoGare, cursoreTuttoGare, istanzeAttiveAnteprima, istanzeAttiveAsmecomm, istanzeAttiveTuttoGare, istanzeInRitardo, leggiGaraTuttoGare, ordinePerTurno, turniTuttoGare, type CursoreTuttoGare, type TurniTuttoGare } from "./fonti/tuttogare-calcoli";
import { codiceAsmecommDaUrl } from "./fonti/tuttogare-istanze";
import { LettoreTuttoGare } from "./fonti/tuttogare";
import { LIMITI_START_INTERVALLI, LIMITI_START_PREDEFINITI, giroAmmessoStart, leggiGaraStart, numeroStartDaUrl, transizioniStatoStart, type GaraStartInArchivio } from "./fonti/start-calcoli";
import { LettoreStart } from "./fonti/start";
import { LIMITI_TRASPARE_INTERVALLI, LIMITI_TRASPARE_PREDEFINITI, istanzeAttiveTraspare, leggiGaraTraspare } from "./fonti/traspare-calcoli";
import { LettoreTraspare } from "./fonti/traspare";
import { proponiCollegamenti, type Proposta } from "./collegamenti";
import { giornoDiRoma } from "./fonti/ted-calcoli";
import { blocchi, misura, type Misure } from "./importa";
import { applicaPaginaBandiRegionali } from "./importa-regionali-pagina";
import { bandoDaAflink, bandoDaIntercenter, bandoDaSintel, bandoDaStart, bandoDaTraspare, bandoDaTuttoGare, conta, statisticheRegionaliVuote, type BandoRegionale, type FonteRegionale, type StatisticheRegionali } from "./importa-regionali-calcoli";
import { datiGiroRegionale, type OrigineGiro } from "./esecuzioni-calcoli";
import { giroRegistrato, type EsitoRegistro } from "./esecuzioni";
import { eDoppioRichiamo } from "./programmazione-calcoli";
import { userAgentFonti } from "./fonti/user-agent";

export type RisultatoImportazioneRegionale =
  | { eseguita: false; motivo: "ambiente_non_consentito" | "contatto_mancante" | "fonte_spenta" | "occupata" | "gia_eseguito" | "schema_assente" | "errore_lettura" | "fuori_finestra"; dettaglio?: string }
  // giroFinito: tutti i bandi letti sono stati scritti entro il tempo massimo (K6); dichiarati: il conteggio di Sintel (null altrove o se
  // illeggibile); allarmi: conteggio_diverso (Sintel), buco_possibile (feed di SardegnaCAT)
  | {
      eseguita: true;
      fonte: FonteRegionale;
      invariataAllaFonte: boolean;
      sospesa: boolean;
      giroFinito: boolean;
      dichiarati: number | null;
      allarmi: string[];
      statistiche: StatisticheRegionali & { fonte: { richieste: number; byte: number; ms: number }; db: Misure };
      durataMs: number;
      errore: string | null;
    };

// origine: chi lancia il giro (cron, console, script), per il registro dei giri (0128); nuovoIdEsecuzione solo per le prove
export type OpzioniImportazioneRegionale = { tempoMassimoMs?: number; adesso?: () => Date; fetchFn?: typeof fetch; limiti?: Partial<LimitiFonte>; env?: Record<string, string | undefined>; origine?: OrigineGiro; nuovoIdEsecuzione?: () => string };

type RigaFonte = { attiva: boolean; ultimo_successo_il: string | null; cursore: unknown; blocco_fino_a: string | null; conteggi: Record<string, unknown> | null };

// Tempo massimo di un giro regionale se chi lo lancia non lo dice (le rotte cron passano 2 minuti). Il blocco contro i giri in parallelo
// dura il tempo massimo più 2 minuti, come per TED e PVL (K6, 48C S6: prima era fisso a 10 minuti, anche per giri più lunghi)
export const TEMPO_MASSIMO_REGIONALI_MS = 120_000;
export const MARGINE_BLOCCO_MS = 120_000;
const PAGINE_MASSIME_SINTEL = 4;

function schemaAssente(e: { message: string; code?: string }): boolean {
  return e.code === "42703" || e.code === "PGRST204" || /column .* does not exist|nascosta_ai_clienti/.test(e.message);
}

/**
 * Un giro di Sintel, SardegnaCAT o SATER, registrato in radar_esecuzioni (0128): una riga a fine giro, mai dove la fonte non può scrivere.
 * SATER (Fase 2): la riga si scrive solo dopo la 0134, che estende il vincolo della 0128; prima la scrittura non riesce senza fermare nulla.
 * TuttoGare (Fase 2) allo stesso modo con la 0135; START (Fase 2, in costruzione) con la 0137 PROPOSTA.
 */
export function eseguiImportazioneRegionale(admin: SupabaseClient, fonte: FonteRegionale, opzioni: OpzioniImportazioneRegionale = {}): Promise<RisultatoImportazioneRegionale & { esecuzione: EsitoRegistro }> {
  return giroRegistrato(admin, fonte, opzioni, (esecuzioneId) => giroRegionale(admin, fonte, opzioni, esecuzioneId), datiGiroRegionale);
}

async function giroRegionale(admin: SupabaseClient, fonte: FonteRegionale, opzioni: OpzioniImportazioneRegionale, esecuzioneId: string): Promise<RisultatoImportazioneRegionale> {
  const permesso = scrittureRadarConsentite(fonte, opzioni.env ?? process.env);
  if (!permesso.ok) return { eseguita: false, motivo: "ambiente_non_consentito", dettaglio: permesso.motivo };
  // K9 (L7): User-Agent con il contatto reale (RADAR_CONTATTO_FONTI); fuori dallo staging, senza contatto valido, il giro non parte. Il
  // motivo dice che cosa manca, mai il valore del contatto
  const ua = userAgentFonti(opzioni.env ?? process.env);
  if (!ua.ok) return { eseguita: false, motivo: "contatto_mancante", dettaglio: ua.motivo };
  // fase B2b: classificazioni della 0121 nel giro solo con l'interruttore acceso (spento di base)
  const classificazioni = classificazioniAttive(opzioni.env ?? process.env);
  // fase B4: colonne dell'evidenza (0123) nel registro solo con l'interruttore RADAR_REGISTRO_EVIDENZA (spento di base, solo staging)
  const evidenza = registroConEvidenza(opzioni.env ?? process.env);
  const ora = opzioni.adesso ?? (() => new Date());
  const inizio = ora();
  // START (Fase 2): robots.txt «Visit-time: 2300-0400» in UTC. Fuori dalla finestra (o troppo vicino alla chiusura) nessun giro parte, nemmeno
  // manuale: nessuna lettura del database, nessuna richiesta alla fonte
  if (fonte === "start" && !giroAmmessoStart(inizio)) return { eseguita: false, motivo: "fuori_finestra" };

  const { data: righe, error } = await admin.from("radar_fonti_stato").select("fonte, attiva, ultimo_successo_il, cursore, blocco_fino_a, conteggi, nascosta_ai_clienti").returns<(RigaFonte & { fonte: string; nascosta_ai_clienti: boolean })[]>();
  if (error) return { eseguita: false, motivo: schemaAssente(error) ? "schema_assente" : "errore_lettura" };
  const riga = (righe ?? []).find((r) => r.fonte === fonte);
  if (!riga || !riga.attiva) return { eseguita: false, motivo: "fonte_spenta" };
  // doppio richiamo (K1, 48C §3.1 punto 7): un giro programmato già riuscito da meno di 45 minuti non riparte (nessuna scrittura, nessuna
  // chiamata alla fonte; la riga «gia_eseguito» va nel registro). Console e script restano ammessi
  if (eDoppioRichiamo(opzioni.origine, riga.ultimo_successo_il, inizio)) return { eseguita: false, motivo: "gia_eseguito" };
  const nascoste = new Set((righe ?? []).filter((r) => r.nascosta_ai_clienti).map((r) => r.fonte));

  // blocco: solo se libero o scaduto (il semaforo del coordinamento resta chiuso finché il lanciatore autorizzato non lo apre); dura il
  // tempo massimo del giro più un margine
  const tempoMassimoMs = opzioni.tempoMassimoMs ?? TEMPO_MASSIMO_REGIONALI_MS;
  const presa = await admin
    .from("radar_fonti_stato")
    .update({ blocco_fino_a: new Date(inizio.getTime() + tempoMassimoMs + MARGINE_BLOCCO_MS).toISOString(), ultimo_avvio_il: inizio.toISOString(), aggiornata_il: inizio.toISOString() })
    .eq("fonte", fonte)
    .or(`blocco_fino_a.is.null,blocco_fino_a.lt.${inizio.toISOString()}`)
    .select("fonte");
  if (presa.error) return { eseguita: false, motivo: "errore_lettura" };
  if ((presa.data ?? []).length === 0) return { eseguita: false, motivo: "occupata" };

  const stat = statisticheRegionaliVuote();
  const misure: Misure = { richiesteDb: 0, msDb: 0 };
  const oggi = giornoDiRoma(inizio);
  const salvato = (riga.cursore ?? {}) as { datiDel?: string };
  let cursore: Record<string, unknown> = { ...salvato };
  let invariataAllaFonte = false;
  let sospesa = false;
  let errore: string | null = null;
  const limiti =
    fonte === "sintel"
      ? limitiValidi(opzioni.limiti, LIMITI_SINTEL_PREDEFINITI, LIMITI_SINTEL_INTERVALLI)
      : fonte === "sater"
        ? limitiValidi(opzioni.limiti, LIMITI_INTERCENTER_PREDEFINITI, LIMITI_INTERCENTER_INTERVALLI)
        : fonte === "tuttogare"
          ? limitiValidi(opzioni.limiti, LIMITI_TUTTOGARE_PREDEFINITI, LIMITI_TUTTOGARE_INTERVALLI)
          : fonte === "asmecomm"
            ? // ASMECOMM (01/12): lettore TuttoGare, un solo host per moltissimi enti: 25 richieste a giro (home compresa), pausa 3 s
              limitiValidi(opzioni.limiti, LIMITI_ASMECOMM_PREDEFINITI, LIMITI_TUTTOGARE_INTERVALLI)
          : fonte === "traspare"
            ? // Traspare (01/12): solo pagine d'elenco, a turno tra le istanze: 30 richieste a giro, pausa 4 s
              limitiValidi(opzioni.limiti, LIMITI_TRASPARE_PREDEFINITI, LIMITI_TRASPARE_INTERVALLI)
          : fonte === "tuttogare_anteprima"
            ? // anteprima di TuttoGare (sweep del 01/12): 30 richieste a giro, a turno tra le istanze, pausa 3 s
              limitiValidi(opzioni.limiti, LIMITI_ANTEPRIMA_PREDEFINITI, LIMITI_TUTTOGARE_INTERVALLI)
          : fonte === "start"
            ? limitiValidi(opzioni.limiti, LIMITI_START_PREDEFINITI, LIMITI_START_INTERVALLI)
            : ISTANZE_AFLINK[fonte].paginazione
              ? limitiValidi(opzioni.limiti, LIMITI_AFLINK_PAGINATI_PREDEFINITI, LIMITI_AFLINK_PAGINATI_INTERVALLI)
              : ISTANZE_AFLINK[fonte].contaReindirizzamenti
                ? // SIAPS (27/11, in produzione): la lettura passa da un reindirizzamento contato (2 richieste); 4 = un nuovo tentativo possibile,
                  // come nei collaudi, ed è il massimo ammesso per le istanze AF senza pagine. SardegnaCAT e SATER come prima (2).
                  limitiValidi(opzioni.limiti, { ...LIMITI_AFLINK_PREDEFINITI, richiesteMassime: 4 }, LIMITI_AFLINK_INTERVALLI)
                : limitiValidi(opzioni.limiti, LIMITI_AFLINK_PREDEFINITI, LIMITI_AFLINK_INTERVALLI);
  // Fase 2 (EmPULIA, SIAPS): ogni reindirizzamento seguito conta come una richiesta; le altre fonti contano come sempre
  const contaReindirizzamenti = fonte !== "sintel" && fonte !== "tuttogare" && fonte !== "asmecomm" && fonte !== "tuttogare_anteprima" && fonte !== "traspare" && fonte !== "start" && ISTANZE_AFLINK[fonte].contaReindirizzamenti === true;
  const sessione = new SessioneFonte(fonte === "sintel" ? "Sintel" : fonte === "tuttogare" ? "TuttoGare" : fonte === "asmecomm" ? "ASMECOMM" : fonte === "tuttogare_anteprima" ? "TuttoGare (anteprima)" : fonte === "traspare" ? "Traspare" : fonte === "start" ? "START" : ISTANZE_AFLINK[fonte].nome, limiti, opzioni.fetchFn, undefined, ua.valore, contaReindirizzamenti);
  // TuttoGare: il cursore nuovo (gare lette per istanza) si salva solo a giro finito, quando i bandi letti sono scritti
  let cursoreTuttoGareNuovo: CursoreTuttoGare | null = null;
  // TuttoGare (rotazione, 01/12): i turni delle istanze, salvati con il cursore e alle stesse condizioni
  let turniTuttoGareNuovi: TurniTuttoGare | null = null;
  // Traspare (01/12): i turni delle sue istanze, nel suo cursore («traspare_turni»), alle stesse condizioni
  let turniTrasparaNuovi: TurniTuttoGare | null = null;
  // START: i numeri dell'elenco letto e se la lettura è arrivata in fondo senza errori (per l'uscita dalle aperte, decisione 1c)
  let elencoStart: { numeri: Set<string>; completo: boolean } | null = null;
  let esitoStart: { escono: number; rientrano: number; proposte: number; numeroStart: number } | null = null;
  let datiDel: string | null = null;
  // K6: giro scritto per intero entro il tempo massimo; righe di Sintel uguali al conteggio della fonte; allarmi del giro
  let giroFinito = true;
  let completoAllaFonte = true;
  let dichiarati: number | null = null;
  const allarmi: string[] = [];

  try {
    let bandi: BandoRegionale[] = [];
    if (fonte === "sintel") {
      const lettore = new LettoreSintel(sessione);
      datiDel = await lettore.dataAggiornamento();
      if (datiDel && salvato.datiDel === datiDel) invariataAllaFonte = true;
      else {
        const { righe: righeSintel, completo } = await lettore.leggiDaGiorno(oggi, PAGINE_MASSIME_SINTEL);
        if (!completo) throw new ErroreFonte(`Sintel: più di ${PAGINE_MASSIME_SINTEL} pagine di righe con scadenza futura: connettore sospeso finché non si verifica`, 200, true);
        // completezza (K6): le righe lette devono essere quante ne conta la fonte con lo stesso filtro (una richiesta in più, dentro il tetto
        // del giro). Se no: allarme, si scrive quello che c'è, ma la data dei dati NON avanza e il giro dopo rilegge tutto
        dichiarati = await lettore.contaDaGiorno(oggi);
        if (dichiarati !== righeSintel.length) {
          completoAllaFonte = false;
          allarmi.push("conteggio_diverso");
        }
        const { procedure, righeScartate } = leggiRigheSintel(righeSintel, oggi);
        if (righeScartate > 0) conta(stat.esclusi, "riga_senza_identificativo", righeScartate);
        stat.letti += procedure.length;
        for (const p of procedure) {
          if (p.tipo === "esclusione") conta(stat.esclusi, p.motivo === "esclusa_per_oggetto" && p.regole?.length ? `esclusa_per_oggetto:${p.regole.join("+")}` : p.motivo);
          else {
            const b = bandoDaSintel(p, oggi);
            if (b) bandi.push(b);
            else conta(stat.esclusi, "riservata");
          }
        }
      }
    } else if (fonte === "sater") {
      // SATER (Fase 2): API del portale Intercent-ER, 3 cartelle. Un elenco più corto di quanto dichiara: allarme, si scrive quello che c'è
      // (mai pagine indovinate). La stessa procedura in due cartelle si legge una volta sola (la prima nell'ordine delle cartelle)
      const { cartelle } = await new LettoreIntercenter(sessione).leggiCartelle();
      const visti = new Set<string>();
      for (const { cartella, elementi, totaleDichiarato } of cartelle) {
        if (totaleDichiarato !== null && totaleDichiarato > elementi.length && !allarmi.includes("conteggio_diverso")) allarmi.push("conteggio_diverso");
        const letti = leggiElementiIntercenter(cartella, elementi, inizio);
        stat.letti += letti.length;
        for (const p of letti) {
          if (p.tipo === "esclusione") conta(stat.esclusi, p.motivo === "esclusa_per_oggetto" && p.regole?.length ? `esclusa_per_oggetto:${p.regole.join("+")}` : p.motivo);
          else if (visti.has(p.meta.idPiattaforma)) conta(stat.esclusi, "doppione_tra_cartelle");
          else {
            visti.add(p.meta.idPiattaforma);
            const b = bandoDaIntercenter(p, oggi);
            if (b) bandi.push(b);
            else conta(stat.esclusi, "riservata");
          }
        }
      }
    } else if (fonte === "tuttogare" || fonte === "asmecomm" || fonte === "tuttogare_anteprima") {
      // TuttoGare (Fase 2, in costruzione): istanze dell'anagrafica, home + dettagli delle gare nuove o cambiate (tuttogare.ts). Un'istanza
      // non leggibile (rete, 5xx, reindirizzamento) non ferma le altre: allarme; una sospensione (401/403/429, formato) ferma tutto il giro.
      // ASMECOMM (01/12): stesso lettore, con le SUE istanze (fonte propria, nascosta) e il suo cursore nella sua riga
      // Rotazione (sweep del 01/12): le istanze a turno, prima le mai servite e quelle servite da più tempo (tuttogare-calcoli.ts); quelle
      // fuori dal tetto aspettano il giro dopo senza errore; avviso se un'istanza resta non servita oltre 48 ore
      const prima = cursoreTuttoGare((riga.cursore as { tuttogare?: unknown } | null)?.tuttogare);
      // anteprima (sweep del 01/12): le SUE istanze, la quarantena, con la sua riga e il suo cursore
      const istanzeFonte = fonte === "asmecomm" ? istanzeAttiveAsmecomm() : fonte === "tuttogare_anteprima" ? istanzeAttiveAnteprima() : istanzeAttiveTuttoGare();
      const turniPrima = turniTuttoGare((riga.cursore as { tuttogare_turni?: unknown } | null)?.tuttogare_turni, istanzeFonte, inizio);
      const letto = await new LettoreTuttoGare(sessione).leggiIstanze(ordinePerTurno(istanzeFonte, turniPrima), prima, oggi);
      if (letto.errori.length > 0) allarmi.push("istanza_non_letta");
      if (letto.rimandati > 0) allarmi.push("dettagli_rimandati");
      turniTuttoGareNuovi = aggiornaTurniTuttoGare(turniPrima, [...letto.istanze.filter((l) => l.rimandati === 0).map((l) => l.istanza.host), ...letto.errori.map((e) => e.host)], istanzeFonte, inizio);
      if (istanzeInRitardo(istanzeFonte, turniTuttoGareNuovi, inizio).length > 0) allarmi.push("istanza_in_ritardo");
      for (const l of letto.istanze) {
        conta(stat.esclusi, "affidamento", l.esclusiDallaRiga.length);
        stat.letti += l.esclusiDallaRiga.length + l.dettagli.length;
        for (const { codice, dettaglio } of l.dettagli) {
          const p = leggiGaraTuttoGare(l.istanza, codice, dettaglio, inizio);
          if (p.tipo === "esclusione") conta(stat.esclusi, p.motivo === "esclusa_per_oggetto" && p.regole?.length ? `esclusa_per_oggetto:${p.regole.join("+")}` : p.motivo);
          else {
            const b = bandoDaTuttoGare(p, oggi, fonte);
            if (b) bandi.push(b);
            else conta(stat.esclusi, "riservata");
          }
        }
      }
      if (letto.errori.length > 0 && letto.istanze.length === 0) errore = `TuttoGare: nessuna istanza letta (${letto.errori.map((e) => e.host).join(", ").slice(0, 600)})`;
      cursoreTuttoGareNuovo = aggiornaCursoreTuttoGare(prima, letto.istanze.map((l) => ({ host: l.istanza.host, righe: l.righe, trattati: l.trattati })), oggi);
    } else if (fonte === "traspare") {
      // Traspare (Fase 2, 01/12): connettore SOLO ELENCO (traspare.ts): le pagine «Gare e Procedure in Corso» delle istanze, A TURNO (stessa
      // rotazione di TuttoGare), nessun dettaglio. Un'istanza non leggibile non ferma le altre (allarme); una sospensione ferma tutto il giro
      const istanzeFonte = istanzeAttiveTraspare();
      const turniPrima = turniTuttoGare((riga.cursore as { traspare_turni?: unknown } | null)?.traspare_turni, istanzeFonte, inizio);
      const letto = await new LettoreTraspare(sessione).leggiIstanze(ordinePerTurno(istanzeFonte, turniPrima));
      if (letto.errori.length > 0) allarmi.push("istanza_non_letta");
      if (letto.incomplete > 0) allarmi.push("elenco_non_completo");
      if (letto.istanze.some((l) => l.paginaRipetuta)) allarmi.push("paginazione_non_riconosciuta");
      // servita = elenco letto fino all'ultima pagina, oppure errore (torna in fondo); con pagine rimaste resta davanti al giro dopo
      turniTrasparaNuovi = aggiornaTurniTuttoGare(turniPrima, [...letto.istanze.filter((l) => l.completa).map((l) => l.istanza.host), ...letto.errori.map((e) => e.host)], istanzeFonte, inizio);
      if (istanzeInRitardo(istanzeFonte, turniTrasparaNuovi, inizio).length > 0) allarmi.push("istanza_in_ritardo");
      for (const l of letto.istanze) {
        stat.letti += l.schede.length;
        for (const s of l.schede) {
          const p = leggiGaraTraspare(l.istanza, s, inizio);
          if (p.tipo === "esclusione") conta(stat.esclusi, p.motivo === "esclusa_per_oggetto" && p.regole?.length ? `esclusa_per_oggetto:${p.regole.join("+")}` : p.motivo);
          else {
            const b = bandoDaTraspare(p, oggi);
            if (b) bandi.push(b);
            else conta(stat.esclusi, "riservata");
          }
        }
      }
      if (letto.errori.length > 0 && letto.istanze.length === 0) errore = `Traspare: nessuna istanza letta (${letto.errori.map((e) => e.host).join(", ").slice(0, 600)})`;
    } else if (fonte === "start") {
      // START (Fase 2, in costruzione): l'elenco pubblico delle aperte, tutte le pagine (start.ts), dentro la finestra del robots.txt. Nessun
      // dettaglio: la scadenza arriva dalla PVL con l'unione per CIG. Una pagina non letta: si scrive quello che c'è, ma il giro non è
      // completo (allarme); nessuna gara esce dalle aperte
      const letto = await new LettoreStart(sessione, ora).leggiElenco();
      dichiarati = letto.totaleDichiarato;
      if (letto.paginaRipetuta) allarmi.push("paginazione_non_riconosciuta");
      else if (letto.interruzione) allarmi.push("elenco_non_completo");
      if (letto.pagine === 0) errore = `START: nessuna pagina dell'elenco letta (${(letto.interruzione ?? "").slice(0, 300)})`;
      stat.letti += letto.righe.length;
      for (const r of letto.righe) {
        const p = leggiGaraStart(r, inizio);
        if (p.tipo === "esclusione") conta(stat.esclusi, p.motivo === "esclusa_per_oggetto" && p.regole?.length ? `esclusa_per_oggetto:${p.regole.join("+")}` : p.motivo);
        else {
          const b = bandoDaStart(p, oggi);
          if (b) bandi.push(b);
          else conta(stat.esclusi, "riservata");
        }
      }
      elencoStart = { numeri: new Set(letto.righe.map((r) => r.numero)), completo: letto.completo };
    } else {
      const feed = await new LettoreAflink(fonte, sessione).leggiFeed();
      // feed «scivolato» (K6): l'avviso più vecchio è più recente dell'ultimo giro riuscito → qualcosa può essere uscito dal feed
      if (bucoPossibileFeed(pubblicazionePiuVecchiaAflink(feed.elementi), riga.ultimo_successo_il ? giornoDiRoma(new Date(riga.ultimo_successo_il)) : null)) allarmi.push("buco_possibile");
      // Fase 2 (EmPULIA): pagine del feed non lette tutte (totale non raggiunto, pagina ripetuta, oltre il massimo): si scrive quello che c'è
      if (!feed.completo) allarmi.push("elenco_non_completo");
      const letti = leggiElementiAflink(fonte, feed.elementi, inizio);
      stat.letti += letti.length;
      for (const p of letti) {
        if (p.tipo === "esclusione") conta(stat.esclusi, p.motivo === "esclusa_per_oggetto" && p.regole?.length ? `esclusa_per_oggetto:${p.regole.join("+")}` : p.motivo);
        else {
          const b = bandoDaAflink(p, oggi);
          if (b) bandi.push(b);
          else conta(stat.esclusi, "riservata");
        }
      }
    }
    // la scrittura usa il motore di unione unico; a blocchi di 200 bandi, entro il tempo massimo del giro (oltre: il giro si ferma, non è
    // finito e la data dei dati non avanza: il giro dopo rilegge; le scritture fatte sono idempotenti)
    for (let i = 0; i < bandi.length; i += 200) {
      if (ora().getTime() - inizio.getTime() >= tempoMassimoMs) {
        giroFinito = false;
        break;
      }
      await applicaPaginaBandiRegionali(admin, bandi.slice(i, i + 200), { fonte, modo: "incrementale", adesso: inizio, misure, stat, nascoste, proponi: fonte === "sintel", classificazioni, evidenza, esecuzioneId });
    }
    bandi = [];
    if (datiDel && giroFinito && completoAllaFonte) cursore = { ...cursore, datiDel };
    if (cursoreTuttoGareNuovo && giroFinito) cursore = { ...cursore, tuttogare: cursoreTuttoGareNuovo, ...(turniTuttoGareNuovi ? { tuttogare_turni: turniTuttoGareNuovi } : {}) };
    if (turniTrasparaNuovi && giroFinito) cursore = { ...cursore, traspare_turni: turniTrasparaNuovi };
    // START: uscita e rientro nelle aperte (1c) e suggerimenti per stesso numero START (mai unioni automatiche); l'uscita SOLO dopo un giro
    // completo e interamente riuscito (tutte le pagine lette, tutte le scritture fatte, nessun errore)
    if (elencoStart) {
      esitoStart = await dopoGiroStart(admin, elencoStart.numeri, elencoStart.completo && giroFinito && !errore, inizio.toISOString(), misure);
      stat.proposte += esitoStart.proposte;
    }
    // SIAPS: suggerimenti per stesso IdMsg nel collegamento (il feed non ha il CIG); mai unioni automatiche
    if (fonte === "siaps" && giroFinito) stat.proposte += await dopoGiroSiaps(admin, inizio.toISOString(), misure);
    // GIADA e ASMECOMM (01/12): suggerimenti per le gare SENZA CIG con lo stesso identificativo nel collegamento ufficiale di un'altra gara
    if ((fonte === "giada" || fonte === "asmecomm") && giroFinito) stat.proposte += await dopoGiroSuggerimentiPerId(admin, fonte, inizio.toISOString(), misure);
  } catch (e) {
    errore = e instanceof Error ? e.message.slice(0, 900) : String(e).slice(0, 900);
    sospesa = e instanceof ErroreFonte && e.sospendi;
  }

  const fine = ora();
  const durataMs = fine.getTime() - inizio.getTime();
  const conteggi = {
    ...(riga.conteggi ?? {}),
    ...(sospesa ? { sospensione: { il: fine.toISOString(), motivo: errore } } : {}),
    ultimo_giro: { iniziato_il: inizio.toISOString(), durata_ms: durataMs, invariata_alla_fonte: invariataAllaFonte, giro_finito: giroFinito, dichiarati, allarmi, limiti, ...stat, ...(esitoStart ? { start: esitoStart } : {}), fonte: { richieste: sessione.richieste, byte: sessione.byte, ms: sessione.ms }, db: misure, errore },
  };
  await admin
    .from("radar_fonti_stato")
    .update({
      blocco_fino_a: null,
      conteggi,
      cursore,
      aggiornata_il: fine.toISOString(),
      // come per la PVL (S3): l'ultimo successo solo a giro finito; la data dei dati solo se il giro è finito e completo alla fonte
      ...(errore ? { ultimo_errore: errore, ultimo_errore_il: fine.toISOString() } : giroFinito ? { ultimo_successo_il: fine.toISOString(), ...(datiDel && completoAllaFonte ? { dati_aggiornati_al: datiDel } : {}) } : {}),
      ...(sospesa ? { attiva: false } : {}),
    })
    .eq("fonte", fonte);

  return { eseguita: true, fonte, invariataAllaFonte, sospesa, giroFinito, dichiarati, allarmi, statistiche: { ...stat, fonte: { richieste: sessione.richieste, byte: sessione.byte, ms: sessione.ms }, db: misure }, durataMs, errore };
}

/**
 * START dopo il giro (Fase 2, decisioni del coordinamento del 26/11):
 *   1) uscita e rientro nelle aperte (transizioniStatoStart, tre paletti): lo stato si scrive SOLO su quelle gare e con un controllo sullo
 *      stato di partenza; nessuna riga nel registro e nessuna notifica (non è una notizia della fonte: è l'assenza dall'elenco). L'uscita solo
 *      se «completoERiuscito»; il rientro sempre (evidenza positiva);
 *   2) SUGGERIMENTI in console (mai unioni automatiche, regola del 17/11) per le gare nate da START, aperte e con START come unica fonte, quando
 *      un'altra gara dell'archivio ha lo stesso numero START nel collegamento ufficiale ai documenti (le gare TED con collegamento START non
 *      hanno il CIG). Solo letture dell'archivio: nessuna richiesta alla fonte.
 */
async function dopoGiroStart(admin: SupabaseClient, numeri: ReadonlySet<string>, completoERiuscito: boolean, iso: string, misure: Misure): Promise<{ escono: number; rientrano: number; proposte: number; numeroStart: number }> {
  const { data } = await misura(misure, "gare di START per lo stato", () =>
    admin.from("radar_procedure").select("id, chiave, stato, scadenza_giorno, fonti").contains("fonti", ["start"]).in("stato", ["aperta", "sconosciuto"]).is("unita_a", null).limit(5000).returns<GaraStartInArchivio[]>(),
  );
  const gare = data ?? [];
  const t = transizioniStatoStart(gare, numeri, completoERiuscito);
  for (const b of blocchi(t.escono, 100)) {
    await misura(misure, "gare di START fuori dalle aperte", () => admin.from("radar_procedure").update({ stato: "sconosciuto" }).in("id", b).eq("stato", "aperta").is("scadenza_giorno", null));
  }
  for (const b of blocchi(t.rientrano, 100)) {
    await misura(misure, "gare di START di nuovo aperte", () => admin.from("radar_procedure").update({ stato: "aperta" }).in("id", b).eq("stato", "sconosciuto"));
  }

  const escono = new Set(t.escono);
  const sole = gare.filter((g) => g.chiave.startsWith("start:") && (g.fonti ?? []).length === 1 && g.stato === "aperta" && !escono.has(g.id));
  // «*» è il carattere jolly di PostgREST per ilike (come «%»); il numero START ha solo cifre e un trattino
  const proposte = await propostePerIdNelCollegamento(admin, sole, "start", (n) => `*/tendering/tenders/${n}/*`, numeroStartDaUrl, (n) => `Stesso numero START (${n}) nel collegamento ufficiale ai documenti, senza CIG in comune: da verificare`, "gare con lo stesso numero START nel collegamento", misure);
  const r = proposte.length > 0 ? await proponiCollegamenti(admin, proposte, iso, misure) : { proposte: 0, saltate: 0 };
  return { escono: t.escono.length, rientrano: t.rientrano.length, proposte: r.proposte, numeroStart: proposte.length };
}

/**
 * SUGGERIMENTI (mai unioni automatiche, regola del 17/11) per le gare nate da una fonte (chiave «<fonte>:<id>») quando un'altra gara
 * dell'archivio ha lo STESSO identificativo nel collegamento ufficiale ai documenti (START: il numero START; SIAPS: l'IdMsg dei BT-15). Il
 * filtro ilike è solo una prima scrematura: l'identificativo si riconosce poi con la regola esatta (idDaUrl). Solo letture dell'archivio.
 */
async function propostePerIdNelCollegamento(
  admin: SupabaseClient,
  gare: readonly { id: string; chiave: string }[],
  fonte: string,
  schema: (id: string) => string,
  idDaUrl: (url: string | null) => string | null,
  motivo: (id: string) => string,
  passo: string,
  misure: Misure,
): Promise<Proposta[]> {
  const proposte: Proposta[] = [];
  const prefisso = `${fonte}:`;
  for (const b of blocchi(gare.filter((g) => g.chiave.startsWith(prefisso)), 20)) {
    const filtro = b.map((g) => `url_documenti.ilike.${schema(g.chiave.slice(prefisso.length))}`).join(",");
    const { data: altre } = await misura(misure, passo, () => admin.from("radar_procedure").select("id, url_documenti").or(filtro).is("unita_a", null).limit(500).returns<{ id: string; url_documenti: string | null }[]>());
    for (const a of altre ?? []) {
      const id = idDaUrl(a.url_documenti);
      const g = id ? b.find((x) => x.chiave === `${prefisso}${id}`) : undefined;
      if (g && id && a.id !== g.id) proposte.push({ a: g.id, b: a.id, motivo: motivo(id), fonte });
    }
  }
  return proposte;
}

/**
 * SIAPS dopo il giro (Fase 2): il feed non dà MAI il CIG, quindi la stessa gara pubblicata anche da PVL o TED non si unisce da sola.
 * SUGGERIMENTI in console (decisione del coordinamento del 27/11, opzione (a)) per le gare SOLO SIAPS e aperte, quando un'altra gara ha lo
 * stesso IdMsg nel collegamento ufficiale («portale.soresa.it/aflink/direct/link/?id=…» o «DettaglioProcedura.asp?ID=…»).
 */
/**
 * GIADA e ASMECOMM dopo il giro (Fase 2, cantiere TuttoGare/AF, 01/12): SUGGERIMENTI in console (mai unioni automatiche, regola del 17/11)
 * per le gare nate dalla fonte, aperte, con la fonte come unica fonte (quelle col CIG si uniscono da sole alla PVL), quando un'altra gara ha lo
 * stesso identificativo nel collegamento ufficiale ai documenti: GIADA «DettaglioProcedura.asp?ID=<IdMsg>» (o la pagina del bando),
 * ASMECOMM «/gare/dettaglio.php?codice=<codice>». Solo letture dell'archivio: nessuna richiesta alla fonte. SIAPS resta com'era.
 */
async function dopoGiroSuggerimentiPerId(admin: SupabaseClient, fonte: "giada" | "asmecomm", iso: string, misure: Misure): Promise<number> {
  const { data } = await misura(misure, `gare di ${fonte} per i suggerimenti`, () =>
    admin.from("radar_procedure").select("id, chiave, stato, fonti").contains("fonti", [fonte]).eq("stato", "aperta").is("unita_a", null).limit(5000).returns<{ id: string; chiave: string; stato: string; fonti: string[] | null }[]>(),
  );
  const sole = (data ?? []).filter((g) => (g.fonti ?? []).length === 1);
  const proposte =
    fonte === "giada"
      ? await propostePerIdNelCollegamento(admin, sole, "giada", (id) => `*giada.areacom.eu*${id}*`, idGiadaDaUrl, (id) => `Stesso identificativo GIADA (${id}) nel collegamento ufficiale ai documenti, senza CIG in comune: da verificare`, "gare con lo stesso identificativo GIADA", misure)
      : await propostePerIdNelCollegamento(admin, sole, "asmecomm", (id) => `*asmecomm.it*codice=${id}*`, codiceAsmecommDaUrl, (id) => `Stesso codice ASMECOMM (${id}) nel collegamento ufficiale ai documenti, senza CIG in comune: da verificare`, "gare con lo stesso codice ASMECOMM", misure);
  return proposte.length > 0 ? (await proponiCollegamenti(admin, proposte, iso, misure)).proposte : 0;
}

async function dopoGiroSiaps(admin: SupabaseClient, iso: string, misure: Misure): Promise<number> {
  const { data } = await misura(misure, "gare di SIAPS per i suggerimenti", () =>
    admin.from("radar_procedure").select("id, chiave, stato, fonti").contains("fonti", ["siaps"]).eq("stato", "aperta").is("unita_a", null).limit(5000).returns<{ id: string; chiave: string; stato: string; fonti: string[] | null }[]>(),
  );
  const sole = (data ?? []).filter((g) => (g.fonti ?? []).length === 1);
  const proposte = await propostePerIdNelCollegamento(admin, sole, "siaps", (id) => `*id=${id}*`, idSiapsDaUrl, (id) => `Stesso identificativo SIAPS (${id}) nel collegamento ufficiale ai documenti, senza CIG nel feed: da verificare`, "gare con lo stesso identificativo SIAPS nel collegamento", misure);
  return proposte.length > 0 ? (await proponiCollegamenti(admin, proposte, iso, misure)).proposte : 0;
}
