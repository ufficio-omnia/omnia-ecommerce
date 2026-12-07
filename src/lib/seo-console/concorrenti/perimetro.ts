// AUT-1 BIS — PERIMETRO dell'esplorazione di un concorrente (funzioni pure). Il perimetro RESTRINGE soltanto: non allarga mai i domini
// ammessi, non tocca le difese di rete (SSRF, DNS rebinding, redirect fuori dominio, rete-sicura.ts) né robots.txt, che restano
// applicati prima e indipendentemente.
// Modi:
//   - «dominio»: tutto il sito (i domini del concorrente);
//   - «sezione»: solo gli URL sotto il percorso dell'URL principale (es. https://www.bluenext.it/it/software/bluenext-gare-ai/);
//   - «percorsi»: solo i percorsi inclusi indicati.
// In ogni modo si possono ESCLUDERE percorsi. Il confronto avviene sul percorso NORMALIZZATO (punti risolti dal parser WHATWG, codifiche
// percentuali decodificate una volta, barre doppie ridotte, maiuscole conservate) e a confine di segmento: «/gare-ai/» non comprende
// «/gare-ai-old/». L'host deve coincidere con quello del perimetro (www. ignorato).

export type ModoPerimetro = "dominio" | "sezione" | "percorsi";
export type Perimetro = { modo: ModoPerimetro; host: string; inclusi: string[]; esclusi: string[] };
export type PerimetroSalvato = { modo?: ModoPerimetro; inclusi?: string[]; esclusi?: string[] };

const MAX_PERCORSI = 12;
const senzaWww = (h: string) => h.toLowerCase().replace(/^www\./, "");

/** Percorso normalizzato di un URL (o null se l'URL non è valido). */
export function percorsoNormalizzato(url: string): string | null {
  try {
    const u = new URL(url);
    let p = u.pathname;
    if (/%2f|%5c|%00/i.test(p)) return null; // barre o NUL codificati: il server potrebbe leggerli diversamente, si rifiuta
    try {
      p = decodeURIComponent(p);
    } catch {
      return null; // codifica percentuale non valida: fuori perimetro
    }
    if (/[\u0000-\u001f]/.test(p) || /(^|\/)\.\.?(\/|$)/.test(p)) return null; // punti ancora presenti dopo la decodifica: si rifiuta
    return p.replace(/\/{2,}/g, "/") || "/";
  } catch {
    return null;
  }
}
/** Percorso indicato da una persona → forma canonica «/a/b/» (con barra finale), o null se non valido. */
export function percorsoDichiarato(x: string): string | null {
  const t = x.trim();
  if (!t) return null;
  const p = percorsoNormalizzato(t.startsWith("http") ? t : `https://x.invalid${t.startsWith("/") ? "" : "/"}${t}`);
  if (!p || p.length > 200) return null;
  return p.endsWith("/") ? p : `${p}/`;
}
const sotto = (percorso: string, prefisso: string) => prefisso === "/" || percorso === prefisso.slice(0, -1) || percorso.startsWith(prefisso);

/** Perimetro effettivo: quello salvato per il concorrente oppure il predefinito («sezione» se l'URL principale non è la home). */
export function perimetroDi(urlPrincipale: string, salvato?: PerimetroSalvato | null): Perimetro {
  const u = new URL(urlPrincipale);
  const sezione = percorsoDichiarato(u.pathname) ?? "/";
  const pulisci = (l?: string[]) => [...new Set((l ?? []).map(percorsoDichiarato).filter((p): p is string => !!p))].slice(0, MAX_PERCORSI);
  const modo: ModoPerimetro = salvato?.modo ?? (sezione === "/" ? "dominio" : "sezione");
  const inclusi = modo === "sezione" ? [sezione] : modo === "percorsi" ? pulisci(salvato?.inclusi) : [];
  return { modo: modo === "percorsi" && !inclusi.length ? "dominio" : modo, host: senzaWww(u.hostname), inclusi, esclusi: pulisci(salvato?.esclusi) };
}

export type EsitoPerimetro = { dentro: true } | { dentro: false; motivo: "url_non_valido" | "host_diverso" | "fuori_sezione" | "percorso_escluso" };
/** L'URL rientra nel perimetro? (Controllo AGGIUNTIVO: domini, rete e robots.txt sono verificati altrove e comunque.) */
export function nelPerimetro(p: Perimetro, url: string): EsitoPerimetro {
  const percorso = percorsoNormalizzato(url);
  if (!percorso) return { dentro: false, motivo: "url_non_valido" };
  if (p.modo !== "dominio" && senzaWww(new URL(url).hostname) !== p.host) return { dentro: false, motivo: "host_diverso" };
  if (p.esclusi.some((e) => sotto(percorso, e))) return { dentro: false, motivo: "percorso_escluso" };
  if (p.modo !== "dominio" && !p.inclusi.some((i) => sotto(percorso, i))) return { dentro: false, motivo: "fuori_sezione" };
  return { dentro: true };
}

/** Descrizione per la console e per il report. */
export function descriviPerimetro(p: Perimetro): string {
  const esc = p.esclusi.length ? `; esclusi ${p.esclusi.join(", ")}` : "";
  if (p.modo === "dominio") return `dominio intero${esc}`;
  if (p.modo === "sezione") return `solo la sezione ${p.host}${p.inclusi[0]}${esc}`;
  return `solo i percorsi ${p.inclusi.map((i) => p.host + i).join(", ")}${esc}`;
}

/** Valida un perimetro inviato dalla console (stringhe separate da virgola o a capo). */
export function leggiPerimetroForm(modo: string, inclusi: string, esclusi: string): PerimetroSalvato | string {
  if (!["dominio", "sezione", "percorsi"].includes(modo)) return "Modo del perimetro non valido.";
  const lista = (s: string) => s.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
  const inc = lista(inclusi);
  const esc = lista(esclusi);
  if (inc.length > MAX_PERCORSI || esc.length > MAX_PERCORSI) return `Al massimo ${MAX_PERCORSI} percorsi inclusi e ${MAX_PERCORSI} esclusi.`;
  const nonValidi = [...inc, ...esc].filter((x) => !percorsoDichiarato(x));
  if (nonValidi.length) return `Percorsi non validi: ${nonValidi.slice(0, 3).join(", ")}.`;
  if (modo === "percorsi" && !inc.length) return "Indica almeno un percorso incluso (es. /it/software/bluenext-gare-ai/).";
  return { modo: modo as ModoPerimetro, inclusi: inc.map((x) => percorsoDichiarato(x)!), esclusi: esc.map((x) => percorsoDichiarato(x)!) };
}
