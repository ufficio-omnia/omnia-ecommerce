// «Genera copertina relazione tecnica» (richiesta dell'utente, 10/11/2026): dentro la gara un pulsante chiede a OpenAI (modello immagini) una
// copertina grafica in formato A4, con il titolo e il CIG della gara e i due loghi (stazione appaltante in alto a sinistra, cliente in basso a
// destra). Questo modulo non ha dipendenze di server: contiene il testo del comando, il formato, le regole e i nomi dei file, così si provano
// senza rete. Le chiamate (OpenAI, storage) stanno in copertina-relazione.ts. Test: scripts/verifica-copertina-relazione.ts.
//
// Dal 15/12/2026 il comando per il modello è la REGIA GRAFICA (copertina-regia.ts): scene della gara scritte da chi legge il disciplinare, impaginazione
// scelta dal codice, testi esatti. I loghi NON li disegna il modello: li applica il codice dopo, originali e senza sfondo (copertina-loghi.ts, decisione
// dell'utente del 12/11/2026).

import { normalizzaSettore, type Settore } from "@/lib/gara-settore";
import { IMPIANTI, promptRegia, type Impianto, type SceneCopertina } from "@/lib/copertina-regia";

// CHI può generare, a che prezzo e quante volte NON si decide qui: stanno nelle impostazioni per cliente della console (copertina-diritto-calcoli.ts).

// ───── Formato ─────
// A4 in verticale: 297/210 = 1,414285… Le dimensioni del modello devono essere multipli di 16 (OpenAI rifiuta le altre: 1680×2376 non va, 2376
// non è divisibile per 16), con lati fino a 3840 punti e al massimo 8.294.400 punti in tutto: la pagina esce già A4, senza ritagli che taglino i testi.
// Dal 15/12/2026 la pagina è 2368×3344 (148×16 per 209×16, A4 a meno dello 0,2%): circa 285 punti per pollice, adatta alla stampa. Con i modelli 2.6 a
// qualità alta costa circa 0,125 $ (prima 1584×2240 con gpt-image-2 a qualità media: 0,074 $).
export const COPERTINA_LARGHEZZA = 2368;
export const COPERTINA_ALTEZZA = 3344;
export const COPERTINA_DIMENSIONE = `${COPERTINA_LARGHEZZA}x${COPERTINA_ALTEZZA}`;
// Qualità dell'immagine di OpenAI: «high» (prove del 15/12/2026: «max» costa più del doppio e non si vede la differenza). Si cambia con OPENAI_IMAGE_QUALITY.
export const QUALITA_AMMESSE = ["low", "medium", "high", "xhigh", "max"] as const;
export type QualitaCopertina = (typeof QUALITA_AMMESSE)[number];
export function qualitaCopertina(env: Record<string, string | undefined>): QualitaCopertina {
  const valore = env.OPENAI_IMAGE_QUALITY?.trim().toLowerCase();
  return (QUALITA_AMMESSE as readonly string[]).includes(valore ?? "") ? (valore as QualitaCopertina) : "high";
}
// gpt-image-2 (usato fino al 15/12/2026) viene SPENTO da OpenAI il 10/02/2027; il sostituto indicato è gpt-image-2.6. «Sunburst» è la versione per le
// composizioni dettagliate: nelle prove sulla stessa gara è risultato il migliore tra OpenAI 2, 2.6 e Google Nano Banana Pro e 3.
export const COPERTINA_MODELLO_PREDEFINITO = "gpt-image-2.6-sunburst";
// A4 in punti PDF (1/72 di pollice)
export const A4_LARGHEZZA_PT = 595.28;
export const A4_ALTEZZA_PT = 841.89;
export const RAPPORTO_A4 = 297 / 210;

// Quanto il formato generato si discosta dall'A4 (frazione): serve a decidere se la pagina va ritoccata
export function scostamentoDaA4(larghezza: number, altezza: number): number {
  if (!(larghezza > 0) || !(altezza > 0)) return Infinity;
  return Math.abs(altezza / larghezza / RAPPORTO_A4 - 1);
}

// ───── Dati della gara ─────

export const TITOLO_MASSIMO = 300;

