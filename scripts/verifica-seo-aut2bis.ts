// Verifica di AUT-2 BIS (completamento del motore editoriale): anteprima privata completa, revisione A1 delle pagine del registro
// (proposta, impronta, applicazione controllata al codice), pipeline A PASSI con ripresa senza costi doppi, controlli della ricerca
// (significato della citazione, natura, data contro vigenza, fatti da riscontrare), evidenze dei concorrenti mai come fatti, opportunità
// collegate, perimetro. Nessuna rete, nessun database, nessun modello: fornitori e registri finti in memoria.
// Uso: npx tsx scripts/verifica-seo-aut2bis.ts → 0 se non ci sono errori.
import fs from "node:fs";
import { execSync } from "node:child_process";
import { REGISTRO } from "../src/lib/seo/registro";
import { cartellaCms } from "../src/lib/seo-console/cms/archivio";
import { confrontiDalRegistro } from "../src/lib/seo-console/cms/workflow";
import { ambitoAnteprimaCms, SRC_FIGURA_PRIVATA } from "../src/lib/seo-console/anteprima";
import { briefDaContesto, contestoDa, fattiDaEvidenze, indicazioniDaEvidenze, MAX_COLLEGATE, PREFISSO_COLLEGATA, radiceTema, uniscicollegate, vietatiDaEvidenze, type ContestoElaborazione, type OppContesto } from "../src/lib/seo-console/elaborazione/contesto";
import { menzioniVietate } from "../src/lib/seo-console/motore/agenti";
import { ErroreModello, fornitoreSimulato, PREZZI, stimaCosto, type FornitoreMotore } from "../src/lib/seo-console/motore/fornitori";
import { avanzaPipeline, usciteDaJob, type RegistroJob, type StatoEsito } from "../src/lib/seo-console/motore/orchestratore";
import type { Brief, Contesto } from "../src/lib/seo-console/motore/tipi";
import { etichettaData, naturaFatto, notaAttualita } from "../src/lib/seo-console/ricerca/fonti";
import { confrontaFatto, sostegnoSemantico } from "../src/lib/seo-console/ricerca/verifica";
import { ambitoRevisione, controlliRevisione, entrataDaEvidenze, improntaProposta, paginaAttuale, revisionabile, TIPI_FISSI, tipoPerPrompt, validaScritturaRevisione, type PropostaRevisione } from "../src/lib/seo-console/revisione-registro";
import { fattiDellaPagina, indicazioniDa, type OppRevisione } from "../src/lib/seo-console/revisione-server";
import { fileContenuto, nuovoFileContenuto, nuovoRegistro } from "./seo-applica-revisione";
import { dellaGestioneDemo } from "./perimetro-gestione-demo";
import { delTemaNatalizio } from "./perimetro-tema-natalizio"; // 22/12: tema natalizio della dashboard ammesso per nome
import { degliAllegatiChat } from "./perimetro-allegati-chat"; // 31/12: allegati della chat di gara (caso SMAC)
import { dellaFactory } from "./perimetro-factory"; // EDITORIAL FACTORY (20/12): perimetro ammesso per nome
import { dellAut3, righeFiguraSeo } from "./perimetro-aut3";

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 500)}`));
const sezione = (t: string) => console.log(`--- ${t}`);
const leggi = (f: string) => fs.readFileSync(f, "utf8");
const conMaster = (() => {
  try {
    execSync("git rev-parse --verify --quiet origin/master", { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

// ───── dati di prova (dichiarati, senza rete) ─────
const EV_OT = [
  { fonte: "Rank Tracker", testo: "«software offerta tecnica»: OMNIA AI fuori dai primi 100, pagina obiettivo /offerta-tecnica" },
  { fonte: "Concorrenti · CATO", testo: "K22: «Cato compila i documenti ripetitivi della busta amministrativa» (https://www.get-cato.com/x)" },
  { fonte: "Analisi competitiva AI", testo: "angolo proposto per OMNIA AI: riallineare la pagina all'intento «software offerta tecnica»" },
  { fonte: "Abbinamento alle pagine", testo: "sorgenti: /software-gare-appalto, /guide/* · collegamenti: da /software-gare-appalto e /guide/* verso /offerta-tecnica" },
];
const OPP_OT: OppRevisione[] = [{ id: "00000000-0000-4000-8000-000000000001", chiave: "ai:x", titolo: "Riallineare /offerta-tecnica", stato: "pianificata", priorita: "P1", url_proposto: "/offerta-tecnica", keyword: "software offerta tecnica", keyword_secondarie: [], motivazione: "La pagina di CATO e quella di OMNIA AI…", evidenze: EV_OT }];

function briefA1(): Brief {
  const pa = paginaAttuale("offerta-tecnica")!;
  return {
    tipo: tipoPerPrompt(pa.scheda),
    argomento: pa.scheda.h1,
    slug: "offerta-tecnica",
    keywordPrincipale: "software offerta tecnica",
    keywordSecondarie: [],
    intento: pa.scheda.intento,
    cluster: pa.scheda.cluster,
    pubblico: "uffici gare",
    fatti: fattiDellaPagina("offerta-tecnica"),
    fonti: pa.scheda.fonti,
    origine: { tipo: "miglioramento", riferimento: "/offerta-tecnica", opportunita: null },
    revisione: { id: "offerta-tecnica", attuale: pa.attuale, indicazioni: indicazioniDa(OPP_OT, [], null), entrata: entrataDaEvidenze("offerta-tecnica", EV_OT) },
    vietati: vietatiDaEvidenze(EV_OT),
  };
}
type Job = { id: string; agente: string; fornitore: string; stato: StatoEsito | "in_coda"; uscita: Record<string, unknown> | null; costo: number | null | undefined };
function registro(job: Job[]): RegistroJob {
  return {
    async crea(agente, _i, fornitore) {
      job.push({ id: String(job.length), agente, fornitore, stato: "in_coda", uscita: null, costo: undefined });
      return String(job.length - 1);
    },
    async esito(id, stato, uscita, _e, costo) {
      const j = job[Number(id)];
      j.stato = stato;
      j.uscita = (uscita as Record<string, unknown>) ?? null;
      if (costo !== null) j.costo = costo;
    },
    async annullata() {
      return false;
    },
  };
}
/** Fornitore «a pagamento» finto: risponde come il simulato ma si presenta come Anthropic (così la pipeline a passi si ferma). */
const pagante = (rompi?: string) => {
  let chiamate = 0;
  const f: FornitoreMotore = {
    id: "anthropic",
    modello: "claude-sonnet-5-5",
    stima: () => 0.1,
    async esegui(a, c, p) {
      chiamate++;
      if (rompi === a) throw new ErroreModello("flusso interrotto: costo INCERTO", null, true);
      const r = await fornitoreSimulato.esegui(a, c, p);
      return { ...r, costoUsd: 0.05 };
    },
  };
  return { f, chiamate: () => chiamate };
};

async function a1() {
  sezione("revisione A1: proposta, componenti fissi, impronta");
  const pa = paginaAttuale("offerta-tecnica");
  prova("/offerta-tecnica è revisionabile; strumenti e indici no", !!pa && revisionabile(pa.scheda) && REGISTRO.filter((s) => s.tipo === "strumento" || s.tipo === "hub").every((s) => !revisionabile(s)));
  prova("pagina attuale: i blocchi speciali sono marcati fissi", pa!.attuale.blocchi.filter((b) => b.fisso).map((b) => b.tipo).every((t) => TIPI_FISSI.has(t)) && pa!.attuale.blocchi.some((b) => b.tipo === "anteprima-relazione" && b.fisso));
  const brief = briefA1();
  prova("brief A1: evidenze dei concorrenti ANONIME (nessun nome né dominio nelle indicazioni)", !brief.revisione!.indicazioni.some((i) => /cato|get-cato/i.test(i)) && brief.revisione!.indicazioni.some((i) => /Copertura di un concorrente/.test(i)), brief.revisione!.indicazioni);
  prova("brief A1: collegamenti in entrata dalle evidenze (sorgenti esplicite, /guide/* espanso alle guide dello stesso cluster)", brief.revisione!.entrata.some((e) => e.url === "/software-gare-appalto") && brief.revisione!.entrata.every((e) => REGISTRO.some((s) => s.id === e.sorgente)), brief.revisione!.entrata);
  // validazione della scrittura
  const rifFisso = pa!.attuale.blocchi.find((b) => b.fisso)!.rif;
  const rifProsa = pa!.attuale.blocchi.find((b) => b.tipo === "prosa")!.rif;
  const v = validaScritturaRevisione({ interventi: [{ rif: rifFisso, titolo: "x", paragrafi: ["y"] }, { rif: "B999", paragrafi: ["z"] }, { rif: rifProsa, titolo: "Nuovo titolo", paragrafi: ["Paragrafo riscritto della pagina."] }] }, pa!.attuale.blocchi as never);
  prova("scrittura: rifiutati i blocchi FISSI e i riferimenti inesistenti, accettato il blocco riscrivibile", v.modifiche.length === 1 && v.modifiche[0].rif === rifProsa && v.scarti.length === 2, v);
  // pipeline a passi con fornitore simulato
  const altri = confrontiDalRegistro().filter((c) => c.id !== "offerta-tecnica");
  const ctx: Contesto = { brief, pagine: [], oggi: "2026-12-15" };
  const job: Job[] = [];
  const e = await avanzaPipeline(ctx, fornitoreSimulato, registro(job), {}, altri);
  const p = e.uscite.qa?.revisione as PropostaRevisione | undefined;
  prova("simulato: la pipeline arriva alla proposta in un solo giro (nessun costo)", e.stato === "in_attesa_di_revisione" && !!p, e.stato);
  if (!p) return;
  const fissiPrima = pa!.contenuto.blocchi.filter((b) => TIPI_FISSI.has(b.tipo));
  const fissiDopo = p.contenuto.blocchi.filter((b) => TIPI_FISSI.has(b.tipo));
  prova("proposta: componenti speciali IDENTICI e nello stesso ordine", JSON.stringify(fissiPrima) === JSON.stringify(fissiDopo));
  prova("proposta: la CTA finale resta l'ultimo blocco", p.contenuto.blocchi.at(-1)?.tipo === "cta");
  prova("proposta: stesso URL e stesso canonical (nessun secondo URL)", p.url === "/offerta-tecnica" && p.canonical.endsWith("/offerta-tecnica"), [p.url, p.canonical]);
  prova("proposta: CTA della testata invariate", JSON.stringify(p.scheda.cta) === JSON.stringify(pa!.scheda.cta));
  prova("proposta simulata: bloccante esplicito (non applicabile)", p.simulata && p.controlli.bloccanti.some((b) => /SIMULATO/.test(b)));
  prova("proposta: differenze per campo (title, description, H1, blocchi, collegamenti)", p.differenze.length > 0 && p.differenze.some((d) => /blocco/.test(d.campo)));
  prova("impronta: ricalcolabile e stabile", improntaProposta(p) === p.impronta);
  const alterata = { ...p, scheda: { ...p.scheda, title: `${p.scheda.title}!` } };
  prova("impronta: cambia se la proposta viene alterata", improntaProposta(alterata) !== p.impronta);
  // mutazione: togliere un componente speciale → bloccante
  const senzaFisso = { ...p.contenuto, blocchi: p.contenuto.blocchi.filter((b) => b.tipo !== "anteprima-relazione") };
  prova("mutazione: componente speciale tolto → controllo BLOCCANTE", controlliRevisione(pa!.scheda, pa!.contenuto, p.scheda, senzaFisso, confrontiDalRegistro()).bloccanti.length > 0);
  const ctaSpostata = { ...p.contenuto, blocchi: [p.contenuto.blocchi.at(-1)!, ...p.contenuto.blocchi.slice(0, -1)] };
  prova("mutazione: CTA finale spostata → controllo BLOCCANTE", controlliRevisione(pa!.scheda, pa!.contenuto, p.scheda, ctaSpostata, confrontiDalRegistro()).bloccanti.length > 0);
  // anteprima privata della proposta
  const amb = ambitoRevisione(p);
  prova("anteprima della proposta: solo questa pagina cambia, le altre restano quelle del sito", amb.contenutoDi("offerta-tecnica") === p.contenuto && amb.registro.filter((s) => s.id !== "offerta-tecnica").every((s, i) => s === REGISTRO.filter((x) => x.id !== "offerta-tecnica")[i]));
  // menzioni vietate nella revisione
  prova("QA: un concorrente nominato nel testo è BLOCCANTE (e «educato»/«catalogo» non lo sono)", menzioniVietate(["Come fa CATO, anche noi…"], ["CATO"]).length === 1 && menzioniVietate(["un approccio educato al catalogo"], ["CATO"]).length === 0 && menzioniVietate(["vedi easygara.it"], ["easygara.it"]).length === 1);

  sezione("applicazione controllata al codice (script)");
  const indice = leggi("src/lib/seo/contenuti/index.ts");
  const nome = fileContenuto("offerta-tecnica", indice);
  prova("file del contenuto trovato dall'indice dei contenuti", nome !== null && fs.existsSync(`src/lib/seo/contenuti/${nome}.ts`), nome);
  // una pagina del registro che oggi NON collega /offerta-tecnica: il collegamento in entrata approvato deve aggiungersi alla sua scheda
  const sorgente = REGISTRO.find((s) => revisionabile(s) && s.id !== "offerta-tecnica" && !s.collegamenti.includes("offerta-tecnica") && /\n    collegamenti: \[/.test(leggi("src/lib/seo/registro.ts")))!;
  const reale: PropostaRevisione = { ...p, simulata: false, scheda: { ...p.scheda, title: "Software per l'offerta tecnica: relazione in Word sulla griglia", h1: p.scheda.h1 }, entrata: [{ sorgente: sorgente.id, url: sorgente.url, motivo: "prova", giaPresente: false }] };
  const src = leggi("src/lib/seo/registro.ts");
  const nr = nuovoRegistro(src, reale);
  const righePrima = src.split("\n");
  const righeDopo = nr.testo.split("\n");
  const cambiate = righeDopo.filter((r, i) => r !== righePrima[i]);
  prova("registro: cambiano SOLO title/description/H1/collegamenti (mai url, canonical, stato, date)", righePrima.length === righeDopo.length && cambiate.length > 0 && cambiate.every((r) => /^\s+(title|description|h1|collegamenti): /.test(r)), cambiate);
  prova("registro: i collegamenti in entrata approvati si aggiungono alle schede sorgente", nr.cambi.some((c) => /collegamento in entrata/.test(c)), nr.cambi);
  const fc = nuovoFileContenuto(leggi(`src/lib/seo/contenuti/${nome}.ts`), reale.contenuto);
  prova("contenuto: il file riscritto contiene l'oggetto proposto e conserva l'intestazione", fc.includes("export const contenuto: ContenutoPagina = ") && fc.includes(JSON.stringify(reale.contenuto.blocchi[0].tipo)) && fc.startsWith(leggi(`src/lib/seo/contenuti/${nome}.ts`).slice(0, 40)));
  const script = leggi("scripts/seo-applica-revisione.ts");
  prova("script: prova a vuoto predefinita, --scrivi esplicito, impronta approvata obbligatoria, simulata rifiutata, controlli ripetuti", /--scrivi/.test(script) && /serve --impronta/.test(script) && /proposta del fornitore SIMULATO/.test(script) && /controlliRevisione\(/.test(script) && /ricalcolata !== p\.impronta/.test(script));
}

async function passi() {
  sezione("pipeline a passi: un modello per richiesta, ripresa senza costi doppi, incerto senza nuovi tentativi");
  const brief = briefA1();
  const ctx: Contesto = { brief, pagine: [], oggi: "2026-12-15" };
  const altri = confrontiDalRegistro().filter((c) => c.id !== "offerta-tecnica");
  const job: Job[] = [];
  const x = pagante();
  let u = {};
  const stati: string[] = [];
  for (let giro = 0; giro < 6; giro++) {
    const e = await avanzaPipeline(ctx, x.f, registro(job), u, altri);
    stati.push(e.stato);
    if (e.stato !== "in_corso") break;
    u = usciteDaJob(job.map((j) => ({ agente: j.agente, stato: j.stato, uscita: j.uscita })));
  }
  prova("a passi: si ferma dopo ogni agente a pagamento (pianificazione, scrittura, GEO), poi i passi deterministici e la proposta", JSON.stringify(stati) === JSON.stringify(["in_corso", "in_corso", "in_corso", "in_attesa_di_revisione"]), stati);
  prova("a passi: ogni agente a modello chiamato UNA volta sola (nessun costo doppio alla ripresa)", x.chiamate() === 3 && ["pianificazione", "scrittura", "geo"].every((a) => job.filter((j) => j.agente === a).length === 1), job.map((j) => j.agente));
  prova("a passi: ogni agente della pipeline ha un solo job", new Set(job.map((j) => j.agente)).size === job.length);
  // costo incerto: stop, nessun nuovo tentativo, la ripresa non riparte da sola
  const job2: Job[] = [];
  const y = pagante("scrittura");
  const e1 = await avanzaPipeline(ctx, y.f, registro(job2), {}, altri);
  const u1 = usciteDaJob(job2.map((j) => ({ agente: j.agente, stato: j.stato, uscita: j.uscita })));
  const e2 = await avanzaPipeline(ctx, y.f, registro(job2), u1, altri);
  prova("incerto: la scrittura fallisce con costo INCERTO, prenotazione mantenuta (mai zero)", e2.stato === "fallita" && e2.costoIncerto && job2.find((j) => j.agente === "scrittura")?.costo === undefined, [e1.stato, e2, job2]);
  prova("incerto: nessun nuovo tentativo automatico nello stesso passo", y.chiamate() === 2);
  const azione = leggi("src/app/site-console/azioni/seo-revisione.ts");
  // 20/12 (EDITORIAL FACTORY): l'esecuzione della revisione è in revisione-esecuzione.ts, la STESSA per la console e per l'esecutore dei lotti
  const esecuzione = leggi("src/lib/seo-console/revisione-esecuzione.ts");
  prova("revisione: le azioni usano l'esecuzione condivisa", /eseguiRevisione\(/.test(azione) && /proseguiRevisioneDb\(/.test(azione));
  prova("prosegui: bloccato se un passo è in coda o in esecuzione (esito non registrato)", /in_coda" \|\| j\.stato === "in_esecuzione"/.test(esecuzione) && /nessun nuovo tentativo automatico/.test(azione));
  prova("usciteDaJob: ignora job falliti, annullati e in corso; toglie i metadati del motore", Object.keys(usciteDaJob([{ agente: "pianificazione", stato: "completato", uscita: { a: 1, _motore: { x: 1 } } }, { agente: "scrittura", stato: "fallito", uscita: { b: 1 } }, { agente: "geo", stato: "in_coda", uscita: null }])).join() === "pianificazione" && !("_motore" in (usciteDaJob([{ agente: "pianificazione", stato: "completato", uscita: { a: 1, _motore: {} } }]).pianificazione as object)));
  prova("azioni della revisione: admin prima di tutto, tetti e budget del motore, blocco degli incerti", (azione.match(/richiediAdminAzione\(\)/g) ?? []).length === 3 && /motiviBloccoMotore\(/.test(esecuzione) && /bloccoIncertiEditoriali\(db\)/.test(esecuzione) && /LIMITE_AZIONE_MOTORE_MS/.test(esecuzione) && /seo_job_crea/.test(esecuzione));
  prova("una proposta di revisione non diventa MAI una bozza del CMS", /uscita\?\.revisione\) return \{ ok: false/.test(leggi("src/app/site-console/azioni/seo-motore.ts")));
}

function anteprima() {
  sezione("anteprima privata completa: stesso renderer del sito, figure private, noindex");
  const g = ambitoAnteprimaCms({ id: "c1", url: "/guide/dgue-compilazione", tipo: "guida" }, { title: "T", description: "D", h1: "Guida al DGUE", etichetta: "DGUE", riassunto: "r", keywordPrincipale: "dgue", contenuto: { blocchi: [{ tipo: "prosa", titolo: "x", paragrafi: ["y"] }] } } as never, 1, "2026-12-15");
  prova("bozza del CMS: ambito costruito con le funzioni del sito (scheda della guida)", g.ambito.registro.some((s) => s.id === g.id && s.url === "/guide/dgue-compilazione"));
  prova("figure dell'anteprima dalla rotta PRIVATA della console, mai /media/seo", SRC_FIGURA_PRIVATA("abc") === "/seo-geo/visual/abc");
  const pr = leggi("src/components/omnia-ai/seo/pagina-registro.tsx");
  prova("pagina pubblica: senza «anteprima» la figura resta /media/seo e i dati strutturati restano", /srcFigura \? srcFigura\(f\.id\) : `\/media\/seo\/\$\{f\.id\}`/.test(pr) && /\{!anteprima && \(/.test(pr) && /!anteprima && !visibile\(s, process\.env\)/.test(pr));
  for (const f of ["src/app/site-console/anteprima-seo/[id]/page.tsx", "src/app/site-console/anteprima-seo/revisione/[pipeline]/page.tsx"]) {
    const t = leggi(f);
    prova(`${f}: solo amministratori, noindex, nessuna cache`, /await richiediAdminPagina\(\)/.test(t) && /index: false/.test(t) && /force-dynamic/.test(t));
  }
  const vis = leggi("src/app/site-console/(app)/seo-geo/visual/[asset]/route.ts");
  prova("rotta delle figure: admin come prima operazione, no-store, noindex", /export async function GET\(.*\) \{\n\s+await richiediAdminPagina\(\);/.test(vis) && /private, no-store/.test(vis) && /noindex/.test(vis));
  prova("archivio LOCALE mai attivo su Vercel (figure e bozze di collaudo restano locali)", cartellaCms({ VERCEL: "1", SEO_CMS_ARCHIVIO_LOCALE: "x" }) === null && cartellaCms({ VERCEL_ENV: "production", SEO_CMS_ARCHIVIO_LOCALE: "x" }) === null);
}

function ricerca() {
  sezione("ricerca specialistica: significato, natura, data e vigenza, da riscontrare");
  const fonte = "<p>Art. 71. Il termine per la ricezione delle offerte è di 35 giorni dalla data di trasmissione del bando.</p><p>Le spese di pubblicazione sono rimborsate entro 60 giorni.</p>";
  prova("citazione vera che sostiene l'affermazione → verificato", confrontaFatto({ testo: "Il termine per ricevere le offerte è di 35 giorni dalla trasmissione del bando", citazione: "Il termine per la ricezione delle offerte è di 35 giorni dalla data di trasmissione del bando", url: "x" }, fonte).esito === "verificato");
  const fuori = confrontaFatto({ testo: "Le garanzie provvisorie si svincolano dopo 35 giorni dall'aggiudicazione", citazione: "Il termine per la ricezione delle offerte è di 35 giorni dalla data di trasmissione del bando", url: "x" }, fonte);
  prova("citazione VERA ma che non sostiene il significato (stesso numero, altro tema) → non corrispondente", fuori.esito === "non_corrispondente" && /significato/.test(fuori.dettaglio), fuori);
  prova("affermazione negativa con citazione affermativa → non corrispondente", !sostegnoSemantico("Il termine non è di 35 giorni per la ricezione delle offerte", "Il termine per la ricezione delle offerte è di 35 giorni").ok);
  prova("natura: pagina di Normattiva con un orientamento giurisprudenziale → interpretazione (non dal solo dominio)", naturaFatto("https://www.normattiva.it/x", "Secondo il Consiglio di Stato il termine va calcolato…") === "interpretazione");
  prova("natura: Gazzetta Ufficiale che pubblica un comunicato → indicazione operativa", naturaFatto("https://www.gazzettaufficiale.it/x", "Il comunicato del Ministero indica di allegare…") === "indicazione_operativa");
  prova("natura: il testo non ALZA mai a disposizione normativa (ANAC che cita un articolo resta operativa)", naturaFatto("https://www.anticorruzione.it/-/comunicato", "L'art. 71 prevede 35 giorni") === "indicazione_operativa");
  prova("natura: testo normativo senza segnali → disposizione normativa", naturaFatto("https://www.normattiva.it/x", "Il termine per la ricezione delle offerte è di 35 giorni") === "disposizione_normativa");
  prova("data: è la data della FONTE, mai la vigenza; per le norme la vigenza si riscontra a parte", /non è la data di vigenza/.test(etichettaData("disposizione_normativa", "2023-03-31") ?? "") && /vigenza: riscontrata/.test(etichettaData("disposizione_normativa", "2023-03-31") ?? "") && notaAttualita("disposizione_normativa", "1990-01-01", "2026-12-15") === null);
  const c = contestoDa({ opp: { id: "00000000-0000-4000-8000-0000000000aa", tipo: "nuovo_contenuto", titolo: "Guida al DGUE per le imprese", url_proposto: "/guide/dgue-compilazione", keyword: "dgue compilazione", evidenze: [], priorita: "P1", stato: "pianificata" } }).contesto!;
  const b = briefDaContesto(c, [{ id: 1, testo: "Il DGUE è un'autodichiarazione", url: "https://www.normattiva.it/x", titolo_fonte: "Codice", data_fonte: "2023-03-31", rivisto_il: "2026-12-15" }, { id: 2, testo: "ANAC indica di allegare il PassOE", url: "https://www.anticorruzione.it/-/comunicato", titolo_fonte: null, data_fonte: null, rivisto_il: "2026-12-15" }], { tipo: "opportunita", riferimento: "x" });
  prova("da riscontrare: un fatto senza data o datato NON entra tra i fatti utilizzabili (solo in «daRiscontrare»)", b.fatti.some((f) => f.id === "R1") && !b.fatti.some((f) => f.id === "R2") && (b.daRiscontrare ?? []).some((x) => /PassOE/.test(x)));
  prova("prompt della scrittura: «daRiscontrare» non sono fatti e la data non è la vigenza", /Le voci «daRiscontrare» NON sono fatti/.test(leggi("src/lib/seo-console/motore/agenti.ts")) && /non scrivere «in vigore dal»/.test(leggi("src/lib/seo-console/motore/agenti.ts")));
  prova("revisione umana dei fatti invariata: il brief usa SOLO fatti verificati e approvati (seo_elaborazione_fatti)", /f\.verifica = 'verificato' and f\.revisione = 'approvato'/.test(leggi("supabase/migrations/0149_seo_geo_crescita.sql")));
}

function concorrentiECollegate() {
  sezione("evidenze dei concorrenti: mai fatti, mai nomi; opportunità collegate in una sola pagina");
  const ev = [
    { fonte: "Concorrenti · Edicta", testo: "K17: «DGUE, garanzia provvisoria, PassOE» (https://www.edicta.io/)" },
    { fonte: "Analisi competitiva AI", testo: "angolo proposto per OMNIA AI: percorso pratico per l'ufficio gare" },
    { fonte: "Raggruppamento", testo: "unita la proposta equivalente" },
    { fonte: "Rank Tracker", testo: "«dgue compilazione»: OMNIA AI non posizionata" },
  ];
  const f = fattiDaEvidenze(ev);
  prova("fatti dalle evidenze: esclusi concorrenti, angoli AI («Analisi competitiva AI») e raggruppamenti", f.length === 1 && /Rank Tracker/.test(f[0].riferimento), f);
  const ind = indicazioniDaEvidenze(ev);
  prova("indicazioni: anonime (nessun nome né sito del concorrente) e dichiarate come contesto", ind.length === 2 && !ind.some((i) => /edicta/i.test(i)), ind);
  prova("vietati: nome e dominio del concorrente", JSON.stringify(vietatiDaEvidenze(ev)) === JSON.stringify(["Edicta", "edicta.io"]));
  const base = contestoDa({ opp: { id: "00000000-0000-4000-8000-0000000000b1", tipo: "nuovo_contenuto", titolo: "Guida alla compilazione del DGUE", url_proposto: "/guide/dgue-compilazione", keyword: "dgue compilazione", evidenze: [ev[0]], priorita: "P1", stato: "pianificata", motivazione: "angolo A" } as OppContesto }).contesto as ContestoElaborazione;
  const coll: OppContesto = { id: "00000000-0000-4000-8000-0000000000b2", tipo: "nuovo_contenuto", titolo: "DGUE e documentazione amministrativa", url_proposto: "/guide/dgue-documento-gara-unico-europeo", keyword: "dgue", evidenze: [{ fonte: "Concorrenti · CATO", testo: "«compila il DGUE»" }, ev[0]], priorita: "P1", stato: "nuova", motivazione: "angolo B" };
  const u1 = uniscicollegate(base, [coll]);
  const u2 = uniscicollegate(u1.contesto, [coll]);
  prova("collegate: evidenze aggiunte con prefisso, senza doppioni", u1.errori.length === 0 && u1.contesto.evidenze.filter((e) => String(e.fonte).startsWith(PREFISSO_COLLEGATA)).length === 1 && u1.contesto.ids.collegate?.[0] === coll.id, u1);
  prova("collegate: ripetibile (due salvataggi = stesso contesto)", JSON.stringify(u1.contesto) === JSON.stringify(u2.contesto));
  prova("collegate: togliendole spariscono anche le loro evidenze e i loro angoli", JSON.stringify(uniscicollegate(u1.contesto, []).contesto.evidenze) === JSON.stringify(base.evidenze) && !/angolo B/.test(uniscicollegate(u1.contesto, []).contesto.motivazione));
  prova("collegate: rifiutate le opportunità scartate e la principale", uniscicollegate(base, [{ ...coll, stato: "scartata" }]).errori.length === 1 && uniscicollegate(base, [{ ...coll, id: base.ids.opportunita! }]).errori.length === 1);
  prova("collegate: al massimo quattro; URL unico (quello della principale)", MAX_COLLEGATE === 4 && u1.contesto.url === "/guide/dgue-compilazione");
  prova("radice del tema dalla keyword («dgue compilazione» → «dgue»)", radiceTema("dgue compilazione") === "dgue" && radiceTema("gare appalto") === null);
  const b = briefDaContesto(u1.contesto, [], { tipo: "opportunita", riferimento: "x" });
  prova("brief DGUE: nessun fatto dai concorrenti, indicazioni anonime, nomi vietati per il QA", b.fatti.length === 0 && (b.indicazioni ?? []).every((i) => !/edicta|cato/i.test(i)) && ["Edicta", "CATO"].every((n) => (b.vietati ?? []).includes(n)), b);
}

function modelliEPerimetro() {
  sezione("modelli, budget per categoria, perimetro");
  prova("listino: Sonnet 5.5, Opus 5.5 e Fable 5.2 presenti", ["claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-2"].every((m) => m in PREZZI));
  const ctx: Contesto = { brief: briefA1(), pagine: [], oggi: "2026-12-15" };
  const stime = { pianificazione: stimaCosto("claude-sonnet-5-5", "pianificazione", ctx, {}), scrittura: stimaCosto("claude-opus-5-5", "scrittura", ctx, {}), geo: stimaCosto("claude-sonnet-5-5", "geo", ctx, {}) };
  prova("stime per job sotto il tetto di 1,50 USD (Sonnet pianificazione e GEO, Opus scrittura)", Object.values(stime).every((s) => s > 0 && s * 1.2 < 1.5), stime);
  const sql = leggi("supabase/migrations/0149_seo_geo_crescita.sql");
  prova("categoria: l'agente «geo» editoriale è contabilizzato nei CONTENUTI, «geo-api» nel GEO Intelligence", /when p_agente in \('geo-api'\) then 'geo'/.test(sql) && /else 'contenuti'/.test(sql));
  if (conMaster) {
    // 17/12: i file della Gestione Demo (0155 e il suo cron compresi) sono ammessi per nome (scripts/perimetro-gestione-demo.ts)
    const d = execSync("git diff origin/master --name-only", { encoding: "utf8" }).split("\n").filter((x) => x && !dellaGestioneDemo(x) && !dellAut3(x) && !dellaFactory(x) && !delTemaNatalizio(x) && !degliAllegatiChat(x)); // 18/12: AUT-3 ammessa per nome (scripts/perimetro-aut3.ts); 22/12: tema natalizio (scripts/perimetro-tema-natalizio.ts)
    prova("nessuna migrazione, nessun vercel.json, nessuna pagina pubblica nuova", !d.some((x) => /^supabase\/|^vercel\.json$|^src\/app\/site-omnia-ai\//.test(x)), d);
    const fuori = d.filter((x) => !/^(src\/lib\/seo-console\/|src\/app\/site-console\/azioni\/seo-(motore|ricerca|visual|elaborazione|revisione)\.ts$|scripts\/(verifica-seo-|seo-applica-revisione\.ts$|collaudo-aut2bis-locale\.ts$)|package\.json$|src\/app\/site-console\/anteprima-seo\/|src\/app\/site-console\/\(app\)\/seo-geo\/((motore|ricerca|piano\/opportunita\/\[id\])\/page\.tsx$|revisioni\/|visual\/\[asset\]\/route\.ts$|elaborazioni\/\[id\]\/page\.tsx$)|src\/app\/site-console\/_componenti\/seo-geo\/comuni\.tsx$|src\/components\/omnia-ai\/seo\/pagina-registro\.tsx$|src\/lib\/seo\/(sigle|ambito)\.ts$|scripts\/verifica-registro-seo\.ts$|src\/lib\/seo\/(registro|contenuti\/offerta-tecnica)\.ts$)/.test(x));
    prova("modifiche solo nel perimetro SEO (Titanium, Tender Intelligence, Radar, Copertina, Newsletter intatti)", fuori.length === 0, fuori);
    // 18/12: le righe della figura (FiguraSeo, AUT-3: variante mobile con <picture>) sono controllate da verifica-seo-aut3
    const figura = righeFiguraSeo();
    const diffPR = execSync("git diff origin/master -- src/components/omnia-ai/seo/pagina-registro.tsx", { encoding: "utf8" }).split("\n").filter((r) => /^\+[^+]/.test(r) && !figura.has(r.slice(1)));
    prova("pagina pubblica: ogni riga AGGIUNTA riguarda solo l'anteprima (opzione assente = sito invariato)", diffPR.every((r) => /anteprima|srcFigura|^[+-]\s*(\/\*\*|\*|\/\/)|^\+\s*\)\}$/.test(r)), diffPR);
  }
  const tutto = execSync("git ls-files src scripts", { encoding: "utf8" }).split("\n").filter((f) => /\.(ts|tsx)$/.test(f) && fs.existsSync(f));
  // il nome delle variabili cercate è composto qui, così questo file non contiene la stringa che verifica-seo-console vieta
  const finto = new RegExp(["ANTEPRIMA", "DOSSIER"].map((x) => ["SEO", x, "ADMIN", "FINTO"].join("_")).join("|"));
  prova("nessun accesso finto o bypass dell'autenticazione nel ramo", !tutto.some((f) => finto.test(leggi(f)) && !/verifica-seo-console\.ts$/.test(f)));
}

async function main() {
  await a1();
  await passi();
  anteprima();
  ricerca();
  concorrentiECollegate();
  modelliEPerimetro();
  console.log(`AUT-2 BIS: ${ok} controlli superati, ${errori.length} falliti`);
  for (const e of errori) console.log(`  ✗ ${e}`);
  process.exit(errori.length ? 1 : 0);
}
void main();
