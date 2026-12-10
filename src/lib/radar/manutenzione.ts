// Fase B5: i quattro settori della MANUTENZIONE (elettrica e impiantistica, idraulica e termoidraulica, edile e immobiliare, integrata e
// global service). Logica pura: nessun database, nessuna rete. Provata da scripts/verifica-radar-manutenzione.ts sui 97 casi reali validati
// il 19/11/2026 (TENDER_INTELLIGENCE_FASE0/34_FIXTURE_CASI_B5.json) e dal confronto con le regole di prima sull'archivio.
//
// Regole approvate dall'utente (30_PIANO_B5_SETTORI_MANUTENZIONE.md §3-§5, 30_APPROVAZIONE_DEFINITIVA_B5.md, 33_VALIDAZIONE_TECNICA_CASI_B5.md):
//   - nessun CPV, da solo, porta ad A; una parola da sola nemmeno: serve il NUCLEO manutentivo (manutenzione, riparazione, conduzione, terzo
//     responsabile, full risk) che regge l'OGGETTO del settore (impianti elettrici, centrali termiche, coperture, immobili…);
//   - l'importo non decide mai la classe (D-B5-06);
//   - i lavori sono ammessi (D-B5-05): la natura «lavori» non esclude una manutenzione;
//   - il LUOGO non è l'oggetto (§5.9): «degli impianti … degli immobili», «presso gli edifici» non danno l'edile, neanche B; e il luogo di
//     trasporto (porto, ferrovia, aeroporto, metropolitana) non esclude da solo (R-8);
//   - un contratto con più discipline va alla manutenzione integrata (A) e le discipline sono correlate (B); le formule che assorbono le
//     discipline (global service di manutenzione, impianti tecnologici, servizi integrati di manutenzione) non le attribuiscono affatto;
//   - trasformazione forte (sismica, demolizione, nuova costruzione, restauro…) = C, salvo la manutenzione ricorrente (B); efficientamento,
//     ristrutturazione, nuove installazioni = B;
//   - reti e territorio, impianti industriali e di processo, apparecchiature, verifiche ispettive, presidi antincendio con addetti = C.
//
// Questo modulo NON importa valori da settori.ts (che lo importa): solo tipi. I sette settori di prima non passano mai di qui.
import { CPV_SETTORI_OMNIA } from "./settori-dati";
import type { Livello, SettoreRadar, Valutazione } from "./settori";

export const SETTORI_MANUTENZIONE = [
  { id: "manutenzione_elettrica", nome: "Manutenzione elettrica e impiantistica" },
  { id: "manutenzione_idraulica", nome: "Manutenzione idraulica e termoidraulica" },
  { id: "manutenzione_edile", nome: "Manutenzione edile e immobiliare" },
  { id: "manutenzione_integrata", nome: "Manutenzione integrata e global service" },
] as const;

export type SettoreManutenzione = (typeof SETTORI_MANUTENZIONE)[number]["id"];
type Disciplina = "manutenzione_elettrica" | "manutenzione_idraulica" | "manutenzione_edile";
const EL = "manutenzione_elettrica";
const ID = "manutenzione_idraulica";
const ED = "manutenzione_edile";
const IN = "manutenzione_integrata";

export function eSettoreManutenzione(s: string): s is SettoreManutenzione {
  return SETTORI_MANUTENZIONE.some((x) => x.id === s);
}

// Sottocategorie con id STABILI (30 §3.2): la prima è la predefinita del settore; i CPV sono quelli del file approvato (la prova controlla
// che ogni codice della manutenzione nel CSV stia in una e una sola sottocategoria del suo settore).
export const SOTTOCATEGORIE_MANUTENZIONE: Record<SettoreManutenzione, readonly { id: string; nome: string; cpv?: readonly string[] }[]> = {
  manutenzione_elettrica: [
    {
      id: "impianti_elettrici",
      nome: "Impianti elettrici degli edifici (quadri, illuminazione interna e di emergenza, protezione dalle scariche)",
      cpv: ["50711000", "45310000", "45311000", "45311100", "45311200", "45312310", "45312311", "45315000", "45315100", "45315300", "45315500", "45315600", "45317000"],
    },
    { id: "cabine_e_produzione_energia", nome: "Cabine di trasformazione, gruppi elettrogeni, gruppi di continuità e fotovoltaico", cpv: ["50532000", "50532200", "50532300", "50532400"] },
    { id: "impianti_speciali", nome: "Impianti speciali: antintrusione, videosorveglianza (parte tecnica), controllo accessi, trasmissione dati", cpv: ["45312000", "45312200"] },
    { id: "antincendio", nome: "Impianti e presidi antincendio (rivelazione, estintori, idranti, sprinkler, porte REI)", cpv: ["50413200", "45312100", "45343000", "45343200", "45343210", "45343220", "45343230"] },
    { id: "impianti_elevatori", nome: "Ascensori, montacarichi, piattaforme elevatrici e scale mobili", cpv: ["50750000", "50740000", "45313000", "45313100", "45313200", "45313210"] },
    { id: "illuminazione_pubblica", nome: "Impianti di pubblica illuminazione", cpv: ["50232000", "50232100", "50232110"] },
  ],
  manutenzione_idraulica: [
    {
      id: "impianti_termici",
      nome: "Impianti termici, centrali termiche, caldaie e gas (anche terzo responsabile)",
      cpv: ["50720000", "50721000", "50712000", "50531100", "50531200", "45259300", "45331000", "45331100", "45331110", "45333000", "45350000"],
    },
    { id: "climatizzazione", nome: "Climatizzazione, ventilazione, condizionamento e refrigerazione", cpv: ["50730000", "45331200", "45331210", "45331220", "45331221", "45331230", "45331231"] },
    {
      id: "impianti_idrico_sanitari",
      nome: "Impianti idrico-sanitari, scarichi interni, pompe e valvole",
      cpv: ["50510000", "50511000", "50511100", "50512000", "50513000", "45330000", "45332000", "45332200", "45332400"],
    },
    { id: "gestione_calore_energia", nome: "Servizio energia e gestione calore (con fornitura del combustibile o del vettore)" },
  ],
  manutenzione_edile: [
    {
      id: "opere_edili",
      nome: "Manutenzione edile di edifici e alloggi (murature, intonaci, tinteggiature, pavimenti, controsoffitti, pronto intervento)",
      cpv: ["45453000", "45453100", "45262520", "45262522", "45324000", "45410000", "45430000", "45431000", "45432000", "45432100", "45440000", "45442100", "45442110", "45442180", "45443000"],
    },
    { id: "coperture_impermeabilizzazioni", nome: "Coperture, tetti, impermeabilizzazioni e lattoneria", cpv: ["45261900", "45261910", "45261920", "45261300", "45261310", "45261320", "45261400", "45261410", "45261420"] },
    {
      id: "serramenti_e_carpenterie",
      nome: "Serramenti, infissi, opere da fabbro e falegnameria",
      cpv: ["98395000", "45420000", "45421000", "45421100", "45421130", "45421131", "45421132", "45421146", "45421160", "45422000", "45441000"],
    },
    { id: "immobili_tutelati", nome: "Manutenzione di immobili vincolati (beni culturali)" },
  ],
  manutenzione_integrata: [
    { id: "global_service_manutenzione", nome: "Global service di manutenzione di edifici e impianti", cpv: ["50700000"] },
    { id: "impianti_tecnologici_integrati", nome: "Manutenzione e conduzione integrata degli impianti tecnologici (elettrici e meccanici insieme)", cpv: ["50710000", "45259000"] },
    { id: "manutenzione_patrimonio", nome: "Manutenzione ordinaria e straordinaria del patrimonio, edile e impiantistica insieme (anche accordi quadro)" },
    { id: "presidio_tecnico", nome: "Presidio tecnico, reperibilità e pronto intervento manutentivo" },
  ],
};

