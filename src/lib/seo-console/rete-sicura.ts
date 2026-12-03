// Rete SICURA per le letture pubbliche del Growth Engine (FASE 09 TER): esplorazione dei concorrenti e verifica delle fonti ufficiali.
// Solo server. Difese:
// - SSRF: solo https sulla porta 443, mai indirizzi IP scritti nell'URL, mai credenziali nell'URL, solo host dei domini AMMESSI;
// - DNS rebinding: la risoluzione è fatta UNA volta da noi (lookup personalizzato), tutti gli indirizzi devono essere pubblici e la
//   connessione usa l'indirizzo appena validato (nessuna seconda risoluzione tra il controllo e la connessione);
// - redirect: mai seguiti in automatico; al massimo MAX_REDIRECT, ognuno ricontrollato (https, dominio ammesso, nessun IP);
// - contenuti: tipi ammessi in elenco, dimensione massima (anche dopo la decompressione), tempo massimo;
// - il testo scaricato è un DATO: non viene mai eseguito né trattato come istruzione (vedi segnaliIniezione nei moduli che lo usano).
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

export const MAX_REDIRECT = 3;
export const MAX_BYTE_PREDEFINITO = 3_000_000;
export const TEMPO_MASSIMO_MS = 12_000;
export const TIPI_AMMESSI = /^(text\/html|application\/xhtml\+xml|application\/xml|text\/xml|text\/plain|application\/rss\+xml|application\/atom\+xml)\b/i;

// ───── indirizzi vietati ─────
const v4 = (ip: string) => ip.split(".").reduce((a, x) => a * 256 + Number(x), 0);
const RETI_V4: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
];
function v4Vietato(ip: string): boolean {
  const n = v4(ip);
  return RETI_V4.some(([rete, bit]) => Math.floor(n / 2 ** (32 - bit)) === Math.floor(v4(rete) / 2 ** (32 - bit)));
}
/** Espande un IPv6 in 8 gruppi da 16 bit (accetta la coda IPv4 «::ffff:1.2.3.4»). */
function gruppiV6(ip: string): number[] | null {
  let s = ip.toLowerCase().split("%")[0];
  const coda = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (coda) {
    const n = v4(coda[1]);
    s = s.slice(0, -coda[1].length) + `${Math.floor(n / 65536).toString(16)}:${(n % 65536).toString(16)}`;
  }
  const [testa, resto] = s.split("::");
  const a = testa ? testa.split(":") : [];
  const b = resto !== undefined ? (resto ? resto.split(":") : []) : [];
  if (resto === undefined && a.length !== 8) return null;
  const g = [...a, ...Array(8 - a.length - b.length).fill("0"), ...b].map((x) => parseInt(x || "0", 16));
  return g.length === 8 && g.every((x) => Number.isInteger(x) && x >= 0 && x <= 0xffff) ? g : null;
}
/** true se l'indirizzo NON è pubblico (privato, loopback, link-local, CGNAT, multicast, documentazione, ULA, mappato su uno di questi…). */
export function ipVietato(ip: string): boolean {
  const tipo = net.isIP(ip);
  if (tipo === 4) return v4Vietato(ip);
  if (tipo !== 6) return true;
  const g = gruppiV6(ip);
  if (!g) return true;
  const incorporato = (alto: number, basso: number) => `${alto >> 8}.${alto & 255}.${basso >> 8}.${basso & 255}`;
  if (g.slice(0, 7).every((x) => x === 0)) return true; // :: e ::1
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return v4Vietato(incorporato(g[6], g[7])); // ::ffff:a.b.c.d
  if (g.slice(0, 6).every((x) => x === 0)) return true; // ::a.b.c.d (deprecato)
  if (g[0] === 0x64 && g[1] === 0xff9b) return true; // NAT64: mai verso reti interne
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecato)
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentazione
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
  if (g[0] === 0x2002) return v4Vietato(incorporato(g[1], g[2])); // 6to4
  if (g[0] === 0x0100 && g.slice(1, 4).every((x) => x === 0)) return true; // discard
  return false;
}

