// AUT-5 QUATER — simulazione prima/dopo dell'abbinamento e del raggruppamento sulle proposte GIÀ SALVATE (fotografia JSON esportata in
// sola lettura dal database). Nessuna chiamata AI, nessuna scrittura, nessun accesso al database: legge solo il file passato.
//
// Uso: npx tsx scripts/simula-seo-aut5quater.ts <fotografia.json> [uscita.json]
import { readFileSync, writeFileSync } from "node:fs";
import { vociStatiche } from "../src/lib/seo-console/catalogo-pagine";
import { costruisciDossier } from "../src/lib/seo-console/strategia";
import { righeGa4, type RispostaGa4 } from "../src/lib/seo-console/google/ga4";
import { stimaRichiesta } from "../src/lib/seo-console/motore/fornitori";
import { testoVolume, type LandingGa4, type QueryGsc } from "../src/lib/seo-console/crescita";
import {
  costruisciCatalogo,
  evidenzaAbbinamento,
  profiloProposta,
  raggruppa,
  relazione,
  temaDi,
  valutaProposta,
  type ElementoGruppo,
  type PaginaCatalogo,
  type Valutazione,
} from "../src/lib/seo-console/abbinamento";
import type { Evidenza, TipoOpportunita } from "../src/lib/seo-console/crescita";

type RigaOpp = { chiave: string; origine: string; tipo: TipoOpportunita; titolo: string; url_proposto: string | null; keyword: string | null; evidenze: Evidenza[]; priorita: "P1" | "P2" | "P3"; stato: string; livello: "ai" | "deterministico"; motivazione: string | null; concorrente_id: string | null; intento: string | null; cluster: string | null };
type RigaJob = { id: string; agente: string; stato: string; ingresso: Record<string, unknown>; uscita: { modifiche?: string[]; scarti?: { titolo: string; motivo: string }[]; opportunita?: unknown[]; accettate?: string[] } | null };

/** Catalogo delle pagine dai soli dati statici del repository (registro e piano dei contenuti): nessun accesso al database. */
export const catalogoReale = (): PaginaCatalogo[] => costruisciCatalogo(vociStatiche());

type FontiDossier = { cache: { chiave: string; dati: { rows?: { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number }[] } & RispostaGa4 }[]; master: { keyword: string; priorita: string; cluster: string; volumeMedioMensile?: Parameters<typeof testoVolume>[0] }[] };
/**
 * Impatto della correzione del dossier sui dati SALVATI (cache di Search Console e GA4, Master): evidenze e caratteri in più, costo
 * stimato in più per l'analisi strategica. Solo le parti nuove: il resto del dossier del 15/12 è noto dal job (133 evidenze, 67.702 caratteri).
 */
export function simulaDossier(f: FontiDossier) {
  const gscCache = f.cache.find((c) => c.chiave.startsWith("gsc:"))!;
  const [ga4Ora, ga4Prima] = ["ga4:554704740:2026-11-15", "ga4:554704740:2026-10-18"].map((p) => f.cache.find((c) => c.chiave.startsWith(p))!);
  const gsc: QueryGsc[] = (gscCache.dati.rows ?? []).map((r) => ({ query: r.keys?.[0] ?? "", pagina: r.keys?.[1] ?? "", clic: r.clicks, impressioni: r.impressions, ctr: r.ctr, posizione: r.position }));
  const prima = new Map(righeGa4(ga4Prima.dati).map((r) => [String(r.landingPagePlusQueryString ?? ""), Number(r.sessions ?? 0)]));
  const ga4: LandingGa4[] = righeGa4(ga4Ora.dati).map((r) => ({ percorso: String(r.landingPagePlusQueryString ?? ""), sessioni: Number(r.sessions ?? 0), sessioniPrecedenti: prima.get(String(r.landingPagePlusQueryString ?? "")) ?? 0 }));
  const base = { oggi: "2026-12-15", fonti: [], opportunita: [], scoperte: [], temiConcorrenti: [], pagine: [], piano: [], funzionalita: [] };
  const master = f.master.filter((k) => k.priorita === "P1" || k.priorita === "P2");
  const senza = costruisciDossier({ ...base, keywordMaster: master.map((k) => ({ keyword: k.keyword, priorita: k.priorita, cluster: k.cluster })) });
  const con = costruisciDossier({
    ...base,
    keywordMaster: master.map((k) => ({ keyword: k.keyword, priorita: k.priorita, cluster: k.cluster, volume: testoVolume(k.volumeMedioMensile ?? null) })),
    ricerca: { gsc, periodoGsc: "2026-09-14/2026-12-12", ga4, periodoGa4: "2026-11-15/2026-12-12" },
  });
  const caratteri = (d: ReturnType<typeof costruisciDossier>) => JSON.stringify(d).length;
  const delta = caratteri(con) - caratteri(senza);
  const dossierReale = 67_702; // caratteri del dossier del collaudo del 15/12 (job b7846c14)
  const costo = (c: number) => stimaRichiesta("claude-fable-5-2", c, 24_457); // uscita reale del collaudo
  return {
    righeGsc: gsc.length,
    landingGa4: ga4.length,
    evidenzeGsc: con.evidenze.filter((e) => e.fonte === "Search Console").length,
    evidenzeGa4: con.evidenze.filter((e) => e.fonte === "Google Analytics 4").length,
    keywordConVolume: master.filter((k) => k.volumeMedioMensile).length,
    keywordMaster: master.length,
    caratteriInPiu: delta,
    costoPrimaUsd: Math.round(costo(dossierReale) * 10000) / 10000,
    costoDopoUsd: Math.round(costo(dossierReale + delta) * 10000) / 10000,
    esempi: con.evidenze.slice(0, 4).map((e) => `${e.id} ${e.fonte}: ${e.testo}`),
    esempiMaster: con.keywordMaster.slice(0, 3),
  };
}

