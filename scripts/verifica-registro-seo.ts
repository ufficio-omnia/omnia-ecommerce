// Verifica del Master Registry SEO di omnia-ai.it (FASE 03, 30/11/2026). Nessuna rete, nessun database.
// Tre livelli di esito come scripts/verifica-seo-omnia-ai.ts: errori bloccanti, avvisi, suggerimenti editoriali.
//
// Controlla: unicità di id/url/title/h1/description, coerenza tra registro e contenuti, collegamenti (anche quelli scritti nel testo),
// briciole, cannibalizzazione (keyword principale e intento), regole di pubblicazione (autore, revisore, funzionalità verificate, fonti
// primarie), parole vietate (fonti delle gare, motori non rilasciati, promesse di risultato), visibilità delle bozze, sitemap e menu.
// Uso: npx tsx scripts/verifica-registro-seo.ts → 0 se non ci sono errori bloccanti.
import fs from "node:fs";
import nodeHttp from "node:http";
import path from "node:path";
import { anteprimaBozzeAttiva, briciole, daIndicizzare, PERCORSI_ESISTENTI, PIANIFICATE, REGISTRO, vociSitemapRegistro, visibile } from "../src/lib/seo/registro";
import { colonnePiede, MASSIMO_VOCI_COLONNA, MASSIMO_VOCI_MENU, vociMenu } from "../src/lib/seo/navigazione";
import { APPROVAZIONI_LOTTI, LOTTI, lottoDi, type IdLotto } from "../src/lib/seo/lotti";
import { CONTENUTI } from "../src/lib/seo/contenuti";
import { promessaNonNegata } from "../src/lib/seo-console/promesse";
import { FUNZIONALITA, funzionalita } from "../src/lib/seo/funzionalita";
import type { Blocco, SchedaPagina } from "../src/lib/seo/registro-tipi";
import { LUNGHEZZA_CONSIGLIATA_DESCRIPTION, LUNGHEZZA_CONSIGLIATA_TITLE } from "../src/lib/omnia-ai-seo";
import { NON_UMANI, puoVerificare, riferimentoValido } from "../src/lib/seo/responsabilita";
import type { AmbitoVerifica as Ambito } from "../src/lib/seo/registro-tipi";
import { RISCONTRI_RISERVATEZZA, SICUREZZA_DATI } from "../src/lib/seo/sicurezza-dati";

const RADICE = path.resolve(__dirname, "..");
let ok = 0;
const errori: string[] = [];
const avvisi: string[] = [];
const suggerimenti: string[] = [];
const fmt = (n: string, d?: unknown) => `${n}${d === undefined ? "" : ` → ${typeof d === "string" ? d : JSON.stringify(d)}`}`.slice(0, 500);
const atteso = (n: string, c: boolean, d?: unknown) => (c ? ok++ : errori.push(fmt(n, d)));
const avviso = (n: string, c: boolean, d?: unknown) => (c ? ok++ : avvisi.push(fmt(n, d)));
const suggerimento = (n: string, c: boolean, d?: unknown) => (c ? ok++ : suggerimenti.push(fmt(n, d)));

const unici = <T,>(a: T[]) => new Set(a).size === a.length;
const URL_PUBBLICI = new Set([...REGISTRO.map((s) => s.url), ...PERCORSI_ESISTENTI]);

const GIA_ONLINE_LOTTO_A = ["software-gare-appalto", "offerta-tecnica", "analisi-documenti-gara", "ai-specialistica-vs-ai-generica"];

/** Ambiti di revisione richiesti dalla natura dei blocchi (FASE 06). */
export function ambitiRichiesti(blocchi: Blocco[]): Ambito[] {
  const out = new Set<Ambito>();
  for (const b of blocchi) {
    if (b.natura === "commerciale" || b.natura === "funzionalita") out.add("commerciale");
    if (b.natura === "professionale") out.add("tecnica");
    if (b.natura === "normativa") out.add("normativa");
    if (b.interpretazione) out.add("legale");
  }
  return [...out];
}