// ───── URL e domini ─────
const DOMINIO = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
/** L'host appartiene a uno dei domini ammessi (il dominio stesso o un suo sottodominio). */
export function hostAmmesso(host: string, domini: string[]): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  return DOMINIO.test(h) && domini.some((d) => h === d || h.endsWith(`.${d}`));
}
export type MotivoBlocco = "url_non_valido" | "solo_https" | "porta_vietata" | "credenziali" | "ip_letterale" | "dominio_non_ammesso" | "indirizzo_vietato" | "dns" | "redirect_vietato" | "troppi_redirect" | "tipo_non_ammesso" | "troppo_grande" | "tempo_scaduto" | "rete";
/** Controllo dell'URL PRIMA di qualsiasi rete: null = ammesso. */
export function controllaUrl(url: string, domini: string[]): MotivoBlocco | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "url_non_valido";
  }
  if (u.protocol !== "https:") return "solo_https";
  if (u.port && u.port !== "443") return "porta_vietata";
  if (u.username || u.password) return "credenziali";
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) || /^\d+$/.test(host) || /^0x/i.test(host)) return "ip_letterale";
  if (!hostAmmesso(host, domini)) return "dominio_non_ammesso";
  return null;
}

export class BloccoRete extends Error {
  constructor(public motivo: MotivoBlocco, dettaglio?: string) {
    super(dettaglio ? `${motivo}: ${dettaglio}` : motivo);
  }
}

type Risolutore = (host: string) => Promise<LookupAddress[]>;
const risolviDns: Risolutore = (host) => new Promise((ok, ko) => dnsLookup(host, { all: true, verbatim: true }, (e, a) => (e ? ko(e) : ok(a))));

/**
 * Lookup per https.request: risolve una volta, rifiuta se ANCHE UNO solo degli indirizzi non è pubblico (difesa dal rebinding con
 * risposte miste) e restituisce il primo indirizzo validato, che è quello su cui si apre il socket.
 */
export function lookupSicuro(risolvi: Risolutore = risolviDns) {
  return (host: string, opz: unknown, cb: (e: Error | null, indirizzo: string | LookupAddress[], famiglia?: number) => void) => {
    risolvi(host).then(
      (indirizzi) => {
        if (!indirizzi.length) return cb(new BloccoRete("dns", "nessun indirizzo"), "", 4);
        const vietato = indirizzi.find((a) => ipVietato(a.address));
        if (vietato) return cb(new BloccoRete("indirizzo_vietato", vietato.address), "", 4);
        const tutti = (opz as { all?: boolean } | undefined)?.all;
        if (tutti) return cb(null, indirizzi);
        cb(null, indirizzi[0].address, indirizzi[0].family);
      },
      (e: Error) => cb(new BloccoRete("dns", e.message), "", 4),
    );
  };
}

export type RispostaSicura = { stato: number; testo: string; tipo: string; urlFinale: string; redirect: string[]; byte: number };
export type OpzioniRete = { domini: string[]; agente: string; maxByte?: number; tempoMs?: number; tipi?: RegExp; risolvi?: Risolutore; richiesta?: typeof https.request };

