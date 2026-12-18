// Collaudo LOCALE dei piloti visivi AUT-3, a costo zero: nessuna rete, nessun database, nessun modello, nessuna immagine a pagamento.
// Scrive SOLO nella cartella indicata (archivio locale del CMS letto dalla console con SEO_CMS_ARCHIVIO_LOCALE, mai attivo su Vercel).
//   - pilota A (DGUE): proposta visiva sulla guida PUBBLICATA (copia della versione 5 in sola lettura): tabella di sintesi e albero
//     decisionale sul soccorso istruttorio, con i soli contenuti già presenti nella guida; immagine di apertura SIMULATA con logo vero.
//     La guida online NON cambia: è una bozza «[COLLAUDO]» su un altro indirizzo dell'archivio locale.
//   - pilota B (/offerta-tecnica): proposta visiva PRIVATA sui blocchi della pagina del registro (mappa del percorso, immagine di
//     apertura simulata). La pagina online NON cambia.
//   - pilota C (Magazine): articolo nuovo dall'opportunità «come leggere il capitolato di una gara di pulizie» (fotografia in sola
//     lettura), pipeline con fornitore SIMULATO (prosa segnaposto), piano visivo del «regista» scritto per il collaudo e validato dal
//     codice come quello del modello. Nessuna approvazione, pianificazione o pubblicazione.
// Il piano visivo di A e C è scritto qui come lo proporrebbe il modello (stesso formato) e passa da validaPianoVisivo: forme, numeri
// verificati, testo alternativo. Nessun numero che non sia già nel testo della pagina.
// Uso: npx tsx scripts/collaudo-aut3-locale.ts --cartella <dir fuori dal repo> --dgue <dgue-v5.json> --opp <opp-tutte.json>
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { ArchivioFile } from "../src/lib/seo-console/cms/archivio";
import type { Attore, DatiVersione, ImmagineCms } from "../src/lib/seo-console/cms/tipi";
import { confrontiDalRegistro } from "../src/lib/seo-console/cms/workflow";
import { briefDaContesto, contestoDa, type OppContesto } from "../src/lib/seo-console/elaborazione/contesto";
import { composizioneDaModello, modelloPerTipo } from "../src/lib/seo-console/layout/composizione";
import { fornitoreSimulato } from "../src/lib/seo-console/motore/fornitori";
import { eseguiPipeline, type RegistroJob } from "../src/lib/seo-console/motore/orchestratore";
import type { Contesto } from "../src/lib/seo-console/motore/tipi";
import { paginaAttuale } from "../src/lib/seo-console/revisione-registro";
import { generaSimulata, ottimizza } from "../src/lib/seo-console/visual/immagini";
import { descrizioneHero, numeriAmmessiDa, pianoDeterministico, validaPianoVisivo, type ElementoPiano } from "../src/lib/seo-console/visual/piano";
import { dimensioniSvg, svgDueFormati, svgSicuro } from "../src/lib/seo-console/visual/svg";
import type { Blocco } from "../src/lib/seo/registro-tipi";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
if (process.env.VERCEL || process.env.VERCEL_ENV) throw new Error("collaudo solo locale");
const cartella = path.resolve(arg("cartella") ?? "");
if (!arg("cartella") || cartella.startsWith(process.cwd())) throw new Error("--cartella deve essere una cartella FUORI dal repository");
const ATTORE: Attore = { tipo: "amministratore", id: "00000000-0000-4000-8000-00000000c011", email: "collaudo-locale@omnia-ai.invalid" };
const OGGI = new Date().toISOString().slice(0, 10);
const uuid = (seme: string) => {
  const h = createHash("sha256").update(`aut3:${seme}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const archivio = new ArchivioFile(cartella);
const esiti: Record<string, unknown> = {};

/** Disegna (o simula) UN elemento del piano e lo scrive nell'archivio locale; restituisce la figura per la versione del CMS. */
async function figura(el: ElementoPiano, titolo: string, seme: string): Promise<(ImmagineCms & { posizione?: string }) | null> {
  const id = uuid(`${seme}-${el.id}`);
  const base = { id, tipo: el.tipo, testoAlternativo: el.testoAlternativo, ...(el.didascalia ? { didascalia: el.didascalia } : {}), diritti: "proprieta" as const, posizione: el.posizione };
  fs.mkdirSync(path.join(cartella, "visual"), { recursive: true });
  if (el.generatore === "deterministico") {
    const due = svgDueFormati(el.tipo, el.specifica, el.didascalia ?? titolo);
    if (!due || !svgSicuro(due.desktop) || !svgSicuro(due.mobile)) return null;
    const d = dimensioniSvg(due.desktop)!;
    const m = dimensioniSvg(due.mobile)!;
    const varianti = [due.mobile, due.desktop].map((s) => ({ larghezza: dimensioniSvg(s)!.larghezza, mime: "image/svg+xml", base64: Buffer.from(s).toString("base64") }));
    fs.writeFileSync(path.join(cartella, "visual", `${id}.json`), JSON.stringify({ varianti }));
    fs.writeFileSync(path.join(cartella, "visual", `${seme}-${el.id}-desktop.svg`), due.desktop);
    fs.writeFileSync(path.join(cartella, "visual", `${seme}-${el.id}-mobile.svg`), due.mobile);
    return { ...base, larghezza: d.larghezza, altezza: d.altezza, mime: "image/svg+xml", varianti: [m.larghezza, d.larghezza], mobile: m, provenienza: "Componente deterministico OMNIA AI (collaudo AUT-3)" };
  }
  const g = await generaSimulata(el.rapporto);
  const o = await ottimizza(g.png, el.rapporto, el.logo);
  fs.writeFileSync(path.join(cartella, "visual", `${id}.json`), JSON.stringify({ varianti: o.varianti.map((v) => ({ larghezza: v.larghezza, mime: v.mime, base64: v.base64 })) }));
  return { ...base, larghezza: o.larghezza, altezza: o.altezza, mime: "image/webp", varianti: o.varianti.map((v) => v.larghezza), provenienza: "Immagine SIMULATA dal codice (collaudo AUT-3, nessun costo)" };
}

async function salva(url: string, tipo: "guida" | "landing" | "magazine", dati: DatiVersione, blocchi: Blocco[], piano: ReturnType<typeof validaPianoVisivo>, seme: string) {
  const immagini: (ImmagineCms & { posizione?: string })[] = [];
  for (const el of piano.elementi) {
    const f = await figura(el, dati.h1, seme);
    if (f) immagini.push(f);
  }
  const composizione = composizioneDaModello(modelloPerTipo(tipo), blocchi, immagini);
  const finale: DatiVersione = { ...dati, title: `[COLLAUDO] ${dati.title}`.slice(0, 70), indicizzabile: false, contenuto: { ...(dati.contenuto ?? { blocchi: [] }), blocchi } as DatiVersione["contenuto"], immagini: immagini.map(({ posizione, ...f }) => (void posizione, f)), composizione };
  const gia = (await archivio.confronti()).find((x) => x.url === url);
  const id = gia ? gia.id : (await archivio.crea({ url, tipo, dati: finale, collaudo: true }, ATTORE)).id;
  if (gia) {
    const x = await archivio.leggi(id);
    await archivio.salva(id, x!.contenuto.revisione, finale, ATTORE);
  }
  esiti[seme] = { id, url, figure: immagini.map((f) => ({ tipo: f.tipo, varianti: f.varianti, mobile: f.mobile ?? null, alt: f.testoAlternativo })), scarti: piano.scarti };
  console.log(`${seme}: bozza ${id} su ${url} · figure ${immagini.length} (${immagini.map((f) => f.tipo).join(", ")}) · scarti ${piano.scarti.length}`);
  return id;
}

// ─────────────── Pilota A: guida DGUE pubblicata (copia in sola lettura della versione 5) ───────────────
async function pilotaA() {
  const v5 = (JSON.parse(fs.readFileSync(arg("dgue")!, "utf8")) as { numero: number; dati: DatiVersione }[])[0];
  if (v5.numero !== 5) throw new Error("serve la versione 5 pubblicata della guida DGUE");
  const blocchi = (v5.dati.contenuto?.blocchi ?? []) as Blocco[];
  const indice = (t: string) => blocchi.findIndex((b) => "titolo" in b && typeof b.titolo === "string" && b.titolo.startsWith(t));
  const iSintesi = indice("A cosa serve il DGUE");
  const iSoccorso = indice("Errori, omissioni e soccorso istruttorio");
  if (iSintesi < 0 || iSoccorso < 0) throw new Error("struttura della guida DGUE cambiata");
  // Piano «del regista»: SOLO contenuti già presenti nella guida (articoli e sentenze citati nel testo, nessun numero nuovo)
  const proposta = {
    nota: "Guida normativa e operativa: tabella di sintesi delle dichiarazioni (orienta prima del dettaglio) e albero decisionale sul soccorso istruttorio (la parte in cui si sbaglia di più). Niente immagini decorative nel corpo.",
    elementi: [
      { id: "hero", tipo: "hero", posizione: "hero", rapporto: "21:9", testoAlternativo: "Illustrazione di apertura della guida alla compilazione del DGUE", descrizione: descrizioneHero(v5.dati.h1), logo: true, motivo: "apertura della guida" },
      {
        id: "sintesi",
        tipo: "tabella",
        posizione: `dopo:${iSintesi}`,
        rapporto: "16:9",
        testoAlternativo: "Tabella di sintesi: cosa dichiarare nel DGUE per idoneità professionale, avvalimento, subappalto e raggruppamenti, e dove verificarlo",
        didascalia: "In sintesi: le dichiarazioni del DGUE da preparare e dove verificarle",
        specifica: {
          intestazioni: ["Tema", "Cosa dichiarare", "Dove verificare"],
          righe: [
            ["Idoneità professionale", "Iscrizione per un'attività pertinente, anche non coincidente con l'oggetto", "Art. 100, c. 3, e disciplinare"],
            ["Avvalimento", "Requisiti generali dichiarati dall'impresa ausiliaria", "Disciplinare: coordinamento con l'ausiliata"],
            ["Subappalto", "Volontà di ricorrere al subappalto necessario, in modo esplicito", "Coerenza con l'offerta tecnica"],
            ["Raggruppamenti", "Dichiarazioni di ogni componente, raccolte e controllate", "Lex specialis sul possesso dei requisiti"],
          ],
        },
        motivo: "quattro temi con la stessa struttura: la tabella li confronta a colpo d'occhio",
      },
      {
        id: "soccorso",
        tipo: "schema",
        posizione: `dopo:${iSoccorso}`,
        rapporto: "16:9",
        testoAlternativo: "Albero decisionale: quando un errore nel DGUE si può sanare con il soccorso istruttorio e quando no",
        didascalia: "Soccorso istruttorio: cosa si può sanare e cosa no",
        specifica: {
          forma: "decisione",
          domanda: "L'errore nel DGUE si può sanare con il soccorso istruttorio?",
          rami: [
            { condizione: "Identità incerta", esito: "Non sanabile: rende incerta l'identità del concorrente (art. 101, c. 1)" },
            { condizione: "Subappalto necessario", esito: "Non sanabile secondo il Consiglio di Stato (sent. 99/2026): va dichiarato in gara" },
            { condizione: "Altre carenze", esito: "Sanabili: rispondere entro il termine, altrimenti esclusione (art. 101, c. 2)" },
          ],
        },
        motivo: "regola con eccezioni: l'albero mostra i tre esiti senza ripetere il testo",
      },
    ],
  };
  const numeri = numeriAmmessiDa([JSON.stringify(v5.dati.contenuto ?? {}), v5.dati.h1, v5.dati.riassunto]);
  const piano = validaPianoVisivo(proposta, blocchi.length, numeri);
  return salva("/guide/collaudo-aut3-dgue-visual", "guida", { ...v5.dati, collegamenti: v5.dati.collegamenti }, blocchi, piano, "A-dgue");
}

// ─────────────── Pilota B: /offerta-tecnica (pagina del registro, proposta PRIVATA) ───────────────
async function pilotaB() {
  const pa = paginaAttuale("offerta-tecnica");
  if (!pa) throw new Error("pagina del registro assente");
  const blocchi = pa.contenuto.blocchi as Blocco[];
  // Regole deterministiche (mappa del percorso prima dei passi, nessun doppione) + immagine di apertura simulata
  const grezzo = pianoDeterministico("landing", pa.scheda.h1, blocchi, true) as { elementi: Record<string, unknown>[] };
  const numeri = numeriAmmessiDa([JSON.stringify(pa.contenuto), pa.scheda.h1]);
  const piano = validaPianoVisivo(grezzo, blocchi.length, numeri);
  const dati = {
    title: pa.scheda.title,
    description: pa.scheda.description,
    h1: pa.scheda.h1,
    etichetta: pa.scheda.h1,
    riassunto: pa.scheda.description,
    keywordPrincipale: pa.scheda.keywordPrincipale,
    keywordSecondarie: pa.scheda.keywordSecondarie,
    intento: pa.scheda.intento,
    cluster: pa.scheda.cluster,
    collegamenti: [],
    fonti: pa.scheda.fonti,
    cta: ["demo"],
    indicizzabile: false,
    contenuto: { blocchi, occhiello: pa.contenuto.occhiello, sottotitolo: pa.contenuto.sottotitolo },
  } as unknown as DatiVersione;
  return salva("/soluzioni/collaudo-aut3-offerta-tecnica-visual", "landing", dati, blocchi, piano, "B-offerta-tecnica");
}

// ─────────────── Pilota C: nuovo articolo del Magazine (fornitore simulato) ───────────────
function registroInMemoria(): RegistroJob {
  const job: { id: string; stato: string }[] = [];
  return {
    async crea(agente) {
      const id = uuid(`job-c-${job.length}-${agente}`);
      job.push({ id, stato: "in_coda" });
      return id;
    },
    async esito(id, stato) {
      job.find((x) => x.id === id)!.stato = stato;
    },
    async annullata() {
      return false;
    },
  };
}
async function pilotaC() {
  const tutte = JSON.parse(fs.readFileSync(arg("opp")!, "utf8")) as (Omit<OppContesto, "evidenze"> & { evidenze?: OppContesto["evidenze"] })[];
  const o = tutte.find((x) => x.url_proposto === "/magazine/come-leggere-capitolato-pulizie");
  if (!o) throw new Error("opportunità del Magazine assente dalla fotografia");
  // SOLO IN MEMORIA: lo stato «pianificata» lo dà il titolare dalla console; qui nessuna scrittura in produzione
  const { contesto, errori } = contestoDa({ opp: { ...o, evidenze: o.evidenze ?? [], stato: "pianificata" } as OppContesto });
  if (!contesto) throw new Error(errori.join("; "));
  const brief = briefDaContesto({ ...contesto, visual: { ...contesto.visual, modelloLayout: "magazine" } }, [], { tipo: "opportunita", riferimento: o.id, opportunita: o.id });
  const altri = confrontiDalRegistro();
  const ctx: Contesto = { brief, pagine: altri.map((a) => ({ id: a.id, url: a.url, titolo: a.title || a.h1, kw: a.kw })), oggi: OGGI };
  const e = await eseguiPipeline(ctx, fornitoreSimulato, registroInMemoria(), altri);
  if (e.stato !== "in_attesa_di_revisione" || !e.uscite.qa) throw new Error(`pipeline Magazine: ${e.stato} ${e.messaggio}`);
  const bozza: DatiVersione = e.uscite.qa.bozza;
  const corpo = (bozza.contenuto?.blocchi ?? []) as Blocco[];
  const fine = corpo.findIndex((b) => b.tipo === "cta");
  // Il fornitore simulato scrive solo prosa segnaposto: si aggiunge UN blocco di struttura «[COLLAUDO]» (le letture del capitolato, senza
  // numeri né norme) perché il piano visivo abbia un percorso da rappresentare. Il pilota reale lo riceve dal modello.
  const passi = { tipo: "passi", titolo: "[COLLAUDO] Le cinque letture del capitolato", passi: [{ titolo: "Oggetto e perimetro", testo: "Sedi, superfici e servizi compresi." }, { titolo: "Frequenze e orari", testo: "Quando e quanto spesso si interviene." }, { titolo: "Personale e clausola sociale", testo: "Organico, passaggio di cantiere, formazione." }, { titolo: "Prodotti e attrezzature", testo: "Requisiti ambientali richiesti dal capitolato." }, { titolo: "Controlli e penali", testo: "Come la stazione appaltante verifica il servizio." }] } as unknown as Blocco;
  const blocchi = fine >= 0 ? [...corpo.slice(0, fine), passi, ...corpo.slice(fine)] : [...corpo, passi];
  const iPassi = blocchi.indexOf(passi);
  const proposta = {
    nota: "Articolo pratico del Magazine: immagine di apertura originale e matrice per decidere dove concentrare il lavoro (le cinque letture sono brevi: l'elenco HTML basta, nessuna mappa). Nessun dato numerico.",
    elementi: [
      { id: "hero", tipo: "hero", posizione: "hero", rapporto: "21:9", testoAlternativo: "Illustrazione di apertura: lettura del capitolato di una gara di pulizie", descrizione: descrizioneHero("come leggere il capitolato di una gara di pulizie"), logo: true, motivo: "apertura dell'articolo" },
      ...((pianoDeterministico("magazine", bozza.h1, blocchi, false) as { elementi: Record<string, unknown>[] }).elementi),
      {
        id: "matrice",
        tipo: "schema",
        posizione: `dopo:${iPassi}`,
        rapporto: "16:9",
        testoAlternativo: "Matrice: dove concentrare il lavoro in base al peso del criterio e a quanto il capitolato è preciso",
        didascalia: "Dove concentrare il lavoro di lettura",
        specifica: { forma: "matrice", righe: ["Criterio con peso alto", "Criterio con peso basso"], colonne: ["Capitolato preciso", "Capitolato generico"], celle: [["Rispondere punto per punto alle richieste", "Proporre soluzioni concrete e misurabili"], ["Rispondere in modo sintetico", "Non dedicare spazio oltre il necessario"]] },
        motivo: "due variabili decidono lo sforzo: la matrice le incrocia",
      },
    ],
  };
  const numeri = numeriAmmessiDa([JSON.stringify({ blocchi }), bozza.h1, bozza.riassunto]);
  const piano = validaPianoVisivo(proposta, blocchi.length, numeri);
  return salva(o.url_proposto!, "magazine", { ...bozza, collegamenti: ["/settori/pulizie-sanificazione", "/guide/capitolato-speciale-appalto"] }, blocchi, piano, "C-magazine");
}

void (async () => {
  fs.mkdirSync(cartella, { recursive: true });
  await pilotaA();
  await pilotaB();
  await pilotaC();
  fs.writeFileSync(path.join(cartella, "esiti-aut3.json"), JSON.stringify(esiti, null, 1));
})();
