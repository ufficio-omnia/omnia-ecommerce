// Sigle interne delle evidenze («[R27]», «[K19, R3]»): servono agli agenti per citare i fatti, mai al lettore (guida DGUE del 17/12).
// Modulo PURO, usato sia quando il motore salva una bozza sia quando il sito mostra un contenuto del CMS (anche quelli già salvati).
//
// Primo lotto reale (21/12): gli agenti citano i fatti anche tra parentesi TONDE: «(R37)», «(R37, R38)», «(art. 93, comma 1, R41)».
// Le tonde si toccano solo con i prefissi dei fatti del motore (R ricerca, C console, K concorrenti), mai con le sigle di uso comune
// («F24», «PM10», «CO2», «OG1» restano): la parentesi intera sparisce se contiene solo sigle; altrimenti si tolgono solo le sigle.
const SIGLA = "[A-Z]{1,3}\\d{1,5}";
const SIGLE = new RegExp(`\\s*\\[${SIGLA}(?:\\s*[,;]\\s*${SIGLA})*\\]`, "g");
const TONDA = "[RCK]\\d{1,4}";
const LISTA_TONDA = `${TONDA}(?:\\s*[,;]\\s*${TONDA})*`;
/** «(R37)», «(R37, R38)»: la parentesi intera. */
const SOLO_TONDE = new RegExp(`\\s*\\(\\s*${LISTA_TONDA}\\s*\\)`, "g");
/** «(art. 93, comma 1, R41)» → «(art. 93, comma 1)». */
const CODA_TONDA = new RegExp(`\\s*[,;]\\s*${LISTA_TONDA}(?=\\s*\\))`, "g");
/** «(R41, art. 93)» → «(art. 93)». */
const TESTA_TONDA = new RegExp(`\\(\\s*${LISTA_TONDA}\\s*[,;]\\s*`, "g");
const PROVA_TONDA = new RegExp(`\\b${TONDA}\\b`);

export function senzaSigle(s: string): string {
  let t = s.includes("[") ? s.replace(SIGLE, "") : s;
  if (t.includes("(") && PROVA_TONDA.test(t)) t = t.replace(SOLO_TONDE, "").replace(CODA_TONDA, "").replace(TESTA_TONDA, "(");
  return t === s ? s : t.replace(/^\s+/, "");
}

/** Toglie le sigle da ogni testo di un oggetto; indirizzi e identificativi restano intatti. */
export function senzaSigleIn<T>(x: T, chiave = ""): T {
  if (typeof x === "string") return (/^(url|href|ancora|riferimento|id|tipo|variante|schermata|src)$/.test(chiave) || /^(?:https?:\/\/|\/)/.test(x) ? x : senzaSigle(x)) as T;
  if (Array.isArray(x)) return x.map((v) => senzaSigleIn(v, chiave)) as T;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, senzaSigleIn(v, k)])) as T;
  return x;
}

/**
 * Sigle rimaste DOPO la pulizia (forme che le regole sopra non riconoscono): il controllo bloccante del CMS le segnala, così una pagina
 * con sigle visibili non si approva. Solo le forme inequivocabili: tra quadre, o R/K attaccate a una parentesi.
 */
export function sigleResidue(s: string): string[] {
  const t = senzaSigle(s);
  return [...new Set(t.match(/\[[A-Z]{1,3}\d{1,5}[^\]]*\]|\(\s*[RK]\d{1,4}\b[^)]*\)?|\b[RK]\d{1,4}\s*\)/g) ?? [])].slice(0, 5);
}

/**
 * Frasi di servizio degli agenti finite nel testo per il lettore («secondo i fatti disponibili», «nel contesto non ci sono fatti
 * verificati»: glossario FVOE e guida sulle buste, primo lotto reale del 21/12). Il lettore non sa che cosa sia «il contesto» del motore.
 */
const FRASI_DI_SERVIZIO: RegExp[] = [
  /\bfatti (?:disponibili|forniti|verificati|approvati|del contesto|in contesto)\b/i,
  /\b(?:secondo|in base a|stando a)i? (?:i )?fatti\b/i,
  /\bnel contesto (?:non|fornito|disponibile|ricevuto|del brief)\b/i,
  /\bnessun fatto (?:verificato|disponibile|approvato)\b/i,
  /\b(?:nel|dal|secondo il) brief\b/i,
];

export function frasiDiServizio(s: string): string[] {
  const out: string[] = [];
  for (const r of FRASI_DI_SERVIZIO) {
    const m = r.exec(s);
    if (m) out.push(s.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\s+/g, " ").trim());
  }
  return out;
}

/**
 * Titoli ripetuti (consolidamento 86-bis, 22/12): una tabella, una checklist, dei passi o un flusso che ripetono IDENTICO il titolo del
 * blocco subito sopra (di solito la prosa della stessa sezione) mostrerebbero due titoli uguali di fila. Sul sito il secondo prende un
 * titolo breve del suo tipo; un elenco perde il titolo (è facoltativo). Si applica quando il contenuto diventa pagina (sito e anteprima):
 * le versioni salvate e approvate restano come sono.
 */
const TITOLO_DEL_TIPO: Record<string, string> = { tabella: "In sintesi", checklist: "Da controllare", passi: "Passo per passo", flusso: "Le fasi in ordine" };
const normaTitolo = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ").toLowerCase() : "");

export function senzaTitoliDoppi<T extends { blocchi: readonly object[] }>(c: T): T {
  let prima = "";
  const blocchi = c.blocchi.map((b) => {
    const x = b as { tipo?: string; titolo?: unknown };
    const t = normaTitolo(x.titolo);
    let uscita = b;
    if (t && t === prima && x.tipo) {
      if (x.tipo === "elenco") {
        const { titolo: _tolto, ...resto } = x; // eslint-disable-line @typescript-eslint/no-unused-vars
        uscita = resto as typeof b;
      } else if (TITOLO_DEL_TIPO[x.tipo]) uscita = { ...x, titolo: TITOLO_DEL_TIPO[x.tipo] } as typeof b;
    }
    if (t) prima = t;
    return uscita;
  });
  return { ...c, blocchi };
}

/** Didascalia di una figura uguale al titolo di un blocco della pagina (es. albero decisionale dopo la sua sezione): sul sito non si ripete. */
export function senzaDidascalieDoppie<F extends { didascalia?: string }>(immagini: F[] | undefined, blocchi: readonly object[] | undefined): F[] | undefined {
  if (!Array.isArray(immagini) || !Array.isArray(blocchi)) return immagini;
  const titoli = new Set(blocchi.map((b) => normaTitolo((b as { titolo?: unknown }).titolo)).filter(Boolean));
  return immagini.map((f) => (f && titoli.has(normaTitolo(f.didascalia)) ? { ...f, didascalia: undefined } : f));
}
