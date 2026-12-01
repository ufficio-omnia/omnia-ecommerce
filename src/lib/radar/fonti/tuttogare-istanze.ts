// TuttoGare (Fase 2, seconda priorità del documento 60): ANAGRAFICA delle istanze lette dall'unica fonte «tuttogare» (un adattatore per
// molti enti, decisione del coordinamento del 26/11). Solo dati di configurazione e il riconoscimento dei collegamenti: nessuna rete, nessun
// database, nessun import (la usano piattaforme-calcoli.ts e tuttogare-calcoli.ts).
//
// Da dove vengono le istanze del pilota:
//   - ricognizione R4 del 26/11 (allegati/60/R4_tuttogare_portaleappalti.md): Roma Capitale, Università di Bari, Regione Siciliana, con lo
//     stesso formato verificato sulle tre;
//   - collegamenti già presenti nell'archivio (D3 del 26/11, allegati/60/D3_risultato_26nov.csv): i domini «*.tuttogare.it» con più gare.
//
// DA CONFERMARE: nome esatto degli enti e beneficiari delle istanze a più enti. Regioni confermate (collaudo del 26/11, verbale 60G: la
// CUC Castelli della Sapienza è nel Lazio). I CODICI FISCALI NON si scrivono qui finché non vengono dall'anagrafica ufficiale (IPA) o dal CIG tramite la PVL: mai indovinati.
// La scoperta automatica di altre istanze è un tema a parte (non ora).
import type { IdRegione } from "../territorio";

export type EnteTuttoGare = { denominazione: string; codiceFiscale: string | null; comune: string | null; provincia: string | null };

export type IstanzaTuttoGare = {
  // host canonico (minuscolo): l'identità delle gare è «tuttogare:<host>:<codice>»
  host: string;
  // host che reindirizzano a quello canonico (R4: romacapitale.tuttogare.it → 301 → appalti.comune.roma.it); un collegamento verso un alias
  // dà la stessa identità. Il lettore usa SOLO l'host canonico
  alias: readonly string[];
  nome: string;
  // regione delle gare (sede dell'ente); null = da confermare (la gara resta senza regione, mai una regione presunta)
  regione: IdRegione | null;
  // l'ente titolare dell'istanza. In un'istanza a più enti (centrale di committenza) è la centrale: l'ente della gara è il beneficiario
  ente: EnteTuttoGare;
  multiEnte: boolean;
  // beneficiario (come lo scrive la fonte, ridotto con chiaveBeneficiario) → ente. Vuota finché il campione non la riempie: un beneficiario
  // fuori mappa si scrive com'è, senza codice fiscale (mancante «codice_fiscale_ente»)
  beneficiari: Readonly<Record<string, EnteTuttoGare>>;
  // l'istanza si legge (oltre alle guardie della fonte: canale confermato, staging, riga accesa)
  attiva: boolean;
  // tetto di richieste per giro su questa istanza, home compresa (le altre gare si leggono ai giri seguenti)
  richiesteMassime: number;
  scoperta: "R4" | "D3";
  // Fase 2, cantiere TuttoGare/AF (01/12): la FONTE che legge l'istanza. Assente = «tuttogare» (le istanze di prima, invariate). «asmecomm» =
  // fonte propria e NASCOSTA ai clienti (decisione D1 del coordinamento: proposta A), stesso software e stesso lettore di TuttoGare; la chiave
  // delle sue gare è «asmecomm:<codice>» (chiaveGaraTuttoGare)
  fonte?: "asmecomm";
};

/** Le fonti che leggono istanze col lettore di TuttoGare. */
export type FonteTuttoGare = "tuttogare" | "asmecomm";
export const fonteIstanzaTuttoGare = (istanza: IstanzaTuttoGare): FonteTuttoGare => istanza.fonte ?? "tuttogare";