function testiBlocco(b: Blocco): string[] {
  switch (b.tipo) {
    case "prosa":
    case "approfondimento":
      return [b.titolo ?? "", ...b.paragrafi];
    case "riquadro":
      return [b.titolo, ...b.paragrafi];
    case "elenco":
      return [b.titolo ?? "", b.intro ?? "", ...b.voci];
    case "passi":
      return [b.titolo, b.intro ?? "", ...b.passi.flatMap((p) => [p.titolo, p.testo])];
    case "celle":
      return [b.titolo, b.intro ?? "", ...b.celle.flatMap((c) => [c.titolo, c.testo])];
    case "tabella":
      return [b.titolo, b.intro ?? "", b.nota ?? "", ...b.intestazioni, ...b.righe.flat()];
    case "faq":
      return [b.titolo, ...b.voci.flatMap((v) => [v.domanda, v.risposta])];
    case "cta":
      return [b.titolo, b.testo];
    case "schermata":
    case "anteprima-relazione":
      return [b.titolo, b.testo];
    case "indice":
      return [b.titolo, ...b.voci.map((v) => v.testo)];
    case "invito":
      return [b.testo, b.etichetta];
    case "piani":
      return [b.titolo, b.intro ?? ""];
    case "sicurezza":
      return [b.titolo, ...SICUREZZA_DATI.flatMap((c) => [c.titolo, c.testo])];
    case "risposta":
      return [b.titolo, b.testo];
    case "flusso":
      return [b.titolo, b.didascalia ?? "", ...b.fasi.flatMap((f) => [f.titolo, f.testo ?? ""])];
    case "checklist":
      return [b.titolo, b.intro ?? "", ...b.voci];
    case "strumento":
      return [];
    case "percorsi":
      return [b.titolo, ...b.percorsi.map((p) => p.titolo)];
    case "collegamenti":
      return [b.titolo, ...b.voci.map((v) => v.testo)];
  }
}

// Parole vietate nelle pagine pubbliche: le fonti delle gare non si nominano (regola del sito), i motori non rilasciati non si citano,
// nessuna promessa di risultato.
const VIETATE: [RegExp, string][] = [
  [/\b(Sintel|SardegnaCAT|TuttoGare|SATER|EmPULIA|SIAPS|TED|PVL|piattaforma START)\b/, "nomina una fonte delle gare"],
  [/\b(Titanium|Premium Engine|motore premium)\b/i, "cita un motore non rilasciato"],
  [/\b(garantiamo|garantito|garantita|vincerai|vinci la gara|aggiudicazione (?:certa|sicura)|punteggio (?:massimo )?assicurato)\b/i, "promette un risultato"],
  [/\bricerca gare\b/i, "cita la ricerca gare (disponibilità commerciale da verificare)"],
];

