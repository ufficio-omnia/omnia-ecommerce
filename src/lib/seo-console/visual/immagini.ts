// Immagini del Visual Design (FASE 09 TER): generazione, ottimizzazione, logo autentico. Solo server.
// - Generatore OpenAI: riusa il SOLO trasporto HTTP della copertina (postaAOpenAI), con chiave, configurazione, costi e job SEPARATI
//   (SEO_VISUAL_OPENAI_KEY, seo_configurazione «visual», agente «visual»): nessuna dipendenza dalla relazione tecnica o da Titanium.
// - Generatore simulato: solo collaudo locale, immagine segnaposto disegnata dal codice e marcata «SIMULATA».
// - Ottimizzazione con sharp: varianti WebP 480/960/1536 (mai oltre l'originale), metadati rimossi.
// - Logo: il marchio UFFICIALE di OMNIA AI (tracciato di brand-mark.tsx), applicato dal codice in basso a destra; il modello non lo
//   disegna mai. Mai public/omnia-logo.png: è il logo di OMNIA Consulting (report 86).
import { ErroreModello } from "../motore/fornitori";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { TRACCIATO } from "@/components/omnia-ai/brand-mark";
import { postaAOpenAI } from "@/lib/copertina-openai";
import { descrizioneAmmessa, type Rapporto } from "./piano";

export const VERSIONE_VISUAL = "aut3-1";
// 20/12/2026 (report 84 §6): variante da 1536 px per gli schermi ad alta densità (le immagini 2.6 sono larghe 1536: 1600 non veniva mai prodotta)
export const LARGHEZZE = [480, 960, 1536] as const;
export type Variante = { larghezza: number; mime: "image/webp" | "image/svg+xml"; base64: string; impronta: string; byte: number };

export type ConfigVisual = {
  fornitore: "simulato" | "openai";
  modello: string;
  qualita: "low" | "medium" | "high";
  tettoPerImmagineUsd: number;
  maxImmaginiPerPagina: number;
  /** AUT-3: tetto di spesa in USD per le immagini AI di UNA pagina (somma di tutte le versioni, rigenerazioni comprese). */
  tettoPerPaginaUsd?: number;
};
// Modello predefinito del SOLO motore Visual SEO (AUT-6A BIS): gpt-image-2.6-sunburst, raccomandato in sostituzione di gpt-image-2 (deprecato),
// DA CONFERMARE AD AUT-3. Il fornitore resta «simulato»: nessuna attivazione. Copertina e Titanium NON usano questa configurazione.
// AUT-3: qualità predefinita «high» (immagini editoriali; la qualità non si sacrifica al costo), tetto per pagina 1 USD.
export const CONFIG_VISUAL_PREDEFINITA: ConfigVisual = { fornitore: "simulato", modello: "gpt-image-2.6-sunburst", qualita: "high", tettoPerImmagineUsd: 0.5, maxImmaginiPerPagina: 3, tettoPerPaginaUsd: 1 };
/**
 * Prezzi del generatore (USD per milione di token d'immagine in USCITA) e token stimati per qualità e formato.
 * 20/12/2026 (report 84, collaudo reale AUT-3): tariffe dei 2.6 VERIFICATE sul listino e sul costo addebitato (uscita 30 USD, ingresso
 * immagine 8 USD per milione di token). gpt-image-2 resta non verificato (deprecato, non attivabile).
 * Listino OpenAI consultato il 04/12/2026 (FASE 09 RELEASE): stesse tariffe per token (8 USD ingresso immagine, 30 USD uscita) per
 * gpt-image-2 e per i modelli 2.6; gpt-image-2 è DEPRECATO (spegnimento annunciato per il 10/02/2027) e la guida ufficiale indica i 2.6
 * per le integrazioni nuove. Il costo per immagine dei 2.6 NON è pubblicato: i token stimati sono quelli di gpt-image-2, da misurare al
 * primo collaudo reale (AUT-3). La scelta del modello resta del titolare in Impostazioni.
 */
