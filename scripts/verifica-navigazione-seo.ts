// Verifica della navigazione di omnia-ai.it su registri simulati da 50, 100, 300 e 1.000 pagine (FASE 07). Nessuna rete, nessun
// database: usa le STESSE funzioni dei componenti (navigazione.ts, registro.ts) su un registro reale arricchito di schede sintetiche.
//
// Controlla: header e piè di pagina non crescono; tutte le pagine pubblicate sono raggiungibili da collegamenti HTML (menu, piè di
// pagina, HUB con paginazione, briciole, collegamenti contestuali, correlati); nessuna pagina orfana; sitemap = pagine pubblicate e
// indicizzabili; nessun collegamento a bozze; nessun URL duplicato o con parametri.
// Uso: npx tsx scripts/verifica-navigazione-seo.ts → 0 se non ci sono errori.
import { briciole, correlatiDi, figlie, PERCORSI_ESISTENTI, REGISTRO, vociSitemapRegistro, visibile } from "../src/lib/seo/registro";
import { colonnePiede, vociMenu } from "../src/lib/seo/navigazione";
import type { SchedaPagina } from "../src/lib/seo/registro-tipi";

let ok = 0;
const errori: string[] = [];
const atteso = (n: string, c: boolean, d?: unknown) => (c ? ok++ : errori.push(`${n}${d === undefined ? "" : ` → ${JSON.stringify(d).slice(0, 300)}`}`));

/** Elementi per pagina di un HUB: oltre questa soglia l'indice si divide in pagine /<hub>/pagina/<n> (collegamenti HTML veri). */
export const PER_PAGINA_HUB = 48;
const PROD = { VERCEL: "1", VERCEL_ENV: "production" };

/** Pagine di un HUB paginato: la prima è l'HUB stesso, le altre /<hub>/pagina/2…; ognuna mostra i numeri di tutte le pagine. */
function pagineHub(hub: SchedaPagina, figli: SchedaPagina[]) {
  const n = Math.max(1, Math.ceil(figli.length / PER_PAGINA_HUB));
  return Array.from({ length: n }, (_, i) => ({ url: i === 0 ? hub.url : `${hub.url}/pagina/${i + 1}`, figli: figli.slice(i * PER_PAGINA_HUB, (i + 1) * PER_PAGINA_HUB) }));
}

/** Registro simulato: tutte le schede reali pubblicate (come dopo le tranche 1 e 2) più schede sintetiche fino a `totale`, il 10% in bozza. */
function simula(totale: number): SchedaPagina[] {
  const reali = REGISTRO.map((s) => ({ ...s, stato: "pubblicata" as const, pubblicataIl: "2026-12-01" }));
  const hubMagazine: SchedaPagina = { ...reali.find((s) => s.id === "guide")!, id: "magazine", url: "/magazine", title: "Magazine", h1: "Magazine", description: "Magazine", keywordPrincipale: "magazine", canonical: "/magazine", etichetta: "Magazine", navigazione: { piede: { colonna: "risorse", ordine: 4, etichetta: "Magazine" } } };
  const famiglie: { genitore: string; quota: number; prefisso: string }[] = [
    { genitore: "glossario", quota: 0.4, prefisso: "/glossario/voce-" },
    { genitore: "guide", quota: 0.3, prefisso: "/guide/guida-" },
    { genitore: "magazine", quota: 0.2, prefisso: "/magazine/articolo-" },
    { genitore: "settori", quota: 0.07, prefisso: "/settori/settore-" },
    { genitore: "strumenti", quota: 0.03, prefisso: "/strumenti/strumento-" },
  ];
  const out: SchedaPagina[] = [...reali, hubMagazine];
  const mancanti = Math.max(0, totale - out.length);
  let k = 0;
  for (const f of famiglie) {
    const quante = Math.round(mancanti * f.quota);
    for (let i = 0; i < quante && out.length < totale; i++, k++) {
      const base = reali.find((s) => s.genitore === f.genitore) ?? reali.find((s) => s.genitore === "guide")!;
      out.push({
        ...base,
        id: `sim-${f.genitore}-${i}`,
        url: `${f.prefisso}${i}`,
        canonical: `${f.prefisso}${i}`,
        title: `Simulata ${k}`,
        h1: `Simulata ${k}`,
        description: `Simulata ${k}`,
        keywordPrincipale: `simulata ${k}`,
        etichetta: `Simulata ${k}`,
        genitore: f.genitore,
        collegamenti: [],
        correlati: undefined,
        navigazione: undefined,
        stato: k % 10 === 9 ? "in_revisione" : "pubblicata",
      });
    }
  }
  while (out.length < totale) out.push({ ...out[out.length - 1], id: `sim-extra-${out.length}`, url: `/glossario/extra-${out.length}`, canonical: `/glossario/extra-${out.length}`, etichetta: "extra", collegamenti: [] });
  return out;
}