/** Temi convertiti dalla vecchia regola («tema»: sovrapposto a /x → miglioramento): erano proposte di CONTENUTO. */
function temiConvertiti(job: RigaJob[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const j of job)
    for (const t of j.uscita?.modifiche ?? []) {
      const r = /^«(.+)»: sovrappost[oa] a (\/[a-z0-9/-]*) \(/.exec(t);
      if (r) m.set(`${r[2]}|${r[1]}`, r[2]);
    }
  return m;
}

export function simula(foto: { opportunita: RigaOpp[]; job: RigaJob[] }) {
  const catalogo = catalogoReale();
  const convertiti = temiConvertiti(foto.job);
  const eraConvertita = (o: RigaOpp) => !!o.url_proposto && convertiti.has(`${o.url_proposto}|${temaDi(o.titolo)}`);
  const righe = foto.opportunita.map((o) => {
    const conv = o.livello === "ai" && eraConvertita(o);
    const p = { titolo: o.titolo, keyword: o.keyword, tipo: o.tipo, urlProposto: conv ? null : o.url_proposto, intento: null, motivazione: o.motivazione };
    const nuovoTema = conv || !["aggiornamento", "ottimizzazione", "collegamenti"].includes(o.tipo);
    const v = valutaProposta(p, catalogo, nuovoTema);
    return { o, conv, v };
  });
  const ai = righe.filter((r) => r.o.livello === "ai");
  const elementi = (lista: typeof righe): ElementoGruppo[] =>
    lista.map((r) => ({ chiave: r.o.chiave, valutazione: r.v, priorita: r.o.priorita, livello: r.o.livello, strategica: r.o.livello === "ai" && !r.o.chiave.startsWith("ai:conc:"), evidenze: r.o.evidenze.length }));
  const soloAi = raggruppa(elementi(ai));
  const conDeterministiche = raggruppa(elementi(righe.filter((r) => r.o.stato !== "scartata")));
  const perChiave = new Map(righe.map((r) => [r.o.chiave, r]));
  // gruppi AI che coincidono con un'opportunità deterministica già presente
  const coperteDaRegole = conDeterministiche.gruppi
    .filter((g) => g.some((e) => e.livello === "ai") && g.some((e) => e.livello === "deterministico"))
    .map((g) => ({ deterministiche: g.filter((e) => e.livello === "deterministico").map((e) => e.chiave), ai: g.filter((e) => e.livello === "ai").map((e) => e.chiave) }));
  // scarti dei job: si possono recuperare solo se un'opportunità registrata li copre già (i dati originali non sono stati conservati)
  const scarti = foto.job.flatMap((j) =>
    (j.uscita?.scarti ?? []).map((s) => {
      const vs = valutaProposta({ titolo: s.titolo, tipo: "nuovo_contenuto" }, catalogo, true);
      const copre = ai.filter((r) => relazione(vs, r.v) === "equivalenti").map((r) => r.o.chiave);
      return { job: j.id.slice(0, 8), agente: j.agente, concorrente: String(j.ingresso?.concorrente ?? "—"), titolo: s.titolo, motivo: s.motivo, coperto: copre, profilo: profiloProposta({ titolo: s.titolo, tipo: "nuovo_contenuto" }) };
    }),
  );
  return { catalogo, righe, ai, soloAi, conDeterministiche, coperteDaRegole, scarti, perChiave };
}

const breve = (v: Valutazione) => `${v.esito}${v.url ? ` ${v.url}` : ""} [${v.tipo}]`;

if (process.argv[1] && /simula-seo-aut5quater/.test(process.argv[1])) {
  const file = process.argv[2];
  if (!file) {
    console.error("Uso: npx tsx scripts/simula-seo-aut5quater.ts <fotografia.json> [uscita.json]");
    process.exit(2);
  }
  const foto = JSON.parse(readFileSync(file, "utf8"));
  const s = simula(foto);
  const fileFonti = file.replace(/fotografia-15-12\.json$/, "fonti-dossier-15-12.json");
  const dossier = fileFonti !== file ? simulaDossier(JSON.parse(readFileSync(fileFonti, "utf8"))) : null;
  if (dossier) console.log("DOSSIER:", JSON.stringify(dossier, null, 1));
  console.log(`catalogo: ${s.catalogo.length} pagine (${s.catalogo.filter((p) => p.stato === "pubblicata").length} pubblicate)`);
  console.log(`proposte AI: ${s.ai.length}; gruppi equivalenti: ${s.soloAi.gruppi.length}; coppie affini: ${s.soloAi.affini.length}`);
  for (const r of s.ai) console.log(`${r.o.priorita} ${r.conv ? "C" : " "} ${r.o.chiave.slice(0, 60).padEnd(60)} | prima: ${r.o.tipo} ${r.o.url_proposto ?? "—"} | dopo: ${breve(r.v)} | ${evidenzaAbbinamento(r.v).testo.slice(0, 160)}`);
  console.log("\nGRUPPI con più di una proposta:");
  for (const g of s.soloAi.gruppi.filter((x) => x.length > 1)) console.log(` - ${g.map((e) => e.chiave).join("  +  ")}`);
  console.log("\nAFFINI:");
  for (const [a, b] of s.soloAi.affini) console.log(` - ${a}  ~  ${b}`);
  console.log("\nCOPERTE DA REGOLE DETERMINISTICHE:");
  for (const c of s.coperteDaRegole) console.log(` - ${c.ai.join(", ")}  =  ${c.deterministiche.join(", ")}`);
  console.log("\nSCARTI:");
  for (const x of s.scarti) console.log(` - [${x.agente} ${x.concorrente}] «${x.titolo}» (${x.motivo}) → ${x.coperto.length ? `coperto da ${x.coperto.join(", ")}` : "non coperto"}`);
  if (process.argv[3])
    writeFileSync(
      process.argv[3],
      JSON.stringify(
        {
          ai: s.ai.map((r) => ({ chiave: r.o.chiave, priorita: r.o.priorita, titolo: r.o.titolo, convertita: r.conv, prima: { tipo: r.o.tipo, url: r.o.url_proposto }, dopo: { tipo: r.v.tipo, url: r.v.url, esito: r.v.esito, motivi: r.v.motivi, candidati: r.v.candidati, collegamento: r.v.collegamento ?? null, forma: r.v.profilo.forma, settori: r.v.profilo.settori } })),
          gruppi: s.soloAi.gruppi.map((g) => g.map((e) => e.chiave)),
          affini: s.soloAi.affini,
          coperteDaRegole: s.coperteDaRegole,
          gruppiConDeterministiche: s.conDeterministiche.gruppi.map((g) => g.map((e) => `${e.livello === "ai" ? "AI" : "DET"} ${e.chiave}`)),
          scarti: s.scarti.map((x) => ({ job: x.job, agente: x.agente, concorrente: x.concorrente, titolo: x.titolo, motivo: x.motivo, coperto: x.coperto })),
          dossier,
        },
        null,
        1,
      ),
    );
}