function controlliScheda(s: SchedaPagina) {
  const c = CONTENUTI[s.id];
  atteso(`${s.id}: contenuto presente`, Boolean(c));
  atteso(`${s.id}: url pubblico ben formato`, /^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(s.url), s.url);
  atteso(`${s.id}: canonical = url`, s.canonical === s.url, s.canonical);
  atteso(`${s.id}: title, description e h1 presenti`, [s.title, s.description, s.h1].every((t) => t.trim().length > 0));
  atteso(`${s.id}: h1 senza «OMNIA AI» (regola SEO del sito)`, !/OMNIA AI/i.test(s.h1), s.h1);
  atteso(`${s.id}: data di aggiornamento valida`, /^\d{4}-\d{2}-\d{2}$/.test(s.aggiornataIl));
  suggerimento(`${s.id}: title entro circa ${LUNGHEZZA_CONSIGLIATA_TITLE} caratteri`, s.title.length <= LUNGHEZZA_CONSIGLIATA_TITLE, `${s.title.length}: ${s.title}`);
  suggerimento(`${s.id}: description entro circa ${LUNGHEZZA_CONSIGLIATA_DESCRIPTION} caratteri`, s.description.length <= LUNGHEZZA_CONSIGLIATA_DESCRIPTION, `${s.description.length}`);
  for (const rif of s.collegamenti) atteso(`${s.id}: collegamento «${rif}» esistente`, rif.startsWith("/") ? URL_PUBBLICI.has(rif) : REGISTRO.some((x) => x.id === rif), rif);
  atteso(`${s.id}: almeno due collegamenti interni`, s.collegamenti.length >= (s.tipo === "hub" ? 1 : 2), s.collegamenti.length);
  if (s.genitore) atteso(`${s.id}: genitore esistente e url coerente`, REGISTRO.some((x) => x.id === s.genitore) && s.url.startsWith(REGISTRO.find((x) => x.id === s.genitore)!.url + "/"), s.genitore);
  for (const f of s.funzionalita) atteso(`${s.id}: funzionalità «${f}» nel catalogo`, Boolean(funzionalita(f)), f);
  atteso(`${s.id}: nessuna funzionalità non disponibile descritta`, s.funzionalita.every((f) => funzionalita(f)?.commerciale !== "non_disponibile"), s.funzionalita);
  for (const f of s.fonti) atteso(`${s.id}: fonte primaria (${f.titolo.slice(0, 40)})`, /^https:\/\/(www\.)?(normattiva\.it|gazzettaufficiale\.it|mase\.gov\.it|anticorruzione\.it|store\.uni\.com|eur-lex\.europa\.eu|op\.europa\.eu)\//.test(f.url), f.url);
  if (s.tipo === "settore" || s.tipo === "guida") atteso(`${s.id}: fonti normative indicate`, s.fonti.length > 0);
  atteso(`${s.id}: briciole fino alla pagina`, briciole(s).at(-1)?.percorso === s.url);

  // Indice delle ancore: ogni voce punta a un blocco della pagina con quella ancora.
  for (const b of CONTENUTI[s.id]?.blocchi ?? []) {
    if (b.tipo !== "indice") continue;
    const ancore = new Set(CONTENUTI[s.id].blocchi.map((x) => ("ancora" in x ? x.ancora : undefined)).filter(Boolean));
    for (const v of b.voci) atteso(`${s.id}: voce d'indice «${v.testo}» con ancora esistente`, ancore.has(v.ancora), v.ancora);
  }

  // FASE 07 — responsabilità ESCLUSIVAMENTE aziendale: nessuna firma personale, nessun profilo individuale.
  atteso(`${s.id}: responsabilità aziendale (o autorizzazione del cliente per i casi studio)`, s.responsabilita === "aziendale" || s.responsabilita === "autorizzazione_cliente", s.responsabilita);
  atteso(`${s.id}: nessun campo di autore o revisore personale nella scheda`, !("autore" in s) && !("revisore" in s) && !("revisionataIl" in s));
  atteso(`${s.id}: appartiene a un solo lotto di pubblicazione`, (Object.keys(LOTTI) as IdLotto[]).filter((l) => LOTTI[l].pagine.includes(s.id)).length === 1, lottoDi(s.id));
  // Approvazioni e verifiche: solo ruoli interni ammessi, mai un sistema di AI; la verifica legale solo con un parere scritto.
  const registrate = [...(s.approvazioneAziendale ? [{ ambito: "commerciale" as Ambito, ...s.approvazioneAziendale }] : []), ...(s.revisioni ?? [])];
  for (const r of registrate) {
    atteso(`${s.id}: «${r.ambito}» registrata da un ruolo umano ammesso, mai da un sistema di AI`, !NON_UMANI.test(r.da) && puoVerificare(r.da, r.ambito), r.da);
    atteso(`${s.id}: «${r.ambito}» con data e documento di riferimento`, /^\d{4}-\d{2}-\d{2}$/.test(r.il) && riferimentoValido(r.ambito, r.riferimento), r.riferimento);
  }

  for (const x of s.controlli ?? []) atteso(`${s.id}: controllo documentale con data e riferimento`, /^\d{4}-\d{2}-\d{2}$/.test(x.il) && x.riferimento.trim().length > 0, x);

  // Regole di pubblicazione: approvazione aziendale, funzionalità verificate e data di pubblicazione.
  if (s.stato === "pubblicata") {
    const a = s.approvazioneAziendale;
    atteso(`${s.id}: pubblicata con approvazione aziendale registrata (ruolo, data, riferimento)`, Boolean(a && a.da.trim() && /^\d{4}-\d{2}-\d{2}$/.test(a.il) && a.riferimento.trim()));
    if (s.responsabilita === "autorizzazione_cliente") atteso(`${s.id}: caso studio con autorizzazione del cliente registrata`, Boolean(s.autorizzazioneCliente));
    if (s.tipo === "hub") atteso(`${s.id}: un indice pubblicato ha almeno una pagina figlia pubblicata`, REGISTRO.some((x) => x.genitore === s.id && x.stato === "pubblicata"));
    if (s.genitore) atteso(`${s.id}: pubblicata insieme al suo HUB (mai una pagina senza indice)`, REGISTRO.find((x) => x.id === s.genitore)?.stato === "pubblicata", s.genitore);
    atteso(`${s.id}: pubblicata con tutte le funzionalità verificate`, s.funzionalita.every((f) => funzionalita(f)?.commerciale === "verificata"), s.funzionalita.filter((f) => funzionalita(f)?.commerciale !== "verificata"));
    atteso(`${s.id}: pubblicata con data di pubblicazione`, s.pubblicataIl !== null);
  } else {
    const nonVerificate = s.funzionalita.filter((f) => funzionalita(f)?.commerciale !== "verificata");
    if (nonVerificate.length) avviso(`${s.id}: per pubblicarla vanno confermate le funzionalità`, false, nonVerificate);
  }

  if (!c) return;
  const testi = [c.occhiello, c.sottotitolo, ...c.blocchi.flatMap(testiBlocco)];
  const tutto = testi.join("\n");
  // promesse: le avvertenze negate («nessun punteggio è garantito») sono ammesse, come nel motore e nel CMS (18/12)
  for (const [re, motivo] of VIETATE) {
    const trovato = motivo === "promette un risultato" ? promessaNonNegata(tutto, re) : (tutto.match(re) ?? [null])[0];
    atteso(`${s.id}: il testo non ${motivo}`, !trovato, trovato ?? "");
  }
  // Chi cita norme deve dichiarare le fonti primarie in fondo alla pagina.
  const citaNorme = /\bart(?:icolo|\.)\s?\d|\bD\.M\.|\bDM \d|\bTULPS\b|\bUNI EN\b|\bD\.Lgs\./.test(tutto);
  if (citaNorme) atteso(`${s.id}: cita norme, quindi ha le fonti primarie in scheda`, s.fonti.length > 0);
  // Ogni articolo del Codice citato nel testo è tra le fonti della scheda.
  for (const m of new Set([...tutto.matchAll(/\bart(?:icolo|\.)\s?(\d{1,3})\b(?![^.]{0,40}(?:TULPS|R\.D\.|L\. 132|legge))/g)].map((x) => x[1]))) {
    if (["11", "41", "57", "83", "108", "110"].includes(m)) atteso(`${s.id}: l'art. ${m} del Codice citato nel testo è tra le fonti`, s.fonti.some((f) => f.url.endsWith(`~art${m}`)), m);
  }
  for (const m of tutto.matchAll(/\[([^\]]+)\]\((\/[^)\s]*)\)/g)) atteso(`${s.id}: collegamento nel testo «${m[2]}» esistente`, URL_PUBBLICI.has(m[2]), m[2]);
  atteso(`${s.id}: una chiamata all'azione in chiusura`, c.blocchi.at(-1)?.tipo === "cta" || s.tipo === "hub");
  const faq = c.blocchi.find((b) => b.tipo === "faq");
  if (s.tipo !== "hub" && s.tipo !== "istituzionale" && s.tipo !== "glossario") avviso(`${s.id}: domande frequenti presenti`, Boolean(faq));

  // ── FASE 05: natura dei contenuti e nessun aggiramento per riclassificazione ──
  const NEUTRI = new Set(["indice", "cta", "collegamenti", "percorsi", "strumento"]);
  if (["settore", "guida", "glossario", "strumento"].includes(s.tipo)) {
    const senza = c.blocchi.filter((b) => !NEUTRI.has(b.tipo) && !b.natura).map((b) => b.tipo);
    atteso(`${s.id}: ogni blocco dichiara la sua natura (commerciale, professionale, normativa, funzionalità)`, senza.length === 0, senza);
  }
  const tecnici = c.blocchi.filter((b) => b.natura === "normativa" || b.natura === "professionale").length;
  // Un blocco che cita norme non può essere dichiarato «commerciale» o «funzionalità» per sfuggire alla revisione.
  const RIF_NORMA = /\bart(?:icolo|\.)\s?\d|\bD\.Lgs\.|\bD\.M\.|\bTULPS\b|\bBando tipo\b|\ballegato I\.\d/;
  for (const b of c.blocchi) {
    if (b.natura === "commerciale" || b.natura === "funzionalita") atteso(`${s.id}: un blocco «${b.natura}» non contiene riferimenti normativi`, !RIF_NORMA.test(testiBlocco(b).join(" ")), b.tipo);
  }
  void tecnici;
  // FASE 06 — revisioni per ambito, decise dalla natura dei blocchi (nessun aggiramento per riclassificazione della pagina):
  // blocchi professionali → revisione «tecnica»; normativi → «normativa» (fedeltà alla fonte); con `interpretazione` → anche «legale».
  // La parte commerciale è coperta dall'approvazione aziendale o da una revisione «commerciale».
  const richiesti = ambitiRichiesti(c.blocchi);
  const coperti = (ambito: Ambito) => (s.revisioni ?? []).some((r) => r.ambito === ambito && puoVerificare(r.da, ambito) && riferimentoValido(ambito, r.riferimento));
  for (const ambito of richiesti) {
    // FASE 07 BIS — copertura veritiera, senza revisioni umane inventate:
    // commerciale e tecnica → approvazione aziendale del contenuto dichiarato conforme (o revisione umana registrata);
    // normativa → revisione umana registrata OPPURE controllo documentale delle fonti con riferimento, più fonti con data di verifica;
    // legale → SOLO revisione umana con parere scritto.
    const controllato = (s.controlli ?? []).some((x) => x.ambito === "normativa" && /^\d{4}-\d{2}-\d{2}$/.test(x.il) && x.riferimento.trim().length > 0) && s.fonti.every((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.verificataIl));
    const ok =
      ambito === "commerciale" || ambito === "tecnica"
        ? Boolean(s.approvazioneAziendale) || coperti(ambito)
        : ambito === "normativa"
          ? coperti("normativa") || (Boolean(s.approvazioneAziendale) && controllato)
          : coperti("legale");
    if (s.stato === "pubblicata") {
      // Tolleranza solo per le 4 pagine pubblicate col lotto A prima della FASE 06: ogni altra pagina richiede tutte le verifiche.
      if (GIA_ONLINE_LOTTO_A.includes(s.id) && ambito !== "commerciale") avviso(`${s.id}: pubblicata senza la verifica «${ambito}» registrata: da completare alla prossima revisione`, ok);
      else atteso(`${s.id}: pubblicata con la verifica «${ambito}» registrata`, ok);
    } else if (ambito === "legale") atteso(`${s.id}: nessuna interpretazione controversa senza parere legale (FASE 07: riformulare in modo descrittivo)`, ok);
    else avviso(`${s.id}: per pubblicarla serve la verifica «${ambito}» (approvazione del lotto ${lottoDi(s.id) ?? "?"})`, ok);
  }
  // Percorsi e collegamenti: solo destinazioni esistenti (schede del registro o pagine pubbliche).
  for (const b of c.blocchi) {
    const rif = b.tipo === "collegamenti" ? b.voci.map((v) => v.rif) : b.tipo === "percorsi" ? b.percorsi.flatMap((p) => p.tappe) : [];
    for (const r of rif) atteso(`${s.id}: destinazione «${r}» esistente`, r.startsWith("/") ? URL_PUBBLICI.has(r) : REGISTRO.some((x) => x.id === r), r);
  }
  // Percentuali e numeri: da rileggere a mano (l'unica percentuale di legge citata è il tetto del 30% dell'art. 108, c. 4).
  // Le tabelle dichiarate «illustrative» o «di fantasia» nell'introduzione sono escluse: i valori sono esempi, e il testo lo dice.
  const illustrativa = (b: Blocco) => b.tipo === "tabella" && /illustrativ|di fantasia/i.test(b.intro ?? "");
  const daRileggere = [c.sottotitolo, ...c.blocchi.filter((b) => !illustrativa(b)).flatMap(testiBlocco)].join("\n");
  // Il 50% della definizione di «alta intensità di manodopera» (allegato I.1 del Codice) è verificato: ammesso se la fonte è citata.
  const citaAllegato = /allegato I\.1/.test(daRileggere);
  const percentuali = [...daRileggere.matchAll(/\b\d+(?:[.,]\d+)?\s?%/g)]
    .map((m) => m[0])
    .filter((p) => !/^30\s?%$/.test(p) && !(citaAllegato && /^50\s?%$/.test(p)));
  avviso(`${s.id}: nessuna percentuale diversa dal 30% di legge senza revisione`, percentuali.length === 0, percentuali);
  const parole = tutto.split(/\s+/).filter(Boolean).length;
  console.log(`  ${s.id.padEnd(34)} ${s.stato.padEnd(12)} ${String(parole).padStart(5)} parole · ${c.blocchi.length} blocchi · ${s.fonti.length} fonti`);
}