export const PREZZI_IMMAGINI: Record<string, { uscitaPerMilione: number; ingressoPerMilione: number; verificato: boolean; verificatoIl?: string; deprecatoDal?: string; nota: string }> = {
  "gpt-image-2.6-sunburst": { uscitaPerMilione: 30, ingressoPerMilione: 8, verificato: true, verificatoIl: "2026-12-20", nota: "raccomandato (AUT-3): immagini editoriali definitive" },
  "gpt-image-2.6-flare": { uscitaPerMilione: 30, ingressoPerMilione: 8, verificato: true, verificatoIl: "2026-12-20", nota: "più rapido: bozze e prove" },
  "gpt-image-2": { uscitaPerMilione: 30, ingressoPerMilione: 8, verificato: false, deprecatoDal: "2027-02-10", nota: "DEPRECATO: spegnimento annunciato il 10/02/2027, non attivabile" },
};
/** AUT-3: un modello deprecato non si può attivare per la generazione a pagamento (resta in elenco solo per le configurazioni salvate). */
export const modelloAttivabile = (m: string) => !!PREZZI_IMMAGINI[m] && !PREZZI_IMMAGINI[m].deprecatoDal;
/**
 * Token d'immagine in uscita per qualità, CALIBRATI sul collaudo reale del 20/12/2026 (report 84): gpt-image-2.6-sunburst, high,
 * 1536×1024 → 1372 token in uscita, identici in 4 generazioni. «high» = 1400 (misura arrotondata per eccesso, stesso valore per i due
 * formati); «medium» e «low» non misurati: proporzionali ma prudenti (600 e 300). Resta il margine ×1,2 della stima.
 */
export const TOKEN_USCITA: Record<ConfigVisual["qualita"], { quadrata: number; larga: number }> = { low: { quadrata: 300, larga: 300 }, medium: { quadrata: 600, larga: 600 }, high: { quadrata: 1400, larga: 1400 } };

export const dimensioneDi = (r: Rapporto) => (r === "1:1" ? "1024x1024" : "1536x1024");
export function stimaImmagine(cfg: ConfigVisual, r: Rapporto, caratteriPrompt: number): number {
  const p = PREZZI_IMMAGINI[cfg.modello];
  if (!p) return 0;
  const uscita = TOKEN_USCITA[cfg.qualita][r === "1:1" ? "quadrata" : "larga"];
  return Math.ceil(((uscita * p.uscitaPerMilione + (Math.ceil(caratteriPrompt / 3) + 100) * p.ingressoPerMilione) / 1_000_000) * 1.2 * 10_000) / 10_000;
}

/** Istruzioni fisse di stile e di sicurezza: niente testo, numeri, loghi, persone riconoscibili, marchi. */
export function promptImmagine(descrizione: string): string {
  return [
    descrizione,
    "Stile: illustrazione o fotografia editoriale professionale e originale, coerente con il sito omnia-ai.it: toni viola tenue (#5b4bd0), lilla e bianco caldo, piccoli accenti verde scuro, luce morbida, composizione pulita con molto spazio libero.",
    "Vincoli: nessun testo, nessuna lettera, nessun numero, nessun logo o marchio, nessun volto riconoscibile, nessun documento leggibile, nessun robot, nessun cervello digitale, nessun circuito, nessuna persona davanti a un computer.",
  ].join("\n");
}

export type ImmagineGenerata = { png: Buffer; costoUsd: number; dettaglio: string };

/**
 * AUT-2 (protezioni economiche di AUT-5): ogni errore è un ErroreModello con il costo NOTO (zero se la richiesta non è partita; il costo
 * dell'utilizzo se la risposta è arrivata) oppure INCERTO (null: errore di rete, scadenza o risposta d'errore dopo l'invio). Nessun nuovo
 * tentativo: il trasporto comune non ripete le richieste.
 */
