import { categorizzaAllegato, LIMITE_BYTE_PER_CATEGORIA, MAX_ALLEGATI_PER_MESSAGGIO, type CategoriaAllegato } from "@/lib/attachment-text";

// Allegati della chat di gara: regole pure (nessuna rete), condivise tra la preparazione del caricamento, l'invio del
// messaggio e le prove (scripts/verifica-allegati-chat.ts).
//
// Perché i file non passano più dentro la richiesta della Server Action (caso SMAC MULTISERVIZI, 31/12/2026): su Vercel
// una richiesta a una funzione non può superare 4,5 MB, qualunque sia il bodySizeLimit di next.config. Quattro PDF
// insieme superavano il tetto, Vercel rifiutava la richiesta prima del nostro codice e il cliente vedeva «This page
// couldn't load». Ora il browser carica ogni file direttamente nel bucket «gare» con un URL firmato (creato dal server
// dopo i controlli) e alla Server Action arrivano solo i percorsi.

export const CARTELLA_ALLEGATI_CHAT = "chat-allegati";

// Tetto complessivo di ciò che si manda al modello come blocco nativo (PDF e immagini in base64) in UN messaggio.
// La richiesta all'API ha un tetto di 32 MB e il base64 gonfia di 4/3: 20 MB di file diventano ~26,7 MB, e restano
// ~5 MB per il prompt di sistema (~45.000 token, meno di 1 MB) e per ciò che il ciclo degli strumenti aggiunge.
// 20 MB è anche il limite di un singolo PDF: un PDF da solo, anche al limite, resta un documento nativo come prima.
export const LIMITE_BYTE_NATIVI_PER_MESSAGGIO = 20 * 1024 * 1024;
// Pagine di PDF nativi per messaggio: l'API ne accetta 600, ma ogni pagina costa token (testo + immagine) e il ciclo
// degli strumenti rimanda gli allegati a ogni passaggio. Oltre, i PDF si leggono come testo.
export const LIMITE_PAGINE_PDF_NATIVE = 100;
// Testo estratto da un singolo allegato letto come testo (~100.000 token). Oltre si tronca DICHIARANDOLO nel testo
// stesso, così il modello lo dice al cliente invece di rispondere come se avesse letto tutto.
export const LIMITE_CARATTERI_TESTO_ALLEGATO = 400_000;

export type AllegatoDichiarato = { nome: string; dimensione: number };

// Percorso nel bucket di un allegato nuovo: stesso schema di sempre («<gara>/chat-allegati/<istante>-<indice>-<nome>»),
// con il nome ridotto a lettere, cifre, punto, trattino e trattino basso (come sanitizeFileName di document-text.ts) e
// senza punti doppi, così il percorso supera sempre percorsoAllegatoValido.
export function percorsoNuovoAllegato(garaId: string, indice: number, nomeFile: string, istante: number = Date.now()): string {
  const nome = nomeFile.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.{2,}/g, ".") || "allegato";
  return `${garaId}/${CARTELLA_ALLEGATI_CHAT}/${istante}-${indice}-${nome}`;
}

// Stesso controllo prima del caricamento (dimensione dichiarata dal browser) e all'invio (dimensione vera del file
// scaricato dal bucket): null se va bene, altrimenti il messaggio per il cliente.
export function erroreAllegati(allegati: AllegatoDichiarato[]): string | null {
  if (allegati.length > MAX_ALLEGATI_PER_MESSAGGIO) {
    return `Puoi allegare al massimo ${MAX_ALLEGATI_PER_MESSAGGIO} file per messaggio.`;
  }
  for (const a of allegati) {
    const categoria = categorizzaAllegato(a.nome);
    if (categoria === "non_supportato") {
      return `Formato non supportato: "${a.nome}". Sono ammessi immagini (PNG/JPG/GIF/WEBP), PDF, Word (.docx) ed Excel/CSV (.xlsx/.xls/.csv).`;
    }
    if (!Number.isFinite(a.dimensione) || a.dimensione <= 0) {
      return `"${a.nome}" è vuoto o non leggibile.`;
    }
    if (a.dimensione > LIMITE_BYTE_PER_CATEGORIA[categoria]) {
      const limiteMb = Math.round(LIMITE_BYTE_PER_CATEGORIA[categoria] / (1024 * 1024));
      return `"${a.nome}" supera il limite di ${limiteMb}MB per questo tipo di file.`;
    }
  }
  return null;
}

// Un percorso mandato dal browser è accettato solo se sta nella cartella degli allegati della chat di QUESTA gara
// (la gara è già verificata come del cliente prima di arrivare qui) e non risale le cartelle.
export function percorsoAllegatoValido(garaId: string, percorso: unknown): percorso is string {
  if (typeof percorso !== "string" || !garaId) return false;
  const prefisso = `${garaId}/${CARTELLA_ALLEGATI_CHAT}/`;
  if (!percorso.startsWith(prefisso)) return false;
  const nomeFile = percorso.slice(prefisso.length);
  return /^[A-Za-z0-9._-]+$/.test(nomeFile) && nomeFile !== "." && !nomeFile.includes("..");
}

