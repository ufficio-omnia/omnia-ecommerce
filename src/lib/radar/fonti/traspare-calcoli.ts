// Traspare (L&G Solution; Fase 2, decisione dell'utente del 01/12: PEC inviata, responsabilità assunta, «modello EmPULIA»): logica PURA del
// connettore «SOLO ELENCO» (nessuna rete, nessun database). Una piattaforma per ente, sottodominio «<ente>.traspare.com».
//
// Ricognizione T1 del 01/12 (11 richieste, tre istanze: centralecommittenzagarlasco, montedoro, suaprovinciaavellino; allegati in B2):
//   - robots.txt «User-agent: * / Disallow:» (vuoto): tutto permesso; nessun CAPTCHA, l'accesso serve solo alle aree riservate;
//   - l'elenco «Gare e Procedure in Corso» è DISEGNATO DAL SERVER: «/announcements?status=2», 5 schede per pagina, pagine successive
//     «/announcements?page=N&status=2» collegate dalla pagina stessa (mai indovinate). I collegamenti della home portano «reset=true», che
//     fa solo un 302 verso lo stesso indirizzo senza reset: qui si usa l'indirizzo senza reset (nessun rinvio, nessun cookie);
//   - ogni scheda («article.tender-card») porta già: tipo di procedura, SCADENZA con ora e fuso («14/01/2027 12:00 - Europe/Rome»),
//     oggetto e collegamento al dettaglio («/announcements/<n>»), stato, criterio, CIG, «Indetta da» (struttura → ente), importo;
//   - il dettaglio aggiunge solo «Tipo di appalto» e la pubblicazione, e NON ha il CPV: NON si legge (decisione del coordinamento: connettore
//     solo elenco; il CPV arriva con l'unione per CIG con la PVL). La scheda contiene anche il nome del RUP: dato personale, MAI letto né
//     salvato (il lettore non estrae quel riquadro).
// Identità: «traspare:<host>:<id>» (l'id è dell'istanza), piattaforma_id VUOTO (vincolo della 0120, come TuttoGare); id_fonte «<host>:<id>».
import type { IdRegione } from "../territorio";
import { maiuscoleIniziali } from "../territorio";
import { classificaGara, type SettoreRadar } from "../settori";
import { entraInOpportunita, opportunita, type Opportunita } from "../opportunita-calcoli";
import { cigTuttoGare, importoTuttoGare, scadenzaTuttoGare, testoHtml } from "./tuttogare-calcoli";
import { giornoDiRoma, impronta, type ScadenzaTed } from "./ted-calcoli";
import { settoriDopoNatura } from "./natura-contratto";
import type { LimitiFonte } from "./sessione-fonte";
import type { RecordLotto, RecordProcedura } from "./tipi";

// ───── anagrafica delle istanze ─────

export type IstanzaTraspare = {
  // host canonico (minuscolo), sottodominio di traspare.com
  host: string;
  // il nome dell'ente titolare come nel titolo della piattaforma
  nome: string;
  // regione SOLO dove l'archivio la dà (gare PVL/TED di quell'host); altrimenti null, mai presunta
  regione: IdRegione | null;
  // centrale di committenza o unione: l'ente della gara è quello indicato in «Indetta da»
  multiEnte: boolean;
  // l'istanza si legge (oltre alle guardie della fonte)
  attiva: boolean;
  // pagine dell'elenco lette al più per giro su questa istanza (le altre al turno dopo)
  pagineMassime: number;
  // T1 = ricognizione del 01/12, T3 = ricognizione del 02/12 (espansione a tutti gli enti dell'archivio): robots.txt ed elenco verificati
  scoperta: "T1" | "T3";
};

