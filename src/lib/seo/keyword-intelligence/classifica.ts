// Keyword Intelligence Engine 1.0 — classificazione trasparente (cluster, intento, pertinenza, settore).
//
// Regole esplicite, in ordine: vince la prima che corrisponde; ogni decisione registra l'id della regola nella motivazione. Le regole
// lavorano sulla forma ortografica normalizzata (minuscole, senza accenti né apostrofi). Nessun modello di AI: stesso input, stesso
// risultato. La classificazione è una proposta da validare a campione (stato «da validare» nei report), non una verità.
import { chiaveOrtografica } from "./normalizza";
import type { IntentoKeyword, Pertinenza } from "./tipi";

export type IdCluster =
  | "offerta-tecnica"
  | "software-ai-gare"
  | "pulizie"
  | "ricerca-bandi"
  | "ufficio-gare"
  | "facility-management"
  | "disciplinari-capitolati"
  | "criteri-punteggi"
  | "normativa-codice"
  | "cam-sostenibilita"
  | "clausola-sociale-manodopera"
  | "ristorazione"
  | "portierato-vigilanza"
  | "facchinaggio-ausiliariato"
  | "strumenti"
  | "glossario"
  // cluster aggiuntivi giustificati dai dati delle esportazioni
  | "piattaforme-procurement"
  | "lavori-edilizia"
  | "appalti-generico"
  | "ai-generica"
  | "lavoro-carriera"
  | "fuori-tema";

type Regola = { id: string; cluster: IdCluster; re: RegExp; pertinenza: Pertinenza; settore?: string };