console.log("--- Schede del registro ---");
atteso("id unici", unici(REGISTRO.map((s) => s.id)));
atteso("url unici", unici(REGISTRO.map((s) => s.url)));
atteso("title unici", unici(REGISTRO.map((s) => s.title)));
atteso("h1 unici", unici(REGISTRO.map((s) => s.h1)));
atteso("description uniche", unici(REGISTRO.map((s) => s.description)));
atteso("nessuna scheda su un percorso già esistente fuori dal registro", REGISTRO.every((s) => !PERCORSI_ESISTENTI.includes(s.url)));
atteso("ogni contenuto ha la sua scheda e viceversa", Object.keys(CONTENUTI).sort().join() === REGISTRO.map((s) => s.id).sort().join());
for (const s of REGISTRO) controlliScheda(s);

console.log("--- Sicurezza e dati: solo fatti della pagina Riservatezza ---");
{
  const riservatezza = fs.readFileSync(path.join(RADICE, "src/lib/omnia-ai-riservatezza.ts"), "utf8");
  for (const frase of RISCONTRI_RISERVATEZZA) atteso(`riservatezza: «${frase}» è nel testo in vigore`, riservatezza.includes(frase), frase);
  atteso("sicurezza: nessun fornitore nominato e nessuna certificazione dichiarata", !/Anthropic|OpenAI|Voyage|Supabase|ISO|certificat/i.test(JSON.stringify(SICUREZZA_DATI)));
}

