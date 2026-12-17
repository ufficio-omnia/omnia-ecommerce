import fs from "fs";
import path from "path";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { aCapo } from "./accessi-dati-pdf";
import { dataOraItaliana, durataLeggibile } from "@/lib/demo-promemoria/calcoli";
import { ETICHETTA_FONTE, ETICHETTA_TIPO_EVIDENZA, cinqueComunicazioni, sistemaDi, statoDichiarato } from "@/lib/demo-promemoria/presentazione";
import { ETICHETTA_ESITO, ETICHETTA_LIVELLO, ETICHETTA_TIPO, NUMERO_COMUNICAZIONE, type Appuntamento, type Comunicazione, type EventoRegistro, type Evidenza } from "@/lib/demo-promemoria/tipi";

// Gestione Demo — PDF «Registro comunicazioni – Demo OMNIA AI», generato dal server (una prenotazione o un periodo). Stessi testi della
// console (presentazione.ts): nessuno stato dice più di quanto provi l'evidenza, la conferma Google senza prova è dichiarata come tale,
// le evidenze manuali sono marcate con autore, data e provenienza, le simulazioni e le prove sono dichiarate. A4 orizzontale, tabelle
// disegnate a mano con l'intestazione ripetuta a ogni pagina, font Liberation Sans incorporato (accenti, «», –).

const PAGINA = { larghezza: 841.89, altezza: 595.28 };
const MARGINE = 36;
const LARGHEZZA = PAGINA.larghezza - 2 * MARGINE;
const FONDO = 46;
const TESTO = rgb(0.09, 0.09, 0.11);
const FIOCO = rgb(0.38, 0.38, 0.43);
const LINEA = rgb(0.8, 0.8, 0.84);
const FONDO_TESTA = rgb(0.95, 0.95, 0.97);
const ACCENTO = rgb(0.19, 0.62, 0.45);
const INTERLINEA = 1.3;
const PAD = 4;

type Font = { regolare: PDFFont; grassetto: PDFFont };
type Colonna = { titolo: string; quota: number };

export type BloccoRegistro = { appuntamento: Appuntamento; comunicazioni: Comunicazione[]; eventi: EventoRegistro[]; evidenze: Evidenza[] };
export type DatiRegistroPdf = { ambito: string; generatoIl: Date; operatore: string; blocchi: BloccoRegistro[]; prove: Comunicazione[] };

let risorse: { regolare: Uint8Array; grassetto: Uint8Array; logo: Uint8Array | null } | null = null;
function leggiRisorse() {
  if (!risorse) {
    const fonts = path.join(process.cwd(), "src", "assets", "fonts");
    let logo: Uint8Array | null = null;
    try {
      logo = fs.readFileSync(path.join(process.cwd(), "public", "site-omnia-ai", "logo.png"));
    } catch {
      logo = null; // senza logo il documento resta valido
    }
    risorse = { regolare: fs.readFileSync(path.join(fonts, "LiberationSans-Regular.ttf")), grassetto: fs.readFileSync(path.join(fonts, "LiberationSans-Bold.ttf")), logo };
  }
  return risorse;
}

const o = (iso: string | null) => (iso ? dataOraItaliana(iso, true) : "—");

export const LEGENDA_REGISTRO: string[] = [
  "01 – La conferma della prenotazione è inviata da Google Calendar, non da OMNIA: OMNIA non ne possiede una copia. Senza una prova (registro di audit Google Workspace o evidenza caricata a mano) è dichiarata «Conferma gestita da Google Calendar – evidenza di invio non disponibile».",
  "02–05 – Promemoria inviati da OMNIA AI tramite Resend. «Accettata» = Resend ha accettato la richiesta (non prova l'invio); «inviata» = Resend ha registrato l'invio; «consegnata» = il server di posta del destinatario ha accettato il messaggio (non prova la lettura). Aperture e clic non sono tracciati.",
  "«Programmata» indica solo una pianificazione: non è mai una prova di invio. «Simulata» (DRY RUN) = nessuna email trasmessa. «Incerta» = esito della richiesta sconosciuto, da verificare nel pannello del provider.",
  "Livelli di evidenza, dal più forte: evento firmato del provider (webhook Resend), registro del provider, registro di audit Google Workspace, risposta dell'API all'invio, evidenza caricata manualmente (dichiarata come tale, con autore, data e provenienza).",
  "Gli identificativi mostrati sono quelli dei provider: ID email Resend e Message-ID. Non sono mai identificativi interni del database né l'ID dell'evento di Google Calendar.",
];

