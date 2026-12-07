// AUT-1 BIS — lettura del CONTENUTO di una pagina pubblica di un concorrente, senza rete (funzioni pure, collaudate con fixture).
//
// 1. Entità HTML: decodifica UNICA (nominate comuni, decimali, esadecimali), in un solo passaggio (mai «&amp;lt;» → «<»). Ordine sicuro:
//    DECODIFICA → RIPULITURA (datoEsterno: niente markup, controlli, delimitatori) → RENDER (React esegue l'escape). Un «&lt;script&gt;»
//    decodificato diventa «<script>» e la ripulitura lo toglie: la decodifica non riapre mai una via di XSS o di iniezione nei prompt.
// 2. Contenuto principale: <main>/<article> se presenti; altrimenti la pagina SENZA header, nav, footer, aside, banner dei cookie,
//    menu (per tag, ruolo ARIA o classe/id). Il menu resta letto a parte: una voce di menu non è una funzionalità descritta.
// 3. Funzionalità con LIVELLO DI EVIDENZA, dal più debole al più forte:
//    - «menu»: solo nella navigazione (voce di menu, header, footer);
//    - «dichiarata»: citata nel contenuto principale, senza descrizione;
//    - «descritta»: titolo (H1/H2/H3) dedicato o frase descrittiva nel contenuto principale;
//    - «verificabile»: descritta E con un dettaglio pubblico controllabile (es. importi in euro per i prezzi, documentazione per le API).
//    Ogni evidenza porta URL, estratto, data di lettura, provenienza e livello. La parola «prezzi» da sola NON è un listino; «agente» da
//    solo NON è un assistente AI.
import { datoEsterno } from "../rete-sicura";

