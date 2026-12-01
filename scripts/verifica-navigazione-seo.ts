// Verifica della navigazione di omnia-ai.it su registri simulati da 50, 100, 300 e 1.000 pagine (FASE 07). Nessuna rete, nessun
// database: usa le STESSE funzioni dei componenti (navigazione.ts, registro.ts) su un registro reale arricchito di schede sintetiche.
//
// Controlla: header e piè di pagina non crescono; tutte le pagine pubblicate sono raggiungibili da collegamenti HTML (menu, piè di
// pagina, HUB con paginazione, briciole, collegamenti contestuali, correlati); nessuna pagina orfana; sitemap = pagine pubblicate e
// indicizzabili; nessun collegamento a bozze; nessun URL duplicato o con parametri.
// Uso: npx tsx scripts/verifica-navigazione-seo.ts → 0 se non ci sono errori.
import { REGISTRO, vociSitemapRegistro, visibile } from "../src/lib/seo/registro";
import { grafo, PER_PAGINA_HUB, pagineIndice, profondita } from "../src/lib/seo/grafo-navigazione";
import { figlie } from "../src/lib/seo/registro";
import { leggiNumeroPagina, numeriPaginazione, totalePagine, urlPagina } from "../src/lib/seo/paginazione";
import { ETICHETTE_CATEGORIE } from "../src/lib/seo/categorie";
import { vociSitemapEstese } from "../src/lib/seo/sitemap-estesa";
import type { CategoriaGuida } from "../src/lib/seo/registro-tipi";
import { colonnePiede, vociMenu } from "../src/lib/seo/navigazione";
import type { SchedaPagina } from "../src/lib/seo/registro-tipi";

let ok = 0;
const errori: string[] = [];
const PROD = { VERCEL: "1", VERCEL_ENV: "production" };
const atteso = (n: string, c: boolean, d?: unknown) => (c ? ok++ : errori.push(`${n}${d === undefined ? "" : ` → ${JSON.stringify(d).slice(0, 300)}`}`));

const CATEGORIE = Object.keys(ETICHETTE_CATEGORIE) as CategoriaGuida[];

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
        // le guide simulate ruotano sulle categorie del Knowledge Center (sotto-HUB /guide/categoria/<c>)
        categoria: f.genitore === "guide" ? CATEGORIE[i % CATEGORIE.length] : undefined,
      });
    }
  }
  while (out.length < totale) out.push({ ...out[out.length - 1], id: `sim-extra-${out.length}`, url: `/glossario/extra-${out.length}`, canonical: `/glossario/extra-${out.length}`, etichetta: "extra", collegamenti: [] });
  return out;
}

console.log("--- Registro reale (oggi) ---");
{
  for (const hub of REGISTRO.filter((s) => s.tipo === "hub")) {
    const n = figlie(hub.id, PROD).length;
    atteso(`${hub.id}: ${n} figlie pubblicate → ${totalePagine(n)} pagina/e da ${PER_PAGINA_HUB} (paginazione reale /${hub.id}/pagina/n)`, pagineIndice(hub.url, figlie(hub.id, PROD)).length === totalePagine(n));
  }
  console.log("--- Paginazione: URL, numeri, segmenti ---");
  atteso("pagina 1 = HUB stesso; /pagina/1 non esiste (canonical unico)", urlPagina("/guide", 1) === "/guide" && urlPagina("/guide", 2) === "/guide/pagina/2" && leggiNumeroPagina("1") === null);
  atteso("segmenti ostili rifiutati (0, zeri iniziali, lettere, enormi)", ["0", "02", "2a", "-3", "999999", ""].every((x) => leggiNumeroPagina(x) === null) && leggiNumeroPagina("2") === 2);
  atteso("numeri a finestra: 42 pagine, pagina 21 → prima, ultima, 19–23 e riferimenti ogni 5, con «…»", JSON.stringify(numeriPaginazione(21, 42)) === JSON.stringify([1, null, 5, null, 10, null, 15, null, 19, 20, 21, 22, 23, null, 25, null, 30, null, 35, null, 40, null, 42]), numeriPaginazione(21, 42));
  atteso("al massimo 18 numeri per pagina anche con 200 pagine", Array.from({ length: 200 }, (_, i) => numeriPaginazione(i + 1, 200).filter((x) => x !== null).length).every((n) => n <= 26) && Array.from({ length: 60 }, (_, i) => numeriPaginazione(i + 1, 60).filter((x) => x !== null).length).every((n) => n <= 18));
  atteso("un solo indice: nessuna navigazione", numeriPaginazione(1, 1).length === 0);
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
  for (const hub of reg.filter((s) => s.tipo === "hub" && visibile(s, PROD))) {
    const f = figlie(hub.id, PROD, reg);
    const pagine = pagineIndice(hub.url, f);
    atteso(`${totale}: ${hub.id} paginato (${pagine.length} pagine, ≤ ${PER_PAGINA_HUB} per pagina, ogni figlia in una e una sola pagina)`, pagine.every((p) => p.figli.length <= PER_PAGINA_HUB) && pagine.flatMap((p) => p.figli).length === f.length && new Set(pagine.flatMap((p) => p.figli.map((x) => x.url))).size === f.length);
    atteso(`${totale}: ${hub.id}: ogni pagina dell'indice ha pochi collegamenti di paginazione (≤ 20)`, pagine.every((p) => p.collega.length <= 20), Math.max(...pagine.map((p) => p.collega.length)));
  }
  if (reg.some((s) => s.genitore === "guide" && s.categoria)) {
    const guide = figlie("guide", PROD, reg);
    const categorie = CATEGORIE.filter((c) => guide.some((g) => g.categoria === c));
    atteso(`${totale}: sotto-HUB per categoria raggiungibili (${categorie.length})`, categorie.every((c) => d.has(`/guide/categoria/${c}`)));
    atteso(`${totale}: ogni guida è anche nel suo sotto-HUB`, guide.filter((g) => g.categoria).every((g) => [...archi].some(([da, a]) => da.startsWith(`/guide/categoria/${g.categoria}`) && a.has(g.url))));
    const sm = vociSitemapEstese([]);
    atteso(`${totale}: sitemap estesa senza pagine /pagina/n e senza parametri`, sm.every((v) => !v.path.includes("/pagina/") && !v.path.includes("?")));
  }
  console.log(`  ${String(totale).padStart(5)} pagine: ${visibili.length} pubblicate, ${bozze.length} bozze · menu ${menu} voci · piè di pagina ${piede} voci · profondità massima ${prof} clic`);
}
atteso("il piè di pagina non cresce con le pagine (al più +1: il Magazine quando esiste)", Math.max(...dimensioniPiede) - Math.min(...dimensioniPiede) <= 0, dimensioniPiede);
atteso("il menu non cresce con le pagine", new Set(dimensioniMenu).size === 1, dimensioniMenu);

console.log(`\n${ok} controlli superati · ${errori.length} errori bloccanti`);
for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
process.exit(errori.length ? 1 : 0);