export async function creaPdfRegistro(d: DatiRegistroPdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const r = leggiRisorse();
  const f: Font = { regolare: await pdf.embedFont(r.regolare, { subset: true }), grassetto: await pdf.embedFont(r.grassetto, { subset: true }) };
  let logo: PDFImage | null = null;
  if (r.logo) {
    try {
      logo = await pdf.embedPng(r.logo);
    } catch {
      logo = null;
    }
  }
  pdf.setTitle("Registro comunicazioni – Demo OMNIA AI");
  pdf.setAuthor("Omnia Consulting SRLS — OMNIA AI");
  pdf.setLanguage("it-IT");
  pdf.setCreationDate(d.generatoIl);

  const pagine: PDFPage[] = [];
  let pagina!: PDFPage;
  let y = 0;
  const nuovaPagina = () => {
    pagina = pdf.addPage([PAGINA.larghezza, PAGINA.altezza]);
    pagine.push(pagina);
    y = PAGINA.altezza - MARGINE;
  };
  const spazio = (h: number) => {
    if (y - h < FONDO) nuovaPagina();
  };
  const paragrafo = (t: string, size: number, font: PDFFont, colore = TESTO, larghezza = LARGHEZZA, x = MARGINE) => {
    for (const riga of aCapo(t, font, size, larghezza)) {
      spazio(size * INTERLINEA);
      y -= size;
      pagina.drawText(riga, { x, y, size, font, color: colore });
      y -= size * (INTERLINEA - 1);
    }
  };

  const tabella = (colonne: Colonna[], righe: string[][], size = 7.8) => {
    const larghezze = colonne.map((c) => c.quota * LARGHEZZA);
    const disegna = (celle: string[], testa: boolean) => {
      const font = testa ? f.grassetto : f.regolare;
      const s = testa ? 6.8 : size;
      const linee = celle.map((c, i) => aCapo(c, font, s, larghezze[i] - 2 * PAD));
      const h = Math.max(...linee.map((l) => l.length)) * s * INTERLINEA + 2 * PAD;
      if (y - h < FONDO) {
        nuovaPagina();
        if (!testa) disegna(colonne.map((c) => c.titolo), true);
      }
      if (testa) pagina.drawRectangle({ x: MARGINE, y: y - h, width: LARGHEZZA, height: h, color: FONDO_TESTA });
      let x = MARGINE;
      linee.forEach((l, i) => {
        let yc = y - PAD;
        for (const riga of l) {
          yc -= s;
          pagina.drawText(riga, { x: x + PAD, y: yc, size: s, font, color: testa ? FIOCO : TESTO });
          yc -= s * (INTERLINEA - 1);
        }
        x += larghezze[i];
      });
      y -= h;
      pagina.drawLine({ start: { x: MARGINE, y }, end: { x: MARGINE + LARGHEZZA, y }, thickness: 0.5, color: LINEA });
    };
    spazio(40);
    pagina.drawLine({ start: { x: MARGINE, y }, end: { x: MARGINE + LARGHEZZA, y }, thickness: 0.5, color: LINEA });
    disegna(colonne.map((c) => c.titolo), true);
    for (const riga of righe) disegna(riga, false);
    y -= 10;
  };

  nuovaPagina();
  // Testata con il logo
  if (logo) pagina.drawImage(logo, { x: MARGINE, y: y - 30, width: 30, height: 30 });
  const xTitolo = MARGINE + (logo ? 40 : 0);
  pagina.drawText("Registro comunicazioni – Demo OMNIA AI", { x: xTitolo, y: y - 17, size: 16, font: f.grassetto, color: TESTO });
  pagina.drawText("OMNIA AI · Omnia Consulting SRLS", { x: xTitolo, y: y - 29, size: 8, font: f.regolare, color: ACCENTO });
  y -= 44;
  paragrafo(`Ambito: ${d.ambito} · Generato il ${dataOraItaliana(d.generatoIl.toISOString(), true)} (ora italiana) da ${d.operatore} · ${d.blocchi.length} ${d.blocchi.length === 1 ? "prenotazione" : "prenotazioni"}`, 8.5, f.regolare, FIOCO);
  y -= 8;

  for (const b of d.blocchi) {
    const a = b.appuntamento;
    spazio(120);
    y -= 4;
    pagina.drawRectangle({ x: MARGINE, y: y - 15, width: 3, height: 13, color: ACCENTO });
    paragrafo(`Demo del ${dataOraItaliana(a.inizio)} (ora italiana)`, 11.5, f.grassetto, TESTO, LARGHEZZA - 10, MARGINE + 8);
    const dati = [
      `Stato: ${a.stato === "annullato" ? "annullata su Google Calendar" : "confermata su Google Calendar"}`,
      `Versione corrente: ${a.versione}`,
      `Durata: ${durataLeggibile(a.durataMinuti) ?? "—"}`,
      `Destinatario: ${a.destinatarioEmail ?? a.problemaDestinatario ?? "—"}`,
      `Link Meet dell'evento: ${a.meetLink ?? a.problemaMeet ?? "—"}`,
      `Prenotata il: ${o(a.prenotatoIl)}`,
      `Esito commerciale (manuale): ${ETICHETTA_ESITO[a.esitoCommerciale]}`,
      a.origine === "storico" ? "Dato storico: acquisito dopo l'appuntamento, nessun promemoria" : "",
      a.prova ? "PROVA: prenotazione di collaudo con indirizzo autorizzato" : "",
    ].filter(Boolean);
    paragrafo(dati.join(" · "), 8, f.regolare, FIOCO, LARGHEZZA - 10, MARGINE + 8);
    y -= 6;

    const cinque = cinqueComunicazioni(a, b.comunicazioni);
    tabella(
      [
        { titolo: "N.", quota: 0.035 },
        { titolo: "COMUNICAZIONE", quota: 0.11 },
        { titolo: "SISTEMA", quota: 0.09 },
        { titolo: "STATO", quota: 0.19 },
        { titolo: "EVIDENZA", quota: 0.13 },
        { titolo: "PROGRAMMATA / ACCETTATA", quota: 0.11 },
        { titolo: "INVIO / CONSEGNA REGISTRATI", quota: 0.11 },
        { titolo: "ID EMAIL RESEND · MESSAGE-ID", quota: 0.225 },
      ],
      cinque.map((x) => {
        const c = x.corrente;
        if (!c) return [x.numero, x.etichetta, "—", "non registrata", "—", "—", "—", "—"];
        const note = [c.simulata ? "SIMULATA (nessuna email trasmessa)" : "", c.motivo ?? "", c.ultimoErrore ?? ""].filter(Boolean).join(" · ");
        return [
          x.numero,
          `${x.etichetta}${c.versione > 1 ? ` (versione ${c.versione})` : ""}`,
          sistemaDi(c),
          `${statoDichiarato(c)}${note ? ` — ${note}` : ""}`,
          ETICHETTA_LIVELLO[c.livelloEvidenza],
          c.tipo === "conferma_google" ? "—" : `${o(c.programmataPer)}${c.accettataIl ? ` / ${o(c.accettataIl)}` : ""}`,
          c.tipo === "conferma_google" ? (c.inviataIl ? `notifica: ${o(c.inviataIl)}` : "—") : `${c.inviataIl ? `invio: ${o(c.inviataIl)}` : "invio: —"} · ${c.consegnataIl ? `consegna: ${o(c.consegnataIl)}` : "consegna: —"}`,
          c.tipo === "conferma_google" ? "Email di Google: nessun identificativo OMNIA" : `${c.resendId ?? "nessun ID Resend"} · ${c.messageId ?? "Message-ID non comunicato"}`,
        ];
      }),
    );

    const precedenti = cinque.flatMap((x) => x.precedenti);
    if (precedenti.length > 0) {
      paragrafo("Versioni precedenti (appuntamento modificato: le comunicazioni delle versioni superate restano nel registro)", 8, f.grassetto, FIOCO);
      tabella(
        [
          { titolo: "N.", quota: 0.05 },
          { titolo: "COMUNICAZIONE", quota: 0.2 },
          { titolo: "VERSIONE", quota: 0.08 },
          { titolo: "STATO", quota: 0.42 },
          { titolo: "ID EMAIL RESEND", quota: 0.25 },
        ],
        precedenti.map((c) => [NUMERO_COMUNICAZIONE[c.tipo], ETICHETTA_TIPO[c.tipo], String(c.versione), `${statoDichiarato(c)}${c.motivo ? ` — ${c.motivo}` : ""}`, c.resendId ?? "—"]),
      );
    }

    if (b.evidenze.length > 0) {
      paragrafo("Evidenze caricate manualmente (dichiarate come tali)", 8, f.grassetto, FIOCO);
      tabella(
        [
          { titolo: "N.", quota: 0.05 },
          { titolo: "TIPO", quota: 0.1 },
          { titolo: "DESCRIZIONE", quota: 0.25 },
          { titolo: "PROVENIENZA", quota: 0.2 },
          { titolo: "CARICATA DA / IL", quota: 0.17 },
          { titolo: "IDENTIFICATIVO · SHA-256", quota: 0.23 },
        ],
        b.evidenze.map((e) => {
          const c = b.comunicazioni.find((x) => x.id === e.comunicazioneId);
          return [c ? NUMERO_COMUNICAZIONE[c.tipo] : "—", `${ETICHETTA_TIPO_EVIDENZA[e.tipo]} (manuale)`, e.descrizione, e.provenienza, `${e.caricataDaEmail} · ${o(e.caricataIl)}`, [e.identificativoMessaggio, e.nomeFile, e.sha256].filter(Boolean).join(" · ")];
        }),
      );
    }

    const eventi = b.eventi;
    if (eventi.length > 0) {
      paragrafo("Eventi registrati (provider, Google Calendar, sistema e amministratore)", 8, f.grassetto, FIOCO);
      tabella(
        [
          { titolo: "DATA E ORA (ITALIANA)", quota: 0.15 },
          { titolo: "N.", quota: 0.05 },
          { titolo: "FONTE", quota: 0.2 },
          { titolo: "EVENTO", quota: 0.2 },
          { titolo: "IDENTIFICATIVO ESTERNO", quota: 0.4 },
        ],
        eventi.slice(0, 200).map((e) => {
          const c = b.comunicazioni.find((x) => x.id === e.comunicazioneId);
          return [o(e.occorsoIl), c ? NUMERO_COMUNICAZIONE[c.tipo] : "—", ETICHETTA_FONTE[e.fonte], e.tipo, e.idEsterno ?? "—"];
        }),
      );
    }
    y -= 6;
  }

  if (d.prove.length > 0) {
    paragrafo("Invii di prova dei modelli (separati dai dati reali, dati di esempio)", 10, f.grassetto);
    y -= 4;
    tabella(
      [
        { titolo: "CREATA IL", quota: 0.15 },
        { titolo: "MODELLO", quota: 0.15 },
        { titolo: "DESTINATARIO AUTORIZZATO", quota: 0.22 },
        { titolo: "STATO", quota: 0.26 },
        { titolo: "ID EMAIL RESEND", quota: 0.22 },
      ],
      d.prove.map((c) => [o(c.creataIl), ETICHETTA_TIPO[c.tipo], c.destinatarioEmail ?? "—", statoDichiarato(c), c.resendId ?? "—"]),
    );
  }

  y -= 6;
  paragrafo("Come leggere questo registro", 9, f.grassetto);
  y -= 2;
  for (const voce of LEGENDA_REGISTRO) {
    paragrafo(`• ${voce}`, 7.6, f.regolare, FIOCO);
    y -= 2;
  }

  const piede = `Registro comunicazioni – Demo OMNIA AI · ${d.ambito} · generato il ${dataOraItaliana(d.generatoIl.toISOString(), true)}`.slice(0, 160);
  pagine.forEach((p, i) => {
    p.drawText(piede, { x: MARGINE, y: 22, size: 7, font: f.regolare, color: FIOCO });
    const numero = `Pagina ${i + 1} di ${pagine.length}`;
    p.drawText(numero, { x: PAGINA.larghezza - MARGINE - f.regolare.widthOfTextAtSize(numero, 7), y: 22, size: 7, font: f.regolare, color: FIOCO });
  });
  return pdf.save();
}
