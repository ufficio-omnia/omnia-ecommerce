// Sigle interne delle evidenze («[R27]», «[K19, R3]»): servono agli agenti per citare i fatti, mai al lettore (guida DGUE del 17/12).
// Modulo PURO, usato sia quando il motore salva una bozza sia quando il sito mostra un contenuto del CMS (anche quelli già salvati).
const SIGLA = "[A-Z]{1,3}\\d{1,5}";
const SIGLE = new RegExp(`\\s*\\[${SIGLA}(?:\\s*[,;]\\s*${SIGLA})*\\]`, "g");

export function senzaSigle(s: string): string {
  if (!s.includes("[")) return s;
  const t = s.replace(SIGLE, "");
  return t === s ? s : t.replace(/^\s+/, "");
}

/** Toglie le sigle da ogni testo di un oggetto; indirizzi e identificativi restano intatti. */
export function senzaSigleIn<T>(x: T, chiave = ""): T {
  if (typeof x === "string") return (/^(url|href|ancora|riferimento|id|tipo|variante|schermata|src)$/.test(chiave) || /^(?:https?:\/\/|\/)/.test(x) ? x : senzaSigle(x)) as T;
  if (Array.isArray(x)) return x.map((v) => senzaSigleIn(v, chiave)) as T;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, senzaSigleIn(v, k)])) as T;
  return x;
}