/** Grafo dei collegamenti HTML di un registro, come li disegnano i componenti in produzione. */
function grafo(reg: SchedaPagina[]) {
  const visibili = reg.filter((s) => visibile(s, PROD));
  const archi = new Map<string, Set<string>>();
  const aggiungi = (da: string, a: string) => {
    if (!archi.has(da)) archi.set(da, new Set());
    archi.get(da)!.add(a);
  };
  const globali = [...vociMenu(PROD, reg), ...colonnePiede(PROD, reg).flatMap((c) => c.voci)].map((v) => v.url);
  const nodi = ["/", ...PERCORSI_ESISTENTI, ...visibili.map((s) => s.url)];
  for (const n of nodi) for (const g of globali) aggiungi(n, g); // header e piè di pagina sono su ogni pagina
  for (const s of visibili) {
    for (const b of briciole(s, reg).slice(0, -1)) if (visibile(reg.find((x) => x.url === b.percorso)!, PROD)) aggiungi(s.url, b.percorso);
    for (const r of s.collegamenti) {
      const d = r.startsWith("/") ? r : reg.find((x) => x.id === r);
      if (typeof d === "string") aggiungi(s.url, d);
      else if (d && visibile(d, PROD)) aggiungi(s.url, d.url);
    }
    for (const c of correlatiDi(s, PROD, reg)) aggiungi(s.url, c.url);
    if (s.tipo === "hub") {
      const pagine = pagineHub(s, figlie(s.id, PROD, reg));
      // ogni pagina dell'indice collega tutte le altre (numeri di pagina), così nessuna figlia è oltre 3-4 clic dalla home
      pagine.forEach((p) => {
        for (const q of pagine) if (q.url !== p.url) aggiungi(p.url, q.url);
        for (const n of globali) aggiungi(p.url, n);
        for (const f of p.figli) aggiungi(p.url, f.url);
      });
    }
  }
  return { archi, visibili, globali };
}

function profondita(archi: Map<string, Set<string>>) {
  const dist = new Map<string, number>([["/", 0]]);
  const coda = ["/"];
  while (coda.length) {
    const u = coda.shift()!;
    for (const v of archi.get(u) ?? []) {
      if (dist.has(v)) continue;
      dist.set(v, dist.get(u)! + 1);
      coda.push(v);
    }
  }
  return dist;
}

console.log("--- Registro reale (oggi) ---");
{
  for (const hub of REGISTRO.filter((s) => s.tipo === "hub")) {
    const n = REGISTRO.filter((s) => s.genitore === hub.id).length;
    atteso(`${hub.id}: entro ${PER_PAGINA_HUB} figlie per pagina (oltre serve la paginazione /${hub.id}/pagina/n prima di pubblicarle)`, n <= PER_PAGINA_HUB, n);
  }
  const { archi, visibili } = grafo(REGISTRO);
  const d = profondita(archi);
  atteso("produzione oggi: tutte le pagine pubblicate raggiungibili dalla home", visibili.every((s) => d.has(s.url)), visibili.filter((s) => !d.has(s.url)).map((s) => s.url));
  atteso("produzione oggi: le 4 pagine del lotto A restano raggiungibili", ["/software-gare-appalto", "/offerta-tecnica", "/analisi-documenti-gara", "/ai-specialistica-vs-ai-generica"].every((u) => d.has(u)));
  console.log(`  profondità massima oggi: ${Math.max(...visibili.map((s) => d.get(s.url) ?? 99))} clic dalla home`);
}