/**
 * La CHIAVE (identità) di una gara letta col lettore di TuttoGare: «tuttogare:<host>:<codice>» (il codice è dell'istanza, decisione (b) del
 * 26/11), oppure per ASMECOMM, un solo host e fonte propria, «asmecomm:<codice>».
 */
export function chiaveGaraTuttoGare(istanza: IstanzaTuttoGare, codice: string): string {
  return fonteIstanzaTuttoGare(istanza) === "asmecomm" ? `asmecomm:${codice}` : `tuttogare:${istanza.host}:${codice}`;
}

export const ISTANZE_TUTTOGARE: readonly IstanzaTuttoGare[] = [
  {
    host: "appalti.comune.roma.it",
    alias: ["romacapitale.tuttogare.it"],
    nome: "Roma Capitale",
    regione: "lazio",
    ente: { denominazione: "Roma Capitale", codiceFiscale: null, comune: "Roma", provincia: "RM" },
    multiEnte: false,
    beneficiari: {},
    attiva: true,
    richiesteMassime: 12,
    scoperta: "R4",
  },
  {
    host: "gareappalti.uniba.it",
    alias: [],
    nome: "Università degli Studi di Bari Aldo Moro",
    regione: "puglia",
    ente: { denominazione: "Università degli Studi di Bari Aldo Moro", codiceFiscale: null, comune: "Bari", provincia: "BA" },
    // R4: un avviso con beneficiario Uniba ma sedi di un liceo fiorentino. Un beneficiario diverso dall'ente si scrive com'è e si segnala
    // («ente_da_verificare»), mai attribuito all'università
    multiEnte: false,
    beneficiari: {},
    attiva: true,
    richiesteMassime: 12,
    scoperta: "R4",
  },
  {
    host: "appalti.regionesiciliana.lavoripubblici.sicilia.it",
    alias: [],
    nome: "Regione Siciliana – centrale di committenza dei lavori pubblici",
    regione: "sicilia",
    ente: { denominazione: "Regione Siciliana", codiceFiscale: null, comune: null, provincia: null },
    multiEnte: true,
    beneficiari: {},
    attiva: true,
    richiesteMassime: 12,
    scoperta: "R4",
  },
  {
    host: "cuccastellidellasapienza.tuttogare.it",
    alias: [],
    nome: "Centrale unica di committenza «Castelli della Sapienza»",
    // Lazio: confermato dal collaudo sullo staging del 26/11 (verbale 60G), le gare unite per CIG sono di Castel Gandolfo e Marcellina
    // (provincia di Roma); fix autorizzato dal coordinamento. La provincia resta vuota (la centrale può servire comuni di più province)
    regione: "lazio",
    ente: { denominazione: "Centrale unica di committenza Castelli della Sapienza", codiceFiscale: null, comune: null, provincia: null },
    multiEnte: true,
    beneficiari: {},
    attiva: true,
    richiesteMassime: 8,
    scoperta: "D3",
  },
  {
    host: "cucterradileuca.tuttogare.it",
    alias: [],
    nome: "Centrale unica di committenza «Terra di Leuca»",
    regione: "puglia",
    ente: { denominazione: "Centrale unica di committenza Terra di Leuca", codiceFiscale: null, comune: null, provincia: "LE" },
    multiEnte: true,
    beneficiari: {},
    attiva: true,
    richiesteMassime: 8,
    scoperta: "D3",
  },
];

/**
 * ASMECOMM (ASMEL): stesso software di TuttoGare (Studio Amica), un solo host per circa 2.252 enti, soprattutto piccoli comuni del Sud.
 * FONTE PROPRIA «asmecomm», NASCOSTA ai clienti (0144), letta con il lettore di TuttoGare (decisione D1 del coordinamento, 01/12).
 * Ricognizione R-A del 01/12 (3 richieste): robots.txt vieta solo /documenti/ e /allegati/; home disegnata dal server con 81 gare attive,
 * lette dal parser della home di TuttoGare così com'è (procedure, tipologie, ente beneficiario, importo, scadenza); l'elenco completo di
 * /gare/index.php arriva da un JSON interno: NON si usa. Host dai collegamenti ufficiali già in archivio (D3: /gare/dettaglio.php?codice=N).
 * Enti di molte regioni: regione null (nessuna regione presunta; la dà l'unione per CIG con la PVL); beneficiari fuori mappa, senza codice
 * fiscale. Tetto: 25 richieste per giro (home compresa); le gare oltre il tetto ai giri seguenti.
 */
