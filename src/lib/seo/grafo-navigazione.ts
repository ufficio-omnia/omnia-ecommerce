// Grafo dei collegamenti HTML di omnia-ai.it ricavato dal Master Registry (FASE 07, spostato qui in FASE 08 per la console SEO & GEO).
// Modulo puro: usa le stesse funzioni dei componenti (menu, piè di pagina, briciole, collegamenti, correlati, indici paginati).
// Lo usano scripts/verifica-navigazione-seo.ts (simulazioni fino a 1.000 pagine) e la sezione «Architettura SEO» della console.
import { briciole, correlatiDi, figlie, PERCORSI_ESISTENTI, visibile } from "./registro";
import { colonnePiede, vociMenu } from "./navigazione";
import type { SchedaPagina } from "./registro-tipi";

type Ambiente = Record<string, string | undefined>;
export const AMBIENTE_PRODUZIONE: Ambiente = { VERCEL: "1", VERCEL_ENV: "production" };

/** Elementi per pagina di un HUB: oltre questa soglia l'indice si divide in pagine /<hub>/pagina/<n> (collegamenti HTML veri). */
export const PER_PAGINA_HUB = 48;

/** Pagine di un HUB paginato: la prima è l'HUB stesso, le altre /<hub>/pagina/2…; ognuna mostra i numeri di tutte le pagine. */
export function pagineHub(hub: SchedaPagina, figli: SchedaPagina[]) {
  const n = Math.max(1, Math.ceil(figli.length / PER_PAGINA_HUB));
  return Array.from({ length: n }, (_, i) => ({ url: i === 0 ? hub.url : `${hub.url}/pagina/${i + 1}`, figli: figli.slice(i * PER_PAGINA_HUB, (i + 1) * PER_PAGINA_HUB) }));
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
