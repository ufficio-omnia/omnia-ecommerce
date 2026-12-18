import { dataItaliana, durataLeggibile, giornoRoma, meetValido, oraItaliana, primoNome } from "./calcoli";
import type { TipoPromemoria } from "./tipi";

// Gestione Demo — i quattro promemoria (24 ore, 12 ore, 3 ore, 15 minuti). Funzioni PURE: le usano l'invio, l'anteprima della console e
// i test. Testi della specifica (sezione 7), con i dati obbligatori della sezione 6 in ogni email: data, ora, durata (se nota), link
// Google Meet originale sia nel pulsante «PARTECIPA ALLA DEMO» sia in chiaro, recapiti già pubblicati, firma «Il team OMNIA AI».
//
// Compatibilità (stesse regole della newsletter, src/lib/newsletter/template.ts, che qui NON si modifica): impaginazione a tabelle,
// stili in linea, larghezza massima 600 px, pulsante «a prova di Outlook» (cella con bgcolor + VML), nessun JavaScript, schema chiaro,
// prosa giustificata. Ogni testo variabile è neutralizzato; il link passa solo se è un indirizzo https di meet.google.com.

export const MITTENTE_PROMEMORIA = "OMNIA AI <noreply@omniaitalia.com>";
export const RISPONDI_A_PREDEFINITO = "info@omniaitalia.com";
export const LOGO_URL = "https://omnia-ai.it/site-omnia-ai/logo.png";
const SITO_URL = "https://omnia-ai.it";
const PRIVACY_URL = "https://omnia-ai.it/privacy";
const FIRMA = "Il team OMNIA AI";
const AZIENDA = "OMNIA AI è un prodotto di Omnia Consulting SRLS · P.IVA 02957590819";

const C = {
  fondo: "#eeedf5",
  carta: "#ffffff",
  inchiostro: "#1b1930",
  testo: "#38365a",
  fioco: "#5d5b78",
  viola: "#5b4bd0",
  violaChiaro: "#f1effc",
  verdeLogo: "#4fd1a5",
  notte: "#0b0a16",
  bordo: "#e3e1f0",
  suNotte: "#e9e7f4",
  suNotteFioco: "#a9a6c4",
  avviso: "#fff4d6",
  avvisoBordo: "#f0d58a",
};
const FONT_TITOLI = "'Montserrat', 'Segoe UI', Helvetica, Arial, sans-serif";
const FONT_TESTO = "'Inter', 'Segoe UI', Helvetica, Arial, sans-serif";
const GIUSTIFICATO = "text-align:justify;text-justify:inter-word;-webkit-hyphens:auto;-ms-hyphens:auto;hyphens:auto;";

export type DatiPromemoria = {
  nome: string | null; // nome completo dal calendario, se disponibile
  inizio: string; // ISO UTC
  durataMinuti: number | null;
  meetLink: string;
  // istante previsto dell'invio: decide se «domani» è vero
  invioIl: string;
  // email di PROVA (collaudo, anteprima): fascia evidente e oggetto con «[PROVA]»
  prova?: { motivo: string } | null;
};

export type EmailPromemoria = { oggetto: string; html: string; testo: string; preheader: string };