export async function generaOpenAI(chiave: string, cfg: ConfigVisual, descrizione: string, r: Rapporto, fetchFn?: typeof fetch): Promise<ImmagineGenerata> {
  const no = descrizioneAmmessa(descrizione);
  if (no) throw new ErroreModello(`descrizione non ammessa: ${no}`, 0, false);
  if (!chiave) throw new ErroreModello("chiave del generatore di immagini assente (SEO_VISUAL_OPENAI_KEY)", 0, false);
  const p = PREZZI_IMMAGINI[cfg.modello];
  if (!p) throw new ErroreModello(`modello di immagini «${cfg.modello}» non previsto`, 0, false);
  let risposta: { data?: { b64_json?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
  try {
    risposta = (await postaAOpenAI({
      url: "https://api.openai.com/v1/images/generations",
      apiKey: chiave,
      corpo: { model: cfg.modello, prompt: promptImmagine(descrizione), size: dimensioneDi(r), quality: cfg.qualita, n: 1 },
      tempoMassimoMs: 240_000,
      fetchFn,
    })) as typeof risposta;
  } catch (e) {
    throw new ErroreModello(`generazione interrotta (${e instanceof Error ? e.message.slice(0, 160) : "errore"}): costo INCERTO, prenotazione mantenuta`, null, true);
  }
  const ingresso = Number(risposta.usage?.input_tokens ?? 0);
  const uscita = Number(risposta.usage?.output_tokens ?? 0);
  const costoUsd = Math.ceil(((ingresso * p.ingressoPerMilione + uscita * p.uscitaPerMilione) / 1_000_000) * 10_000) / 10_000;
  const b64 = risposta.data?.[0]?.b64_json;
  if (!b64) throw new ErroreModello("il generatore non ha restituito un'immagine", risposta.usage ? costoUsd : null, true);
  return { png: Buffer.from(b64, "base64"), costoUsd, dettaglio: `${cfg.modello} ${cfg.qualita}: ${ingresso} token in ingresso, ${uscita} in uscita` };
}

/** Segnaposto SIMULATO (collaudo locale): gradiente con la scritta «SIMULATA», disegnato dal codice. */
export async function generaSimulata(r: Rapporto): Promise<ImmagineGenerata> {
  const [w, h] = r === "1:1" ? [1024, 1024] : r === "21:9" ? [1680, 720] : [1536, 1024];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b4bd0"/><stop offset="1" stop-color="#f1effc"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" font-size="72" font-family="Arial" font-weight="700" fill="#ffffff" text-anchor="middle">SIMULATA</text></svg>`;
  return { png: await sharp(Buffer.from(svg)).png().toBuffer(), costoUsd: 0, dettaglio: "immagine simulata deterministica (nessuna rete, nessun costo)" };
}

// 21/12/2026 (report 86, disposizione del titolare): il logo sulle immagini di omnia-ai.it è il marchio di OMNIA AI, cioè il nodo a cinque
// lobi del sito (TRACCIATO di brand-mark.tsx, viola #5b4bd0 del tema chiaro), MAI public/omnia-logo.png, che è il logo di OMNIA Consulting.
// Il tracciato è quello ufficiale, non ridisegnato; il disco bianco dietro lo rende leggibile sui fondi lilla delle illustrazioni.
export const COLORE_MARCHIO_OMNIA_AI = "#5b4bd0";
export function marchioOmniaAiSvg(lato = 256): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lato}" height="${lato}" viewBox="0 0 100 100"><circle cx="50" cy="50" r="49" fill="#ffffff" fill-opacity="0.92"/><g transform="translate(14 14) scale(0.72)"><path d="${TRACCIATO}" fill="none" stroke="${COLORE_MARCHIO_OMNIA_AI}" stroke-width="7" stroke-linejoin="round"/></g></svg>`;
}
let logoInCache: Buffer | null = null;
async function logoUfficiale(): Promise<Buffer> {
  logoInCache ??= await sharp(Buffer.from(marchioOmniaAiSvg())).png().toBuffer();
  return logoInCache;
}
export const impronta = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

/** Ritaglio al rapporto, logo ufficiale (se richiesto), varianti WebP senza metadati. */
export async function ottimizza(png: Buffer, r: Rapporto, conLogo: boolean): Promise<{ varianti: Variante[]; larghezza: number; altezza: number }> {
  const [a, b] = r.split(":").map(Number);
  const meta = await sharp(png).metadata();
  const w0 = meta.width ?? 1024;
  const h0 = meta.height ?? 1024;
  const larghezza = Math.min(w0, Math.round((h0 * a) / b));
  const altezza = Math.round((larghezza * b) / a);
  let base = sharp(png).resize(larghezza, altezza, { fit: "cover", position: "attention" });
  if (conLogo) {
    const lato = Math.max(48, Math.round(larghezza * 0.07));
    const logo = await sharp(await logoUfficiale()).resize(lato, lato, { fit: "inside" }).png().toBuffer();
    const margine = Math.round(larghezza * 0.025);
    base = sharp(await base.png().toBuffer()).composite([{ input: logo, left: larghezza - lato - margine, top: altezza - lato - margine }]);
  }
  const master = await base.png().toBuffer();
  const varianti: Variante[] = [];
  for (const w of LARGHEZZE) {
    if (w > larghezza && varianti.length) break;
    const out = await sharp(master).resize(Math.min(w, larghezza)).webp({ quality: 80 }).toBuffer();
    varianti.push({ larghezza: Math.min(w, larghezza), mime: "image/webp", base64: out.toString("base64"), impronta: impronta(out), byte: out.length });
  }
  return { varianti, larghezza, altezza };
}

/** Variante di un componente SVG deterministico; la larghezza è quella dichiarata dall'SVG (1200 desktop, 640 mobile). */
export function varianteSvg(svg: string): Variante {
  const b = Buffer.from(svg, "utf8");
  const w = Number(/^<svg [^>]*\bwidth="(\d+)"/.exec(svg)?.[1] ?? 1200);
  return { larghezza: w, mime: "image/svg+xml", base64: b.toString("base64"), impronta: impronta(b), byte: b.length };
}