export const ISTANZE_TRASPARE: readonly IstanzaTraspare[] = [
  { host: "centralecommittenzagarlasco.traspare.com", nome: "Centrale di Committenza presso il comune di Garlasco", regione: "lombardia", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T1" },
  { host: "montedoro.traspare.com", nome: "C.U.C. c/o Unione dei Comuni Montedoro", regione: "puglia", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T1" },
  { host: "suaprovinciaavellino.traspare.com", nome: "Stazione Unica Appaltante della Provincia di Avellino", regione: "campania", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T1" },
  // T3 (02/12, via dell'utente: tutti gli enti dell'archivio): 30 istanze con robots.txt aperto ed elenco «in corso» letto correttamente (almeno
  // una scheda, mai il RUP). Nome dal titolo della pagina, regione SOLO dall'archivio (gare PVL/TED di quell'host), mai presunta
  { host: "maeci.traspare.com", nome: "Ministero degli Affari Esteri e della Cooperazione Internazionale", regione: "lazio", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "comunetermoli.traspare.com", nome: "C.U.C. Termoli", regione: "molise", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "comunitamontagnacarnia.traspare.com", nome: "Comunità Montagna della Carnia", regione: "friuli_venezia_giulia", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "suamontidauni.traspare.com", nome: "C.U.C. Monti Dauni", regione: "puglia", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "umpinerolese.traspare.com", nome: "C.U.C. Unione Montana del Pinerolese", regione: "piemonte", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "cucacquese.traspare.com", nome: "C.U.C. Acquese", regione: "piemonte", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "cucgrupposistemisalerno.traspare.com", nome: "Cuc del Gruppo Sistemi Salerno", regione: "campania", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "cuclapietra.traspare.com", nome: "C.U.C. La Pietra", regione: "liguria", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "cucvalledelsabato.traspare.com", nome: "C.U.C. Valle del Sabato", regione: "campania", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "finaleligure.traspare.com", nome: "Comune di Finale Ligure", regione: "liguria", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "mariano-comense.traspare.com", nome: "Comune di Mariano Comense", regione: "lombardia", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "teatrobiondo.traspare.com", nome: "Teatro Biondo Palermo", regione: "sicilia", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "ufficiogarecomunesantanastasia.traspare.com", nome: "Comune di Sant'Anastasia", regione: "campania", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "unionemontanavlcc.traspare.com", nome: "C.U.C. Unione Montana di Comuni delle Valli di Lanzo, Ceronda e Casternone", regione: "piemonte", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "amiutrani.traspare.com", nome: "AMIU S.p.A.", regione: "puglia", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "asp.traspare.com", nome: "Asti Servizi Pubblici S.p.A.", regione: "piemonte", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "brandizzo.traspare.com", nome: "Comune di Brandizzo", regione: "piemonte", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "comunedicosenza.traspare.com", nome: "Comune di Cosenza", regione: "calabria", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "comunesansevero.traspare.com", nome: "Comune di San Severo", regione: "puglia", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "comunevibovalentia.traspare.com", nome: "Comune di Vibo Valentia", regione: "calabria", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "cucalba.traspare.com", nome: "C.U.C. Alba", regione: "piemonte", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "cucdellagodiocchito.traspare.com", nome: "Centrale Unica di Committenza del Lago di Occhito", regione: "puglia", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "cucdeltavoliere.traspare.com", nome: "C.U.C. del Tavoliere", regione: "puglia", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "cucunionecomuniciriacese.traspare.com", nome: "C.U.C. Unione Comuni del Ciriacese e Basso Canavese", regione: "piemonte", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "frosolone.traspare.com", nome: "Comune di Frosolone", regione: "molise", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "guidoniamontecelio.traspare.com", nome: "Comune di Guidonia Montecelio", regione: "lazio", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "kymamobilita.traspare.com", nome: "KYMA MOBILITÀ S.p.A.", regione: "puglia", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "portalegareuniupo.traspare.com", nome: "Università degli Studi del Piemonte Orientale “Amedeo Avogadro”", regione: "piemonte", multiEnte: false, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "suaprovinciacosenza.traspare.com", nome: "S.U.A. Provincia di Cosenza", regione: "calabria", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
  { host: "velletri.traspare.com", nome: "CENTRALE UNICA DI COMMITTENZA tra i Comuni di Velletri - Comune di Lariano e la Velletri Servizi S.p.a – Volsca Ambiente e Servizi S.p.a e Fondazione Arte e Cultura del Comune di Velletri", regione: "lazio", multiEnte: true, attiva: true, pagineMassime: 10, scoperta: "T3" },
];

// IN ATTESA (T3, 02/12): 20 host dell'archivio con robots.txt aperto ed elenco valido ma SENZA gare in corso quel giorno (schede non verificabili):
// fuori finché un ricontrollo (1 richiesta ciascuno, da autorizzare) non trova gare. Stessa regola delle istanze TuttoGare vuote.
export const ISTANZE_CANDIDATE_TRASPARE: readonly string[] = [
  "borgosandalmazzo.traspare.com",
  "cucbra.traspare.com",
  "provinciaasti.traspare.com",
  "altocalore.traspare.com",
  "arcapugliacentrale.traspare.com",
  "atocittametropolitanadimilano.traspare.com",
  "castellaneta.traspare.com",
  "cavadetirreni.traspare.com",
  "comunefrancavillafontana.traspare.com",
  "comunegiaveno.traspare.com",
  "comunemaddaloni.traspare.com",
  "comunemontefusco.traspare.com",
  "comunevalpratosoana.traspare.com",
  "cuccuorgne.traspare.com",
  "gaia-at.traspare.com",
  "ospedalesettimo.traspare.com",
  "ostuni.traspare.com",
  "parconazionalepollino.traspare.com",
  "sanfrancescoalcampo.traspare.com",
  "suaterreufita.traspare.com",
];

const HOST_VALIDO = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.traspare\.com$/;

export function istanzaTrasparaDaHost(host: string | null | undefined): IstanzaTraspare | null {
  const h = (host ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!HOST_VALIDO.test(h)) return null;
  return ISTANZE_TRASPARE.find((i) => i.host === h) ?? null;
}

export function istanzeAttiveTraspare(): IstanzaTraspare[] {
  return ISTANZE_TRASPARE.filter((i) => i.attiva);
}

// Una pagina d'elenco per richiesta, istanze a turno: 30 richieste a giro, pausa 4 s (02/12: con tutti gli enti dell'archivio, da 20 a 30).
// Fino a 10 pagine per istanza (02/12: la CUC Montedoro ne aveva 7 in T1 e il lettore riparte dalla prima a ogni turno: con 6 l'ultima
// pagina non si sarebbe mai letta)
export const LIMITI_TRASPARE_PREDEFINITI: LimitiFonte = { pausaMs: 4_000, timeoutMs: 30_000, tentativi: 2, richiesteMassime: 30 };
export const LIMITI_TRASPARE_INTERVALLI: Record<keyof LimitiFonte, { min: number; max: number }> = {
  pausaMs: { min: 2_000, max: 60_000 },
  timeoutMs: { min: 5_000, max: 120_000 },
  tentativi: { min: 1, max: 3 },
  richiesteMassime: { min: 2, max: 30 },
};
// attribuzione per il cliente, senza il nome del software (come TuttoGare); uguale ad ATTRIBUZIONE_FONTE.traspare
export const ATTRIBUZIONE_TRASPARE = "Piattaforme telematiche delle stazioni appaltanti (dati pubblicati dagli enti)";

// ───── indirizzi: SOLO l'elenco delle gare in corso e le sue pagine ─────

export const PERCORSO_ELENCO_TRASPARE = "/announcements";

/** La pagina N dell'elenco «in corso» (1 = senza «page»). */
export function urlElencoTraspare(istanza: IstanzaTraspare, pagina = 1): string | null {
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 50) return null;
  return pagina === 1 ? `https://${istanza.host}${PERCORSO_ELENCO_TRASPARE}?status=2` : `https://${istanza.host}${PERCORSO_ELENCO_TRASPARE}?page=${pagina}&status=2`;
}

/** Il dettaglio pubblico di una gara: SOLO come collegamento per il cliente, MAI letto dal connettore. */
export function urlDettaglioTraspare(istanza: IstanzaTraspare, id: string): string | null {
  return /^\d{1,12}$/.test(id) ? `https://${istanza.host}/announcements/${id}` : null;
}

/** Un indirizzo si chiede SOLO se è https, sull'host dell'istanza, ed è una pagina dell'elenco «in corso» (nessun altro parametro). */
export function percorsoAmmessoTraspare(url: string, istanza: IstanzaTraspare): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.hostname.toLowerCase() !== istanza.host || u.port !== "" || u.username || u.password) return false;
  if (u.pathname !== PERCORSO_ELENCO_TRASPARE) return false;
  return u.search === "?status=2" || /^\?page=([2-9]|[1-4]\d|50)&status=2$/.test(u.search);
}

/** La risposta è un elenco Traspare: HTML con l'impronta della piattaforma e il titolo dell'elenco. */
export function sembraElencoTraspare(testo: string): boolean {
  return /<html[\s>]/i.test(testo) && /traspare/i.test(testo) && /Gare e Procedure in Corso/i.test(testo);
}

// ───── lettura dell'elenco ─────

export type SchedaTraspare = {
  id: string;
  procedura: string | null;
  scadenza: string | null;
  oggetto: string | null;
  stato: string | null;
  criterio: string | null;
  cig: string | null;
  indettaDa: string | null;
  importo: string | null;
  // impronta della scheda (cambia se cambia un campo letto): per il registro, mai il nome del RUP
  impronta: string;
};

const pulito = (html: string | undefined | null, max = 4000): string | null => {
  const t = testoHtml(html ?? "", max);
  return t || null;
};
// «<b>Etichetta:</b> valore» della scheda
const campoB = (scheda: string, etichetta: string): string | null => {
  const m = scheda.match(new RegExp(`<b>\\s*${etichetta}\\s*:?\\s*</b>([\\s\\S]*?)</div>`, "i"));
  return m ? pulito(m[1], 600) : null;
};

/** Le schede dell'elenco e i numeri delle pagine successive collegati dalla pagina. Il riquadro del RUP NON si legge. */
export function leggiElencoTraspare(html: string): { schede: SchedaTraspare[]; pagine: number[] } {
  const schede: SchedaTraspare[] = [];
  const pezzi = html.split(/<article\b[^>]*class\s*=\s*["'][^"']*\btender-card\b/i).slice(1);
  for (const grezzo of pezzi) {
    const s = grezzo.split(/<\/article\s*>/i)[0];
    const titolo = s.match(/<h2\b[^>]*class\s*=\s*["'][^"']*card__title[^"']*["'][^>]*>\s*<a\b[^>]*href\s*=\s*["']\/announcements\/(\d{1,12})["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!titolo) continue;
    const etichetta = s.match(/class\s*=\s*["'][^"']*tender-card__label[^"']*["'][^>]*>([\s\S]*?)<span\b[^>]*tender-card__deadline/i);
    const scadenza = s.match(/tender-card__deadline[^"']*["'][^>]*>\s*SCADENZA:\s*([^<]*)</i);
    const stato = s.match(/tender-card__pill--status[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    // importo: il riquadro «Importo …» o «Valore …» (MAI il riquadro «R.U.P.»)
    const importo = [...s.matchAll(/<strong>\s*([^<]*)<\/strong>\s*<br\s*\/?>([\s\S]*?)<\/div>/gi)].find((m) => /^(importo|valore)/i.test(m[1].trim()));
    const scheda: Omit<SchedaTraspare, "impronta"> = {
      id: titolo[1],
      procedura: etichetta ? (pulito(etichetta[1], 200)?.replace(/\s*-\s*$/, "") ?? null) : null,
      scadenza: scadenza ? pulito(scadenza[1], 80) : null,
      oggetto: pulito(titolo[2]),
      stato: stato ? pulito(stato[1], 60) : null,
      criterio: campoB(s, "Criterio di aggiudicazione"),
      cig: campoB(s, "CIG"),
      indettaDa: campoB(s, "Indetta da"),
      importo: importo ? pulito(importo[2], 100) : null,
    };
    schede.push({ ...scheda, impronta: impronta({ ...scheda }) });
  }
  const pagine = [...new Set([...html.matchAll(/href\s*=\s*["']\/announcements\?page=(\d{1,2})&(?:amp;)?status=2["']/gi)].map((m) => Number(m[1])))].filter((n) => n >= 2 && n <= 50).sort((a, b) => a - b);
  return { schede, pagine };
}

// ───── campi ─────

const norm = (t: string | null | undefined): string =>
  (t ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * «14/01/2027 12:00 - Europe/Rome» → giorno e istante. SOLO con il fuso di Roma (o senza fuso) l'ora è quella italiana; con un altro fuso
 * resta il solo giorno (l'ora non si presume mai). Il resto come TuttoGare (ora non indicata o mezzanotte: solo il giorno).
 */
export function scadenzaTraspare(v: string | null | undefined): ScadenzaTed | null {
  const s = (v ?? "").trim();
  const m = s.match(/^(.*?)(?:\s*-\s*([A-Za-z_]+\/[A-Za-z_]+))?$/);
  const valore = (m?.[1] ?? "").trim();
  const fuso = m?.[2] ?? null;
  const sc = scadenzaTuttoGare(valore);
  if (!sc) return null;
  if (fuso && fuso !== "Europe/Rome") return { giorno: sc.giorno, iso: null, oraIndicata: false, fonte: `${s.slice(0, 60)} (fuso diverso: ora non usata)` };
  return { ...sc, fonte: `${s.slice(0, 60)}` };
}

/**
 * Le opportunità dal tipo di procedura della scheda (vocabolario del filtro dell'elenco, T1 del 01/12) e dall'oggetto. Mai indovinare:
 *   - procedura aperta, ristretta, dialogo competitivo, partenariato, competitiva con negoziazione, negoziata CON pubblicazione del bando o
 *     «derivante da avvisi con cui si indice la gara» → bando;
 *   - negoziate senza bando o «con almeno N inviti» (anche «previa indagine di mercato»: è la fase degli inviti), RdO (richieste di offerta
 *     agli operatori scelti), confronto competitivo in adesione → riservata; ma se l'OGGETTO dichiara una candidatura (indagine di mercato,
 *     manifestazione d'interesse, avviso esplorativo) → quella candidatura (come le altre fonti);
 *   - affidamenti diretti (anche in house o in adesione) → affidamento (stessa eccezione per la candidatura dichiarata);
 *   - sistema dinamico di acquisizione → sistema di qualificazione;
 *   - tutto il resto → null (escluso come «tipo_sconosciuto», con l'avviso in console).
 */
export function opportunitaTraspare(procedura: string | null | undefined, oggetto: string | null | undefined): Opportunita | null {
  const p = norm(procedura);
  const o = norm(oggetto);
  const candidatura = (): Opportunita | null => {
    if (/indagin[ei] (?:conoscitiv[ao] |esplorativ[ao] )?di mercato|richiesta di preventiv\w* apert\w*/.test(o)) return opportunita("indagine_mercato");
    if (/manifestazion[ei] d[i']\s*interesse|avviso esplorativo/.test(o)) return opportunita("manifestazione_interesse");
    return null;
  };
  if (!p) return candidatura();
  if (/affidamento diretto/.test(p)) return candidatura() ?? opportunita("affidamento_diretto");
  if (/sistema dinamico/.test(p)) return opportunita("sistema_qualificazione");
  if (/negoziata/.test(p)) return /previa pubblicazione del bando|con previa pubblicazione|derivante da avvisi/.test(p) ? opportunita("bando") : (candidatura() ?? opportunita("riservata"));
  if (/^rdo\b|confronto competitivo/.test(p)) return candidatura() ?? opportunita("riservata");
  if (/^procedura aperta$|^procedura ristretta|dialogo competitivo|partenariato per l.innovazione|competitiva con negoziazione/.test(p)) return opportunita("bando");
  return null;
}

// La procedura nella forma dell'archivio; null se non riconosciuta.
export function tipoProceduraTraspare(procedura: string | null | undefined): string | null {
  const p = norm(procedura);
  if (/competitiva con negoziazione/.test(p)) return "Procedura competitiva con negoziazione";
  if (/dialogo competitivo/.test(p)) return "Dialogo competitivo";
  if (/^procedura aperta$/.test(p)) return "Procedura aperta";
  if (/^procedura ristretta/.test(p)) return "Procedura ristretta";
  if (/negoziata/.test(p)) return "Procedura negoziata";
  if (/affidamento diretto/.test(p)) return "Affidamento diretto";
  return null;
}

// «Indetta da»: catena «Ufficio Protocollo -> Comune di Lauro -> Ufficio Tecnico». L'ente è il PRIMO anello che è un ente (comune,
// provincia, unione…); senza, l'ente titolare dell'istanza. Mai il codice fiscale (dal CIG con la PVL).
const ENTE = /^(comune|provincia|citt[aà]|unione|comunit[aà]|consorzio|regione|azienda|a\.?s\.?l\b|a\.?s\.?p\b|ente\b|universit|camera di commercio|istituto|agenzia|autorit|parco|ministero|ambasciata|consolato|fondazione)/i;
export function enteTraspare(istanza: IstanzaTraspare, indettaDa: string | null | undefined): { denominazione: string; comune: string | null } {
  const anelli = (indettaDa ?? "").split(/\s*(?:->|→)\s*/).map((x) => x.trim()).filter(Boolean);
  const ente = anelli.find((a) => ENTE.test(a));
  if (!ente) return { denominazione: istanza.nome, comune: null };
  const den = ente.slice(0, 300);
  const comune = den.match(/^comune di\s+(.+)$/i)?.[1] ?? null;
  // maiuscoleIniziali rende leggibili solo i testi tutti maiuscoli («COMUNE DI GARLASCO» → «Comune di Garlasco»); gli altri restano com'erano
  return { denominazione: maiuscoleIniziali(den), comune: comune ? maiuscoleIniziali(comune) : null };
}

// ───── una scheda → bando o esclusione ─────

export type MotivoEsclusioneTraspare = "senza_identificativo" | "senza_oggetto" | "esclusa_per_oggetto" | "fuori_settore" | "riservata" | "affidamento" | "tipo_sconosciuto" | "scaduta";

export type MetaTraspare = { host: string; id: string; chiave: string; idProcedura: string };

export type BandoTraspare = {
  tipo: "bando";
  meta: MetaTraspare;
  record: RecordProcedura;
  opportunita: Opportunita;
  procedura: string | null;
  settori: SettoreRadar[];
  metodoSettore: "cpv" | "parole_chiave";
  regioni: IdRegione[];
  scadenzaFonte: string | null;
  lottiScadenze: (ScadenzaTed | null)[];
  lottiDocumenti: (string | null)[];
  mancanti: string[];
};
export type EsclusioneTraspare = { tipo: "esclusione"; meta: MetaTraspare | null; motivo: MotivoEsclusioneTraspare; regole?: string[] };
export type GaraTrasparaLetta = BandoTraspare | EsclusioneTraspare;

export const chiaveGaraTraspare = (istanza: IstanzaTraspare, id: string): string => `traspare:${istanza.host}:${id}`;

export function leggiGaraTraspare(istanza: IstanzaTraspare, s: SchedaTraspare, adesso: Date): GaraTrasparaLetta {
  const pagina = urlDettaglioTraspare(istanza, s.id);
  if (!pagina) return { tipo: "esclusione", meta: null, motivo: "senza_identificativo" };
  const meta: MetaTraspare = { host: istanza.host, id: s.id, chiave: chiaveGaraTraspare(istanza, s.id), idProcedura: `${istanza.host}:${s.id}` };
  const esclusione = (motivo: MotivoEsclusioneTraspare): EsclusioneTraspare => ({ tipo: "esclusione", meta, motivo });

  const titolo = (s.oggetto ?? "").slice(0, 4000);
  if (!titolo) return esclusione("senza_oggetto");
  const opp = opportunitaTraspare(s.procedura, titolo);
  if (!opp) return esclusione("tipo_sconosciuto");
  if (opp.tipo === "affidamento_diretto") return esclusione("affidamento");
  if (!entraInOpportunita(opp)) return esclusione("riservata");

  const scadenza = scadenzaTraspare(s.scadenza);
  // l'elenco non dà il luogo di esecuzione, il CPV, il codice fiscale dell'ente né il tipo di appalto
  const mancanti: string[] = ["luogo_esecuzione", "cpv", "codice_fiscale_ente"];
  if (!scadenza) mancanti.push("scadenza");
  else if (scadenza.iso ? scadenza.iso < adesso.toISOString() : scadenza.giorno < giornoDiRoma(adesso)) return esclusione("scaduta");

  const classificazione = classificaGara({ cpvPrincipale: null, cpvTutti: [], testo: titolo });
  if (classificazione.settori.length === 0) return classificazione.esclusioni.length > 0 ? { ...esclusione("esclusa_per_oggetto"), regole: [...new Set(classificazione.esclusioni.map((x) => x.regola))] } : esclusione("fuori_settore");
  const settoriTenuti = settoriDopoNatura(classificazione, null);
  if (settoriTenuti.length === 0) return esclusione("fuori_settore");

  const importo = importoTuttoGare(s.importo);
  if (importo === null) mancanti.push("valore");
  const cig = cigTuttoGare(s.cig);
  if (cig.length === 0) mancanti.push("cig");
  const lotti: RecordLotto[] = cig.map((c, i) => ({ cig: c, numero: `LOT-${String(i + 1).padStart(4, "0")}`, oggetto: null, cpvPrincipale: null, cpvTutti: [], valoreStimato: null, valoreBase: null, oneriSicurezza: null, durataMesi: null, opzioniRinnovi: null }));
  const ente = enteTraspare(istanza, s.indettaDa);
  if (!istanza.regione) mancanti.push("regione");

  const record: RecordProcedura = {
    fonte: "regionale",
    idFonte: meta.idProcedura,
    chiaveProcedura: meta.chiave,
    oggetto: titolo,
    descrizione: null,
    ente: { codiceFiscale: null, denominazione: ente.denominazione, comune: ente.comune, provincia: null, regione: istanza.regione, luogoIstat: null, nuts: null },
    tipoAvviso: opp.tipo === "bando" || opp.tipo === "sistema_qualificazione" ? "Bando" : "Avviso",
    tipoProcedura: tipoProceduraTraspare(s.procedura),
    criterioAggiudicazione: null,
    natura: null,
    settoriSpeciali: null,
    dataPubblicazione: null,
    scadenzaGiorno: scadenza?.giorno ?? null,
    scadenzaOfferte: scadenza?.iso ?? null,
    scadenzaOraIndicata: scadenza?.oraIndicata ?? false,
    valoreStimato: null,
    valoreBase: importo,
    oneriSicurezza: null,
    durataMesi: null,
    annullata: false,
    // la pagina pubblica del dettaglio: SOLO come collegamento per il cliente (il connettore non la legge)
    urlAvviso: pagina,
    urlDocumenti: pagina,
    cpvPrincipale: null,
    cpvTutti: [],
    lotti,
    impronta: "",
  };
  record.impronta = impronta({ ...record, impronta: null, settori: settoriTenuti, opportunita: opp.tipo });
  return {
    tipo: "bando",
    meta,
    record,
    opportunita: opp,
    procedura: s.procedura,
    settori: settoriTenuti,
    metodoSettore: classificazione.metodo ?? "parole_chiave",
    regioni: istanza.regione ? [istanza.regione] : [],
    scadenzaFonte: scadenza?.fonte ?? null,
    lottiScadenze: lotti.map(() => scadenza),
    lottiDocumenti: lotti.map(() => pagina),
    mancanti,
  };
}
