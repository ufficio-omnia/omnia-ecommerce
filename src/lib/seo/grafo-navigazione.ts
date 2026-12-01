// Grafo dei collegamenti HTML di omnia-ai.it ricavato dal Master Registry (FASE 07, spostato qui in FASE 08 per la console SEO & GEO).
// Modulo puro: usa le stesse funzioni dei componenti (menu, piè di pagina, briciole, collegamenti, correlati, indici paginati).
// Lo usano scripts/verifica-navigazione-seo.ts (simulazioni fino a 1.000 pagine) e la sezione «Architettura SEO» della console.
import { briciole, correlatiDi, figlie, PERCORSI_ESISTENTI, visibile } from "./registro";
import { colonnePiede, vociMenu } from "./navigazione";
import type { SchedaPagina } from "./registro-tipi";
import { fetta, numeriPaginazione, totalePagine, urlPagina } from "./paginazione";

type Ambiente = Record<string, string | undefined>;
export const AMBIENTE_PRODUZIONE: Ambiente = { VERCEL: "1", VERCEL_ENV: "production" };

export { PER_PAGINA_HUB } from "./paginazione";

/**
 * Pagine di un indice (HUB o sotto-HUB per categoria): la prima è l'indice stesso, le altre /<base>/pagina/2…; ognuna collega i numeri
 * «a finestra» (prima, ultima, ±2, decine: vedi paginazione.ts) e le pagine precedente e successiva.
 */
export function pagineIndice(base: string, figli: SchedaPagina[]) {
  const n = totalePagine(figli.length);
  return Array.from({ length: n }, (_, i) => ({
    numero: i + 1,
    url: urlPagina(base, i + 1),
    figli: fetta(figli, i + 1),
    collega: [...numeriPaginazione(i + 1, n).filter((x): x is number => x !== null), i, i + 2].filter((k) => k >= 1 && k <= n && k !== i + 1).map((k) => urlPagina(base, k)),
  }));
}

/** Compatibilità: pagine di un HUB senza categorie. */
export function pagineHub(hub: SchedaPagina, figli: SchedaPagina[]) {
  return pagineIndice(hub.url, figli);
}

/** Grafo dei collegamenti HTML di un registro, come li disegnano i componenti in produzione. */
export function grafo(reg: SchedaPagina[], PROD: Ambiente = AMBIENTE_PRODUZIONE) {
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
      const tutte = figlie(s.id, PROD, reg);
      // sotto-HUB per categoria (solo guide): i loro collegamenti compaiono su ogni pagina dell'indice delle guide
      const categorie = s.id === "guide" ? [...new Set(tutte.map((f) => f.categoria).filter((c): c is NonNullable<typeof c> => Boolean(c)))] : [];
      const indici = [{ base: s.url, figli: tutte }, ...categorie.map((c) => ({ base: `${s.url}/categoria/${c}`, figli: tutte.filter((f) => f.categoria === c) }))];
      const urlCategorie = categorie.map((c) => `${s.url}/categoria/${c}`);
      for (const { base, figli } of indici)
        for (const p of pagineIndice(base, figli)) {
          for (const q of p.collega) aggiungi(p.url, q);
          for (const n of globali) aggiungi(p.url, n);
          for (const f of p.figli) aggiungi(p.url, f.url);
          for (const u of urlCategorie) aggiungi(p.url, u);
          aggiungi(p.url, s.url);
        }
    }
  }
  return { archi, visibili, globali };
}

export function profondita(archi: Map<string, Set<string>>) {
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


/** Pagine pubblicate senza collegamenti in entrata (orfane) e profondità massima in clic dalla home. */
export function analisiGrafo(reg: SchedaPagina[], env: Ambiente = AMBIENTE_PRODUZIONE) {
  const { archi, visibili } = grafo(reg, env);
  const d = profondita(archi);
  const entranti = new Map<string, number>();
  for (const [da, a] of archi) for (const x of a) if (x !== da) entranti.set(x, (entranti.get(x) ?? 0) + 1);
  return {
    pagine: visibili.map((s) => ({ id: s.id, url: s.url, profondita: d.get(s.url) ?? null, entranti: entranti.get(s.url) ?? 0 })),
    orfane: visibili.filter((s) => (entranti.get(s.url) ?? 0) === 0).map((s) => s.url),
    irraggiungibili: visibili.filter((s) => !d.has(s.url)).map((s) => s.url),
    profonditaMassima: Math.max(0, ...visibili.map((s) => d.get(s.url) ?? 0)),
  };
}
