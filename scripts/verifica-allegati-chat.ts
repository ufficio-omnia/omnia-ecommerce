// Autotest degli allegati della chat di gara (caso SMAC MULTISERVIZI, 31/12/2026):
//  1. un messaggio con soli allegati faceva fallire la risposta («Non sono riuscito a completare la richiesta»): la
//     ricerca degli estratti partiva da un testo vuoto e Voyage lo rifiuta (400);
//  2. più PDF insieme superavano i 4,5 MB per richiesta di Vercel e la pagina si rompeva («This page couldn't load»):
//     ora il browser carica i file nel bucket con un URL firmato e alla Server Action arrivano solo i percorsi;
//  3. tanti file grandi non devono superare il tetto della richiesta al modello (32 MB): oltre, i PDF vanno come testo.
// Gratuito, nessun database né rete: gira nel livello 1, quindi in prebuild.
import fs from "fs";
import path from "path";
import { PDFDocument } from "pdf-lib";
import { MAX_ALLEGATI_PER_MESSAGGIO } from "../src/lib/attachment-text";
import {
  LIMITE_BYTE_NATIVI_PER_MESSAGGIO,
  LIMITE_CARATTERI_TESTO_ALLEGATO,
  LIMITE_PAGINE_PDF_NATIVE,
  contenutoMessaggioSoloAllegati,
  erroreAllegati,
  leggiAllegatiCaricati,
  modoInvioAllegato,
  percorsoAllegatoValido,
  percorsoNuovoAllegato,
  testoAllegatoPerModello,
  testoPerRicerca,
} from "../src/lib/allegati-chat";
import { contaPaginePdf } from "../src/lib/document-text";

const fallimenti: string[] = [];
function atteso(nome: string, ok: boolean, dettaglio = "") {
  console.log(`${ok ? "ok    " : "FALLITO"} ${nome}${ok ? "" : ` — ${dettaglio}`}`);
  if (!ok) fallimenti.push(nome);
}
function uguale<T>(nome: string, ottenuto: T, previsto: T) {
  atteso(nome, JSON.stringify(ottenuto) === JSON.stringify(previsto), `ottenuto ${JSON.stringify(ottenuto)}, previsto ${JSON.stringify(previsto)}`);
}
const leggi = (relativo: string) => fs.readFileSync(path.join(__dirname, "..", relativo), "utf-8").replace(/\r\n/g, "\n");
const corpo = (sorgente: string, da: string, a?: string) => {
  const i = sorgente.indexOf(da);
  if (i === -1) return "";
  const f = a ? sorgente.indexOf(a, i + da.length) : -1;
  return sorgente.slice(i, f === -1 ? undefined : f);
};
const MB = 1024 * 1024;
const GARA = "ae9fb2bb-0000-4000-8000-000000000001";
const ALTRA = "bbbbbbbb-0000-4000-8000-000000000002";