// Spazi di troppo e a-capo tolti: il titolo sulla copertina è su una riga logica (è il modello a spezzarlo, se è lungo)
export function pulisciTesto(valore: unknown, massimo: number): string {
  if (typeof valore !== "string") return "";
  return valore.replace(/\s+/g, " ").trim().slice(0, massimo).trim();
}

// Il CIG sono 10 caratteri alfanumerici; l'estrazione li salva già in maiuscolo e senza spazi, qui si ricontrolla perché sulla copertina un
// CIG sbagliato è peggio di nessun CIG: se non ha la forma giusta non si stampa.
export function cigPerCopertina(valore: unknown): string | null {
  if (typeof valore !== "string") return null;
  const cig = valore.replace(/\s+/g, "").toUpperCase();
  return /^[0-9A-Z]{10}$/.test(cig) ? cig : null;
}

// ───── I testi scelti dal cliente ─────
// Di base la copertina porta «RELAZIONE TECNICA» e, sotto, il titolo e il CIG letti dal documento. Il cliente può preferire un testo diverso (richiesta
// dell'utente, 11/11/2026): un TITOLO PRINCIPALE (per esempio «RELAZIONE TECNICA - OFFERTA TECNICA») al posto di «RELAZIONE TECNICA», un SOTTOTITOLO
// CENTRALE al posto del titolo letto, un CIG al posto di quello letto. Ciò che scrive PREVALE sull'estrazione, campo per campo (un campo lasciato vuoto
// resta quello di prima). Il documento si legge comunque: serve per lo sfondo.

export const TITOLO_PRINCIPALE_PREDEFINITO = "RELAZIONE TECNICA";
export const TITOLO_PRINCIPALE_MASSIMO = 100;
export const SOTTOTITOLO_MASSIMO = TITOLO_MASSIMO;
// il campo del CIG accetta anche la scritta davanti e gli spazi in mezzo («CIG: B123 456789»)
export const CIG_CAMPO_MASSIMO = 24;

export type TestiCliente = { titoloPrincipale: string | null; sottotitolo: string | null; cig: string | null };
export const TESTI_CLIENTE_VUOTI: TestiCliente = { titoloPrincipale: null, sottotitolo: null, cig: null };