function esc(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// L'oggetto del promemoria di 24 ore dice «domani» solo se l'appuntamento è davvero il giorno di calendario successivo all'invio (a
// cavallo del cambio d'ora 24 ore reali possono saltare un giorno): altrimenti indica la data.
export function oggettoPromemoria(tipo: TipoPromemoria, d: Pick<DatiPromemoria, "inizio" | "invioIl">): string {
  switch (tipo) {
    case "promemoria_24h": {
      const domani = giornoRoma(Date.parse(d.inizio)) - giornoRoma(Date.parse(d.invioIl)) === 1;
      return domani ? "Ti ricordiamo la demo di OMNIA AI prevista per domani" : `Ti ricordiamo la demo di OMNIA AI prevista per ${dataItaliana(d.inizio)}`;
    }
    case "promemoria_12h":
      return "Mancano 12 ore alla tua demo di OMNIA AI";
    case "promemoria_3h":
      return "Tra 3 ore la tua demo di OMNIA AI";
    case "promemoria_15m":
      return "La tua demo di OMNIA AI inizierà tra 15 minuti";
  }
}

type Corpo = { apertura: string[]; dopoDettagli: string; chiusura: string };

function corpo(tipo: TipoPromemoria): Corpo {
  switch (tipo) {
    case "promemoria_24h":
      return {
        apertura: [
          "ti ricordiamo il tuo appuntamento per la presentazione della piattaforma OMNIA AI.",
          "Durante la demo avrai modo di conoscere le funzionalità della piattaforma dedicate al supporto degli operatori economici e degli uffici gare nella gestione delle procedure di appalto.",
        ],
        dopoDettagli: "Potrai partecipare direttamente attraverso il seguente collegamento:",
        chiusura: "Ti aspettiamo.",
      };
    case "promemoria_12h":
      return {
        apertura: ["ti ricordiamo che il tuo appuntamento con OMNIA AI è previsto tra 12 ore."],
        dopoDettagli: "Di seguito trovi il collegamento per partecipare alla videochiamata.",
        chiusura: "A presto.",
      };
    case "promemoria_3h":
      return {
        apertura: ["mancano 3 ore al nostro appuntamento dedicato alla presentazione di OMNIA AI."],
        dopoDettagli: "Per partecipare alla videochiamata sarà sufficiente utilizzare il seguente collegamento.",
        chiusura: "Ti aspettiamo.",
      };
    case "promemoria_15m":
      return {
        apertura: ["il nostro appuntamento inizierà tra 15 minuti."],
        dopoDettagli: "Puoi accedere alla videochiamata utilizzando il pulsante seguente.",
        chiusura: "A tra poco.",
      };
  }
}

// «Gentile Mario,» con il nome se Google lo fornisce; altrimenti un saluto neutro (il nome non si inventa).
export function saluto(nome: string | null): string {
  const primo = primoNome(nome);
  return primo ? `Gentile ${primo},` : "Buongiorno,";
}

function capitalizza(testo: string): string {
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}

export function righeDettagli(d: Pick<DatiPromemoria, "inizio" | "durataMinuti">): [string, string][] {
  const righe: [string, string][] = [
    ["Data", capitalizza(dataItaliana(d.inizio))],
    ["Orario", `${oraItaliana(d.inizio)} (ora italiana)`],
  ];
  const durata = durataLeggibile(d.durataMinuti);
  if (durata) righe.push(["Durata", durata]);
  return righe;
}

function paragrafo(testo: string): string {
  return `<p style="margin:0 0 16px 0;font-family:${FONT_TESTO};font-size:16px;line-height:1.65;color:${C.testo};${GIUSTIFICATO}">${esc(testo)}</p>`;
}

function pulsanteHtml(url: string): string {
  const u = esc(url);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:6px auto 18px auto;">
<tr><td align="center" bgcolor="${C.viola}" style="background-color:${C.viola};border-radius:10px;">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${u}" style="height:52px;v-text-anchor:middle;width:300px;" arcsize="18%" stroke="f" fillcolor="${C.viola}"><w:anchorlock/><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;letter-spacing:1px;">PARTECIPA ALLA DEMO</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${u}" target="_blank" style="display:inline-block;padding:16px 34px;font-family:${FONT_TITOLI};font-size:16px;font-weight:800;letter-spacing:1.2px;color:#ffffff;text-decoration:none;border-radius:10px;background-color:${C.viola};">PARTECIPA ALLA DEMO</a><!--<![endif]-->
</td></tr></table>`;
}

export function componiPromemoria(tipo: TipoPromemoria, d: DatiPromemoria): EmailPromemoria {
  if (!meetValido(d.meetLink)) throw new Error("link Google Meet non valido: il promemoria non si compone");
  const c = corpo(tipo);
  const prefissoProva = d.prova ? "[PROVA] " : "";
  const oggetto = `${prefissoProva}${oggettoPromemoria(tipo, d)}`;
  const dettagli = righeDettagli(d);
  const preheader = `${dettagli.map(([, v]) => v).join(" · ")} — collegamento Google Meet nella email.`;

  const fasciaProva = d.prova
    ? `<tr><td style="padding:12px 32px;background-color:${C.avviso};border-bottom:1px solid ${C.avvisoBordo};font-family:${FONT_TESTO};font-size:13px;line-height:1.5;color:#5c4400;"><strong>EMAIL DI PROVA</strong> — ${esc(d.prova.motivo)}</td></tr>`
    : "";
  const tabellaDettagli = dettagli
    .map(
      ([etichetta, valore]) =>
        `<tr><td style="padding:7px 18px 7px 0;font-family:${FONT_TITOLI};font-size:11px;letter-spacing:1.4px;font-weight:800;text-transform:uppercase;color:${C.fioco};white-space:nowrap;vertical-align:top;">${esc(etichetta)}</td><td style="padding:7px 0;font-family:${FONT_TESTO};font-size:16px;font-weight:700;color:${C.inchiostro};">${esc(valore)}</td></tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="it" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(oggetto)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
@media only screen and (max-width:620px){
  .pm-pad{padding-left:20px!important;padding-right:20px!important;}
  .pm-titolo{font-size:22px!important;}
}
</style>
</head>
<body style="margin:0;padding:0;background-color:${C.fondo};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${C.fondo};opacity:0;">${esc(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.fondo}" style="background-color:${C.fondo};">
<tr><td align="center" style="padding:24px 10px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:${C.carta};border-radius:12px;overflow:hidden;">
${fasciaProva}
<tr><td bgcolor="${C.notte}" class="pm-pad" style="background-color:${C.notte};padding:22px 36px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle"><img src="${LOGO_URL}" width="34" height="34" alt="OMNIA AI" style="display:block;width:34px;height:34px;border:0;border-radius:6px;"></td>
<td valign="middle" style="padding-left:10px;font-family:${FONT_TITOLI};font-size:16px;font-weight:800;letter-spacing:2px;color:#ffffff;">OMNIA&nbsp;AI</td>
</tr></table>
</td></tr>
<tr><td class="pm-pad" style="padding:34px 36px 8px 36px;">
<p style="margin:0 0 8px 0;font-family:${FONT_TITOLI};font-size:11px;letter-spacing:2.4px;font-weight:800;text-transform:uppercase;color:${C.viola};">Demo OMNIA AI</p>
<h1 class="pm-titolo" style="margin:0 0 22px 0;font-family:${FONT_TITOLI};font-size:24px;line-height:1.25;font-weight:800;color:${C.inchiostro};">${esc(oggettoPromemoria(tipo, d))}</h1>
<p style="margin:0 0 16px 0;font-family:${FONT_TESTO};font-size:16px;line-height:1.65;color:${C.testo};">${esc(saluto(d.nome))}</p>
${c.apertura.map(paragrafo).join("\n")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px 0;"><tr>
<td width="4" style="background-color:${C.viola};font-size:0;line-height:0;">&nbsp;</td>
<td style="background-color:${C.violaChiaro};padding:12px 20px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0">${tabellaDettagli}</table></td>
</tr></table>
${paragrafo(c.dopoDettagli)}
${pulsanteHtml(d.meetLink)}
<p style="margin:0 0 22px 0;font-family:${FONT_TESTO};font-size:13px;line-height:1.6;color:${C.fioco};text-align:center;">Se il pulsante non funziona, copia questo indirizzo nel browser:<br><a href="${esc(d.meetLink)}" target="_blank" style="color:${C.viola};font-weight:600;word-break:break-all;">${esc(d.meetLink)}</a></p>
${paragrafo(c.chiusura)}
<p style="margin:0 0 30px 0;font-family:${FONT_TESTO};font-size:16px;line-height:1.65;color:${C.inchiostro};font-weight:700;">${FIRMA}</p>
</td></tr>
<tr><td bgcolor="${C.notte}" class="pm-pad" style="background-color:${C.notte};padding:24px 36px 28px 36px;font-family:${FONT_TESTO};font-size:12px;line-height:1.7;color:${C.suNotteFioco};">
${esc(AZIENDA)}<br>
<a href="mailto:${RISPONDI_A_PREDEFINITO}" style="color:${C.suNotte};text-decoration:underline;">${RISPONDI_A_PREDEFINITO}</a> &middot; <a href="${SITO_URL}" style="color:${C.suNotte};text-decoration:underline;">omnia-ai.it</a> &middot; <a href="${PRIVACY_URL}" style="color:${C.suNotte};text-decoration:underline;">Privacy</a><br><br>
Ricevi questa email perché hai prenotato una demo di OMNIA AI. Per spostare o annullare l'appuntamento usa i collegamenti dell'email di conferma di Google Calendar.
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;

  const testo = [
    d.prova ? `EMAIL DI PROVA — ${d.prova.motivo}\n` : null,
    saluto(d.nome),
    "",
    ...c.apertura.flatMap((p) => [p, ""]),
    ...dettagli.map(([e, v]) => `${e}: ${v}`),
    "",
    c.dopoDettagli,
    "",
    `PARTECIPA ALLA DEMO: ${d.meetLink}`,
    "",
    c.chiusura,
    "",
    FIRMA,
    "",
    "—",
    AZIENDA,
    `${RISPONDI_A_PREDEFINITO} · ${SITO_URL} · Privacy: ${PRIVACY_URL}`,
    "Ricevi questa email perché hai prenotato una demo di OMNIA AI. Per spostare o annullare l'appuntamento usa i collegamenti dell'email di conferma di Google Calendar.",
  ]
    .filter((r): r is string => r !== null)
    .join("\n");

  return { oggetto, html, testo, preheader };
}

// Dati di ESEMPIO per l'anteprima in console: dichiaratamente finti, mai usati per un invio a un prospect.
// Durata come quella delle demo vere sul calendario (60 minuti, verificata il 18/12/2026 sulle 5 demo acquisite). Nelle email vere la
// durata non viene da qui ma dall'evento (fine − inizio): questi dati valgono solo per l'anteprima e l'invio di prova.
export const DURATA_DEMO_ESEMPIO_MINUTI = 60;

export function datiEsempio(tipo: TipoPromemoria, adessoMs: number): DatiPromemoria {
  const inizio = new Date(adessoMs + 26 * 3_600_000);
  inizio.setUTCMinutes(0, 0, 0);
  const anticipo = { promemoria_24h: 24, promemoria_12h: 12, promemoria_3h: 3, promemoria_15m: 0.25 }[tipo];
  return {
    nome: "Mario Rossi",
    inizio: inizio.toISOString(),
    durataMinuti: DURATA_DEMO_ESEMPIO_MINUTI,
    meetLink: "https://meet.google.com/abc-defg-hij",
    invioIl: new Date(inizio.getTime() - anticipo * 3_600_000).toISOString(),
    prova: { motivo: "anteprima con dati di esempio (nome, data e collegamento non reali)." },
  };
}