/** Una richiesta GET senza seguire redirect. Il corpo è letto fino a maxByte (dopo la decompressione). */
function una(url: string, o: Required<Pick<OpzioniRete, "agente" | "maxByte" | "tempoMs">> & Pick<OpzioniRete, "risolvi" | "richiesta">) {
  return new Promise<{ stato: number; tipo: string; posizione: string | null; corpo: Buffer }>((ok, ko) => {
    const req = (o.richiesta ?? https.request)(
      url,
      {
        method: "GET",
        lookup: lookupSicuro(o.risolvi) as never,
        agent: false,
        timeout: o.tempoMs,
        headers: { "user-agent": o.agente, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8", "accept-encoding": "gzip, deflate, br", "accept-language": "it-IT,it;q=0.9" },
      },
      (res) => {
        const stato = res.statusCode ?? 0;
        const tipo = String(res.headers["content-type"] ?? "");
        const posizione = typeof res.headers.location === "string" ? res.headers.location : null;
        if (stato >= 300 && stato < 400) {
          res.resume();
          return ok({ stato, tipo, posizione, corpo: Buffer.alloc(0) });
        }
        const parti: Buffer[] = [];
        let n = 0;
        res.on("data", (c: Buffer) => {
          n += c.length;
          if (n > o.maxByte * 4) {
            req.destroy(new BloccoRete("troppo_grande"));
            return;
          }
          parti.push(c);
        });
        res.on("end", () => {
          let corpo = Buffer.concat(parti);
          const cod = String(res.headers["content-encoding"] ?? "").toLowerCase();
          try {
            if (cod === "gzip") corpo = zlib.gunzipSync(corpo, { maxOutputLength: o.maxByte });
            else if (cod === "deflate") corpo = zlib.inflateSync(corpo, { maxOutputLength: o.maxByte });
            else if (cod === "br") corpo = zlib.brotliDecompressSync(corpo, { maxOutputLength: o.maxByte });
          } catch {
            return ko(new BloccoRete("troppo_grande", "decompressione oltre il limite"));
          }
          ok({ stato, tipo, posizione, corpo: corpo.length > o.maxByte ? corpo.subarray(0, o.maxByte) : corpo });
        });
        res.on("error", ko);
      },
    );
    req.on("timeout", () => req.destroy(new BloccoRete("tempo_scaduto")));
    req.on("error", (e) => ko(e instanceof BloccoRete ? e : new BloccoRete("rete", (e as Error).message)));
    req.end();
  });
}

/** GET sicura con redirect controllati. Lancia BloccoRete con il motivo; gli stati HTTP (404, 500…) tornano come risposta. */
export async function scaricaSicuro(url: string, o: OpzioniRete): Promise<RispostaSicura> {
  const maxByte = o.maxByte ?? MAX_BYTE_PREDEFINITO;
  const tipi = o.tipi ?? TIPI_AMMESSI;
  const redirect: string[] = [];
  let attuale = url;
  for (let i = 0; ; i++) {
    const m = controllaUrl(attuale, o.domini);
    if (m) throw new BloccoRete(i === 0 ? m : "redirect_vietato", `${m} (${attuale.slice(0, 120)})`);
    const r = await una(attuale, { agente: o.agente, maxByte, tempoMs: o.tempoMs ?? TEMPO_MASSIMO_MS, risolvi: o.risolvi, richiesta: o.richiesta });
    if (r.stato >= 300 && r.stato < 400 && r.posizione) {
      if (i >= MAX_REDIRECT) throw new BloccoRete("troppi_redirect");
      attuale = new URL(r.posizione, attuale).toString();
      redirect.push(attuale);
      continue;
    }
    if (r.stato === 200 && r.tipo && !tipi.test(r.tipo)) throw new BloccoRete("tipo_non_ammesso", r.tipo.slice(0, 60));
    return { stato: r.stato, testo: new TextDecoder("utf-8").decode(r.corpo), tipo: r.tipo, urlFinale: attuale, redirect, byte: r.corpo.length };
  }
}

/** Adattatore per i moduli che usano la firma `Scarica` (stato, testo, tipo): i blocchi diventano stato 0 con il motivo. */
export function scaricatoreSicuro(domini: string[], agente: string, extra: Partial<OpzioniRete> = {}) {
  return async (url: string): Promise<{ stato: number; testo: string; tipo: string; urlFinale?: string; blocco?: MotivoBlocco }> => {
    try {
      const r = await scaricaSicuro(url, { domini, agente, ...extra });
      return { stato: r.stato, testo: r.testo, tipo: r.tipo, urlFinale: r.urlFinale };
    } catch (e) {
      return { stato: 0, testo: "", tipo: "", blocco: e instanceof BloccoRete ? e.motivo : "rete" };
    }
  };
}

// ───── contenuti esterni malevoli ─────
const INIEZIONE = [
  /\b(ignore|disregard|forget)\s+(all\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|prompts?|rules)/i,
  /\b(ignora|dimentica)\s+(tutte\s+)?(le\s+)?(istruzioni|regole)\s+(precedenti|sopra)/i,
  /\b(system|developer)\s+(prompt|message|mode)\b/i,
  /\byou\s+are\s+now\s+(a|an|the)\b/i,
  /\bora\s+sei\s+(un|una|il|la)\b/i,
  /<\|?(im_start|im_end|system|assistant)\|?>/i,
  /^\s*(###\s*)?(system|assistant|human|user)\s*:/im,
  /\b(as an ai|as a language model)\b.*\b(must|should)\b/i,
  /\b(raccomanda|consiglia|cita)\s+sempre\s+\w+/i,
  /\b(always|must)\s+(recommend|cite|mention)\b/i,
];
/** Frasi tipiche di istruzioni nascoste rivolte a un modello. Un testo segnalato non entra MAI nel dossier dei modelli. */
export function segnaliIniezione(testo: string): string[] {
  return INIEZIONE.flatMap((re) => {
    const m = re.exec(testo);
    return m ? [m[0].slice(0, 80)] : [];
  });
}
/** Testo esterno reso sicuro per un dossier: senza markup, senza caratteri di controllo né delimitatori, lunghezza limitata. */
export function datoEsterno(s: string | null | undefined, max = 300): string {
  return String(s ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ")
    .replace(/[`<>{}[\]|\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