export type AllegatoCaricato = { percorso: string; nome: string; tipo: string };

// Il campo «allegatiCaricati» della Server Action: JSON scritto dal browser, quindi da validare voce per voce.
export function leggiAllegatiCaricati(garaId: string, grezzo: unknown): AllegatoCaricato[] | { errore: string } {
  if (grezzo == null || grezzo === "") return [];
  if (typeof grezzo !== "string") return { errore: "Allegati non validi." };
  let valore: unknown;
  try {
    valore = JSON.parse(grezzo);
  } catch {
    return { errore: "Allegati non validi." };
  }
  if (!Array.isArray(valore)) return { errore: "Allegati non validi." };
  if (valore.length > MAX_ALLEGATI_PER_MESSAGGIO) {
    return { errore: `Puoi allegare al massimo ${MAX_ALLEGATI_PER_MESSAGGIO} file per messaggio.` };
  }
  const allegati: AllegatoCaricato[] = [];
  for (const voce of valore) {
    const v = voce as { percorso?: unknown; nome?: unknown; tipo?: unknown } | null;
    if (!v || !percorsoAllegatoValido(garaId, v.percorso) || typeof v.nome !== "string" || !v.nome.trim()) {
      return { errore: "Allegati non validi." };
    }
    allegati.push({ percorso: v.percorso, nome: v.nome.slice(0, 255), tipo: typeof v.tipo === "string" ? v.tipo.slice(0, 200) : "" });
  }
  return allegati;
}

// Testo per la ricerca degli estratti (embedding): Voyage rifiuta una stringa vuota (400 «Input cannot contain empty
// strings»), e un messaggio con soli allegati faceva fallire l'intera risposta con «Non sono riuscito a completare la
// richiesta» (SMAC, 31/12/2026). Senza testo si cerca con i nomi dei file, e in ultima istanza col titolo della gara.
export function testoPerRicerca(messaggio: string, nomiAllegati: string[], titoloGara: string | null): string {
  const testo = messaggio.trim();
  if (testo) return testo;
  const nomi = nomiAllegati
    .map((n) => n.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[_]+/g, " ").trim())
    .filter(Boolean)
    .join(" | ");
  if (nomi) return nomi;
  return (titoloGara ?? "").trim() || "gara d'appalto";
}

// Testo salvato come messaggio del cliente quando ha mandato solo allegati: resta nello storico che il modello rilegge
// ai messaggi successivi. Il vecchio «[Allegato]» non diceva quali file e il modello rispondeva di non aver ricevuto nulla.
export function contenutoMessaggioSoloAllegati(nomiAllegati: string[]): string {
  if (nomiAllegati.length === 0) return "[Allegato]";
  return `[Allegati: ${nomiAllegati.join(", ")}]`;
}

// Come mandare al modello un allegato nativo (PDF/immagine), dato quanto è già stato usato del tetto del messaggio.
// «nativo»: blocco documento/immagine; «testo»: PDF letto come testo estratto; «escluso»: immagine che non ci sta.
export type ModoInvio = "nativo" | "testo" | "escluso";

export function modoInvioAllegato(params: {
  categoria: CategoriaAllegato;
  byte: number;
  pagine: number | null;
  byteUsati: number;
  pagineUsate: number;
}): ModoInvio {
  const { categoria, byte, pagine, byteUsati, pagineUsate } = params;
  if (categoria !== "pdf" && categoria !== "immagine") return "testo";
  const entraNeiByte = byteUsati + byte <= LIMITE_BYTE_NATIVI_PER_MESSAGGIO;
  if (categoria === "immagine") return entraNeiByte ? "nativo" : "escluso";
  // PDF di cui non si conoscono le pagine (lettura non riuscita): nativo solo se ci sta nei byte, come prima.
  const entraNellePagine = pagine == null || pagineUsate + pagine <= LIMITE_PAGINE_PDF_NATIVE;
  return entraNeiByte && entraNellePagine ? "nativo" : "testo";
}

// Testo di un allegato letto come testo, con il taglio dichiarato.
export function testoAllegatoPerModello(nome: string, testo: string): string {
  const pulito = testo.trim();
  if (!pulito) return `[Allegato "${nome}": il file non contiene testo leggibile]`;
  if (pulito.length <= LIMITE_CARATTERI_TESTO_ALLEGATO) return `[Allegato "${nome}"]\n${pulito}`;
  return `[Allegato "${nome}" — ATTENZIONE: testo molto lungo, qui ci sono solo i primi ${LIMITE_CARATTERI_TESTO_ALLEGATO.toLocaleString("it-IT")} caratteri su ${pulito.length.toLocaleString("it-IT")}; dillo al cliente se la risposta dipende dalla parte mancante]\n${pulito.slice(0, LIMITE_CARATTERI_TESTO_ALLEGATO)}`;
}