// CPV del file approvato → settore della manutenzione (dal nome della colonna «settore» del CSV) e sottocategoria.
type VoceManutenzione = { cpv: string; descrizione: string; settore: SettoreManutenzione; sottocategoria: string };
const MAPPA: ReadonlyMap<string, VoceManutenzione> = new Map(
  CPV_SETTORI_OMNIA.flatMap((r) => {
    const s = SETTORI_MANUTENZIONE.find((x) => x.nome.toLowerCase() === r.settore.trim().toLowerCase());
    if (!s) return [];
    const sc = SOTTOCATEGORIE_MANUTENZIONE[s.id].find((x) => x.cpv?.includes(r.cpv));
    return sc ? [[r.cpv, { cpv: r.cpv, descrizione: r.descrizione, settore: s.id, sottocategoria: sc.id }] as const] : [];
  }),
);

export function voceManutenzione(cpv: string): VoceManutenzione | null {
  return MAPPA.get(cpv) ?? null;
}

// ───── testo ─────

// Le parole del testo, con le virgole (elenchi) e «|» per i confini di frase (trattini tra spazi, due punti, parentesi, punto e spazio).
// Le abbreviazioni «MANUT.», «STR.», «ORD.» degli avvisi diventano parole intere.
function paroleManutenzione(testo: string): string[] {
  return testo
    .replace(/\bmanut\.\s*/gi, "manutenzione ")
    .replace(/\bstr\.\s*/gi, "straordinaria ")
    .replace(/\bord\.\s*/gi, "ordinaria ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[,/]+/g, " , ")
    .replace(/(\s[-–—]+\s|[:;()«»"“”[\]]|\.\s)/g, " | ")
    .replace(/[^a-z0-9,|]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

// nucleo manutentivo (una parola): manutenzione, manutentiva, riparazione, conduzione; «terzo responsabile» e «full risk» si riconoscono
// sulla seconda parola
const NUCLEO = /^(manutenzion\w*|manutentiv\w*|riparazion\w*|conduzion\w*)$/;
function nucleoIn(p: readonly string[], i: number): boolean {
  return NUCLEO.test(p[i]) || (p[i] === "responsabile" && p[i - 1] === "terzo") || (p[i] === "risk" && p[i - 1] === "full");
}

// Tra la parola del nucleo e il suo oggetto: articoli, «di/su» con le loro forme, aggettivi e altre parole dell'attività, numeri.
const RIEMPITIVI = new RegExp(
  "^(,|e|ed|o|nonche|con|il|lo|la|i|gli|le|l|un|uno|una|di|del|dello|della|dei|degli|delle|dell|d|su|sul|sullo|sulla|sui|sugli|sulle|sull|a|al|ai|agli|alla|alle|all|" +
    "ordinari\\w*|straordinari\\w*|programmat\\w*|preventiv\\w*|correttiv\\w*|evolutiv\\w*|predittiv\\w*|riparativ\\w*|periodic\\w*|ciclic\\w*|minut\\w*|piccol\\w*|" +
    "ricorrent\\w*|integrat\\w*|integral\\w*|obbligatori\\w*|necessari\\w*|tipo|on|site|guasto|chiamata|richiesta|manutenzion\\w*|manutentiv\\w*|riparazion\\w*|" +
    "conduzion\\w*|ripristin\\w*|gestion\\w*|gestional\\w*|operativ\\w*|esercizio|controllo|assistenza|tecnica|pronto|intervento|interventi|verific\\w*|revision\\w*|" +
    "servizi?o?|lavori|attivita|prestazion\\w*|opere|onere|terzo|responsabile|full|risk|n|nr|numero|\\d+|fornitura|parti|ricambi\\w*|ricambio|relativ\\w*|" +
    "connes\\w*|annual\\w*|biennal\\w*|triennal\\w*|quadriennal\\w*|quinquennal\\w*|pluriennal\\w*|ordinaria|straordinaria|installazion\\w*|messa|norma|" +
    "efficienza|sicurezza)$",
);
// il luogo, non l'oggetto: «presso gli edifici», «negli immobili», «da eseguirsi presso»
const LUOGO = /^(presso|nei|negli|nelle|nel|nella|nello|nell|in|dentro|entro|da|afferent\w*|asservit\w*|ubicat\w*|situat\w*|dislocat\w*|present\w*|esistent\w*|install\w*|interni)$/;
// la frase dell'oggetto finisce a un nuovo affidamento, a un luogo, a una destinazione o a un confine di frase
const FINE_OGGETTO = /^(\||servizi?o?|lavori|appalt\w*|affidament\w*|fornitur\w*|noleggi\w*|pulizi\w*|vigilanz\w*|lotto|lotti|cig|cup|durata|periodo|anni|mesi|nonche|oltre|comprensiv\w*|compres\w*|inclus\w*|mediante|tramite|ai|sensi)$/;

// Una occorrenza del nucleo con il suo oggetto.
type Occorrenza = {
  i: number;
  // la prima parola dell'oggetto (dopo i riempitivi) e la frase dell'oggetto; «luogo» se dopo il nucleo viene un luogo; vuoto se non c'è
  testa: string;
  frase: string;
  luogo: boolean;
  // «piccola/minuta manutenzione», «comprensivo di», «oltre al servizio di»: accessoria
  accessoria: boolean;
  piccola: boolean;
  // le parole dalla testa in poi, anche oltre la frase («filtri per impianti idrici»): solo per gli oggetti deboli
  seguito: string;
};

const PAROLE_DI_IMPIANTO = /^(impiant\w*|impiantistic\w*)$/;
// gli impianti sportivi, natatori e balneari sono strutture, non impianti tecnici
const IMPIANTI_EDIFICIO = /^impiant\w* (sportiv\w*|natatori\w*|balnear\w*|cimiterial\w*)/;
const SERVIZI_SOFT = /^(pulizi\w*|vigilanz\w*|custodi\w*|facchinagg\w*|portierat\w*|portineri\w*|sorveglianz\w*|ausiliariat\w*|igien\w*|sanificazion\w*|disinfestazion\w*|derattizzazion\w*|giardinagg\w*|reception|guardiani\w*|trasloch\w*)$/;
const OGGETTI_DI_IMPIANTO_PER =
  /^(impiant\w*|impiantistic\w*|ascensor\w*|elevator\w*|montacarich\w*|grupp\w*|cabin\w*|quadri|central\w*|caldai\w*|estintor\w*|presidi|idranti|climatizzator\w*|condizionator\w*)$/;

function occorrenze(p: readonly string[]): Occorrenza[] {
  const out: Occorrenza[] = [];
  for (let i = 0; i < p.length; i++) {
    if (!nucleoIn(p, i)) continue;
    // non affidano nulla: il nome di un ufficio («Divisione Manutenzione Ordinaria Immobili», MM S.p.A.) e i luoghi «di manutenzione»
    // («impianti di manutenzione» di Trenitalia = officine; «centri di manutenzione»), che restano luoghi di un altro servizio
    if (/^(divisione|direzione|ufficio|unita|settore|area|reparto|dipartimento|struttura|nucleo|squadra|personale|addetti?|operai)$/.test(p[i - 1] ?? "")) continue;
    if (p[i - 1] === "di" && /^(impiant\w*|officin\w*|centr[oi]|deposit\w*|sit[oi]|capannon\w*|hangar|bas[ei]|piazzal\w*|rimess\w*)$/.test(p[i - 2] ?? "")) continue;
    // la testa dell'oggetto: salta i riempitivi, «in global service», «per» prima di un impianto
    let j = i + 1;
    let luogo = false;
    while (j < p.length) {
      const w = p[j];
      if (w === "in" && p[j + 1] === "global" && p[j + 2] === "service") {
        j += 3;
        continue;
      }
      if (w === "per") {
        let k = j + 1;
        while (k < p.length && /^(il|lo|la|i|gli|le|l)$/.test(p[k])) k++;
        if (k < p.length && OGGETTI_DI_IMPIANTO_PER.test(p[k])) {
          j = k;
          break;
        }
        luogo = true;
        break;
      }
      if (w === "a" && p[j + 1] === "servizio") {
        luogo = true;
        break;
      }
      if (LUOGO.test(w)) {
        luogo = true;
        break;
      }
      if (w === "|" || !RIEMPITIVI.test(w)) break;
      j++;
    }
    const testa = !luogo && j < p.length && p[j] !== "|" ? p[j] : "";
    const frase: string[] = [];
    if (testa) {
      for (let k = j; k < p.length && frase.length < 16; k++) {
        const w = p[k];
        // «per la produzione di energia elettrica» fa parte dell'oggetto (F9); ogni altro «per» apre una destinazione
        const perProduzione = w === "per" && /^(la|il)$/.test(p[k + 1] ?? "") && /^produzion/.test(p[k + 2] ?? "");
        if (k > j && (FINE_OGGETTO.test(w) || LUOGO.test(w) || (w === "per" && !perProduzione) || (w === "a" && p[k + 1] === "servizio"))) break;
        if (k > j && w === "di" && p[k + 1] === "proprieta") break;
        frase.push(w);
      }
    }
    const prima = p.slice(Math.max(0, i - 4), i);
    const piccola = /^(piccol\w*|minut\w*)$/.test(p[i - 1] ?? "") && /^manutenzion/.test(p[i]);
    const accessoria = prima.some((w) => /^(comprensiv\w*|comprendent\w*|compres\w*|inclus\w*|oltre|accessori\w*)$/.test(w)) || (p[i - 1] === "con" && NUCLEO.test(p[i]));
    out.push({ i, testa, frase: frase.join(" "), luogo, accessoria, piccola, seguito: testa ? p.slice(j, j + 8).join(" ") : "" });
  }
  return out;
}

// ───── vocabolario degli oggetti ─────

type Sc = { settore: Disciplina; id: string };
// le parole che qualificano un impianto («impianti elettrici e speciali», «impianti di riscaldamento e condizionamento»)
const QUALIFICHE: readonly { re: RegExp; sc: Sc }[] = [
  { re: /(?<!energia )\belettric\w*\b(?! ed elettronic)/, sc: { settore: EL, id: "impianti_elettrici" } },
  { re: /\b(speciali|antintrusion\w*|video ?sorveglianz\w*|tvcc|allarm\w*|controllo accessi|trasmissione dati|telefonic\w*|citofon\w*|televisiv\w*|rete dati)\b/, sc: { settore: EL, id: "impianti_speciali" } },
  { re: /\b(antincendi\w*|rivelazion\w* (fumi|incendi\w*)|spegnimento|sprinkler|estinzione)\b/, sc: { settore: EL, id: "antincendio" } },
  { re: /\b(elevator\w*|di sollevamento|traslazione)\b/, sc: { settore: EL, id: "impianti_elevatori" } },
  { re: /\b(illuminazione pubblica|pubblica illuminazione|illuminazione stradale)\b/, sc: { settore: EL, id: "illuminazione_pubblica" } },
  { re: /\b(fotovoltaic\w*|di emergenza per la produzione|produzione di energia elettrica)\b/, sc: { settore: EL, id: "cabine_e_produzione_energia" } },
  { re: /\b(termic\w*|riscaldament\w*|termoidraulic\w*|termotecnic\w*|acqua calda|gas|climatizzazion\w* (estiva ed? )?invernal\w*)\b/, sc: { settore: ID, id: "impianti_termici" } },
  { re: /\b(climatizzazion\w*|condizionament\w*|raffrescament\w*|ventilazion\w*|trattamento aria|frigorifer\w*|refrigerazion\w*|hvac)\b/, sc: { settore: ID, id: "climatizzazione" } },
  { re: /\b(idric\w*|idrosanitar\w*|sanitar\w*|scaric\w*)\b/, sc: { settore: ID, id: "impianti_idrico_sanitari" } },
];
// oggetti del settore che non sono «impianti X»
const OGGETTI: readonly { re: RegExp; sc: Sc }[] = [
  { re: /^(quadr\w* elettric\w*|illuminazione (interna|di emergenza|di sicurezza)|parafulmin\w*|scariche atmosferiche)/, sc: { settore: EL, id: "impianti_elettrici" } },
  {
    re: /^(cabin\w* (elettric\w*|di trasformazion\w*|mt|bt|di media)|grupp\w* elettrogen\w*|grupp\w* (statici )?(di )?continuita|ups\b|trasformator\w*|generator\w* (elettric\w*|di corrente))/,
    sc: { settore: EL, id: "cabine_e_produzione_energia" },
  },
  { re: /^(sistem\w* (di )?(antintrusion\w*|allarm\w*|video\w*|controllo accessi)|video ?sorveglianz\w*|tvcc)/, sc: { settore: EL, id: "impianti_speciali" } },
  { re: /^(presidi antincendio|estintor\w*|idranti|porte (rei|tagliafuoco)|sprinkler|naspi|dispositivi antincendio|attrezzature antincendio)/, sc: { settore: EL, id: "antincendio" } },
  { re: /^(ascensor\w*|montacarich\w*|piattaform\w* elevatric\w*|servo ?scal\w*|servoscal\w*|scale mobili|tappeti mobili|elevatori)/, sc: { settore: EL, id: "impianti_elevatori" } },
  { re: /^(central\w* termic\w*|sottocentral\w*|caldai\w*|bruciator\w*|generator\w* di calore|centrali frigorifer\w*|riscaldament\w*|termoidraulic\w*)/, sc: { settore: ID, id: "impianti_termici" } },
  { re: /^(climatizzazion\w*|condizionament\w*|climatizzator\w*|condizionator\w*|grupp\w* frigo\w*|pompe di calore|unita di trattamento aria|uta\b|split\b)/, sc: { settore: ID, id: "climatizzazione" } },
  { re: /^(edil\w*|opere edili|murari\w*|opere murarie|intonac\w*|tinteggiatur\w*|controsoffitt\w*|facciat\w*|pavimenti|natura civile)/, sc: { settore: ED, id: "opere_edili" } },
  { re: /^(copertur\w*|tetti|tetto|impermeabilizzazion\w*|lattoneri\w*|grondai\w*)/, sc: { settore: ED, id: "coperture_impermeabilizzazioni" } },
  { re: /^(serrament\w*|infiss\w*|porte|finestre|opere da fabbro|fabbro|falegnam\w*|vetrat\w*)/, sc: { settore: ED, id: "serramenti_e_carpenterie" } },
];
// edifici come OGGETTO diretto della manutenzione («manutenzione degli immobili»): l'edile c'è solo così (§5.9)
const EDIFICI = /^(immobil\w*|edific\w*|fabbricat\w*|stabil[ei]|alloggi\w*|strutture|struttura|patrimonio|plessi|scuol\w*|palestr\w*|terminal|sed[ei]|uffici)\b/;
const PATRIMONIO = /^patrimonio (immobiliare|edilizio|immobiliare e impiantistico)/;
// oggetti «deboli»: la manutenzione c'è ma l'oggetto non conferma il settore (B)
const DEBOLI: readonly { re: RegExp; sc: Sc }[] = [
  { re: /^(scambiator\w* di calore|filtri\b( \w+){0,4} idric)/, sc: { settore: ID, id: "impianti_idrico_sanitari" } },
  { re: /^cabin\w* (adibit\w*|dei capolinea|di capolinea)/, sc: { settore: ED, id: "opere_edili" } },
];

// ───── contesti ─────

const GLOBAL_SERVICE_MANUTENZIONE =
  /\b(global service (di |della |per la |per il |dei |degli |delle |per |in )?(gestione( ,| e)? )?(gestione manutentiv\w*|manutenzion\w*|manutentiv\w*|tecnic\w*|impiant\w*|patrimoni\w*|immobil\w*|edific\w*)|manutenzion\w*( \w+){0,3} in global service|manutenzion\w* integral\w* e global service)\b/;
const FORMULE_INTEGRATE =
  /\b(manutenzion\w* integrat\w*|manutenzion\w* integral\w*|servizi?o? integrat\w*(( ,)? (e|ed|gestional\w*|operativ\w*|tecnic\w*))* (di |della |del )?manutenzion\w*|gestione integrata (della |delle |dei |degli )?(manutenzion\w*|impiant\w*(?! sportiv))|multiservizi\w* tecnologic\w*|hard (facility|services?))\b/;
const SOFT =
  /\b(facility management|servizi di supporto|servizi integrati degli immobili|gestione (globale |integrata )?del patrimonio|pulizi\w*|portierat\w*|portineri\w*|reception|vigilanz\w*|ristorazion\w*|mens[ae]|facchinagg\w*|ausiliariat\w*|custodi\w*|guardiani\w*)\b/;
const GLOBAL_SERVICE = /\bglobal service\b/;
const SERVIZIO_ENERGIA =
  /\b(servizi?o? (integrat\w* )?energi\w*|gestione (del |dello )?(servizio )?calore|servizio calore|contratt\w* (di )?(rendimento|prestazione) energetic\w*|epc|energy performance)\b/;
const EFFICIENTAMENTO = /\b(efficientament\w*|riqualificazion\w* energetic\w*|repower\w*)\b/;
const TRASFORMAZIONE_FORTE =
  /\b(sismic\w*|demolizion\w*|ricostruzion\w*|costruzion\w*|ampliament\w*|sopraelevazion\w*|restaur\w*|rifunzionalizzazion\w*|risanamento conservativo|consolidament\w*|nuov\w* (realizzazion\w*|edifici\w*|polo|sede|scuola|plesso))\b/;
const TRASFORMAZIONE_DEBOLE = /\b(ristrutturazion\w*|riqualificazion\w*|rigenerazion\w*|rifaciment\w*|adeguament\w*|realizzazion\w*)\b/;
const NUOVA_INSTALLAZIONE = /\b(installazion\w* di nuov\w*|nuov\w* (impiant\w*|installazion\w*)|fornitura e posa|fornitura con posa|potenziament\w*)\b/;
const RICORRENTE =
  /\b(ordinari\w*|programmat\w*|accord\w* quadro|pronto intervento|chiamata|reperibilit\w*|conduzion\w*|terzo responsabile|full risk|preventiv\w*|periodic\w*|ricorrent\w*|global service|annual\w*|biennal\w*|triennal\w*|quadriennal\w*|quinquennal\w*|pluriennal\w*|\d+ (mesi|anni)|durata)\b/;
const RETI =
  /\b(ret[ei] (idric\w*|fognari\w*|del gas|gas|elettric\w*|di distribuzione|di trasporto|stradal\w*|viari\w*|provincial\w*|comunal\w*)|reti e impianti|acquedott\w*|fognatur\w*|fognari\w*|depurator\w*|depurazion\w*|reflu\w*|servizio idrico|idrico integrato|rischio idraulic\w*|opere idrauliche|sistemazion\w* idraulic\w*|bonific\w*|alve\w*|argin\w*|torrent\w*|fium\w*|strad\w*|marciapied\w*|viabilit\w*|pont[ei]|viadott\w*|galleri\w* (stradal\w*|ferroviar\w*|autostradal\w*)|trafor\w*|autostrad\w*|binari\w*|armamento|pist[ae] (aeroportual\w*|di volo|ciclabil\w*)|decoro urbano|qualita urbana|arredo urbano|semafor\w*|linee aeree|sottostazion\w*|opere d arte)\b/;
// le infrastrutture di trasporto vere: escludono anche quando sono solo il luogo (C16, impianti tecnologici del traforo del Monte Bianco)
const INFRASTRUTTURE = /\b(autostrad\w*|trafor\w*|galleri\w* (stradal\w*|autostradal\w*|ferroviar\w*)|viadott\w*|binari\w*|armamento ferroviario|pist[ae] (aeroportual\w*|di volo))\b/;
const OPERE_D_ARTE = /\b(opere d arte|pont[ei]|viadott\w*)\b/;
const INDUSTRIALE_C =
  /\b(gas (tecnic\w*|medical\w*|criogenic\w*)|criogenic\w*|dialisi|cogenerazion\w*|teleriscaldament\w*|termovalorizzator\w*|inceneritor\w*|carr[io]pont\w*|bhs|smistamento bagagli|aeromobil\w*|gpu|shelter|unita navali|uu nn|rimorchiator\w*|navi|navali|mezzi minori|carrell\w* elevator\w*|linee di produzione|impianti di processo|potabilizzazion\w*|impianti di sollevamento (acque|fognar\w*|reflu\w*))\b/;
const INDUSTRIALE_B = /\b(impianti industriali|industriali e terziari|stabiliment\w* (industrial\w*|produttiv\w*)|siti produttiv\w*|impianti produttiv\w*)\b/;
const APPARECCHIATURE =
  /^(apparecchiatur\w*|attrezzatur\w*|elettromedical\w*|biomedical\w*|strument\w*|microscop\w*|analizzator\w*|cromatograf\w*|spettrometr\w*|autoclav\w*|sterilizzatric\w*|macchinari\w*|macchine|arred\w*|giochi|distributor\w*|punti acqua|erogator\w*|veicol\w*|automezz\w*|autoveicol\w*|mezzi|carrell\w*|servizi igienici|hardware|software|computer|stampant\w*|fotocopiator\w*|strumentazion\w*|sistem\w* informativ\w*|verde|aree verdi|giardin\w*|alberatur\w*|alberi)/;
const PRESIDIO_ANTINCENDIO_C =
  /\b(primo intervento antincendio|squadr\w* (di |della )?(emergenza|antincendio|primo intervento)|addett\w* (all )?antincendio|sorveglianza antincendio|vigilanza antincendio|gestione (delle )?(situazioni di )?emergenz\w*)\b/;
const VERIFICHE = /\b(verific\w* (periodic\w*|ispettiv\w*|biennal\w*|di legge)|ispezion\w*|revisione generale|collaud\w*|organism\w* (notificat\w*|abilitat\w*)|controllo (e |, )?verific\w*)\b/;
const PROGETTAZIONE = /\b(servizi?o? (tecnic\w*|di ingegneria|di architettura)|progettazion\w*|direzion\w* (dei )?lavori|collaud\w*|diagnos\w* energetic\w*)\b/;
const ESECUZIONE = /\b(esecuzion\w*|appalto integrato)\b/;
const CIMITERI = /\b(cimiter\w*|lampade votive|illuminazione votiva)\b/;
const TRASPORTO = /\b(porto|porti|portual\w*|ferrovi\w*|ferroviari\w*|aeroport\w*|metropolitan\w*|capolinea|tranvi\w*)\b/;
const VINCOLO = /\b(vincolat\w*|sottopost\w* a (tutela|vincolo)|tutelat\w*|beni culturali)\b/;
const LAVORI = /\b(lavori|opere)\b/;
const PRESIDIO_TECNICO = /\b(presidio tecnico|presidio manutentivo|reperibilit\w*)\b/;
const GESTIONE_IMPIANTI_TERMICI = /\bgestion\w* (\w+ ){0,3}impiant\w* (termic\w*|di riscaldament\w*)/;
const COSTRUZIONE_CPV = (c: string) => /^45(0|1|2[1-5]|454)/.test(c) && !MAPPA.has(c);
const RISTRUTTURAZIONE_CPV = (c: string) => c.startsWith("45454");

// ───── valutazione ─────

export type DatiManutenzione = {
  // testo dell'oggetto (e dei lotti), già senza i nomi di enti e società (testoSenzaEnti)
  testo: string;
  cpvPrincipale: string | null;
  // tutti i CPV della gara, normalizzati a 8 cifre (il principale compreso)
  cpvTutti: readonly string[];
  // i settori di prima (sette) che la gara ha come pertinenti (A) o correlati (B), per la manutenzione accessoria (R-2)
  altriSettoriAB: readonly SettoreRadar[];
};

export type EsitoManutenzione = {
  valutazioni: Valutazione[];
  // la manutenzione integrata è pertinente (A) senza servizi «soft» (D-B5-03: il multiservizi passa a B)
  integrataPrevalente: boolean;
};

type Regola = { id: string; motivo: string };
type Esito = { livello: Livello; sottocategorie: string[]; regole: Regola[] };

function valutazione(settore: SettoreManutenzione, e: Esito, cpv: readonly string[]): Valutazione {
  const sc = e.livello === "C" ? [] : [...new Set(e.sottocategorie.length ? e.sottocategorie : [SOTTOCATEGORIE_MANUTENZIONE[settore][0].id])];
  return {
    settore: settore as SettoreRadar,
    livello: e.livello,
    sottocategorie: sc,
    regole: e.regole.map((r) => r.id),
    motivi: e.regole.map((r) => r.motivo),
    da: cpv.length ? "cpv" : "parole_chiave",
    cpv: [...cpv],
    sottocategoria: sc[0] ?? null,
    regola: e.regole[0]?.id ?? "",
    motivo: e.regole[0]?.motivo ?? "",
  };
}

const M = {
  oggetto: "L'oggetto affida la manutenzione del settore",
  cpvConfermato: "CPV del settore confermato dall'oggetto manutentivo",
  integrato: "Un solo contratto affida più discipline insieme: manutenzione integrata",
  globalService: "Global service o servizio integrato di manutenzione di edifici e impianti",
  tecnologici: "Manutenzione e conduzione degli impianti tecnologici",
  patrimonio: "Manutenzione del patrimonio immobiliare, edile e impiantistica insieme",
  generica: "Manutenzione degli impianti di edifici senza una sola disciplina, con il CPV della manutenzione integrata",
  componente: "La disciplina è una parte di un appalto integrato di manutenzione nello stesso contratto",
  monodisciplina: "CPV della manutenzione integrata con l'oggetto di una sola disciplina: la disciplina è pertinente, l'integrata correlata",
  cpvNonConfermato: "CPV del settore senza conferma dall'oggetto (oggetto in sigla o senza disciplina)",
  inMultiservizi: "Global service o facility management con servizi «soft»: la manutenzione è una componente",
  accessoria: "Piccola manutenzione o manutenzione compresa in un appalto di un altro mestiere",
  efficientamento: "Efficientamento, riqualificazione energetica o nuova installazione insieme alla manutenzione: intervento impiantistico",
  ristrutturazione: "Ristrutturazione, riqualificazione o adeguamento insieme alla manutenzione ricorrente",
  servizioEnergia: "Servizio energia o gestione calore con fornitura del vettore (contratto di prestazione energetica)",
  illuminazione: "Manutenzione o gestione della pubblica illuminazione (D-B5-08)",
  industrialeB: "Manutenzione di impianti industriali e terziari",
  cimiteri: "Lavori edili o di manutenzione nei cimiteri (D-B5-12)",
  trasportoB: "Impianti di un'infrastruttura di trasporto descritti senza dettaglio: mancano gli elementi per confermarli come impianti di edifici",
  misto: "Manutenzione di fabbricati insieme a opere d'arte o infrastrutture: gara mista",
  debole: "La manutenzione c'è, ma l'oggetto non conferma il settore",
  senzaParolaManutenzione: "Lavori edili o impiantistici che non usano la parola «manutenzione»",
  costruzioneCpv: "CPV principale di ristrutturazione o restauro insieme alla manutenzione",
  // C
  trasformazione: "Costruzione o trasformazione (nuova costruzione, demolizione, adeguamento sismico, restauro): non è manutenzione",
  reti: "Reti, infrastrutture e territorio (servizio idrico, reti, strade, ponti, gallerie, depurazione): fuori dalla manutenzione di edifici e impianti",
  industriale: "Impianti industriali, di processo, sanitari o mezzi (gas medicali, depuratori, aeromobili, navi, carriponte): non impianti di edifici",
  apparecchiature: "Apparecchiature, attrezzature, mezzi o arredi: non impianti né edifici",
  presidio: "Presidio antincendio o gestione delle emergenze con addetti, senza manutenzione di impianti",
  verifiche: "Verifiche periodiche, ispezioni o collaudi: non manutenzione",
  progettazione: "Progettazione, direzione dei lavori o servizi di ingegneria: non manutenzione",
  cpvSenzaOggetto: "CPV del settore senza alcuna manutenzione nell'oggetto, che affida un'altra attività",
};

function regola(id: string, motivo: string): Regola {
  return { id, motivo };
}

export function valutaManutenzione(d: DatiManutenzione): EsitoManutenzione {
  const p = paroleManutenzione(d.testo);
  const frase = p.join(" ");
  const voci = d.cpvTutti.map((c) => MAPPA.get(c)).filter((v): v is VoceManutenzione => !!v);
  const vociDi = (s: SettoreManutenzione) => voci.filter((v) => v.settore === s);
  const principale = d.cpvPrincipale ? MAPPA.get(d.cpvPrincipale) ?? null : null;
  const occ = occorrenze(p);
  const conNucleo = occ.length > 0;

  // oggetti per disciplina
  const forti: Record<Disciplina, Set<string>> = { [EL]: new Set(), [ID]: new Set(), [ED]: new Set() };
  const deboli: Record<Disciplina, Set<string>> = { [EL]: new Set(), [ID]: new Set(), [ED]: new Set() };
  let edificiDiretti = false;
  let patrimonio = false;
  let tecnologici = false;
  let meccanici = false;
  let generica = false;
  let soloApparecchiature = conNucleo;
  let piccolaAccessoria = false;
  let accessoria = false;
  for (const o of occ) {
    const f = o.frase;
    // la piccola manutenzione è edile se non ha un oggetto o se l'oggetto è l'edificio (non «piccole manutenzioni dei serbatoi»)
    if (o.piccola && (!o.frase || EDIFICI.test(o.frase))) piccolaAccessoria = true;
    if (o.accessoria) accessoria = true;
    if (!f) {
      generica = true;
      soloApparecchiature = false;
      continue;
    }
    if (!APPARECCHIATURE.test(f)) soloApparecchiature = false;
    if (IMPIANTI_EDIFICIO.test(f)) {
      edificiDiretti = true;
      forti[ED].add("opere_edili");
      continue;
    }
    if (PAROLE_DI_IMPIANTO.test(o.testa)) {
      let trovate = 0;
      if (/\btecnologic\w*/.test(f)) tecnologici = true;
      if (/\bmeccanic\w*/.test(f)) meccanici = true;
      for (const q of QUALIFICHE) {
        if (q.re.test(f)) {
          forti[q.sc.settore].add(q.sc.id);
          trovate++;
        }
      }
      if (!trovate && !tecnologici && !meccanici) generica = true;
      continue;
    }
    if (PATRIMONIO.test(f)) {
      patrimonio = true;
      continue;
    }
    const debole = DEBOLI.find((x) => x.re.test(o.seguito));
    if (debole) {
      deboli[debole.sc.settore].add(debole.sc.id);
      continue;
    }
    const ogg = OGGETTI.filter((x) => x.re.test(f));
    if (ogg.length) {
      for (const x of ogg) forti[x.sc.settore].add(x.sc.id);
      continue;
    }
    if (EDIFICI.test(f)) {
      // «strutture e impianti», «edifici e relativi impianti»: edile e impianti insieme, come il patrimonio (F8)
      if (/\b(e|ed) (gli |i |relativi |dei |degli )?impiant/.test(f)) patrimonio = true;
      edificiDiretti = true;
      forti[ED].add(VINCOLO.test(frase) ? "immobili_tutelati" : "opere_edili");
      continue;
    }
    if (/^(manutenzion\w*|riparazion\w*)/.test(f)) continue;
  }
  // «piccola manutenzione» senza oggetto o degli edifici: è manutenzione edile generica (D-B5-11)
  if (piccolaAccessoria && !forti[EL].size && !forti[ID].size) forti[ED].add("opere_edili");
  // la manutenzione nominata in un elenco di servizi «soft» («custodia, vigilanza, pulizia e manutenzione ordinaria degli impianti
  // sportivi»): una componente di quell'appalto
  const inElencoSoft = occ.some((o) => p.slice(Math.max(0, o.i - 6), o.i).some((w) => SERVIZI_SOFT.test(w)));
  // elenchi di impianti fuori dalla frase dell'oggetto («manutenzione impiantistica presso le sedi (impianti elettrici, meccanici…)»)
  const menzionate = new Set<Disciplina>();
  for (const m of frase.matchAll(/\bimpiant\w*(( ,)? (e |ed |di |del |dei |degli |delle |per |la |il )*\w+){1,8}/g)) {
    for (const q of QUALIFICHE) {
      if (!q.re.test(m[0])) continue;
      menzionate.add(q.sc.settore);
      // l'oggetto è «impianti» o «impiantistica» senza dire quali: l'elenco che segue lo precisa (E9)
      if (generica) forti[q.sc.settore].add(q.sc.id);
    }
    if (/\bmeccanic/.test(m[0])) meccanici = meccanici || generica;
  }
  // gestione degli impianti termici senza la parola manutenzione: gestione calore (B10)
  const gestioneTermica = !conNucleo && GESTIONE_IMPIANTI_TERMICI.test(frase);
  const servizioEnergia = SERVIZIO_ENERGIA.test(frase) || (EFFICIENTAMENTO.test(frase) && /\b(conduzion\w*|gestion\w*)\b/.test(frase)) || gestioneTermica;
  const illuminazione = /\b(illuminazione pubblica|pubblica illuminazione|illuminazione stradale)\b/.test(frase);
  const globalService = GLOBAL_SERVICE_MANUTENZIONE.test(frase);
  const formulaIntegrata = FORMULE_INTEGRATE.test(frase);
  const soft = SOFT.test(frase) || (GLOBAL_SERVICE.test(frase) && !globalService) || d.altriSettoriAB.some((s) => s !== "multiservizi");
  const edificiNelTesto = /\b(edific\w*|immobil\w*|fabbricat\w*|sed[ei]|complessi|strutture|plessi|stabil[ei]|scuol\w*|uffic\w*|patrimonio|ospedal\w*|campus)\b/.test(frase);
  const lavori = LAVORI.test(frase);

  // contesti C (valgono per i settori considerati)
  // reti e territorio: nell'oggetto della manutenzione, o in tutto il testo se l'oggetto non c'è (il luogo non decide: «LOTTO 1 ACQUEDOTTO»
  // per le cabine elettriche dell'acquedotto, A6; «Terre d'Argine» nel nome dell'ente, A24)
  const senzaIlluminazione = (t: string) => t.replace(/\b(illuminazione pubblica|pubblica illuminazione|illuminazione stradale)\b/g, " ");
  // (un oggetto generico, «impianti tecnologici», conta solo se il testo parla di edifici: C16, impianti del traforo, resta C)
  const oggettoCerto = forti[EL].size > 0 || forti[ID].size > 0 || edificiDiretti || patrimonio || ((tecnologici || meccanici || generica) && edificiNelTesto);
  const reti = INFRASTRUTTURE.test(frase) || occ.some((o) => RETI.test(senzaIlluminazione(o.frase))) || (!oggettoCerto && RETI.test(senzaIlluminazione(frase)));
  const industrialeC = INDUSTRIALE_C.test(frase);
  const presidioC = PRESIDIO_ANTINCENDIO_C.test(frase) && !conNucleo;
  const verificheC = VERIFICHE.test(frase) && !conNucleo;
  const cpvPrincipaleProgettazione = !!d.cpvPrincipale?.startsWith("71");
  // la progettazione (o la direzione dei lavori) «governa» la manutenzione quando la regge direttamente («progettazione dei lavori di
  // manutenzione»); in un elenco («progettazione, realizzazione, conduzione e manutenzione», «servizi tecnici e lavori di manutenzione»)
  // la manutenzione è affidata anche lei (B6, F8)
  const governata = (i: number) => {
    let k = i - 1;
    while (k >= 0 && /^(dei|degli|delle|di|del|della|dello|lavori|interventi|opere|per|la|le|il|i|l|lo|gli|esecutiv\w*|definitiv\w*)$/.test(p[k])) k--;
    return k >= 0 && /^(progettazion\w*|direzion\w*|collaud\w*|coordinament\w*|ingegneri\w*|architettur\w*|diagnos\w*)$/.test(p[k]);
  };
  const progettazioneC = (cpvPrincipaleProgettazione || PROGETTAZIONE.test(frase)) && !ESECUZIONE.test(frase) && occ.every((o) => governata(o.i));
  const forte = TRASFORMAZIONE_FORTE.test(frase) || (!!d.cpvPrincipale && COSTRUZIONE_CPV(d.cpvPrincipale) && !conNucleo);
  const debolTrasf = TRASFORMAZIONE_DEBOLE.test(frase) || (!!d.cpvPrincipale && RISTRUTTURAZIONE_CPV(d.cpvPrincipale));
  const ricorrente = RICORRENTE.test(frase);
  const efficientamento = EFFICIENTAMENTO.test(frase) || NUOVA_INSTALLAZIONE.test(frase);
  const trasporto = TRASPORTO.test(frase);

  // ── manutenzione integrata ──
  const discipline = new Set<Disciplina>();
  if (forti[EL].size) discipline.add(EL);
  if (forti[ID].size || meccanici) discipline.add(ID);
  if (edificiDiretti || [...forti[ED]].length) discipline.add(ED);
  const disciplineImpianti = [...discipline].filter((x) => x !== ED);
  const disciplineCpv = new Set(voci.filter((v) => v.settore !== IN).map((v) => v.settore));
  const cpvIntegrata = vociDi(IN);
  // il servizio energia sugli impianti tecnologici non è un appalto integrato di manutenzione: integrata B più sotto (B1)
  const assorbe = globalService || formulaIntegrata || (tecnologici && conNucleo && !SERVIZIO_ENERGIA.test(frase));
  let integrata: Esito | null = null;
  let modo: "assorbe" | "discipline" | "patrimonio" | "generica" | null = null;
  if (conNucleo && assorbe) {
    modo = "assorbe";
    const sc = globalService ? ["global_service_manutenzione"] : tecnologici || formulaIntegrata ? ["impianti_tecnologici_integrati"] : [];
    integrata = { livello: "A", sottocategorie: sc, regole: [regola("appalto_integrato", globalService ? M.globalService : tecnologici ? M.tecnologici : M.globalService)] };
  } else if (conNucleo && discipline.size >= 2) {
    modo = "discipline";
    const sc = discipline.has(ED) ? ["manutenzione_patrimonio"] : ["impianti_tecnologici_integrati"];
    integrata = { livello: "A", sottocategorie: sc, regole: [regola("appalto_integrato", M.integrato)] };
  } else if (conNucleo && patrimonio) {
    modo = "patrimonio";
    integrata = { livello: "A", sottocategorie: ["manutenzione_patrimonio"], regole: [regola("appalto_integrato", M.patrimonio)] };
  } else if (conNucleo && generica && !discipline.size && edificiNelTesto && (cpvIntegrata.length || disciplineCpv.size >= 2)) {
    modo = "generica";
    const sc = cpvIntegrata.map((v) => v.sottocategoria);
    integrata = { livello: "A", sottocategorie: sc, regole: [regola("cpv_specifico_confermato", M.generica)] };
  }
  if (integrata && PRESIDIO_TECNICO.test(frase)) integrata.sottocategorie.push("presidio_tecnico");

  const risultati = new Map<SettoreManutenzione, Esito>();
  const considerati = new Set<SettoreManutenzione>(voci.map((v) => v.settore));

  // ── discipline ──
  for (const s of [EL, ID, ED] as Disciplina[]) {
    const cpv = vociDi(s);
    const scCpv = cpv.map((v) => v.sottocategoria);
    if (forti[s].size || deboli[s].size || menzionate.has(s)) considerati.add(s);
    if (integrata && modo === "assorbe") {
      // le discipline sono assorbite; resta solo il CPV principale, se è dell'unica disciplina con CPV nella gara (S2, D3; non F3/F4)
      if (principale?.settore === s && disciplineCpv.size === 1) risultati.set(s, { livello: "B", sottocategorie: scCpv, regole: [regola("componente_di_appalto_integrato", M.componente)] });
      continue;
    }
    let e: Esito | null = null;
    if (forti[s].size) {
      const sc = [...forti[s]];
      if (integrata && (modo === "discipline" || modo === "patrimonio" || modo === "generica")) {
        // R-4: lavori di manutenzione espressa degli immobili = edile pertinente anche dentro l'appalto integrato (F7)
        e = s === ED && edificiDiretti && lavori ? { livello: "A", sottocategorie: sc, regole: [regola("manutenzione_ricorrente", M.oggetto)] } : { livello: "B", sottocategorie: sc, regole: [regola("componente_di_appalto_integrato", M.componente)] };
      } else {
        e = { livello: "A", sottocategorie: sc, regole: [regola(cpv.length ? "cpv_specifico_confermato" : "parole_chiave", cpv.length ? M.cpvConfermato : M.oggetto)] };
      }
    } else if (deboli[s].size) {
      e = { livello: "B", sottocategorie: [...deboli[s]], regole: [regola("cpv_specifico_non_confermato", M.debole)] };
    } else if (s === ED && patrimonio) {
      e = { livello: "B", sottocategorie: ["opere_edili"], regole: [regola("componente_di_appalto_integrato", M.componente)] };
    } else if (menzionate.has(s) && integrata && s !== ED) {
      e = { livello: "B", sottocategorie: scCpv, regole: [regola("componente_di_appalto_integrato", M.componente)] };
    } else if (cpv.length) {
      const soloQuesta = disciplineCpv.size === 1;
      if (principale?.settore === s && soloQuesta && (conNucleo || !lavori)) {
        // il CPV principale è del settore: confermato da una manutenzione generica dell'edificio (A), altrimenti B (§4.5)
        e = !integrata && conNucleo && generica && edificiNelTesto
          ? { livello: "A", sottocategorie: scCpv, regole: [regola("cpv_specifico_confermato", M.cpvConfermato)] }
          : { livello: "B", sottocategorie: scCpv, regole: [regola(integrata ? "componente_di_appalto_integrato" : "cpv_specifico_non_confermato", integrata ? M.componente : M.cpvNonConfermato)] };
      } else if (s === ED && (efficientamento || /\b(lavori|opere) edil\w*/.test(frase))) {
        e = { livello: "B", sottocategorie: scCpv, regole: [regola(efficientamento ? "adeguamento_o_sostituzione" : "accordo_quadro_lavori_senza_parola_manutenzione", efficientamento ? M.efficientamento : M.senzaParolaManutenzione)] };
      } else if (!integrata || !conNucleo) {
        e = { livello: "C", sottocategorie: [], regole: [regola("cpv_generico_senza_oggetto", M.cpvSenzaOggetto)] };
      }
    } else if (s === ED && EFFICIENTAMENTO.test(frase) && /\befficientament\w* energetic\w* (dell|degli|del|della|delle|di) (edilizi\w*|edific\w*|immobil\w*|fabbricat\w*)/.test(frase)) {
      e = { livello: "B", sottocategorie: ["opere_edili"], regole: [regola("adeguamento_o_sostituzione", M.efficientamento)] };
      considerati.add(ED);
    }
    if (s === ID && servizioEnergia && (!e || e.livello !== "C" || e.regole[0]?.id === "cpv_generico_senza_oggetto")) {
      considerati.add(ID);
      e = { livello: "B", sottocategorie: ["gestione_calore_energia"], regole: [regola("servizio_energia_epc", M.servizioEnergia)] };
    }
    if (e) risultati.set(s, e);
  }
  if (integrata) {
    considerati.add(IN);
    risultati.set(IN, integrata);
  } else {
    // integrata B o C senza un appalto integrato
    const unaDisciplinaImpianti = disciplineImpianti.length === 1;
    let e: Esito | null = null;
    if (conNucleo && principale?.cpv === "50700000" && unaDisciplinaImpianti && !(servizioEnergia && !tecnologici)) {
      e = { livello: "B", sottocategorie: ["global_service_manutenzione"], regole: [regola("cpv_integrata_monodisciplina", M.monodisciplina)] };
    } else if ((cpvIntegrata.length || conNucleo) && (GLOBAL_SERVICE.test(frase) || /\bfacility management\b/.test(frase) || (soft && d.altriSettoriAB.includes("multiservizi")))) {
      if (cpvIntegrata.length || /\bmanutenzion\w*/.test(frase)) e = { livello: "B", sottocategorie: cpvIntegrata.map((v) => v.sottocategoria), regole: [regola("manutenzione_in_multiservizi", M.inMultiservizi)] };
    } else if (servizioEnergia && (tecnologici || /\bimpianti tecnologic/.test(frase))) {
      e = { livello: "B", sottocategorie: ["impianti_tecnologici_integrati"], regole: [regola("servizio_energia_epc", M.servizioEnergia)] };
    } else if (cpvIntegrata.length && !conNucleo) {
      e = principale?.settore === IN && !d.altriSettoriAB.length
        ? { livello: "B", sottocategorie: cpvIntegrata.map((v) => v.sottocategoria), regole: [regola("cpv_specifico_non_confermato", M.cpvNonConfermato)] }
        : { livello: "C", sottocategorie: [], regole: [regola("cpv_generico_senza_oggetto", M.cpvSenzaOggetto)] };
    } else if (cpvIntegrata.length && conNucleo && !discipline.size && !generica && !deboli[ED].size && !deboli[ID].size) {
      e = { livello: "B", sottocategorie: cpvIntegrata.map((v) => v.sottocategoria), regole: [regola("cpv_specifico_non_confermato", M.cpvNonConfermato)] };
    } else if (/\bimpianti tecnologic/.test(frase)) {
      considerati.add(IN);
    }
    if (e) {
      considerati.add(IN);
      risultati.set(IN, e);
    }
  }
  // le discipline elettrica e idraulica correlate nel servizio energia, se hanno CPV o oggetto
  if (servizioEnergia && (tecnologici || /\bimpianti tecnologic/.test(frase))) {
    for (const s of [EL] as Disciplina[]) {
      if (vociDi(s).length && (!risultati.has(s) || risultati.get(s)!.regole[0]?.id === "cpv_generico_senza_oggetto")) risultati.set(s, { livello: "B", sottocategorie: vociDi(s).map((v) => v.sottocategoria), regole: [regola("servizio_energia_epc", M.servizioEnergia)] });
    }
  }

  // ── modificatori: B e C sui settori considerati ──
  for (const s of considerati) {
    const e = risultati.get(s) ?? null;
    const c = (id: string, motivo: string) => risultati.set(s, { livello: "C", sottocategorie: [], regole: [regola(id, motivo)] });
    const b = (id: string, motivo: string, sc?: string[]) => {
      if (!e) return;
      if (e.livello === "A") risultati.set(s, { livello: "B", sottocategorie: sc ?? e.sottocategorie, regole: [regola(id, motivo), ...e.regole] });
    };
    // C fermi
    if (industrialeC) {
      c("impianti_industriali", M.industriale);
      continue;
    }
    if (reti && !(s === ED && edificiDiretti && OPERE_D_ARTE.test(frase))) {
      if (!(trasporto && edificiDiretti && !/\b(strad\w*|autostrad\w*|trafor\w*|reti|reflu\w*|fognari\w*|depura\w*)\b/.test(frase) && s === ED)) {
        c("reti_e_territorio", M.reti);
        continue;
      }
    }
    if (presidioC && (s === EL || s === IN)) {
      c("presidio_antincendio_non_manutentivo", M.presidio);
      continue;
    }
    if (verificheC && (s === EL || s === ID)) {
      c("verifiche_ispettive", M.verifiche);
      continue;
    }
    if (progettazioneC) {
      c("progettazione_e_ingegneria", M.progettazione);
      continue;
    }
    if (conNucleo && soloApparecchiature) {
      c("apparecchiature_non_impianti", M.apparecchiature);
      continue;
    }
    if (forte) {
      if (!conNucleo || !ricorrente) {
        c("costruzione_e_trasformazione", M.trasformazione);
        continue;
      }
      b("costruzione_e_trasformazione", M.ristrutturazione);
      continue;
    }
    if (!e || e.livello === "C") continue;
    // B
    if (s === ED && reti && edificiDiretti && OPERE_D_ARTE.test(frase)) {
      b("contesto_infrastrutturale", M.misto);
      continue;
    }
    if (debolTrasf && conNucleo) {
      b(d.cpvPrincipale && RISTRUTTURAZIONE_CPV(d.cpvPrincipale) ? "costruzione_e_trasformazione" : "adeguamento_o_sostituzione", d.cpvPrincipale && RISTRUTTURAZIONE_CPV(d.cpvPrincipale) ? M.costruzioneCpv : M.ristrutturazione);
      continue;
    }
    if (efficientamento) {
      b("straordinaria_con_intervento_impiantistico", M.efficientamento);
      continue;
    }
    if (INDUSTRIALE_B.test(frase)) {
      b("contesto_industriale", M.industrialeB);
      continue;
    }
    if (s === EL && illuminazione) {
      b("illuminazione_pubblica", M.illuminazione, ["illuminazione_pubblica"]);
      continue;
    }
    if (s === ED && CIMITERI.test(frase)) {
      b("contesto_cimiteriale", M.cimiteri);
      continue;
    }
    if (trasporto && s === IN && modo === "assorbe" && !globalService && !formulaIntegrata) {
      b("contesto_infrastrutturale", M.trasportoB);
      continue;
    }
    if (trasporto && s !== IN && s !== ED && !forti[s].size && e.livello === "A") {
      b("contesto_infrastrutturale", M.trasportoB);
      continue;
    }
    if ((piccolaAccessoria || accessoria || (s === ED && inElencoSoft)) && d.altriSettoriAB.some((x) => x !== "multiservizi") && !integrata) {
      b("manutenzione_accessoria", M.accessoria);
      continue;
    }
  }
  // l'illuminazione pubblica senza altro: elettrica B (anche senza la parola manutenzione: «gestione degli impianti di illuminazione pubblica»)
  if (illuminazione && !risultati.has(EL) && (vociDi(EL).length || conNucleo || /\bgestion\w*/.test(frase)) && !reti) {
    risultati.set(EL, { livello: "B", sottocategorie: ["illuminazione_pubblica"], regole: [regola("illuminazione_pubblica", M.illuminazione)] });
  }

  const valutazioni: Valutazione[] = [];
  for (const { id } of SETTORI_MANUTENZIONE) {
    const e = risultati.get(id);
    if (!e) continue;
    valutazioni.push(valutazione(id, e, vociDi(id).map((v) => v.cpv)));
  }
  const integrataA = risultati.get(IN)?.livello === "A";
  return { valutazioni, integrataPrevalente: integrataA && !soft };
}

// Le parole che nominano il servizio della ristorazione solo come LUOGO dell'appalto di manutenzione («centro di produzione pasti»): R-7,
// regressione approvata (S11). Si tolgono dal testo prima di ricontrollare la ristorazione.
export const LUOGHI_DELLA_RISTORAZIONE = /\b(centr\w* (di )?\w+ (dei |di )?pasti|cucin\w* centralizzat\w*)\b/g;