// Settori di servizi in cui OMNIA AI è specializzato: decidono il cluster prima del tema (una keyword «cam pulizie» è del settore pulizie).
const R: Regola[] = [
  { id: "fuori-tema/chat-generica", cluster: "fuori-tema", re: /\b(chat ?bot|gioco|quadri|png|grafica|artist|dall e|lotto)\b/, pertinenza: "nessuna" },
  { id: "lavoro-carriera", cluster: "lavoro-carriera", re: /\b(stipendio|offerte (di )?lavoro|(?<!costo del )lavoro|mansioni|requisiti addetto|lavorare|corso|corsi)\b/, pertinenza: "bassa" },
  { id: "strumenti/calcolo", cluster: "strumenti", re: /\b(calcolo|calcolatore|calcolare|simulatore|generatore|checklist|codici cpv|cpv|cerca cig|ricerca cig)\b/, pertinenza: "media" },
  { id: "cam", cluster: "cam-sostenibilita", re: /\b(cam|criteri (ambientali|minimi) (minimi|ambientali)|criteri ambientali|gpp|acquisti verdi|ecolabel)\b/, pertinenza: "media" },
  { id: "clausola-sociale", cluster: "clausola-sociale-manodopera", re: /\b(clausol[ae] social[ei]|cambio appalto|assorbimento|costo (della )?manodopera|costo del lavoro|ccnl|contratto collettivo|tabelle ministeriali)\b/, pertinenza: "alta" },
  { id: "settore/ristorazione", cluster: "ristorazione", re: /\b(ristorazione|mensa|mense|refezione|menu)\b/, pertinenza: "media", settore: "ristorazione-collettiva" },
  { id: "settore/portierato-vigilanza", cluster: "portierato-vigilanza", re: /\b(portierato|vigilanza|guardiania|reception|servizi fiduciari|134 tulps)\b/, pertinenza: "alta", settore: "portierato-vigilanza" },
  { id: "settore/facchinaggio-ausiliariato", cluster: "facchinaggio-ausiliariato", re: /\b(facchinaggio|traslochi|trasloco|movimentazione|ausiliariato|ausiliari)\b/, pertinenza: "alta", settore: "facchinaggio-ausiliariato" },
  { id: "settore/pulizie", cluster: "pulizie", re: /\b(pulizi[ae]|sanificazione|igiene ambientale|impresa di pulizia|imprese di pulizia|monte ore)\b/, pertinenza: "alta", settore: "pulizie-sanificazione" },
  { id: "settore/facility", cluster: "facility-management", re: /\b(facility|multiservizi|global service|fm4|manutenzione immobili)\b/, pertinenza: "alta", settore: "facility-management" },
  { id: "criteri-punteggi", cluster: "criteri-punteggi", re: /\b(punteggi?|riparametrazion[ei]|criteri (di )?(valutazione|aggiudicazione)|criterio di aggiudicazione|aggiudicazione|offert[ae] economic(amente|a|he) (piu )?vantaggios[ae]|economicamente piu vantaggiosa|oepv|soglia di sbarramento|anomalia|ribasso|minor prezzo)\b/, pertinenza: "alta" },
  { id: "offerta-tecnica", cluster: "offerta-tecnica", re: /\b(offert[ae] tecnic[ah]e?|relazion[ei] tecnic[ah]e?|progetto tecnico|offert[ae] migliorativ[ae]|migliori[ae]|elementi migliorativi|consulen\w* (per )?(gar[ae]|appalt[oi]))\b/, pertinenza: "alta" },
  { id: "software-ai-gare", cluster: "software-ai-gare", re: /\b(software|programma|gestionale|piattaforma ia|ia|ai|intelligenza artificiale)\b.*\b(gar[ae]|appalt[oi]|bandi|offert[ae])\b|\b(gar[ae]|appalt[oi]|bandi|offert[ae])\b.*\b(software|programma|gestionale|ia|ai|intelligenza artificiale)\b/, pertinenza: "alta" },
  { id: "lavori-edilizia", cluster: "lavori-edilizia", re: /\b(edilizi[ao]|edili|lavori|opere|progettazione|direzione lavori|direttore lavori|fotovoltaic\w*|impiant[oi]|infissi|cappotto|fognature|strad\w*|restauro|superbonus|illuminazione|segnaletica|verde|aree verdi|anas|architettonic\w*|automezzi|codice civile|appalti privati|appalto privato|lavori privati|condominio|\d{4} codice civile|codice civile \d{4})\b/, pertinenza: "bassa" },
  { id: "disciplinari-capitolati", cluster: "disciplinari-capitolati", re: /\b(disciplinare|capitolat[oi]|bando tipo|documenti di gara|busta)\b/, pertinenza: "media" },
  { id: "ufficio-gare", cluster: "ufficio-gare", re: /\b(ufficio gare|ufficio appalti|ufficio contratti|addetto gare|gestione appalti|gestione gare)\b/, pertinenza: "alta" },
  { id: "piattaforme", cluster: "piattaforme-procurement", re: /\b(consip|mepa|acquistinrete|portale|piattaforma|e ?procurement|sintel|start|empulia|banca dati|anac|codiceappalti it)\b/, pertinenza: "bassa" },
  { id: "ricerca-bandi", cluster: "ricerca-bandi", re: /\b(ricerca|cerca|trovare|siti (per )?(gar[ae]|appalt[oi]|bandi)|bandi|bando|gare in corso|esiti|gar[ae] (d |di )?appalt[oi] [a-z]+|gare (pubbliche|europee|italia|roma)|appalti (rfi|cnr|roma|italia|rifiuti))\b/, pertinenza: "media" },
  { id: "normativa-codice", cluster: "normativa-codice", re: /\b(codice|codici|d ?lgs|decreto|legge|normativa|linee guid[ae]|soglia|soglie|sotto ?soglia|sopra soglia|affidamento|affidamenti|affido|subappalt\w*|penali|art(icolo)? \d+|\d{2,3} codice|36 2023|50 2016|correttivo|disciplina)\b/, pertinenza: "media" },
  { id: "glossario", cluster: "glossario", re: /\b(stazione appaltante|ente appaltante|operatore economico|rup|dgue|avvalimento|cig|cup|sopralluogo|chiarimenti|procedura (aperta|negoziata|ristretta)|procedure di (gara|affidamento|appalto)|verifica (dei requisiti|di conformita)|aggiudicazion)\b/, pertinenza: "media" },
  { id: "ai-generica", cluster: "ai-generica", re: /\b(ia|ai|intelligenza|intelligenze|artificiale|chatbot|assistente|modello)\b/, pertinenza: "bassa" },
  { id: "appalti-generico", cluster: "appalti-generico", re: /\b(appalt[oi]|gar[ae]|contratti pubblici|contratti|procurement)\b/, pertinenza: "bassa" },
];

export const REGOLE_CLUSTER = R;