// ───── entità HTML ─────
const NOMINATE: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", shy: "",
  agrave: "à", aacute: "á", acirc: "â", egrave: "è", eacute: "é", ecirc: "ê", igrave: "ì", iacute: "í", ograve: "ò", oacute: "ó", ugrave: "ù", uacute: "ú",
  Agrave: "À", Aacute: "Á", Egrave: "È", Eacute: "É", Igrave: "Ì", Iacute: "Í", Ograve: "Ò", Oacute: "Ó", Ugrave: "Ù", Uacute: "Ú",
  ccedil: "ç", Ccedil: "Ç", ntilde: "ñ", ouml: "ö", uuml: "ü", auml: "ä", szlig: "ß",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", sbquo: "‚", bdquo: "„", laquo: "«", raquo: "»", prime: "′",
  ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·", deg: "°", euro: "€", copy: "©", reg: "®", trade: "™", times: "×", sect: "§",
};
/** Decodifica le entità HTML in UN solo passaggio. Codici non validi (0, surrogati, oltre U+10FFFF) → «�»; controlli → spazio. */
export function decodificaEntita(s: string): string {
  return s.replace(/&(#[xX][0-9a-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z0-9]{1,30});/g, (tutta, c: string) => {
    if (c[0] !== "#") return NOMINATE[c] ?? tutta;
    const n = c[1] === "x" || c[1] === "X" ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
    if (!Number.isFinite(n) || n === 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return "�";
    if (n < 32 || (n >= 0x7f && n < 0xa0)) return " ";
    return String.fromCodePoint(n);
  });
}
/** Testo esterno da mostrare o da dare a un modello: decodifica, poi ripulitura (mai il contrario). */
export const testoPulito = (s: string | null | undefined, max = 300) => datoEsterno(decodificaEntita(String(s ?? "").replace(/<[^>]*>/g, " ")), max);

// ───── contenuto principale ─────
const VUOTI = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const TAG_NAVIGAZIONE = new Set(["header", "nav", "footer", "aside"]);
const RUOLI_NAVIGAZIONE = /\brole\s*=\s*["']?(navigation|banner|contentinfo|menu|menubar|dialog|alertdialog)\b/i;
const CLASSI_NAVIGAZIONE = /\b(?:class|id)\s*=\s*["'][^"']*\b(cookie|consent|gdpr|iubenda|cmplz|banner-cookie|navbar|nav-?bar|menu|mega-?menu|site-?header|site-?footer|footer|header|breadcrumbs?|sidebar|offcanvas)\b/i;

/** Elimina dai blocchi rumorosi i commenti e gli elementi non testuali. */
const senzaRumore = (html: string) => html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|template|svg|iframe|form|select)\b[\s\S]*?<\/\1>/gi, " ");

/**
 * Divide l'HTML in contenuto principale e navigazione, con un analizzatore di tag che segue l'annidamento (niente regex «avide»).
 * Un elemento di navigazione (per tag, ruolo o classe/id) finisce, con tutto ciò che contiene, nella parte «navigazione».
 */
export function separaContenuto(html: string): { principale: string; navigazione: string } {
  const pulito = senzaRumore(html);
  const corpo = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(pulito)?.[1] ?? pulito;
  // <main> o <article> espliciti: il contenuto principale è quello (la navigazione è tutto il resto)
  const esplicito = [...corpo.matchAll(/<(main|article)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]).join(" ");
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*>/g;
  let principale = "";
  let navigazione = "";
  let ultimo = 0;
  const pila: { tag: string; nav: boolean }[] = [];
  let profNav = 0;
  for (let m = tagRe.exec(corpo); m; m = tagRe.exec(corpo)) {
    const testo = corpo.slice(ultimo, m.index);
    if (profNav > 0) navigazione += testo;
    else principale += testo;
    ultimo = m.index + m[0].length;
    const tag = m[1].toLowerCase();
    const chiusura = m[0][1] === "/";
    const dentroNav = profNav > 0;
    // separatori: i titoli restano marcati (<h2>…</h2>), gli elementi di blocco diventano a capo, quelli in linea uno spazio
    const sep = /^h[1-6]$/.test(tag) ? ` <${chiusura ? "/" : ""}${tag}> ` : /^(p|li|div|section|td|th|br|tr|dt|dd|ul|ol|table|blockquote|figure|figcaption)$/.test(tag) ? "\n" : " ";
    if (dentroNav) navigazione += sep;
    else principale += sep;
    if (VUOTI.has(tag) || m[0].endsWith("/>")) continue;
    if (!chiusura) {
      const nav = TAG_NAVIGAZIONE.has(tag) || RUOLI_NAVIGAZIONE.test(m[0]) || CLASSI_NAVIGAZIONE.test(m[0]);
      pila.push({ tag, nav });
      if (nav) profNav++;
    } else {
      // chiude fino all'elemento omonimo più vicino (HTML mal formato: si tollera)
      const i = pila.map((x) => x.tag).lastIndexOf(tag);
      if (i < 0) continue;
      for (const x of pila.splice(i)) if (x.nav) profNav--;
    }
  }
  const coda = corpo.slice(ultimo);
  if (profNav > 0) navigazione += coda;
  else principale += coda;
  if (esplicito.trim()) {
    const navEsplicita = separaContenuto(`<body>${esplicito}</body>`);
    return { principale: navEsplicita.principale, navigazione: `${navigazione} ${navEsplicita.navigazione}` };
  }
  return { principale, navigazione };
}

/** Testo leggibile (entità decodificate, spazi compattati) da un frammento con separatori. */
export const testoDi = (frammento: string) => decodificaEntita(frammento.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
/** Frasi o blocchi del contenuto: si spezza sui separatori di blocco e sulla punteggiatura forte. */
function blocchi(frammento: string): { testo: string; titolo: boolean }[] {
  const out: { testo: string; titolo: boolean }[] = [];
  for (const m of frammento.matchAll(/<(h[1-6])>([\s\S]*?)<\/\1>|([^<]+)/g)) {
    if (m[1]) {
      const t = testoDi(m[2]);
      if (t) out.push({ testo: t, titolo: true });
    } else if (m[3]) for (const riga of m[3].split("\n")) for (const f of testoDi(riga).split(/(?<=[.!?;:])\s+/)) if (f.trim()) out.push({ testo: f.trim(), titolo: false });
  }
  return out;
}

// ───── funzionalità con livello di evidenza ─────
export type LivelloEvidenza = "menu" | "dichiarata" | "descritta" | "verificabile";
export const ORDINE_LIVELLI: LivelloEvidenza[] = ["menu", "dichiarata", "descritta", "verificabile"];
export const ETICHETTA_LIVELLO_EVIDENZA: Record<LivelloEvidenza, string> = {
  menu: "solo nel menu",
  dichiarata: "dichiarata",
  descritta: "descritta",
  verificabile: "verificabile",
};
export type EvidenzaFunzionalita = { nome: string; livello: LivelloEvidenza; url: string; estratto: string; data: string; provenienza: "contenuto principale" | "titolo" | "navigazione" };

type Regola = { nome: string; cita: RegExp; verifica?: RegExp; notaSenzaVerifica?: string };
/** Dizionario CHIUSO: il codice riconosce, non il modello. «verifica» = dettaglio pubblico controllabile nella stessa pagina. */
export const FUNZIONALITA: Regola[] = [
  { nome: "Ricerca e monitoraggio gare", cita: /\b(ricerca|monitoraggio|alert|avvisi?)\s+(delle\s+|di\s+)?(gare|bandi|appalti)\b/i },
  { nome: "Analisi del bando e del disciplinare", cita: /\banalisi\s+(del\s+|dei\s+|della\s+)?(bando|bandi|disciplinare|documenti\s+di\s+gara|documentazione\s+di\s+gara|capitolato)\b/i },
  { nome: "Relazione / offerta tecnica", cita: /\b(relazione|offerta|proposta)\s+tecnica\b/i },
  { nome: "Offerta economica", cita: /\bofferta\s+economica\b/i },
  { nome: "Documentazione amministrativa e DGUE", cita: /\b(dgue|documentazione\s+amministrativa)\b/i },
  { nome: "Scadenzario e calendario", cita: /\b(scadenzario|calendario\s+(delle\s+)?scadenze)\b/i },
  {
    nome: "Chat / assistente AI",
    // «agente», «chat» o «assistente» DA SOLI non bastano: serve il riferimento all'intelligenza artificiale nella stessa espressione
    cita: /\b(chat\s*bot|chatbot|copilot)\b|\b(assistente|agente|agent[ei]?|chat)\s+(ai|ia|virtuale|intelligente|basat[oa]\s+su(ll['’]\s*|\s+)(ia|ai|intelligenza\s+artificiale)|di\s+intelligenza\s+artificiale)\b|\b(ai|ia)\s+(assistant|agent|chat)\b/i,
  },
  { nome: "Verifica requisiti e conformità", cita: /\b(verifica|controllo)\s+(dei\s+|della\s+)?(requisiti|conformit[aà])\b/i },
  { nome: "Prova gratuita", cita: /\b(prova\s+gratuita|free\s+trial|prova\s+gratis|gratis\s+per\s+\d+\s+giorni)\b/i, verifica: /\b\d{1,3}\s+giorni\b/i, notaSenzaVerifica: "durata della prova non indicata" },
  {
    nome: "Prezzi pubblici",
    cita: /\b(prezzi|listino|piani\s+e\s+prezzi|pricing|tariff[ae])\b/i,
    // un listino è VERIFICABILE solo con importi in euro nella pagina; la sola parola «prezzi» non lo è
    verifica: /(€\s?\d|\d[\d.,]*\s?(€|euro)\b|\beuro\s*\/\s*(mese|anno)\b)/i,
    notaSenzaVerifica: "menzione dei prezzi: nessun importo pubblico nella pagina",
  },
  { nome: "Demo", cita: /\b(richiedi|prenota|prenotare|richiedere)\s+(una\s+)?demo\b/i },
  { nome: "Formazione e webinar", cita: /\b(webinar|corsi?\s+di\s+formazione|formazione\s+(sugli|sugli\s+appalti|sulle\s+gare))\b/i },
  { nome: "Integrazioni e API", cita: /\b(integrazion[ei]\s+(con|tramite)|api\s+(rest|pubbliche|aperte)?|webhook)\b/i, verifica: /\b(documentazione\s+(delle\s+)?api|swagger|openapi|developer|endpoint)\b/i, notaSenzaVerifica: "nessuna documentazione tecnica pubblica nella pagina" },
];

const PAROLE_DESCRITTIVE = 8;
/** Estrae le evidenze delle funzionalità da una pagina: al massimo una per funzionalità (la più forte), con estratto ≤ 220 caratteri. */
export function evidenzeFunzionalita(html: string, url: string, data: string): EvidenzaFunzionalita[] {
  const { principale, navigazione } = separaContenuto(html);
  const bp = blocchi(principale);
  const testoPrincipale = bp.map((b) => b.testo).join(" ");
  const testoNav = testoDi(navigazione);
  const out: EvidenzaFunzionalita[] = [];
  for (const r of FUNZIONALITA) {
    const titolo = bp.find((b) => b.titolo && r.cita.test(b.testo));
    const frase = bp.find((b) => !b.titolo && r.cita.test(b.testo) && b.testo.split(/\s+/).length >= PAROLE_DESCRITTIVE);
    const citata = bp.find((b) => r.cita.test(b.testo));
    let livello: LivelloEvidenza | null = null;
    let estratto = "";
    let provenienza: EvidenzaFunzionalita["provenienza"] = "contenuto principale";
    if (titolo || frase) {
      livello = r.verifica ? (r.verifica.test(testoPrincipale) ? "verificabile" : "descritta") : "descritta";
      estratto = (titolo ?? frase)!.testo;
      provenienza = titolo ? "titolo" : "contenuto principale";
      if (titolo && frase) estratto = `${titolo.testo} — ${frase.testo}`;
      if (livello === "descritta" && r.notaSenzaVerifica) estratto = `${estratto} [${r.notaSenzaVerifica}]`;
    } else if (citata) {
      livello = "dichiarata";
      estratto = citata.testo + (r.notaSenzaVerifica ? ` [${r.notaSenzaVerifica}]` : "");
    } else if (r.cita.test(testoNav)) {
      livello = "menu";
      estratto = (r.cita.exec(testoNav)?.[0] ?? "").trim();
      provenienza = "navigazione";
    }
    // «Prezzi pubblici» non sale oltre «dichiarata» senza importi: è il caso tipico della voce «Prezzi» di un menu ripetuta nel testo
    if (livello) out.push({ nome: r.nome, livello, url, estratto: testoPulito(estratto, 220), data: data.slice(0, 10), provenienza });
  }
  return out;
}

/** Livello più forte tra due. */
export const piuForte = (a: LivelloEvidenza, b: LivelloEvidenza) => (ORDINE_LIVELLI.indexOf(a) >= ORDINE_LIVELLI.indexOf(b) ? a : b);
/** Funzionalità «nel contenuto» (non solo menu): il vecchio elenco `funzionalita: string[]` resta per compatibilità con i dati salvati. */
export const nomiNelContenuto = (e: EvidenzaFunzionalita[]) => e.filter((x) => x.livello !== "menu").map((x) => x.nome);

/**
 * Contenuti RICORRENTI: un estratto identico su molte pagine (≥ 3 e ≥ 60% delle pagine lette) è un blocco ripetuto del modello di pagina
 * (piè di pagina, fascia promozionale) e non una descrizione della pagina: l'evidenza si declassa a «menu» con provenienza navigazione.
 */
export function declassaRicorrenti<T extends { evidenze?: EvidenzaFunzionalita[] }>(pagine: T[]): { pagine: T[]; ricorrenti: string[] } {
  const conta = new Map<string, number>();
  for (const p of pagine) for (const e of new Set((p.evidenze ?? []).filter((x) => x.livello !== "menu").map((x) => x.estratto))) conta.set(e, (conta.get(e) ?? 0) + 1);
  const soglia = Math.max(3, Math.ceil(pagine.length * 0.6));
  const ricorrenti = new Set([...conta.entries()].filter(([, n]) => n >= soglia).map(([e]) => e));
  if (!ricorrenti.size || pagine.length < 3) return { pagine, ricorrenti: [] };
  return {
    pagine: pagine.map((p) => ({ ...p, evidenze: (p.evidenze ?? []).map((e) => (ricorrenti.has(e.estratto) ? { ...e, livello: "menu" as const, provenienza: "navigazione" as const } : e)) })),
    ricorrenti: [...ricorrenti],
  };
}
