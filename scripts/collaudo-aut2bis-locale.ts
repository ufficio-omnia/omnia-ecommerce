// Collaudo LOCALE dei piloti AUT-2 BIS, a costo zero: nessuna rete, nessun database, nessun modello. Scrive SOLO nella cartella indicata
// (archivio locale del CMS, la stessa che legge la console con SEO_CMS_ARCHIVIO_LOCALE, mai attiva su Vercel):
//   - pilota B (DGUE): contesto dall'opportunità principale + opportunità collegate (fotografia in sola lettura), brief, pipeline del
//     motore con il fornitore SIMULATO, figure SVG deterministiche e composizione, bozza «[COLLAUDO]» nel CMS locale;
//   - pilota A (A1): revisione di /offerta-tecnica dalle opportunità della fotografia, pipeline a passi SIMULATA, proposta nel file
//     <cartella>/revisioni/<pipeline>.json.
// Uso: npx tsx scripts/collaudo-aut2bis-locale.ts --cartella <dir> --dgue <opportunita-dgue.json> --ot <opportunita-offerta-tecnica.json> [--brief <file>]
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { ArchivioFile } from "../src/lib/seo-console/cms/archivio";
import type { Attore, DatiVersione, ImmagineCms } from "../src/lib/seo-console/cms/tipi";
import { confrontiDalRegistro } from "../src/lib/seo-console/cms/workflow";
import { briefDaContesto, contestoDa, uniscicollegate, vietatiDaEvidenze, type OppContesto } from "../src/lib/seo-console/elaborazione/contesto";
import { composizioneDaModello, modelloPerTipo } from "../src/lib/seo-console/layout/composizione";
import { fornitoreSimulato } from "../src/lib/seo-console/motore/fornitori";
import { avanzaPipeline, eseguiPipeline, type RegistroJob } from "../src/lib/seo-console/motore/orchestratore";
import type { Brief, Contesto } from "../src/lib/seo-console/motore/tipi";
import { entrataDaEvidenze, paginaAttuale, tipoPerPrompt } from "../src/lib/seo-console/revisione-registro";
import { fattiDellaPagina, indicazioniDa, type OppRevisione } from "../src/lib/seo-console/revisione-server";
import { numeriAmmessiDa, pianoDeterministico, validaPianoVisivo } from "../src/lib/seo-console/visual/piano";
import { svgDi, svgSicuro } from "../src/lib/seo-console/visual/svg";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
if (process.env.VERCEL || process.env.VERCEL_ENV) throw new Error("collaudo solo locale");
const cartella = path.resolve(arg("cartella") ?? "");
if (!arg("cartella") || cartella.startsWith(process.cwd())) throw new Error("--cartella deve essere una cartella FUORI dal repository");
const righe = (f: string) => (JSON.parse(fs.readFileSync(f, "utf8")) as { righe: (OppContesto & { chiave: string })[] }).righe;
const ATTORE: Attore = { tipo: "amministratore", id: "00000000-0000-4000-8000-00000000c011", email: "collaudo-locale@omnia-ai.invalid" };
const OGGI = new Date().toISOString().slice(0, 10);
const uuid = (seme: string) => {
  const h = createHash("sha256").update(seme).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

function registroInMemoria(job: { id: string; agente: string; stato: string; uscita: unknown; fornitore: string; costo: number }[]): RegistroJob {
  return {
    async crea(agente, _ingresso, forn, costo) {
      const id = uuid(`job-${job.length}-${agente}-${Math.random()}`);
      job.push({ id, agente, stato: "in_coda", uscita: null, fornitore: forn, costo });
      return id;
    },
    async esito(id, stato, uscita) {
      const j = job.find((x) => x.id === id)!;
      j.stato = stato;
      j.uscita = uscita;
    },
    async annullata() {
      return false;
    },
  };
}

async function pilotaDgue() {
  const opp = righe(arg("dgue")!);
  const principale = opp.find((o) => o.chiave === "ai:conc:edicta:guide-dgue-compilazione");
  const collegata = opp.find((o) => o.chiave === "ai:conc:cato:guide-dgue-documento-gara-unico-europeo");
  if (!principale || !collegata) throw new Error("fotografia DGUE incompleta");
  // SOLO IN MEMORIA: nel pilota reale l'opportunità la approva il titolare dalla console (nessuna scrittura qui)
  const { contesto, errori } = contestoDa({ opp: { ...principale, stato: "pianificata" } });
  if (!contesto) throw new Error(errori.join("; "));
  const u = uniscicollegate(contesto, [collegata]);
  if (u.errori.length) throw new Error(u.errori.join("; "));
  const c = { ...u.contesto, visual: { ...u.contesto.visual, modelloLayout: "guida" as const } };
  const brief: Brief = briefDaContesto(c, [], { tipo: "opportunita", riferimento: principale.id, opportunita: principale.id });
  if (arg("brief")) fs.writeFileSync(arg("brief")!, JSON.stringify({ nota: "Brief del pilota DGUE (AUT-2 BIS), costruito in locale dalla fotografia in sola lettura: nessuna modifica in produzione.", contesto: c, brief }, null, 1));
  const altri = confrontiDalRegistro();
  const ctx: Contesto = { brief, pagine: altri.map((a) => ({ id: a.id, url: a.url, titolo: a.title || a.h1, kw: a.kw })), oggi: OGGI };
  const job: Parameters<typeof registroInMemoria>[0] = [];
  const e = await eseguiPipeline(ctx, fornitoreSimulato, registroInMemoria(job), altri);
  if (e.stato !== "in_attesa_di_revisione" || !e.uscite.qa) throw new Error(`pipeline DGUE: ${e.stato} ${e.messaggio}`);
  const bozza: DatiVersione = e.uscite.qa.bozza;
  // figure SVG deterministiche (stesso piano e stessi componenti della pipeline vera), file nell'archivio locale
  // il fornitore simulato scrive solo prosa: per collaudare figure e colonne si aggiungono DUE blocchi di struttura dichiarati
  // «[COLLAUDO]» (fasi e lista di controllo, senza numeri né norme), prima della CTA finale. Il pilota reale li riceve dal modello.
  const corpo = bozza.contenuto?.blocchi ?? [];
  const fine = corpo.findIndex((x) => x.tipo === "cta");
  const struttura = [
    { tipo: "passi" as const, titolo: "[COLLAUDO] Le fasi di lavoro sul DGUE", passi: [{ titolo: "Leggere il disciplinare", testo: "Individuare le parti del DGUE richieste dalla gara." }, { titolo: "Raccogliere i dati aziendali", testo: "Anagrafica, rappresentanti, requisiti e certificazioni." }, { titolo: "Compilare le parti richieste", testo: "Motivi di esclusione, criteri di selezione, subappalto." }, { titolo: "Controllare la coerenza", testo: "Le dichiarazioni devono coincidere con l'offerta tecnica." }, { titolo: "Firmare e caricare", testo: "Firma digitale e caricamento sulla piattaforma della gara." }] },
    { tipo: "checklist" as const, titolo: "[COLLAUDO] Lista di controllo prima dell'invio", voci: ["Parti del DGUE richieste dal disciplinare compilate", "Dati dei soggetti dichiaranti completi", "Subappalto e avvalimento coerenti con l'offerta", "Raggruppamento: un DGUE per ogni operatore", "Firma digitale valida su ogni documento"] },
  ];
  const blocchi = fine >= 0 ? [...corpo.slice(0, fine), ...struttura, ...corpo.slice(fine)] : [...corpo, ...struttura];
  bozza.contenuto = { ...(bozza.contenuto ?? { blocchi: [] }), blocchi } as DatiVersione["contenuto"];
  const piano = validaPianoVisivo(pianoDeterministico("guida", bozza.h1, blocchi, false), blocchi.length, numeriAmmessiDa([JSON.stringify(bozza.contenuto ?? {}), bozza.h1, bozza.riassunto]));
  fs.mkdirSync(path.join(cartella, "visual"), { recursive: true });
  const immagini: (ImmagineCms & { posizione?: string })[] = [];
  for (const el of piano.elementi.filter((x) => x.generatore === "deterministico")) {
    const svg = svgDi(el.tipo, el.specifica, el.didascalia ?? bozza.h1);
    if (!svg || !svgSicuro(svg)) continue;
    const id = uuid(`figura-dgue-${el.id}`);
    fs.writeFileSync(path.join(cartella, "visual", `${id}.json`), JSON.stringify({ varianti: [{ larghezza: 1200, mime: "image/svg+xml", base64: Buffer.from(svg).toString("base64") }] }));
    immagini.push({ id, tipo: el.tipo, testoAlternativo: el.testoAlternativo, ...(el.didascalia ? { didascalia: el.didascalia } : {}), larghezza: 1200, altezza: Number(/viewBox="0 0 \d+ (\d+)"/.exec(svg)?.[1] ?? 675), mime: "image/svg+xml", varianti: [1200], provenienza: "Componente disegnato dal codice con i dati della bozza [COLLAUDO]", diritti: "proprieta", posizione: el.posizione });
  }
  const composizione = composizioneDaModello(modelloPerTipo("guida"), blocchi, immagini);
  const dati: DatiVersione = { ...bozza, title: `[COLLAUDO] ${bozza.title}`.slice(0, 70), immagini: immagini.map(({ posizione, ...f }) => (void posizione, f)), composizione };
  const archivio = new ArchivioFile(cartella);
  const gia = (await archivio.confronti()).find((x) => x.url === c.url);
  const id = gia ? gia.id : (await archivio.crea({ url: c.url, tipo: "guida", dati, collaudo: true }, ATTORE)).id;
  if (gia) {
    const x = await archivio.leggi(id);
    await archivio.salva(id, x!.contenuto.revisione, dati, ATTORE);
  }
  console.log(`DGUE: bozza ${id} su ${c.url} · evidenze ${c.evidenze.length} (collegate ${c.evidenze.filter((x) => String(x.fonte).startsWith("Collegata")).length}) · blocchi ${blocchi.length} · figure ${immagini.length} · job ${job.length}`);
  return id;
}

async function pilotaA1() {
  const opp = righe(arg("ot")!).filter((o) => o.stato === "nuova") as unknown as OppRevisione[];
  const pa = paginaAttuale("offerta-tecnica");
  if (!pa) throw new Error("pagina del registro assente");
  const brief: Brief = {
    tipo: tipoPerPrompt(pa.scheda),
    argomento: pa.scheda.h1,
    slug: "offerta-tecnica",
    keywordPrincipale: opp.find((o) => o.keyword)?.keyword ?? pa.scheda.keywordPrincipale,
    keywordSecondarie: pa.scheda.keywordSecondarie,
    intento: pa.scheda.intento,
    cluster: pa.scheda.cluster,
    pubblico: "uffici gare di imprese che partecipano ad appalti pubblici",
    fatti: fattiDellaPagina("offerta-tecnica"),
    fonti: pa.scheda.fonti,
    origine: { tipo: "miglioramento", riferimento: pa.scheda.url, opportunita: opp[0]?.id ?? null },
    revisione: { id: "offerta-tecnica", attuale: pa.attuale, indicazioni: indicazioniDa(opp, [], null), entrata: entrataDaEvidenze("offerta-tecnica", opp.flatMap((o) => o.evidenze ?? [])) },
    vietati: vietatiDaEvidenze(opp.flatMap((o) => o.evidenze ?? [])),
  };
  const altri = confrontiDalRegistro().filter((c) => c.id !== "offerta-tecnica");
  const ctx: Contesto = { brief, pagine: altri.map((a) => ({ id: a.id, url: a.url, titolo: a.title || a.h1, kw: a.kw })), oggi: OGGI };
  const job: Parameters<typeof registroInMemoria>[0] = [];
  const e = await avanzaPipeline(ctx, fornitoreSimulato, registroInMemoria(job), {}, altri);
  if (e.stato !== "in_attesa_di_revisione" || !e.uscite.qa?.revisione) throw new Error(`revisione A1: ${e.stato} ${e.messaggio}`);
  const pipeline = uuid("revisione-a1-offerta-tecnica");
  fs.mkdirSync(path.join(cartella, "revisioni"), { recursive: true });
  const t0 = Date.parse(`${OGGI}T09:00:00Z`);
  fs.writeFileSync(
    path.join(cartella, "revisioni", `${pipeline}.json`),
    JSON.stringify({ job: job.map((j, i) => ({ id: j.id, agente: j.agente, stato: j.stato, uscita: j.uscita, ingresso: i === 0 ? { brief } : {}, costo_stimato_usd: 0, costo_effettivo_usd: 0, errore: null, creato_il: new Date(t0 + i * 1000).toISOString(), fornitore: j.fornitore })) }, null, 1),
  );
  const p = e.uscite.qa.revisione;
  console.log(`A1: pipeline ${pipeline} · impronta ${p.impronta.slice(0, 12)} · differenze ${p.differenze.filter((d) => d.azione !== "invariato").length} · bloccanti ${p.controlli.bloccanti.length} (simulata) · entrata ${p.entrata.length}`);
  return pipeline;
}

void (async () => {
  fs.mkdirSync(cartella, { recursive: true });
  await pilotaDgue();
  await pilotaA1();
})();