// Un testo scritto a mano finisce nel comando dato al modello: su una riga sola, senza caratteri di controllo (a-capo e tabulazioni diventano uno spazio)
function ripulisciTestoCliente(valore: unknown): string {
  if (typeof valore !== "string") return "";
  return valore
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Controlla i tre campi del cliente. Un testo troppo lungo o un CIG con la forma sbagliata si RIFIUTANO con il motivo (non si accorciano e non si ignorano in
// silenzio: sulla copertina un testo tagliato o un CIG diverso da quello scritto sono peggio di un errore). Un campo vuoto vale «nessuna scelta».
export function leggiTestiCliente(grezzi: { titoloPrincipale: unknown; sottotitolo: unknown; cig: unknown }): { ok: true; testi: TestiCliente } | { ok: false; errore: string } {
  const titoloPrincipale = ripulisciTestoCliente(grezzi.titoloPrincipale);
  if (titoloPrincipale.length > TITOLO_PRINCIPALE_MASSIMO) {
    return { ok: false, errore: `Il titolo principale è troppo lungo: al massimo ${TITOLO_PRINCIPALE_MASSIMO} caratteri (ora ${titoloPrincipale.length}).` };
  }
  const sottotitolo = ripulisciTestoCliente(grezzi.sottotitolo);
  if (sottotitolo.length > SOTTOTITOLO_MASSIMO) {
    return { ok: false, errore: `Il sottotitolo è troppo lungo: al massimo ${SOTTOTITOLO_MASSIMO} caratteri (ora ${sottotitolo.length}).` };
  }
  // «CIG: B123456789» o «CIG B123456789»: si toglie la scritta (ma non le lettere CIG di un codice scritto senza separatore)
  const cigScritto = ripulisciTestoCliente(grezzi.cig).replace(/^CIG\s*[:.-]\s*|^CIG\s+/i, "");
  let cig: string | null = null;
  if (cigScritto) {
    cig = cigPerCopertina(cigScritto);
    if (!cig) {
      return { ok: false, errore: "Il CIG non è valido: sono 10 caratteri tra lettere e numeri (per esempio B123456789). Correggilo, oppure lascialo vuoto per usare quello letto dal documento." };
    }
  }
  return { ok: true, testi: { titoloPrincipale: titoloPrincipale || null, sottotitolo: sottotitolo || null, cig } };
}

// Gli avvisi della lettura che parlano di ciò che il cliente ha scritto lui non servono più («non ho trovato il CIG» quando il CIG l'ha scritto lui).
// `avvisiTitolo`, `avvisiCig` e `avvisiDocumento` sono la divisione degli avvisi fatta da verificaLettura; senza testi del cliente non si tocca nulla.
export function avvisiDopoTestiCliente(
  esito: { avvisi: string[]; avvisiTitolo?: string[]; avvisiCig?: string[]; avvisiDocumento?: string[] },
  testi: TestiCliente,
): string[] {
  if (!testi.sottotitolo && !testi.cig) return esito.avvisi;
  const daTogliere = new Set<string>();
  if (testi.sottotitolo) for (const a of esito.avvisiTitolo ?? []) daTogliere.add(a);
  if (testi.cig) for (const a of esito.avvisiCig ?? []) daTogliere.add(a);
  // l'avviso sulla scansione riguarda solo titolo e CIG: se li ha scritti tutti e due il cliente, non lo riguarda
  if (testi.sottotitolo && testi.cig) for (const a of esito.avvisiDocumento ?? []) daTogliere.add(a);
  return esito.avvisi.filter((a) => !daTogliere.has(a));
}

// ───── Gli stili ─────
// Il cliente sceglie lo stile dello sfondo (richiesta dell'utente, 10/11/2026): «stilizzato» = illustrazione vettoriale editoriale; «realistico» =
// fotografia. Può generarli entrambi e poi decidere. Lo stile decide la direzione artistica usata, le note sul modo di trattare lo sfondo e il nome del file.
export const STILI = ["stilizzato", "realistico"] as const;
export type Stile = (typeof STILI)[number];

export function normalizzaStile(valore: unknown): Stile | null {
  return typeof valore === "string" && (STILI as readonly string[]).includes(valore.trim()) ? (valore.trim() as Stile) : null;
}

export const ETICHETTA_STILE: Record<Stile, string> = {
  stilizzato: "Stile stilizzato",
  realistico: "Stile realistico",
};

// La direzione artistica dello sfondo, preparata da OpenAI dopo aver letto il disciplinare/capitolato (copertina-lettura.ts): parte da ciò che il
// documento dice davvero (i luoghi, le attività, il territorio dell'ente) per rendere la copertina specifica di QUESTA gara.
export type DirezioneCopertina = {
  tipoServizio: string;
  luoghi: string[];
  territorio: string | null;
  // che cosa si vede sulla copertina (le stesse scene per i due stili: cambia il modo di disegnarle)
  scene: SceneCopertina;
};

export type DatiCopertina = {
  // il testo grande al centro: «RELAZIONE TECNICA», o quello scelto dal cliente
  titoloPrincipale: string;
  // il sottotitolo centrale: il titolo letto dal documento, o quello scritto dal cliente
  titolo: string;
  cig: string | null;
  stile: Stile;
  // il nome serve solo come contesto (tono della copertina): non va scritto sulla pagina
  stazioneAppaltante: string | null;
  settore: Settore | null;
  // senza una lettura del documento (non dovrebbe succedere) lo sfondo ripiega sul motivo del settore
  direzione: DirezioneCopertina | null;
  // quali loghi verranno applicati sulla pagina (dal codice, dopo): per questi il modello lascia libero il loro angolo
  logoStazione: boolean;
  logoCliente: boolean;
  // i colori principali dei loghi (esadecimali), per l'armonia della pagina; vuoto se i loghi sono solo neri/grigi o mancano
  coloriLoghi: string[];
};

export function datiCopertina(grezzi: {
  // senza (o vuoto): «RELAZIONE TECNICA»
  titoloPrincipale?: unknown;
  titolo: unknown;
  cig: unknown;
  stazioneAppaltante: unknown;
  settore: unknown;
  direzione?: DirezioneCopertina | null;
  // senza uno stile valido: stilizzato (quello che c'era prima della scelta)
  stile?: unknown;
  logoStazione: boolean;
  logoCliente: boolean;
  coloriLoghi?: unknown;
}): DatiCopertina {
  return {
    titoloPrincipale: pulisciTesto(grezzi.titoloPrincipale, TITOLO_PRINCIPALE_MASSIMO) || TITOLO_PRINCIPALE_PREDEFINITO,
    titolo: pulisciTesto(grezzi.titolo, TITOLO_MASSIMO),
    cig: cigPerCopertina(grezzi.cig),
    stile: normalizzaStile(grezzi.stile) ?? "stilizzato",
    stazioneAppaltante: pulisciTesto(grezzi.stazioneAppaltante, 160) || null,
    settore: normalizzaSettore(grezzi.settore),
    direzione: grezzi.direzione ?? null,
    logoStazione: grezzi.logoStazione,
    logoCliente: grezzi.logoCliente,
    // solo colori nel formato #rrggbb, senza doppioni, al massimo sei: finiscono nel prompt
    coloriLoghi: Array.isArray(grezzi.coloriLoghi)
      ? [...new Set(grezzi.coloriLoghi.filter((c): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)).map((c) => c.toLowerCase()))].slice(0, 6)
      : [],
  };
}

// ───── Il comando ─────

// La riga con il titolo: «[titolo] - CIG: [cig]». Senza un CIG valido resta il solo titolo (mai un CIG inventato né una dicitura vuota).
export function rigaTitolo(dati: Pick<DatiCopertina, "titolo" | "cig">): string {
  return dati.cig ? `${dati.titolo} - CIG: ${dati.cig}` : dati.titolo;
}

// Il comando per il modello d'immagini: la regia grafica (copertina-regia.ts) con i dati della gara. Il comando scritto dall'utente il 10/11/2026 («crea
// copertina grafica in A4 coerente con il disciplinare, al centro RELAZIONE TECNICA, sotto il titolo con il CIG, in alto a sinistra il logo della stazione
// appaltante, in basso a destra il logo del cliente») resta la regola di ciò che c'è sulla pagina; il 15/12/2026 l'utente ha chiesto copertine «ancora più
// top graficamente» e il modo di disegnarla è diventato la regia. I loghi li applica il codice dopo (copertina-loghi.ts): qui se ne lascia libero il posto.
export function promptCopertina(dati: DatiCopertina, impianto: Impianto = IMPIANTI[dati.stile][0]): string {
  return promptRegia(dati, impianto, rigaTitolo(dati));
}

// Una copertina si può chiedere solo con un titolo: senza, il modello inventerebbe il testo
export function validaDatiCopertina(dati: Pick<DatiCopertina, "titolo">): { ok: true } | { ok: false; errore: string } {
  if (!dati.titolo) return { ok: false, errore: "La gara non ha un titolo: scrivilo in alto nella pagina e riprova." };
  return { ok: true };
}

// ───── Perché una generazione non è riuscita ─────
// Il messaggio al cliente dice la causa vera, senza dettagli tecnici (quelli restano nei log del server). Prima ogni errore della lettura diceva «scegli un
// altro documento», anche quando il documento era a posto e a non andare era la chiave del servizio.
// `stato` è quello della risposta di OpenAI (ErroreOpenAI.stato): qui si legge per forma, per non dipendere da copertina-openai.ts.

export type FaseCopertina = "lettura" | "disegno" | "salvataggio";

export const MESSAGGI_ERRORE_COPERTINA = {
  nonConfigurato: "Il servizio di creazione delle copertine non è configurato correttamente in questo momento. Il problema è stato registrato: riprova più tardi o contatta il supporto di OMNIA AI.",
  sovraccarico: "Il servizio di creazione delle copertine è momentaneamente sovraccarico. Riprova tra qualche minuto.",
  lento: "Il servizio ha impiegato troppo tempo a rispondere. Riprova tra qualche istante.",
  documento: "Non sono riuscito a leggere il documento scelto. Riprova, oppure scegli un altro documento.",
  regole: "OpenAI ha rifiutato la richiesta per le sue regole sui contenuti (potrebbe dipendere da uno dei loghi). Controlla i loghi caricati e riprova.",
  generico: "La generazione della copertina non è riuscita. Riprova tra qualche istante.",
} as const;

export function messaggioErroreCopertina(err: unknown, fase: FaseCopertina): string {
  const stato = typeof (err as { stato?: unknown } | null)?.stato === "number" ? (err as { stato: number }).stato : null;
  const testo = err instanceof Error ? err.message : "";
  // chiave non accettata, senza permessi o modello non disponibile: non dipende dal documento né dal cliente
  if (stato === 401 || stato === 403 || stato === 404) return MESSAGGI_ERRORE_COPERTINA.nonConfigurato;
  // troppe richieste o credito finito
  if (stato === 429) return MESSAGGI_ERRORE_COPERTINA.sovraccarico;
  // nessuna risposta in tempo, o nessuna connessione
  if (/non ha risposto in tempo|Connessione a OpenAI non riuscita/.test(testo)) return MESSAGGI_ERRORE_COPERTINA.lento;
  if (fase === "lettura") return MESSAGGI_ERRORE_COPERTINA.documento;
  if (stato === 400 && /safety|moderation|content/i.test(testo)) return MESSAGGI_ERRORE_COPERTINA.regole;
  return MESSAGGI_ERRORE_COPERTINA.generico;
}

// ───── File ─────
// Stanno nel bucket «gare», alla radice della cartella della gara: la cancellazione della gara raccoglie tutto ciò che sta sotto
// «<id gara>/» (src/lib/gara-storage.ts, percorsiSottoPrefisso), quindi le copertine spariscono con lei, come promette il contratto.
// Una generazione NON sostituisce la precedente (il cliente può confrontare): ogni file ha la sua data nel nome.

export const PREFISSO_FILE_COPERTINA = "copertina-";

export function marcaTempo(data: Date): string {
  return data.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

// «copertina-<data>-<stile>.<est>». Le copertine generate prima della scelta dello stile («copertina-<data>.<est>») erano tutte stilizzate e restano valide.
export function percorsoCopertina(garaId: string, data: Date, stile: Stile, estensione: "png" | "pdf"): string {
  return `${garaId}/${PREFISSO_FILE_COPERTINA}${marcaTempo(data)}-${stile}.${estensione}`;
}

// Una copertina modificata in chat (13/11/2026) ha «-modifica» nel nome: «copertina-<data>-<stile>-modifica.<est>». Accanto a ogni copertina fatta da
// quel giorno ci sono anche (stesso nome, con un'aggiunta): la pagina SENZA loghi («-base.png», serve per modificarla senza far ridisegnare i loghi al
// modello), la miniatura («-mini.jpg», per la scelta in chat) e la scheda («.json»: testi, stile e disposizione dei loghi). Questi file non sono copertine:
// non compaiono nell'elenco e non si scaricano.
export type CopertinaElenco = { id: string; marca: string; stile: Stile; modifica: boolean; png: string; pdf: string | null };

const NOME_COPERTINA = /^copertina-(\d{8}T\d{6}Z)(?:-(stilizzato|realistico))?(-modifica)?\.(png|pdf)$/;

// L'identificativo di una copertina: il nome dei suoi file senza estensione («copertina-20261113T101500Z-stilizzato-modifica»)
export function idCopertina(marca: string, stile: Stile, modifica: boolean): string {
  return `${PREFISSO_FILE_COPERTINA}${marca}-${stile}${modifica ? "-modifica" : ""}`;
}
const FORMA_ID_COPERTINA = /^copertina-\d{8}T\d{6}Z-(stilizzato|realistico)(-modifica)?$/;
export function idCopertinaValido(valore: unknown): valore is string {
  return typeof valore === "string" && FORMA_ID_COPERTINA.test(valore);
}

// I file di una copertina (nomi, senza la cartella della gara)
// La «vista» (dal 15/12/2026) è l'immagine per l'anteprima grande nella pagina: la copertina intera ora pesa circa 14 MB, la vista poche centinaia di KB.
export function fileCopertina(id: string): { png: string; pdf: string; base: string; mini: string; scheda: string; vista: string } {
  return { png: `${id}.png`, pdf: `${id}.pdf`, base: `${id}-base.png`, mini: `${id}-mini.jpg`, scheda: `${id}.json`, vista: `${id}-vista.jpg` };
}

// Dall'elenco dei nomi dei file nella cartella della gara alle copertine complete (la più recente per prima; a parità di data, prima la stilizzata).
// Una copertina esiste se c'è il PNG; il PDF è l'altro formato della stessa pagina, nello stesso stile.
export function copertineDaNomi(nomi: string[]): CopertinaElenco[] {
  const png = new Map<string, { marca: string; stile: Stile; modifica: boolean; nome: string }>();
  const pdf = new Map<string, string>();
  for (const nome of nomi) {
    const m = NOME_COPERTINA.exec(nome);
    if (!m) continue;
    const stile: Stile = m[2] === "realistico" ? "realistico" : "stilizzato";
    const modifica = Boolean(m[3]);
    const chiave = `${m[1]}|${stile}|${modifica}`;
    if (m[4] === "png") png.set(chiave, { marca: m[1], stile, modifica, nome });
    else pdf.set(chiave, nome);
  }
  return [...png.entries()]
    .map(([chiave, p]) => ({ id: p.nome.replace(/\.png$/, ""), marca: p.marca, stile: p.stile, modifica: p.modifica, png: p.nome, pdf: pdf.get(chiave) ?? null }))
    .sort((a, b) => (a.marca < b.marca ? 1 : a.marca > b.marca ? -1 : a.stile < b.stile ? 1 : a.stile > b.stile ? -1 : 0));
}

// «COPERTINA N.1, N.2, N.3…» (richiesta dell'utente, 13/11/2026): il numero segue l'ordine di creazione (la più vecchia è la N.1), comprese le copertine
// modificate in chat, che continuano la numerazione. Stabile: una copertina nuova non cambia il numero di quelle che c'erano.
export function numeriCopertine(elenco: Pick<CopertinaElenco, "id" | "marca" | "stile">[]): Map<string, number> {
  const ordinate = [...elenco].sort((a, b) => (a.marca < b.marca ? -1 : a.marca > b.marca ? 1 : a.stile < b.stile ? 1 : a.stile > b.stile ? -1 : 0));
  return new Map(ordinate.map((c, i) => [c.id, i + 1]));
}
export function etichettaNumero(numero: number): string {
  return `COPERTINA N.${numero}`;
}

// «20261110T153000Z» → data (per la scheda: «generata il 10/11/2026»)
export function dataDaMarca(marca: string): Date | null {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(marca);
  if (!m) return null;
  const data = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
  return Number.isNaN(data.getTime()) ? null : data;
}

// Lo stile di un file di copertina dal suo nome (senza stile nel nome = stilizzato); null se non è un file di copertina
export function stileDaNomeFile(nomeFile: string): Stile | null {
  const m = NOME_COPERTINA.exec(nomeFile);
  return m ? (m[2] === "realistico" ? "realistico" : "stilizzato") : null;
}

// Nome del file scaricato: «Copertina N.3 relazione tecnica (realistico) - <titolo>.<est>» (il numero, se c'è, è quello mostrato nella pagina), senza i
// caratteri che i sistemi non accettano nei nomi
export function nomeFileScaricato(titolo: string, estensione: "png" | "pdf", stile?: Stile, numero?: number): string {
  const pulito = titolo
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();
  return `Copertina${numero ? ` N.${numero}` : ""} relazione tecnica${stile ? ` (${stile})` : ""}${pulito ? ` - ${pulito}` : ""}.${estensione}`;
}

// Il percorso di un file di copertina si accetta solo se è proprio uno di quelli di QUESTA gara: il nome arriva dal browser
export function percorsoCopertinaValido(garaId: string, nomeFile: unknown): nomeFile is string {
  return typeof nomeFile === "string" && NOME_COPERTINA.test(nomeFile) && /^[0-9a-f-]{36}$/i.test(garaId);
}

// ───── Costo ─────
// Il costo si ricava dai token che OpenAI restituisce (src/lib/ai-pricing.ts, tariffa «da verificare» come le altre); qui solo l'estrazione
// sicura dei numeri dalla risposta.
export type UsoImmagine = { inputTokens: number | null; outputTokens: number | null };

export function usoDaRisposta(risposta: unknown): UsoImmagine {
  const uso = (risposta as { usage?: { input_tokens?: unknown; output_tokens?: unknown } } | null)?.usage;
  const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  return { inputTokens: numero(uso?.input_tokens), outputTokens: numero(uso?.output_tokens) };
}