console.log("--- Cannibalizzazione ---");
atteso("keyword principali uniche", unici(REGISTRO.map((s) => s.keywordPrincipale.toLowerCase())));
// Parole comuni a tutto il dominio: non distinguono un'intenzione di ricerca da un'altra, quindi non contano nella sovrapposizione.
const COMUNI = new Set(["offerta", "tecnica", "gara", "gare", "appalto", "d'appalto", "servizi", "servizio", "relazione", "pubblici"]);
const parole = (t: string) => new Set(t.toLowerCase().replace(/[^a-zàèéìòù' ]/g, " ").split(/\s+/).filter((p) => p.length > 3 && !COMUNI.has(p)));
for (let i = 0; i < REGISTRO.length; i++) {
  for (let j = i + 1; j < REGISTRO.length; j++) {
    const a = REGISTRO[i];
    const b = REGISTRO[j];
    const pa = parole([a.keywordPrincipale, ...a.keywordSecondarie].join(" "));
    const pb = parole([b.keywordPrincipale, ...b.keywordSecondarie].join(" "));
    const comuni = [...pa].filter((x) => pb.has(x)).length;
    // Indice di Jaccard: parole in comune sul totale delle parole distinte delle due pagine.
    const somiglianza = comuni / Math.max(1, new Set([...pa, ...pb]).size);
    // Condividere parole non è un errore: lo diventa solo con lo stesso intento e una sovrapposizione forte.
    if (a.intento === b.intento && somiglianza >= 0.5) atteso(`cannibalizzazione: ${a.id} e ${b.id} (stesso intento «${a.intento}», sovrapposizione ${Math.round(somiglianza * 100)}%)`, false);
    else if (somiglianza >= 0.34) avviso(`sovrapposizione di parole chiave da tenere d'occhio: ${a.id} / ${b.id} (intenti ${a.intento} / ${b.intento}, ${Math.round(somiglianza * 100)}%)`, false);
  }
}

console.log("--- Visibilità, sitemap e navigazione ---");
const produzione = { VERCEL: "1", VERCEL_ENV: "production", OMNIA_SEO_ANTEPRIMA_BOZZE: "1" };
atteso("su Vercel l'anteprima delle bozze è sempre spenta, anche con la variabile accesa", !anteprimaBozzeAttiva(produzione));
atteso("senza variabile l'anteprima è spenta anche in locale", !anteprimaBozzeAttiva({}));
atteso("in locale con OMNIA_SEO_ANTEPRIMA_BOZZE=1 l'anteprima è accesa", anteprimaBozzeAttiva({ OMNIA_SEO_ANTEPRIMA_BOZZE: "1" }));
const nonPubblicate = REGISTRO.filter((s) => s.stato !== "pubblicata");
atteso("le schede non pubblicate non sono visibili in produzione", nonPubblicate.every((s) => !visibile(s, produzione)));
atteso("le schede non pubblicate non vanno mai nell'indice né in sitemap (nemmeno in anteprima)", nonPubblicate.every((s) => !daIndicizzare(s)) && vociSitemapRegistro().every((v) => REGISTRO.find((s) => s.url === v.url)?.stato === "pubblicata"));
const visibileUrl = (u: string, env: Record<string, string | undefined>) => {
  const x = REGISTRO.find((s) => s.url === u);
  return x ? visibile(x, env) : PERCORSI_ESISTENTI.includes(u);
};
for (const [nome, env] of [["produzione", produzione], ["anteprima", { OMNIA_SEO_ANTEPRIMA_BOZZE: "1" }]] as const) {
  const menu = vociMenu(env);
  const piede = colonnePiede(env);
  atteso(`navigazione (${nome}): menu e piè di pagina solo verso pagine visibili`, [...menu, ...piede.flatMap((c) => c.voci)].every((v) => visibileUrl(v.url, env)));
  atteso(`navigazione (${nome}): menu entro ${MASSIMO_VOCI_MENU} voci`, menu.length <= MASSIMO_VOCI_MENU, menu.length);
  atteso(`navigazione (${nome}): piè di pagina con al più 4 colonne di ${MASSIMO_VOCI_COLONNA} voci`, piede.length <= 4 && piede.every((c) => c.voci.length <= MASSIMO_VOCI_COLONNA));
}
atteso("navigazione: nel menu dal registro solo «Strumenti gratuiti» (nessuna guida, voce, settore o pagina SEO)", REGISTRO.filter((s) => s.navigazione?.menu).map((s) => s.id).join() === "strumenti");
atteso("navigazione: nel piè di pagina dal registro solo HUB e pagine di soluzione o azienda selezionate", REGISTRO.filter((s) => s.navigazione?.piede).every((s) => s.tipo === "hub" || s.tipo === "soluzione" || s.tipo === "funzionalita" || s.tipo === "istituzionale"));
atteso("navigazione in produzione: menu e piè di pagina senza pagine in revisione", [...vociMenu(produzione), ...colonnePiede(produzione).flatMap((c) => c.voci)].every((v) => REGISTRO.find((x) => x.url === v.url)?.stato !== "in_revisione"));
atteso("nessuna pagina /autori e nessun modulo di profili personali", !fs.existsSync(path.join(RADICE, "src/app/site-omnia-ai/autori")) && !fs.existsSync(path.join(RADICE, "src/lib/seo/autori.ts")));
atteso("lotti: ogni pagina di un lotto esiste nel registro", (Object.keys(LOTTI) as IdLotto[]).every((l) => LOTTI[l].pagine.every((id) => REGISTRO.some((s) => s.id === id))));
atteso("lotti: approvazioni registrate solo da ruoli ammessi, con data e riferimento; revisioni umane solo negli ambiti del ruolo", Object.values(APPROVAZIONI_LOTTI).every((a) => a && !NON_UMANI.test(a.da) && a.revisioniUmane.every((x) => puoVerificare(a.da, x)) && /^\d{4}-\d{2}-\d{2}$/.test(a.il) && a.riferimento.trim().length > 0 && a.controlliDocumentali.every((c) => c.riferimento.trim().length > 0)));
// «magazine» (FASE 09 M5) è diventato una tipologia del CMS con HUB /magazine proprio (404 senza articoli, nessuna voce nel piè di
// pagina): resta tra le PIANIFICATE solo perché registro.ts non si tocca in questa fase (nessuna migrazione delle pagine pubblicate).
atteso("le voci pianificate non hanno una pagina (Magazine escluso: tipologia del CMS)", PIANIFICATE.filter((p) => p.id !== "magazine").every((p) => !fs.existsSync(path.join(RADICE, "src/app/site-omnia-ai", p.urlPrevisto.replace(/^\//, ""), "page.tsx"))), PIANIFICATE.map((p) => p.urlPrevisto));
atteso("le voci pianificate non sono nel registro", PIANIFICATE.every((p) => !REGISTRO.some((s) => s.url === p.urlPrevisto)));
atteso("catalogo funzionalità: id unici", unici(FUNZIONALITA.map((f) => f.id)));
for (const s of REGISTRO.filter((x) => !x.genitore)) {
  const file = path.join(RADICE, "src/app/site-omnia-ai", s.url.replace(/^\//, ""), "page.tsx");
  atteso(`${s.id}: la rotta usa il componente del registro con il suo id`, fs.existsSync(file) && fs.readFileSync(file, "utf8").includes(`<PaginaRegistro id="${s.id}" />`) && (fs.readFileSync(file, "utf8").includes(`metadataScheda("${s.id}")`) || fs.readFileSync(file, "utf8").includes(`metadataRegistro("${s.id}")`)), file);
}
// FASE 09: i settori accolgono anche la tipologia «settore» del CMS, con la stessa foglia delle guide (registro prerenderizzato; CMS solo
// dall'indice in cache con SEO_CMS_PUBBLICO=1; un URL inventato risponde 404 senza interrogare il database)
atteso("rotta dei settori: registro prerenderizzato + foglia del CMS instradata dall'indice", ["settori/[settore]"].every((d) => { const t = fs.readFileSync(path.join(RADICE, "src/app/site-omnia-ai", d, "page.tsx"), "utf8"); return /generateStaticParams/.test(t) && /<PaginaFoglia prefisso="\/settori\/"/.test(t) && /metadataFoglia\("\/settori\/"/.test(t); }));
// FASE 08 BIS: guide e glossario accolgono anche i contenuti PUBBLICATI del CMS. Restano chiuse: prima il registro, poi solo URL presenti
// nell'indice pubblico del CMS (e solo con SEO_CMS_PUBBLICO=1); slug non validi o sconosciuti → 404 senza interrogare il database.
const rotteFoglia = ["guide/[guida]", "glossario/[voce]"].map((d) => fs.readFileSync(path.join(RADICE, "src/app/site-omnia-ai", d, "page.tsx"), "utf8"));
const foglia = fs.readFileSync(path.join(RADICE, "src/components/omnia-ai/seo/rotte-indice.tsx"), "utf8");
const pubblico = fs.readFileSync(path.join(RADICE, "src/lib/seo/cms-pubblico.ts"), "utf8");
atteso("rotte di guide e glossario: registro prima, poi solo CMS pubblicato dall'indice (spento senza SEO_CMS_PUBBLICO=1)", rotteFoglia.every((t) => /<PaginaFoglia prefisso=/.test(t)) && /if \(s\) return <PaginaRegistro id=\{s\.id\} \/>;/.test(foglia) && /if \(!SLUG\.test\(slug\)\) notFound\(\);/.test(foglia) && /SEO_CMS_PUBBLICO === "1"/.test(pubblico) && /if \(!indice\.pubblicati\.some\(\(p\) => p\.url === url\)\) return \{ stato: "inesistente" \};/.test(pubblico));

// ───── Livello HTTP (facoltativo): --base=http://localhost:3120 [--anteprima] su un server `next start` ─────
// Senza --anteprima: build normale, ogni scheda non pubblicata deve rispondere 404 e non comparire in sitemap né nel piè di pagina.
// Con --anteprima: build fatta con OMNIA_SEO_ANTEPRIMA_BOZZE=1, le schede rispondono 200 ma sempre con noindex.
function chiedi(base: string, percorso: string): Promise<{ status: number; corpo: string }> {
  const u = new URL(base);
  return new Promise((risolvi, rifiuta) => {
    const req = nodeHttp.request({ hostname: u.hostname, port: u.port, path: percorso, method: "GET", headers: { host: "omnia-ai.it" } }, (res) => {
      const pezzi: Buffer[] = [];
      res.on("data", (c: Buffer) => pezzi.push(c));
      res.on("end", () => risolvi({ status: res.statusCode ?? 0, corpo: Buffer.concat(pezzi).toString("utf8") }));
    });
    req.on("error", rifiuta);
    req.end();
  });
}

async function http(base: string, anteprima: boolean) {
  console.log(`--- HTTP su ${base} (${anteprima ? "anteprima delle bozze" : "build normale"}) ---`);
  const sitemap = (await chiedi(base, "/sitemap.xml")).corpo;
  const home = (await chiedi(base, "/")).corpo;
  for (const s of REGISTRO.filter((x) => x.stato !== "pubblicata")) {
    const r = await chiedi(base, s.url);
    atteso(`${s.url}: mai in sitemap`, !sitemap.includes(`https://omnia-ai.it${s.url}<`));
    if (!anteprima) {
      atteso(`${s.url}: 404 finché non è pubblicata`, r.status === 404, r.status);
      atteso(`${s.url}: nessun collegamento nel piè di pagina della home`, !home.includes(`href="${s.url}"`));
      continue;
    }
    const h = r.corpo;
    atteso(`${s.url}: 200 in anteprima`, r.status === 200, r.status);
    atteso(`${s.url}: noindex in anteprima`, /<meta name="robots" content="noindex, nofollow"/.test(h));
    atteso(`${s.url}: canonical sul suo url`, h.includes(`<link rel="canonical" href="https://omnia-ai.it${s.url}"`));
    atteso(`${s.url}: un solo H1, uguale alla scheda`, (h.match(/<h1[\s>]/g) ?? []).length === 1 && h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').includes(`>${s.h1}</h1>`), s.h1);
    atteso(`${s.url}: title della scheda`, h.replace(/&#x27;/g, "'").includes(`<title>${s.title}</title>`), s.title);
    atteso(`${s.url}: briciole e dati strutturati (BreadcrumbList)`, /class="omnia-seo-briciole"/.test(h) && /"@type":"BreadcrumbList"/.test(h));
    atteso(`${s.url}: og:image e twitter:card`, /property="og:image"/.test(h) && /name="twitter:card" content="summary_large_image"/.test(h));
    for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      let valido = false;
      try {
        valido = Array.isArray(JSON.parse(m[1])["@graph"]);
      } catch {
        valido = false;
      }
      atteso(`${s.url}: JSON-LD valido`, valido);
    }
    for (const link of new Set([...h.matchAll(/href="(\/[^"#?]*)"/g)].map((x) => x[1]).filter((x) => !x.startsWith("/_next/") && !/\.[a-z0-9]{2,5}$/i.test(x) && !x.startsWith("/site-omnia-ai/")))) {
      const l = await chiedi(base, link);
      atteso(`${s.url}: collegamento ${link} funzionante`, l.status === 200 || l.status === 307 || l.status === 308, l.status);
    }
  }
}

async function main() {
  const base = process.argv.find((a) => a.startsWith("--base="))?.slice(7);
  if (base) await http(base.replace(/\/$/, ""), process.argv.includes("--anteprima"));
  console.log(`\n${ok} controlli superati · ${errori.length} errori bloccanti · ${avvisi.length} avvisi · ${suggerimenti.length} suggerimenti editoriali`);
  for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
  for (const a of avvisi) console.log(`  ! avviso: ${a}`);
  for (const s of suggerimenti) console.log(`  · suggerimento: ${s}`);
  process.exit(errori.length === 0 ? 0 : 1);
}
void main();