const INTENTO: [string, IntentoKeyword, RegExp][] = [
  ["intento/comparativo", "comparativo", /\b(migliori|miglior|vs|versus|confronto|alternativ[ae]|opinioni|recensioni|o software)\b/],
  ["intento/transazionale", "transazionale", /\b(software|programma|gestionale|piattaforma ia|prezz[oi]|cost[oi]|demo|abbonament|gratis|gratuit|preventiv|consulenza|consulente|redazione|servizio di|calcolo|calcolatore|simulatore|generatore|checklist|scaricare|download)\b/],
  ["intento/navigazionale", "navigazionale", /\b(consip|mepa|anac|acquistinrete|portale|sito|www|codiceappalti|bosetti|acca|blumatica|rfi|cnr|comune di|asl|provincia di|sintel|start|empulia|samac)\b/],
  ["intento/informativo", "informativo", /\b(come|cosa|cos e|che cos|quando|perche|esempio|esempi|fac ?simile|modello|pdf|word|doc|guida|significato|definizione|normativa|codice|decreto|legge|articolo|art|cam|clausol|criteri|requisiti|riassunto|manuale|aggiornato|nuovo|vigente)\b/],
];

export type Classificazione = { cluster: IdCluster; intento: IntentoKeyword; pertinenza: Pertinenza; settore: string | null; motivazione: string[] };

export function classifica(keyword: string): Classificazione {
  const k = chiaveOrtografica(keyword);
  const regola = R.find((r) => r.re.test(k));
  const motivazione: string[] = [];
  let cluster: IdCluster = "fuori-tema";
  let pertinenza: Pertinenza = "nessuna";
  // Il settore si riconosce sempre, anche quando il cluster è un altro (es. «calcolo monte ore pulizie» → strumenti, settore pulizie).
  const regolaSettore = R.find((r) => r.settore && r.re.test(k));
  const settore: string | null = regolaSettore?.settore ?? null;
  if (regola) {
    cluster = regola.cluster;
    pertinenza = regola.pertinenza;
    motivazione.push(`cluster: regola «${regola.id}»`);
    if (settore && !regola.settore) {
      if ((regola.pertinenza === "media" || regola.pertinenza === "alta") && settore !== "ristorazione-collettiva") pertinenza = "alta";
      motivazione.push(`settore: «${settore}» (regola «${regolaSettore!.id}»)`);
    }
  } else motivazione.push("cluster: nessuna regola, fuori tema");
  // CAM, capitolati e clausole riferiti a lavori ed edilizia restano fuori dalla specializzazione (servizi).
  const edilizia = R.find((r) => r.id === "lavori-edilizia")!;
  if (!settore && cluster !== "lavori-edilizia" && regola && regola.pertinenza !== "nessuna" && edilizia.re.test(k)) {
    cluster = "lavori-edilizia";
    pertinenza = "bassa";
    motivazione.push("cluster: riferito a lavori o edilizia (regola «lavori-edilizia» prevale)");
  }
  // Un termine di settore con un contesto di gara vale di più; un termine generico sull'AI senza gare resta basso.
  if (regola?.settore && /\b(gar[ae]|appalt[oi]|bando|bandi|capitolato|offert[ae]|relazione)\b/.test(k)) {
    pertinenza = "alta";
    motivazione.push("pertinenza: settore OMNIA AI in contesto di gara");
  } else if (regola?.settore && pertinenza === "alta") {
    pertinenza = "media";
    motivazione.push("pertinenza: settore OMNIA AI senza contesto di gara");
  }
  const intento = INTENTO.find(([, , re]) => re.test(k));
  let tipoIntento: IntentoKeyword = "commerciale";
  if (intento) {
    tipoIntento = intento[1];
    motivazione.push(`intento: regola «${intento[0]}»`);
  } else if (/\b(gar[ae]|appalt[oi]|bandi|bando)\b/.test(k) && settore) {
    tipoIntento = "commerciale";
    motivazione.push("intento: gare di un settore, ricerca di opportunità");
  } else {
    tipoIntento = cluster === "offerta-tecnica" || cluster === "software-ai-gare" ? "commerciale" : "informativo";
    motivazione.push(`intento: predefinito del cluster «${cluster}»`);
  }
  return { cluster, intento: tipoIntento, pertinenza, settore, motivazione };
}