async function main() {
  console.log("--- Controlli sui file (prima del caricamento e all'invio) ---");
  uguale("quattro file ammessi (2 PDF, 1 immagine, 1 Word)", erroreAllegati([
    { nome: "2. UNI EN ISO 14001_2015.pdf", dimensione: 3 * MB },
    { nome: "13. Attestato ALBO NAZIONALE.pdf", dimensione: 4 * MB },
    { nome: "Direttore Gestori Ambientali.jpg", dimensione: 2 * MB },
    { nome: "MISURE PER IL CONTENIMENTO DEGLI IMPATTI AMBIENTALI DEL SERVIZIO.docx", dimensione: 80_000 },
  ]), null);
  atteso("oltre il numero massimo: rifiutato", (erroreAllegati(Array.from({ length: MAX_ALLEGATI_PER_MESSAGGIO + 1 }, (_, i) => ({ nome: `f${i}.pdf`, dimensione: 1000 }))) ?? "").includes("al massimo"));
  atteso("formato non supportato: rifiutato", (erroreAllegati([{ nome: "archivio.zip", dimensione: 1000 }]) ?? "").startsWith("Formato non supportato"));
  atteso("PDF oltre 20 MB: rifiutato", (erroreAllegati([{ nome: "grande.pdf", dimensione: 21 * MB }]) ?? "").includes("20MB"));
  atteso("immagine oltre 5 MB: rifiutata", (erroreAllegati([{ nome: "foto.png", dimensione: 6 * MB }]) ?? "").includes("5MB"));
  atteso("file vuoto o dimensione non valida: rifiutato", erroreAllegati([{ nome: "a.pdf", dimensione: 0 }]) !== null && erroreAllegati([{ nome: "a.pdf", dimensione: Number.NaN }]) !== null);

  console.log("--- Percorsi nel bucket ---");
  const nomiStrani = ["CERTIFICAZIONI DI QUALITA'.docx", "àèìòù perché.pdf", "..pdf", "a..b...c.xlsx", "   .png", "/etc/passwd.pdf", "..\\..\\x.pdf"];
  for (const nome of nomiStrani) {
    const p = percorsoNuovoAllegato(GARA, 0, nome, 1798719505582);
    atteso(`percorso nuovo valido per «${nome}» (${p})`, percorsoAllegatoValido(GARA, p) && p.startsWith(`${GARA}/chat-allegati/1798719505582-0-`));
  }
  atteso("percorso di un'altra gara: rifiutato", !percorsoAllegatoValido(GARA, percorsoNuovoAllegato(ALTRA, 0, "a.pdf")));
  atteso("risalita di cartella: rifiutata", !percorsoAllegatoValido(GARA, `${GARA}/chat-allegati/../documento.pdf`) && !percorsoAllegatoValido(GARA, `${GARA}/chat-allegati/..`));
  atteso("sottocartella o barra rovesciata: rifiutate", !percorsoAllegatoValido(GARA, `${GARA}/chat-allegati/x/a.pdf`) && !percorsoAllegatoValido(GARA, `${GARA}/chat-allegati/a\\b.pdf`));
  atteso("fuori dalla cartella allegati: rifiutato", !percorsoAllegatoValido(GARA, `${GARA}/relazione.docx`) && !percorsoAllegatoValido(GARA, `${GARA}/chat-allegati/`));
  atteso("valore non stringa o gara vuota: rifiutati", !percorsoAllegatoValido(GARA, 42) && !percorsoAllegatoValido("", `/chat-allegati/a.pdf`));

  console.log("--- Il campo «allegatiCaricati» mandato dal browser ---");
  const buono = JSON.stringify([{ percorso: percorsoNuovoAllegato(GARA, 0, "a.pdf"), nome: "a.pdf", tipo: "application/pdf" }]);
  const letto = leggiAllegatiCaricati(GARA, buono);
  atteso("voce valida letta", Array.isArray(letto) && letto.length === 1 && letto[0].nome === "a.pdf");
  uguale("campo assente: nessun allegato", leggiAllegatiCaricati(GARA, null), []);
  atteso("JSON rotto: errore", !Array.isArray(leggiAllegatiCaricati(GARA, "{rotto")));
  atteso("non una lista: errore", !Array.isArray(leggiAllegatiCaricati(GARA, JSON.stringify({ percorso: "x" }))));
  atteso("percorso di un'altra gara: errore", !Array.isArray(leggiAllegatiCaricati(GARA, JSON.stringify([{ percorso: percorsoNuovoAllegato(ALTRA, 0, "a.pdf"), nome: "a.pdf" }]))));
  atteso("nome mancante: errore", !Array.isArray(leggiAllegatiCaricati(GARA, JSON.stringify([{ percorso: percorsoNuovoAllegato(GARA, 0, "a.pdf"), nome: " " }]))));
  atteso("troppi allegati: errore", !Array.isArray(leggiAllegatiCaricati(GARA, JSON.stringify(Array.from({ length: MAX_ALLEGATI_PER_MESSAGGIO + 1 }, (_, i) => ({ percorso: percorsoNuovoAllegato(GARA, i, "a.pdf"), nome: "a.pdf" }))))));

  console.log("--- Messaggio con soli allegati ---");
  const ricerca = testoPerRicerca("", ["MISURE PER IL CONTENIMENTO DEGLI IMPATTI AMBIENTALI DEL SERVIZIO.docx"], "Servizio di pulizia");
  atteso("senza testo si cerca con il nome del file (mai una stringa vuota)", ricerca === "MISURE PER IL CONTENIMENTO DEGLI IMPATTI AMBIENTALI DEL SERVIZIO", ricerca);
  uguale("con il testo si cerca col testo", testoPerRicerca("  Elabora Criterio 6.1 ", ["a.pdf"], "x"), "Elabora Criterio 6.1");
  uguale("senza testo né nomi: titolo della gara", testoPerRicerca("", [], "Servizio di pulizia"), "Servizio di pulizia");
  atteso("senza nulla: comunque un testo non vuoto", testoPerRicerca("", [], null).trim().length > 0);
  uguale("il messaggio salvato dice quali file", contenutoMessaggioSoloAllegati(["a.pdf", "b.docx"]), "[Allegati: a.pdf, b.docx]");

  console.log("--- Tetto di ciò che va al modello come documento ---");
  uguale("un PDF al limite (20 MB) da solo resta documento", modoInvioAllegato({ categoria: "pdf", byte: 20 * MB, pagine: 30, byteUsati: 0, pagineUsate: 0 }), "nativo");
  uguale("un secondo PDF che sfora i byte va come testo", modoInvioAllegato({ categoria: "pdf", byte: 5 * MB, pagine: 3, byteUsati: 18 * MB, pagineUsate: 30 }), "testo");
  uguale("un PDF che sfora le pagine va come testo", modoInvioAllegato({ categoria: "pdf", byte: MB, pagine: 60, byteUsati: 0, pagineUsate: LIMITE_PAGINE_PDF_NATIVE - 50 }), "testo");
  uguale("un PDF dalle pagine sconosciute resta documento se ci sta nei byte", modoInvioAllegato({ categoria: "pdf", byte: MB, pagine: null, byteUsati: 0, pagineUsate: 0 }), "nativo");
  uguale("un'immagine che sfora i byte resta fuori (con una nota)", modoInvioAllegato({ categoria: "immagine", byte: 4 * MB, pagine: null, byteUsati: 17 * MB, pagineUsate: 0 }), "escluso");
  uguale("Word ed Excel vanno sempre come testo", [modoInvioAllegato({ categoria: "word", byte: MB, pagine: null, byteUsati: 0, pagineUsate: 0 }), modoInvioAllegato({ categoria: "excel", byte: MB, pagine: null, byteUsati: 0, pagineUsate: 0 })], ["testo", "testo"]);
  // Il caso peggiore ammesso: 5 PDF da 20 MB. Ciò che va come documento non supera mai il tetto, e il tetto in base64 sta sotto i 32 MB dell'API.
  let byte = 0;
  let pagine = 0;
  for (let i = 0; i < MAX_ALLEGATI_PER_MESSAGGIO; i++) {
    if (modoInvioAllegato({ categoria: "pdf", byte: 20 * MB, pagine: 40, byteUsati: byte, pagineUsate: pagine }) === "nativo") {
      byte += 20 * MB;
      pagine += 40;
    }
  }
  atteso("5 PDF da 20 MB: in documento al massimo il tetto", byte <= LIMITE_BYTE_NATIVI_PER_MESSAGGIO && pagine <= LIMITE_PAGINE_PDF_NATIVE, `${byte} byte, ${pagine} pagine`);
  atteso("il tetto in base64 lascia almeno 4 MB sotto i 32 MB della richiesta all'API", Math.ceil((LIMITE_BYTE_NATIVI_PER_MESSAGGIO * 4) / 3) <= 28 * MB);

  console.log("--- Testo degli allegati letti come testo ---");
  atteso("testo normale: intero, con il nome", testoAllegatoPerModello("a.docx", "ciao") === `[Allegato "a.docx"]\nciao`);
  atteso("testo vuoto: lo dice", testoAllegatoPerModello("a.docx", "  ").includes("non contiene testo leggibile"));
  const lungo = testoAllegatoPerModello("norma.pdf", "x".repeat(LIMITE_CARATTERI_TESTO_ALLEGATO + 10));
  atteso("testo lunghissimo: tagliato DICHIARANDOLO", lungo.includes("ATTENZIONE") && lungo.length < LIMITE_CARATTERI_TESTO_ALLEGATO + 500);

  console.log("--- Pagine di un PDF vero (pdf-lib) ---");
  const doc = await PDFDocument.create();
  doc.addPage();
  doc.addPage();
  doc.addPage();
  const pdf = Buffer.from(await doc.save());
  const primaDelConteggio = pdf.toString("base64");
  uguale("tre pagine contate", await contaPaginePdf(pdf), 3);
  atteso("il buffer resta intatto dopo il conteggio (serve ancora per il modello)", pdf.length > 0 && pdf.toString("base64") === primaDelConteggio);
  uguale("un file che non è un PDF: null, nessuna eccezione", await contaPaginePdf(Buffer.from("non sono un pdf")), null);

  console.log("--- Il collegamento nel codice (controlli sul sorgente) ---");
  const chat = leggi("src/app/actions/gara-chat.ts");
  const prepara = corpo(chat, "export async function preparaAllegatiChat", "export async function sendGaraMessage");
  atteso("preparaAllegatiChat: guardia dell'account, accesso, gara del cliente e diritto PRIMA degli URL firmati",
    ["await richiediAccountAzione()", "accessoNegatoPerAccount(", 'from("gare").select("id")', "dirittoGaraPerAccount(", "createSignedUploadUrl("]
      .map((s) => prepara.indexOf(s))
      .every((v, i, a) => v !== -1 && (i === 0 || v > a[i - 1])));
  atteso("preparaAllegatiChat: controlla numero, formato e dimensione", prepara.includes("erroreAllegati(dichiarati)"));
  atteso("preparaAllegatiChat: URL firmato senza sovrascrittura (niente upsert)", !/createSignedUploadUrl\([^)]*upsert/.test(prepara));
  const invio = corpo(chat, "export async function sendGaraMessage");
  atteso("sendGaraMessage: legge i percorsi caricati validandoli", invio.includes('leggiAllegatiCaricati(garaId, formData.get("allegatiCaricati"))'));
  atteso("sendGaraMessage: scarica i file dal bucket solo DOPO gara e diritto, e prima di salvare il messaggio",
    invio.indexOf("dirittoGaraPerAccount(") !== -1 && invio.indexOf("dirittoGaraPerAccount(") < invio.indexOf(".download(a.percorso)") && invio.indexOf(".download(a.percorso)") < invio.indexOf('.from("gara_messaggi")\n    .insert('));
  atteso("sendGaraMessage: dimensioni vere controllate sui file scaricati", invio.includes("erroreAllegati(allegati.map((a) => ({ nome: a.nome, dimensione: a.buffer.length })))"));
  atteso("sendGaraMessage: la ricerca non parte mai da un testo vuoto", invio.includes("arricchisciQueryRicerca(testoPerRicerca(messaggio, nomiAllegati, gara.titolo), gara)") && !invio.includes("arricchisciQueryRicerca(messaggio, gara)"));
  atteso("sendGaraMessage: il messaggio con soli allegati dice quali file", invio.includes("messaggio || contenutoMessaggioSoloAllegati(nomiAllegati)"));
  atteso("sendGaraMessage: PDF e immagini passano dal tetto del messaggio", invio.includes("modoInvioAllegato({") && invio.includes('modo === "nativo"') && invio.includes('modo === "escluso"'));
  atteso("sendGaraMessage: i file nella richiesta (pagine vecchie) si caricano ancora", invio.includes("if (!filePath) {") && invio.includes("percorsoNuovoAllegato(garaId, indice, nome)"));

  const vista = leggi("src/app/site-omnia-ai/dashboard/omnia-ai/gare/[id]/chat-section.tsx");
  atteso("vista: i file non viaggiano nella richiesta della Server Action", vista.includes('formData.delete("allegati")') && vista.includes('formData.set("allegatiCaricati"'));
  atteso("vista: caricamento diretto con URL firmato", vista.includes("preparaAllegatiChat(") && vista.includes(".uploadToSignedUrl(percorso, token, f"));
  atteso("vista: i file si leggono dal riferimento, non dal campo azzerato da React", vista.includes("const file = fileDaInviareRef.current.filter"));
  atteso("vista: un errore di rete diventa un messaggio, non la pagina d'errore", /catch \(err\) \{[\s\S]{0,800}return \{ error: "Invio non riuscito/.test(vista));
  atteso("vista: i segnali di Next proseguono", vista.includes('.startsWith("NEXT_")) throw err;'));

  if (fallimenti.length > 0) {
    console.log(`\n${fallimenti.length} controlli falliti:`);
    for (const f of fallimenti) console.log(`- ${f}`);
    process.exit(1);
  }
  console.log("\nTutti i controlli sugli allegati della chat sono superati.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
