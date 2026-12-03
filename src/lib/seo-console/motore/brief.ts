// Lettura del brief del motore dai campi del modulo (FASE 09 M4). Modulo PURO.
// Fatti: una riga ciascuno, «testo | riferimento». Il riferimento decide la provenienza: URL di un dominio ufficiale = fonte ufficiale;
// «console: …» = dato della console; altrimenti è un dato DICHIARATO dalla persona (accettato, ma segnalato se contiene numeri o norme).
// Fonti: una riga ciascuna, «titolo | URL | AAAA-MM-GG», solo domini ufficiali (stessa regola del CMS).
import type { Fonte, IntentoRicerca } from "@/lib/seo/registro-tipi";
import { DOMINI_FONTI } from "../cms/sanitizza";
import { SLUG, SLUG_RISERVATI, TIPI_CMS, type TipoCms } from "../cms/tipi";
import type { Brief, Fatto, OrigineBrief } from "./tipi";

export const INTENTI: IntentoRicerca[] = ["informativo", "commerciale", "comparativo", "transazionale", "navigazionale"];

export function leggiFatti(testo: string): Fatto[] {
  return testo
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((r, i) => {
      const [t, rif = ""] = r.split("|").map((x) => x.trim());
      const riferimento = rif.slice(0, 400);
      const provenienza = DOMINI_FONTI.test(riferimento) ? "fonte_ufficiale" : /^console:/i.test(riferimento) ? "dato_console" : "dichiarato";
      return { id: `F${i + 1}`, testo: t.slice(0, 600), provenienza, riferimento: riferimento || "dichiarato da chi ha avviato il motore" } as Fatto;
    })
    .filter((f) => f.testo.length >= 5);
}

export function leggiFonti(testo: string): { fonti: Fonte[]; errori: string[] } {
  const fonti: Fonte[] = [];
  const errori: string[] = [];
  for (const r of testo.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 15)) {
    const [titolo = "", url = "", data = ""] = r.split("|").map((x) => x.trim());
    if (!titolo || !DOMINI_FONTI.test(url) || !/^\d{4}-\d{2}-\d{2}$/.test(data)) errori.push(`fonte non valida: «${r.slice(0, 80)}» (titolo | URL di un dominio ufficiale | AAAA-MM-GG)`);
    else fonti.push({ titolo: titolo.slice(0, 300), url: url.slice(0, 400), verificataIl: data });
  }
  return { fonti, errori };
}

export function leggiBrief(f: (k: string) => string, origine: OrigineBrief): { brief: Brief | null; errori: string[] } {
  const errori: string[] = [];
  const tipo = f("tipo") as TipoCms;
  if (!(tipo in TIPI_CMS)) errori.push("tipologia non valida");
  const argomento = f("argomento").slice(0, 160);
  if (argomento.length < 8) errori.push("argomento troppo breve");
  const slug = f("slug").toLowerCase();
  if (!SLUG.test(slug) || (SLUG_RISERVATI as readonly string[]).includes(slug)) errori.push("slug non valido (minuscole, cifre, trattini)");
  const keywordPrincipale = f("keyword").slice(0, 120);
  if (keywordPrincipale.length < 3) errori.push("keyword principale mancante");
  const intento = (INTENTI.includes(f("intento") as IntentoRicerca) ? f("intento") : "informativo") as IntentoRicerca;
  const { fonti, errori: ef } = leggiFonti(f("fonti"));
  errori.push(...ef);
  if (errori.length) return { brief: null, errori };
  return {
    brief: {
      tipo,
      argomento,
      slug,
      keywordPrincipale,
      keywordSecondarie: f("secondarie").split(/[,;\n]/).map((x) => x.trim().slice(0, 120)).filter(Boolean).slice(0, 10),
      intento,
      cluster: f("cluster").slice(0, 60) || "vari",
      pubblico: f("pubblico").slice(0, 200) || "uffici gare di imprese che partecipano ad appalti pubblici",
      fatti: leggiFatti(f("fatti")),
      fonti,
      origine,
    },
    errori: [],
  };
}