export const ISTANZE_ASMECOMM: readonly IstanzaTuttoGare[] = [
  {
    host: "piattaforma.asmecomm.it",
    alias: [],
    nome: "ASMECOMM (ASMEL)",
    regione: null,
    ente: { denominazione: "ASMEL – ASMECOMM", codiceFiscale: null, comune: null, provincia: null },
    multiEnte: true,
    beneficiari: {},
    attiva: true,
    richiesteMassime: 25,
    scoperta: "D3",
    fonte: "asmecomm",
  },
];

/** Tutte le istanze lette col lettore di TuttoGare, di ogni fonte (per riconoscere host e collegamenti). */
export const ISTANZE_LETTORE_TUTTOGARE: readonly IstanzaTuttoGare[] = [...ISTANZE_TUTTOGARE, ...ISTANZE_ASMECOMM];

// Le altre istanze trovate nei collegamenti dell'archivio (D3), NON nel pilota: anagrafica da costruire quando si estende.
export const ISTANZE_CANDIDATE_TUTTOGARE: readonly string[] = [
  "atmspa.tuttogare.it",
  "usrc.tuttogare.it",
  "cucunion3.tuttogare.it",
  "cucentroterraidruntino.tuttogare.it",
  "cuccasarano.tuttogare.it",
];

const HOST_VALIDO = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** L'istanza dell'anagrafica per un host (canonico o alias); null se l'host non è in anagrafica (mai riconosciuto per somiglianza). */
export function istanzaDaHost(host: string | null | undefined): IstanzaTuttoGare | null {
  const h = (host ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!HOST_VALIDO.test(h)) return null;
  return ISTANZE_LETTORE_TUTTOGARE.find((i) => i.host === h || i.alias.includes(h)) ?? null;
}

// il codice della gara nel collegamento del dettaglio (R4: «/gare/dettaglio.php?codice=N», confermato su 3 istanze): il codice dell'URL, NON
// il «Gara #» mostrato nella pagina
export const PERCORSO_DETTAGLIO_TUTTOGARE = "/gare/dettaglio.php";

/**
 * «https://romacapitale.tuttogare.it/gare/dettaglio.php?codice=4321» → «tuttogare:appalti.comune.roma.it:4321». SOLO istanze in anagrafica,
 * SOLO la pagina del dettaglio con il parametro «codice» numerico; altrimenti null. ASMECOMM (fonte propria):
 * «https://piattaforma.asmecomm.it/gare/dettaglio.php?codice=126411» → «asmecomm:126411» (chiaveGaraTuttoGare).
 */
export function idTuttoGareDaUrl(url: string | null | undefined): string | null {
  const s = (url ?? "").trim().replace(/&amp;/g, "&");
  if (!s || s.length > 2000) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const istanza = istanzaDaHost(u.hostname);
  if (!istanza || u.pathname !== PERCORSO_DETTAGLIO_TUTTOGARE) return null;
  const codici = u.searchParams.getAll("codice");
  if (codici.length !== 1 || !/^\d{1,12}$/.test(codici[0])) return null;
  return chiaveGaraTuttoGare(istanza, codici[0]);
}

/** Il codice ASMECOMM in un collegamento ufficiale (PVL e TED in archivio: /gare/dettaglio.php?codice=N): solo per i SUGGERIMENTI. */
export function codiceAsmecommDaUrl(url: string | null | undefined): string | null {
  const id = idTuttoGareDaUrl(url);
  return id && id.startsWith("asmecomm:") ? id.slice("asmecomm:".length) : null;
}