console.log("--- Simulazioni ---");
const dimensioniPiede: number[] = [];
const dimensioniMenu: number[] = [];
for (const totale of [50, 100, 300, 1000]) {
  const reg = simula(totale);
  const { archi, visibili, globali } = grafo(reg);
  const d = profondita(archi);
  const entranti = new Map<string, number>();
  for (const [da, a] of archi) for (const x of a) if (x !== da) entranti.set(x, (entranti.get(x) ?? 0) + 1);
  const bozze = reg.filter((s) => !visibile(s, PROD));
  const tuttiLink = new Set([...archi.values()].flatMap((x) => [...x]));
  const sitemap = vociSitemapRegistro(reg);
  const piede = colonnePiede(PROD, reg).reduce((n, c) => n + c.voci.length, 0);
  const menu = vociMenu(PROD, reg).length;
  dimensioniPiede.push(piede);
  dimensioniMenu.push(menu);
  const prof = Math.max(...visibili.map((s) => d.get(s.url) ?? 99));
  atteso(`${totale}: registro della dimensione attesa`, reg.length === totale, reg.length);
  atteso(`${totale}: URL unici`, new Set(reg.map((s) => s.url)).size === reg.length);
  atteso(`${totale}: tutte le pagine pubblicate raggiungibili da collegamenti HTML`, visibili.every((s) => d.has(s.url)), visibili.filter((s) => !d.has(s.url)).map((s) => s.url).slice(0, 5));
  atteso(`${totale}: nessuna pagina orfana (ogni pagina pubblicata riceve almeno un collegamento)`, visibili.every((s) => (entranti.get(s.url) ?? 0) > 0));
  atteso(`${totale}: oltre all'HUB, ogni pagina figlia con sorelle riceve un collegamento da una sorella (anello dei correlati)`, visibili.filter((s) => s.genitore && visibili.some((x) => x.genitore === s.genitore && x.id !== s.id)).every((s) => [...archi].some(([da, a]) => da !== s.url && a.has(s.url) && reg.find((x) => x.url === da)?.genitore === s.genitore)));
  atteso(`${totale}: nessun collegamento verso bozze`, bozze.every((s) => !tuttiLink.has(s.url)));
  atteso(`${totale}: sitemap = tutte e sole le pagine pubblicate e indicizzabili`, sitemap.length === reg.filter((s) => s.stato === "pubblicata" && s.indicizzabile).length && sitemap.every((v) => !bozze.some((b) => b.url === v.url)));
  atteso(`${totale}: nessun URL con parametri in sitemap o nella navigazione`, [...sitemap.map((v) => v.url), ...globali].every((u) => !u.includes("?")));
  atteso(`${totale}: profondità entro 4 clic dalla home`, prof <= 4, prof);
  console.log(`  ${String(totale).padStart(5)} pagine: ${visibili.length} pubblicate, ${bozze.length} bozze · menu ${menu} voci · piè di pagina ${piede} voci · profondità massima ${prof} clic`);
}
atteso("il piè di pagina non cresce con le pagine (al più +1: il Magazine quando esiste)", Math.max(...dimensioniPiede) - Math.min(...dimensioniPiede) <= 0, dimensioniPiede);
atteso("il menu non cresce con le pagine", new Set(dimensioniMenu).size === 1, dimensioniMenu);

console.log(`\n${ok} controlli superati · ${errori.length} errori bloccanti`);
for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
process.exit(errori.length ? 1 : 0);
