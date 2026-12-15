// AUT-5 QUATER — abbinamento delle proposte alle pagine di OMNIA AI e raggruppamento semantico. Deterministico, senza modelli.
//
// Sostituisce, per le proposte del livello 2 (analisi strategica e analisi dei concorrenti), la sola percentuale di parole in comune
// (cannibalizzazione.ts), che con parole comuni a tutto il settore («offerta tecnica», «gare d'appalto», «software») abbinava temi
// estranei: «servizi in sanità» → /settori/facchinaggio, cinque temi diversi → /casi-studio, contratti collettivi → /glossario.
//
// Regole:
//   1. Pertinenza tematica SOLO su parole specifiche: le parole generiche (intelligenza artificiale, software…) e quelle del dominio
//      (offerta, tecnica, gara, appalto, servizi…) non dimostrano nulla, perché compaiono in quasi tutte le pagine.
//   2. Settore: un tema di un settore (pulizie, sanità, servizi IT, lavori…) si abbina solo a pagine dello stesso settore; una pagina di
//      settore accoglie solo temi del suo settore.
//   3. Tipologia e intento: una guida non diventa l'aggiornamento di una pagina commerciale, una voce di glossario non assorbe una guida,
//      un confronto non finisce in un caso studio (salvo keyword o titolo identici).
//   4. Pubblicate e pianificate sono distinte: «aggiornamento» solo di pagine pubblicate; una pagina soltanto pianificata riceve il tema
//      come contributo alla sua scheda.
//   5. Hub e pagine indice (home, /guide, /glossario, /settori, /strumenti, /magazine, /casi-studio) non sono mai destinazioni generiche.
//   6. Abbinamento dubbio (punteggio intermedio, tipologia diversa, pagina bloccata o due pagine quasi pari): la proposta resta
//      «da verificare», senza URL, con le pagine candidate dichiarate. Mai un URL arbitrario.
//   7. Raggruppamento: proposte equivalenti (stessa pagina e stesso intervento, stessa keyword, stesso tema) diventano UNA opportunità
//      che raccoglie tutte le evidenze e le fonti; le proposte solo affini restano distinte ma vengono segnalate.
import { classifica } from "@/lib/seo/keyword-intelligence/classifica";
import { normalizzaKeyword, PAROLE_GENERICHE, type Evidenza, type Opportunita, type TipoOpportunita } from "./crescita";

// ───── Parole ─────
const PAROLE_VUOTE = new Set(
  "della delle degli dello dell sull nell dall all alla alle agli allo nella nelle negli nello sulla sulle sugli come cosa sono essere anche questo questa questi queste quali quale per con tra fra una uno gli dei del nel sul che non piu sia loro ogni dove quando prima dopo cosi senza oltre verso dalle dalla dagli dallo sulle loro tutto tutti tutte".split(" "),
);
/** Parole del DOMINIO: compaiono in quasi tutte le pagine del sito, quindi da sole non dimostrano che due temi coincidono. */
const PAROLE_DOMINIO = new Set(
  (
    "offerta offerte tecnica tecniche tecnico tecnici gara gare appalto appalti appaltare appaltanti pubblico pubblica pubblici pubbliche servizio servizi " +
    "contratto contratti impresa imprese aziendali aziende azienda documento documenti documentazione relazione relazioni guida guide pagina pagine " +
    "rafforzare esistente esistenti omnia settore settori nuova nuovo nuove nuovi pratica pratiche pratico operativa operativo operative " +
    "preparare prepararsi scrivere scritta cambia cambiano contano spiegata spiegato spiegati contenuti contenuto elementi cosa fare decidere " +
    "partecipanti procedure procedura capire leggere lettura italiane italiano parte parti ruolo esempio esempi caso casi " +
    // parole della FORMA della proposta, non del tema
    "magazine categoria categorie articolo articoli primo prima voce voci glossario approfondimento approfondimenti sezione sezioni domande frequenti " +
    "figlia figlie commerciale ampliare aggiornare ottimizzare migliorare potenziare riallineare rendere esplicito esplicita dedicata dedicato " +
    // parole dell'INTERVENTO o di contorno, non del tema
    "intento famiglia posizionamento home homepage collegamenti collegarla collegare interni interno inserire keyword master aggiornamento " +
    "rilevante ufficiale ufficiali funzionalita dichiarata principio controllo controlli umano verifica verifiche differenza differenze " +
    "serve servono verificato verificata verificare misurarlo leggerlo prepararsi investire definite ancora coerenza finali finale centrato scrive scrivere riflessi quanto quanta " +
    "esempi sezioni domande frequenti lista spiegate spiegato deve devono lato fase prima tutto amministrazione amministrazioni stazione " +
    "stazioni forniture fornitura lavoro attivita cosa sanare applicabile obblighi prova trasmissione osservatorio struttura modello scaricabile"
  ).split(" "),
);
/** Parole che esprimono lo stesso intento COMPARATIVO: valgono come un unico tema («scegliere», «migliori», «confronto»). */
const COMPARATIVE = new Set("scegliere scegli sceglie scelta miglior migliore migliori confronto confronti confrontare alternativa alternative comparazione".split(" "));
/** Sigle brevi che sono temi specifici a pieno titolo (la soglia delle 4 lettere le perderebbe). */
const SIGLE = new Set(["cig", "cup", "soa", "cam", "rup", "iva", "cpv", "rsa", "ict"]);

/** Radice: le prime 6 lettere; le parole brevi perdono la vocale finale («busta»/«buste», «gara»/«gare»). */
const radice = (w: string) => (w.length > 6 ? w.slice(0, 6) : w.length > 4 ? w.replace(/[aeiou]$/, "") : w);
/** Radici delle parole SPECIFICHE (niente parole vuote, generiche o di dominio). */
/** Normalizzazione SENZA il taglio a 120 caratteri di normalizzaKeyword (che spezzava le parole dei titoli lunghi: «tecnica» → «tecn»). */
const normalizzaTesto = (s: string) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function radiciSpecifiche(testo: string): Set<string> {
  const out = new Set<string>();
  for (const w of normalizzaTesto(testo).split(" ")) {
    if (!w) continue;
    if (SIGLE.has(w)) {
      out.add(w);
      continue;
    }
    if (COMPARATIVE.has(w)) {
      out.add("confro");
      continue;
    }
    if (w === "valutare" || w === "decidere" || w.startsWith("decision")) {
      out.add("decid");
      continue;
    }
    if (w.length < 4 || PAROLE_VUOTE.has(w) || PAROLE_GENERICHE.has(w) || PAROLE_DOMINIO.has(w) || /^\d+$/.test(w)) continue;
    out.add(radice(w));
  }
  return out;
}
const comuni = (a: Set<string>, b: Set<string>) => [...a].filter((x) => b.has(x));
const jaccard = (a: Set<string>, b: Set<string>) => {
  const n = comuni(a, b).length;
  return a.size && b.size ? n / (a.size + b.size - n) : 0;
};

// ───── Settori ─────
/** Settori riconosciuti nel testo. Oltre a quelli presidiati da OMNIA AI, quelli NON presidiati (sanità, servizi IT, lavori…). */
const SETTORI: { id: string; re: RegExp }[] = [
  { id: "pulizie-sanificazione", re: /\b(pulizi\w*|sanificazion\w*|igiene ambientale)\b/ },
  { id: "facility-management", re: /\b(facility|multiservizi|global service|manutenzion\w*)\b/ },
  { id: "portierato-vigilanza", re: /\b(portierat\w*|vigilanz\w*|guardiani\w*|reception|fiduciar\w*)\b/ },
  { id: "facchinaggio-ausiliariato", re: /\b(facchinagg\w*|traslo\w*|movimentazion\w*|ausiliar\w*)\b/ },
  { id: "ristorazione-collettiva", re: /\b(ristorazion\w*|mensa|mense|refezion\w*|catering)\b/ },
  { id: "sanita", re: /\b(sanit(a|ari\w*)|socio ?(sanitar\w*|assistenz\w*)|ospedal\w*|asl|rsa)\b/ },
  { id: "it-digitale", re: /\b(informatic\w*|servizi it|ict|digitali alla pa|digitali per la pa|servizi digitali)\b/ },
  { id: "lavori-edilizia", re: /\b(lavori pubblici|nei lavori|per i lavori|lavori e (nei )?servizi|edil\w*|opere pubbliche|soa)\b/ },
  { id: "trasporti", re: /\b(trasport\w*)\b/ },
];
/** Settori fuori dalla specializzazione: un tema che li nomina non si abbina a pagine che non li nominano. */
const SETTORI_NON_PRESIDIATI = new Set(["sanita", "it-digitale", "lavori-edilizia", "trasporti"]);
const SETTORE_DA_CLUSTER: Record<string, string> = {
  pulizie: "pulizie-sanificazione",
  "facility-management": "facility-management",
  "portierato-vigilanza": "portierato-vigilanza",
  "facchinaggio-ausiliariato": "facchinaggio-ausiliariato",
  ristorazione: "ristorazione-collettiva",
};
export const settoriDi = (testo: string): Set<string> => {
  const t = normalizzaTesto(testo);
  return new Set(SETTORI.filter((s) => s.re.test(t)).map((s) => s.id));
};

// ───── Catalogo delle pagine ─────
export type FormaPagina = "home" | "indice" | "commerciale" | "confronto" | "settore" | "guida" | "approfondimento" | "glossario" | "strumento" | "magazine" | "caso-studio" | "istituzionale";
export type StatoPagina = "pubblicata" | "pianificata" | "bloccata";
export type PaginaCatalogo = {
  url: string;
  titolo: string;
  forma: FormaPagina;
  stato: StatoPagina;
  cluster: string | null;
  intento: string | null;
  keyword: string | null;
  secondarie: string[];
  settori: string[];
};
/** Pagine indice: mai destinazioni generiche di contenuti specialistici. */
export const URL_INDICE = new Set(["/", "/guide", "/glossario", "/settori", "/strumenti", "/magazine", "/casi-studio", "/approfondimenti", "/confronti", "/soluzioni"]);

const FORMA_DA_TIPO: Record<string, FormaPagina> = {
  soluzione: "commerciale",
  funzionalita: "commerciale",
  commerciale: "commerciale",
  hub: "indice",
  archivio: "indice",
  settore: "settore",
  guida: "guida",
  strumento: "strumento",
  glossario: "glossario",
  istituzionale: "istituzionale",
  magazine: "magazine",
  "caso-studio": "caso-studio",
};
/** Forma di una pagina dal suo URL (quando il tipo non è noto). */
export function formaDaUrl(url: string): FormaPagina {
  if (url === "/") return "home";
  if (URL_INDICE.has(url)) return "indice";
  if (url.startsWith("/guide/")) return "guida";
  if (url.startsWith("/glossario/")) return "glossario";
  if (url.startsWith("/approfondimenti/")) return "approfondimento";
  if (url.startsWith("/confronti/")) return "confronto";
  if (url.startsWith("/magazine/") || url.startsWith("/articoli/")) return "magazine";
  if (url.startsWith("/settori/")) return "settore";
  if (url.startsWith("/strumenti/")) return "strumento";
  if (url.startsWith("/casi-studio/")) return "caso-studio";
  return "commerciale";
}

export type VoceCatalogo = {
  url: string;
  titolo?: string | null;
  tipo?: string | null;
  stato?: string | null;
  cluster?: string | null;
  intento?: string | null;
  keyword?: string | null;
  secondarie?: string[] | null;
};
const statoDa = (s: string | null | undefined): StatoPagina | null => {
  if (!s) return null;
  const t = s.toLowerCase();
  if (t === "pubblicata" || t === "pubblicato") return "pubblicata";
  if (t === "bloccata" || t === "bloccato") return "bloccata";
  return "pianificata";
};

/**
 * Catalogo unico: una voce per URL. Lo stato «pubblicata» vince sempre (registro, CMS o piano che la danno pubblicata); i metadati
 * (forma, cluster, intento, keyword) vengono dalla voce più ricca. La home è sempre presente e pubblicata (destinazione solo esplicita).
 */
export function costruisciCatalogo(voci: VoceCatalogo[]): PaginaCatalogo[] {
  const m = new Map<string, PaginaCatalogo>();
  const tutte: VoceCatalogo[] = [{ url: "/", titolo: "Home page di OMNIA AI", tipo: null, stato: "pubblicata" }, ...voci];
  for (const v of tutte) {
    const url = (v.url ?? "").trim().toLowerCase().replace(/(.)\/+$/, "$1");
    if (!url.startsWith("/")) continue;
    const forma = URL_INDICE.has(url) ? formaDaUrl(url) : ((v.tipo ? FORMA_DA_TIPO[v.tipo] : undefined) ?? formaDaUrl(url));
    const stato = statoDa(v.stato) ?? "pianificata";
    const keyword = v.keyword?.trim() || null;
    const secondarie = (v.secondarie ?? []).filter(Boolean);
    const titolo = (v.titolo ?? "").trim() || keyword || url;
    const prima = m.get(url);
    if (!prima) {
      const settori = new Set(settoriDi(`${titolo} ${keyword ?? ""} ${secondarie.join(" ")} ${url.replace(/[/-]/g, " ")}`));
      if (forma === "settore" && v.cluster && SETTORE_DA_CLUSTER[v.cluster]) settori.add(SETTORE_DA_CLUSTER[v.cluster]);
      m.set(url, { url, titolo, forma, stato, cluster: v.cluster ?? null, intento: v.intento ?? null, keyword, secondarie, settori: [...settori] });
      continue;
    }
    if (stato === "pubblicata") prima.stato = "pubblicata";
    else if (prima.stato !== "pubblicata" && stato === "bloccata") prima.stato = "bloccata";
    if (!prima.keyword && keyword) prima.keyword = keyword;
    if (!prima.cluster && v.cluster) prima.cluster = v.cluster;
    if (!prima.intento && v.intento) prima.intento = v.intento;
    if (secondarie.length) prima.secondarie = [...new Set([...prima.secondarie, ...secondarie])];
    if ((prima.titolo === prima.url || prima.titolo === prima.keyword) && v.titolo) prima.titolo = v.titolo;
    if (v.tipo && FORMA_DA_TIPO[v.tipo] && !URL_INDICE.has(url)) prima.forma = FORMA_DA_TIPO[v.tipo];
    if (prima.forma === "settore" && v.cluster && SETTORE_DA_CLUSTER[v.cluster] && !prima.settori.includes(SETTORE_DA_CLUSTER[v.cluster])) prima.settori.push(SETTORE_DA_CLUSTER[v.cluster]);
  }
  return [...m.values()];
}
export const indicePagina = (p: PaginaCatalogo) => p.forma === "indice" || p.forma === "home" || URL_INDICE.has(p.url);

// ───── Profilo di una proposta ─────
export type PropostaAbbinamento = {
  titolo: string;
  keyword?: string | null;
  tipo: TipoOpportunita;
  urlProposto?: string | null;
  intento?: string | null;
  cluster?: string | null;
  motivazione?: string | null;
};
export type ProfiloProposta = {
  tema: string;
  forma: FormaPagina;
  /** forma dichiarata (URL, tipo Magazine/commerciale, «voce di glossario») e non dedotta dall'intento */
  formaEsplicita: boolean;
  radiciKeyword: Set<string>;
  cluster: string;
  intento: string;
  settori: string[];
  radici: Set<string>;
  keyword: string | null;
};
/** «Rafforzare /x: tema» (conversione precedente) → «tema». */
export const temaDi = (titolo: string) => titolo.replace(/^rafforzare\s+\/[a-z0-9/-]*\s*:\s*/i, "").trim();
const FORMA_DA_PREFISSO: [string, FormaPagina][] = [
  ["/guide/", "guida"],
  ["/glossario/", "glossario"],
  ["/approfondimenti/", "approfondimento"],
  ["/confronti/", "confronto"],
  ["/soluzioni/", "commerciale"],
  ["/magazine/", "magazine"],
  ["/articoli/", "magazine"],
  ["/settori/", "settore"],
  ["/casi-studio/", "caso-studio"],
  ["/strumenti/", "strumento"],
];

export function profiloProposta(p: PropostaAbbinamento): ProfiloProposta {
  const tema = temaDi(p.titolo);
  const keyword = p.keyword?.trim() || null;
  const testo = `${tema} ${keyword ?? ""}`;
  const c = classifica(testo);
  const t = normalizzaTesto(tema);
  const url = p.urlProposto ?? null;
  let forma: FormaPagina | null = url ? (FORMA_DA_PREFISSO.find(([pre]) => url.startsWith(pre))?.[1] ?? null) : null;
  if (!forma) {
    if (p.tipo === "magazine") forma = "magazine";
    else if (p.tipo === "commerciale") forma = "commerciale";
    else if (/\b(voce di glossario|glossario)\b/.test(t)) forma = "glossario";
    else if (/\b(confronto|a confronto|vs|alternativ\w*|miglior[ei]?|come scegliere|scegliere|o consulente)\b/.test(t)) forma = "confronto";
    else {
      const intento = p.intento ?? c.intento;
      forma = intento === "comparativo" ? "confronto" : intento === "commerciale" || intento === "transazionale" ? (/^(come|cosa|perche|quando|quanto)\b/.test(t) ? "guida" : "commerciale") : "guida";
    }
  }
  const radici = radiciSpecifiche(testo);
  return {
    tema,
    forma,
    formaEsplicita: !!url || p.tipo === "magazine" || p.tipo === "commerciale" || forma === "glossario",
    cluster: c.cluster,
    intento: p.intento ?? c.intento,
    settori: [...settoriDi(testo)],
    radici,
    radiciKeyword: keyword ? radiciSpecifiche(keyword) : new Set<string>(),
    keyword: keyword ? normalizzaKeyword(keyword) : null,
  };
}

// ───── Punteggio proposta ↔ pagina ─────
const COMPATIBILI: Record<FormaPagina, FormaPagina[]> = {
  guida: ["guida", "approfondimento"],
  approfondimento: ["guida", "approfondimento"],
  glossario: ["glossario"],
  commerciale: ["commerciale", "settore"],
  confronto: ["confronto", "commerciale"],
  settore: ["settore"],
  magazine: ["magazine"],
  "caso-studio": ["caso-studio"],
  strumento: ["strumento"],
  home: [],
  indice: [],
  istituzionale: ["istituzionale"],
};
/** Forme diverse ma COMPLEMENTARI: la voce di glossario e la guida sullo stesso tema convivono (si collegano), non si sostituiscono. */
const COMPLEMENTARI: [FormaPagina, FormaPagina][] = [
  ["glossario", "guida"],
  ["glossario", "approfondimento"],
  ["magazine", "guida"],
  ["magazine", "approfondimento"],
  ["magazine", "glossario"],
  ["confronto", "guida"],
];
export const complementari = (a: FormaPagina, b: FormaPagina) =>
  // un articolo del Magazine non sostituisce mai una pagina stabile: al più la collega
  (a === "magazine") !== (b === "magazine") || COMPLEMENTARI.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
export const SOGLIA_ABBINATA = 0.6;
export const SOGLIA_DUBBIO = 0.35;
/** Due pagine compatibili con punteggi entro questo scarto: abbinamento ambiguo, decide una persona. */
const SCARTO_AMBIGUO = 0.05;

export type Confronto = { url: string; punteggio: number; motivi: string[]; formaOk: boolean; settoreOk: boolean; identica: boolean };

export function confrontaPagina(pr: ProfiloProposta, p: PaginaCatalogo): Confronto {
  const motivi: string[] = [];
  const kwPagina = [p.keyword, ...p.secondarie].filter((x): x is string => !!x).map(normalizzaKeyword);
  // keyword o titolo identici superano la tipologia (stessa ricerca), tranne per il Magazine: una notizia non entra in una pagina stabile
  const identica = pr.forma !== "magazine" && ((!!pr.keyword && kwPagina.includes(pr.keyword)) || normalizzaKeyword(pr.tema) === normalizzaKeyword(p.titolo));
  // settore: un tema di settore solo su pagine dello stesso settore; una pagina di settore solo temi del suo settore
  const settoreOk = pr.settori.length ? p.settori.some((s) => pr.settori.includes(s)) && pr.settori.every((s) => p.settori.includes(s) || !SETTORI_NON_PRESIDIATI.has(s)) : p.forma !== "settore";
  const formaOk = COMPATIBILI[pr.forma].includes(p.forma);
  let punteggio = 0;
  if (identica) {
    punteggio = 1;
    motivi.push(pr.keyword && kwPagina.includes(pr.keyword) ? `stessa keyword «${pr.keyword}»` : "stesso titolo");
  } else {
    const b = radiciSpecifiche(`${p.titolo} ${p.keyword ?? ""} ${p.secondarie.join(" ")}`);
    const c = comuni(pr.radici, b);
    if (c.length) {
      const j = jaccard(pr.radici, b);
      const cop = pr.radici.size >= 2 && c.length >= 2 ? c.length / pr.radici.size : 0;
      punteggio = Math.max(j, cop * 0.8);
      motivi.push(`parole specifiche in comune: ${c.join(", ")} (${Math.round(j * 100)}%)`);
      if (p.cluster && pr.cluster === p.cluster && punteggio >= 0.3) {
        punteggio += 0.1;
        motivi.push(`stesso cluster «${p.cluster}»`);
      }
    }
  }
  if (!formaOk) motivi.push(`tipologia diversa (proposta: ${pr.forma}, pagina: ${p.forma})`);
  if (!settoreOk) motivi.push(`settore diverso (proposta: ${pr.settori.join(", ") || "nessuno"}, pagina: ${p.settori.join(", ") || "nessuno"})`);
  return { url: p.url, punteggio: Math.min(1, Math.round(punteggio * 100) / 100), motivi, formaOk, settoreOk, identica };
}

// ───── Esito dell'abbinamento ─────
export type EsitoAbbinamento = {
  esito: "pubblicata" | "pianificata" | "nuova" | "da_verificare";
  url: string | null;
  punteggio: number;
  motivi: string[];
  candidati: { url: string; punteggio: number; motivi: string[] }[];
};

/** Abbinamento SEMANTICO di un tema (proposte di nuovi contenuti) alle pagine non indice del catalogo. */
export function abbinaTema(pr: ProfiloProposta, catalogo: PaginaCatalogo[]): EsitoAbbinamento {
  const pagine = new Map(catalogo.map((p) => [p.url, p]));
  const tutti = catalogo
    .filter((p) => !indicePagina(p))
    .map((p) => confrontaPagina(pr, p))
    .filter((c) => c.punteggio > 0 && c.settoreOk)
    .sort((a, b) => b.punteggio - a.punteggio || a.url.localeCompare(b.url));
  const compatibili = tutti.filter((c) => c.formaOk || c.identica);
  const migliore = compatibili[0];
  const candidati = (lista: Confronto[]) => lista.slice(0, 3).map((c) => ({ url: c.url, punteggio: c.punteggio, motivi: c.motivi }));
  if (migliore && migliore.punteggio >= SOGLIA_ABBINATA) {
    const secondo = compatibili[1];
    if (secondo && !migliore.identica && migliore.punteggio - secondo.punteggio < SCARTO_AMBIGUO)
      return { esito: "da_verificare", url: null, punteggio: migliore.punteggio, motivi: [`due pagine quasi pari: ${migliore.url} e ${secondo.url}`], candidati: candidati(compatibili) };
    const p = pagine.get(migliore.url)!;
    if (p.stato === "bloccata") return { esito: "da_verificare", url: null, punteggio: migliore.punteggio, motivi: [`la pagina ${p.url} è bloccata nel piano`], candidati: candidati([migliore]) };
    return { esito: p.stato, url: p.url, punteggio: migliore.punteggio, motivi: migliore.motivi, candidati: [] };
  }
  // pagine di forma complementare (glossario ↔ guida, Magazine ↔ guida…): nessun dubbio, il nuovo contenuto le collega
  const forma = (u: string) => pagine.get(u)!.forma;
  const dubbi = tutti.filter((c) => c.punteggio >= SOGLIA_DUBBIO && (c.formaOk || !complementari(pr.forma, forma(c.url))));
  const vicine = tutti.filter((c) => c.punteggio >= SOGLIA_DUBBIO && !c.formaOk && complementari(pr.forma, forma(c.url)));
  if (dubbi.length)
    return { esito: "da_verificare", url: null, punteggio: dubbi[0].punteggio, motivi: [dubbi[0].formaOk ? "pertinenza parziale con una pagina esistente" : "pertinenza con una pagina di tipologia diversa"], candidati: candidati(dubbi) };
  const collega = vicine.length ? [`da collegare a ${vicine.slice(0, 2).map((c) => c.url).join(" e ")} (stesso tema, forma complementare)`] : [];
  // tema senza parole specifiche («intelligenza artificiale negli appalti pubblici»): nessun confronto possibile, decide una persona
  if (!pr.radici.size && !pr.settori.length && pr.forma !== "magazine")
    return { esito: "da_verificare", url: null, punteggio: 0, motivi: ["tema troppo generico per un abbinamento automatico (nessuna parola specifica)"], candidati: [] };
  const fuori = pr.settori.filter((x) => SETTORI_NON_PRESIDIATI.has(x));
  if (fuori.length) collega.push(`settore non presidiato da OMNIA AI (${fuori.join(", ")}): decisione di posizionamento`);
  return { esito: "nuova", url: null, punteggio: migliore?.punteggio ?? 0, motivi: ["nessuna pagina equivalente per tema, settore e tipologia", ...collega], candidati: [] };
}

// ───── Pagina obiettivo esplicita (ottimizzazioni, aggiornamenti, collegamenti) ─────
const RE_URL = /(?:^|[\s(«"'’,:;])(\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)/g;
const RE_HOME = /\b(home ?page|nella home|della home|la home|in home)\b/i;
export const urlNelTesto = (testo: string): string[] => [...testo.toLowerCase().matchAll(RE_URL)].map((m) => m[1]);
export type Collegamento = { sorgenti: string[]; famiglie: string[]; destinazione: string };
export type EsitoDestinazione = { esito: "pubblicata" | "pianificata" | "da_verificare"; url: string | null; motivi: string[]; collegamento?: Collegamento };

const FAMIGLIE: [RegExp, string][] = [
  [/\b(dalle|delle|nelle|tra le|fra le) guide\b/i, "/guide/*"],
  [/\b(dal|del|nel) glossario\b|\bdalle voci del glossario\b/i, "/glossario/*"],
  [/\b(dalle|delle) pagine di settore\b|\b(dai|dei) settori\b/i, "/settori/*"],
  [/\b(dagli|degli) strumenti\b/i, "/strumenti/*"],
];

/**
 * Pagina obiettivo di un'ottimizzazione o di un aggiornamento: l'URL proposto (se è nel catalogo), altrimenti il primo URL del catalogo
 * citato nel titolo, la home se il titolo la nomina, infine un URL del catalogo citato nella motivazione. Niente pagina = da verificare.
 * Collegamenti interni: destinazione dopo «verso» (o l'URL proposto) e almeno una sorgente esplicita o una famiglia di pagine.
 */
export function destinazioneEsplicita(p: PropostaAbbinamento, catalogo: PaginaCatalogo[]): EsitoDestinazione {
  const pagine = new Map(catalogo.map((x) => [x.url, x]));
  const nelCatalogo = (u: string | null | undefined) => (u && pagine.has(u) ? u : null);
  const esitoPer = (url: string, motivi: string[]): EsitoDestinazione => {
    const pg = pagine.get(url)!;
    if (pg.stato === "pubblicata") return { esito: "pubblicata", url, motivi };
    if (pg.stato === "bloccata") return { esito: "da_verificare", url: null, motivi: [...motivi, `la pagina ${url} è bloccata nel piano`] };
    return { esito: "pianificata", url, motivi: [...motivi, `la pagina ${url} è soltanto pianificata: il tema va nella sua scheda`] };
  };
  if (p.tipo === "collegamenti") {
    const [prima, dopo] = p.titolo.split(/\bverso\b|→/i);
    const destinazione = nelCatalogo(urlNelTesto(dopo ?? "")[0]) ?? nelCatalogo(p.urlProposto ?? null);
    const sorgenti = [...new Set(urlNelTesto(prima ?? "").map((u) => nelCatalogo(u)).filter((u): u is string => !!u && u !== destinazione))];
    const famiglie = FAMIGLIE.filter(([re]) => re.test(prima ?? "")).map(([, f]) => f);
    if (!destinazione) return { esito: "da_verificare", url: null, motivi: ["collegamenti senza pagina di destinazione esplicita"] };
    if (!sorgenti.length && !famiglie.length) return { esito: "da_verificare", url: null, motivi: [`collegamenti verso ${destinazione} senza pagina sorgente esplicita`] };
    const e = esitoPer(destinazione, [`destinazione ${destinazione}`, `sorgenti: ${[...sorgenti, ...famiglie].join(", ")}`]);
    if (e.esito !== "pubblicata") return { esito: "da_verificare", url: null, motivi: [...e.motivi, "i collegamenti richiedono una destinazione pubblicata"] };
    return { ...e, collegamento: { sorgenti, famiglie, destinazione } };
  }
  const daUrl = nelCatalogo(p.urlProposto ?? null);
  if (daUrl) return esitoPer(daUrl, ["pagina obiettivo indicata dalla proposta"]);
  const daTitolo = urlNelTesto(p.titolo).map(nelCatalogo).find((u): u is string => !!u);
  if (daTitolo) return esitoPer(daTitolo, ["pagina obiettivo citata nel titolo"]);
  if (RE_HOME.test(p.titolo)) return esitoPer("/", ["pagina obiettivo: la home (citata nel titolo)"]);
  const daMotivazione = urlNelTesto(p.motivazione ?? "").map(nelCatalogo).find((u): u is string => !!u && u !== "/");
  if (daMotivazione) return esitoPer(daMotivazione, ["pagina obiettivo citata nella motivazione"]);
  return { esito: "da_verificare", url: null, motivi: ["pagina obiettivo non indicata"] };
}

// ───── Esito completo di una proposta ─────
export type Valutazione = {
  tipo: TipoOpportunita;
  url: string | null;
  esito: EsitoAbbinamento["esito"];
  motivi: string[];
  candidati: EsitoAbbinamento["candidati"];
  collegamento?: Collegamento;
  profilo: ProfiloProposta;
};
const MIGLIORAMENTO = new Set<TipoOpportunita>(["aggiornamento", "ottimizzazione", "collegamenti"]);

/**
 * Valutazione di una proposta del livello 2. `nuovoTema`: la proposta descrive un CONTENUTO (anche se una conversione precedente l'aveva
 * trasformata in «Rafforzare /x»): si abbina per tema. Altrimenti (ottimizzazione, aggiornamento, collegamenti scelti dal modello) serve
 * una pagina obiettivo esplicita.
 */
export function valutaProposta(p: PropostaAbbinamento, catalogo: PaginaCatalogo[], nuovoTema = !MIGLIORAMENTO.has(p.tipo)): Valutazione {
  const profilo = profiloProposta(nuovoTema && MIGLIORAMENTO.has(p.tipo) ? { ...p, tipo: "nuovo_contenuto", urlProposto: null } : p);
  if (!nuovoTema) {
    const d = destinazioneEsplicita(p, catalogo);
    const tipo = p.tipo === "collegamenti" ? "collegamenti" : d.esito === "pianificata" ? "nuovo_contenuto" : p.tipo;
    return { tipo, url: d.url, esito: d.esito, motivi: d.motivi, candidati: [], ...(d.collegamento ? { collegamento: d.collegamento } : {}), profilo };
  }
  // un URL nuovo proposto che coincide con una pagina del catalogo: è quella pagina
  const pagine = new Map(catalogo.map((x) => [x.url, x]));
  const stesso = p.urlProposto && !MIGLIORAMENTO.has(p.tipo) ? pagine.get(p.urlProposto) : undefined;
  if (stesso && !indicePagina(stesso)) {
    if (stesso.stato === "pubblicata") return { tipo: "aggiornamento", url: stesso.url, esito: "pubblicata", motivi: ["URL proposto già pubblicato"], candidati: [], profilo };
    if (stesso.stato === "pianificata") return { tipo: tipoNuovo(p.tipo), url: stesso.url, esito: "pianificata", motivi: ["URL proposto già nel piano"], candidati: [], profilo };
  }
  const a = abbinaTema(profilo, catalogo);
  const tipoBase = tipoNuovo(p.tipo);
  if (a.esito === "pubblicata") return { tipo: "aggiornamento", url: a.url, esito: a.esito, motivi: a.motivi, candidati: [], profilo };
  if (a.esito === "pianificata") return { tipo: tipoBase, url: a.url, esito: a.esito, motivi: [...a.motivi, `la pagina ${a.url} è soltanto pianificata: il tema va nella sua scheda`], candidati: [], profilo };
  if (a.esito === "da_verificare") return { tipo: tipoBase, url: null, esito: a.esito, motivi: a.motivi, candidati: a.candidati, profilo };
  const nuovoUrl = p.urlProposto && !MIGLIORAMENTO.has(p.tipo) && !pagine.has(p.urlProposto) ? p.urlProposto : null;
  return { tipo: tipoBase, url: nuovoUrl, esito: "nuova", motivi: a.motivi, candidati: [], profilo };
}
const tipoNuovo = (t: TipoOpportunita): TipoOpportunita => (t === "commerciale" || t === "magazine" ? t : "nuovo_contenuto");

/** Evidenza che documenta l'abbinamento (conservata con l'opportunità: niente colonne nuove). */
export function evidenzaAbbinamento(v: Valutazione): Evidenza {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const testo =
    v.esito === "pubblicata"
      ? `pagina pubblicata ${v.url}: ${v.motivi.join("; ")}`
      : v.esito === "pianificata"
        ? `pagina pianificata ${v.url}, non ancora pubblicata: ${v.motivi.join("; ")}`
        : v.esito === "da_verificare"
          ? `DA VERIFICARE: ${v.motivi.join("; ")}${v.candidati.length ? ` · candidate: ${v.candidati.map((c) => `${c.url} (${pct(c.punteggio)})`).join(", ")}` : ""}`
          : `nessuna pagina equivalente per tema, settore e tipologia: nuovo contenuto${v.url ? ` (${v.url})` : ""}`;
  const coll = v.collegamento ? ` · collegamenti: da ${[...v.collegamento.sorgenti, ...v.collegamento.famiglie].join(", ")} verso ${v.collegamento.destinazione}` : "";
  return { fonte: "Abbinamento alle pagine", testo: `${testo}${coll}`.slice(0, 600) };
}

// ───── Raggruppamento semantico ─────
export type Relazione = "equivalenti" | "affini" | null;
const FAMIGLIA_FORMA: Record<FormaPagina, string> = {
  guida: "editoriale",
  approfondimento: "editoriale",
  glossario: "glossario",
  commerciale: "commerciale",
  confronto: "commerciale",
  settore: "commerciale",
  magazine: "magazine",
  "caso-studio": "caso-studio",
  strumento: "strumento",
  home: "commerciale",
  indice: "indice",
  istituzionale: "istituzionale",
};
export type ElementoGruppo = { chiave: string; valutazione: Valutazione; priorita: "P1" | "P2" | "P3"; livello: "ai" | "deterministico"; strategica: boolean; evidenze: number };
const intervento = (v: Valutazione) => (v.tipo === "collegamenti" ? "collegamenti" : "contenuto");

/**
 * Relazione tra due proposte. EQUIVALENTI (stesso intervento editoriale): stessa pagina e stesso tipo di intervento; oppure stessa keyword;
 * oppure stesso tema (parole specifiche ≥ 50%) nella stessa famiglia di pagine e negli stessi settori. AFFINI: almeno due parole
 * specifiche in comune e somiglianza ≥ 30%: restano distinte, ma vengono segnalate.
 */
export function relazione(a: Valutazione, b: Valutazione): Relazione {
  const settoriUguali = a.profilo.settori.slice().sort().join() === b.profilo.settori.slice().sort().join();
  const stessoIntervento = intervento(a) === intervento(b);
  if (a.url && b.url && a.url === b.url && stessoIntervento) return "equivalenti";
  if (a.profilo.keyword && a.profilo.keyword === b.profilo.keyword && settoriUguali && stessoIntervento) return "equivalenti";
  // la famiglia di pagina conta solo se entrambe le forme sono dichiarate (quelle dedotte dall'intento sono incerte)
  const stessaFamiglia = !a.profilo.formaEsplicita || !b.profilo.formaEsplicita || FAMIGLIA_FORMA[a.profilo.forma] === FAMIGLIA_FORMA[b.profilo.forma];
  // stessa ricerca: le parole specifiche delle due keyword coincidono («ccnl appalti pubblici» = «ccnl gare d'appalto servizi»)
  const ka = a.profilo.radiciKeyword;
  const kb = b.profilo.radiciKeyword;
  if (ka.size && ka.size === kb.size && [...ka].every((x) => kb.has(x)) && settoriUguali && stessoIntervento && stessaFamiglia) return "equivalenti";
  // proposte agganciate a pagine ESISTENTI diverse restano interventi distinti (al più affini); gli URL nuovi proposti non contano
  const esistente = (v: Valutazione) => v.esito === "pubblicata" || v.esito === "pianificata";
  const diversePagine = esistente(a) && esistente(b) && a.url !== b.url;
  // una proposta su una pagina esistente e una che l'abbinamento ha giudicato NUOVA non sono lo stesso intervento
  const esistenteENuova = (esistente(a) && b.esito === "nuova") || (esistente(b) && a.esito === "nuova");
  // il settore conta già nel confronto dei settori: qui pesano solo le parole del TEMA
  const ra = senzaSettori(a.profilo.radici);
  const rb = senzaSettori(b.profilo.radici);
  const c = comuni(ra, rb).length;
  const j = jaccard(ra, rb);
  const [min, max] = ra.size <= rb.size ? [ra.size, rb.size] : [rb.size, ra.size];
  // contenimento: un tema breve interamente compreso in un altro di poche parole («riservatezza» ⊂ «sicurezza e riservatezza dei dati»)
  const contenuto = c === min && min >= 1 && (min >= 2 || max <= 3);
  // due proposte il cui tema è SOLO il settore («offerta tecnica per la sanità») nello stesso settore
  const soloSettore = !ra.size && !rb.size && a.profilo.settori.length > 0;
  // due proposte NON agganciate a pagine e senza alcuna parola specifica: entrambe sul tema generale del posizionamento
  // («intelligenza artificiale nelle gare d'appalto»), cioè lo stesso intervento editoriale
  const temaGenerale = !a.profilo.radici.size && !b.profilo.radici.size && !a.profilo.settori.length && !b.profilo.settori.length && !esistente(a) && !esistente(b) &&
    a.profilo.forma !== "magazine" && b.profilo.forma !== "magazine" && FAMIGLIA_FORMA[a.profilo.forma] === FAMIGLIA_FORMA[b.profilo.forma];
  if (!diversePagine && !esistenteENuova && stessaFamiglia && settoriUguali && stessoIntervento && (soloSettore || temaGenerale || (c >= 1 && (j >= 0.5 || contenuto)))) return "equivalenti";
  // affini: almeno due parole specifiche in comune e somiglianza ≥ 30%, oppure il tema più breve quasi tutto compreso nell'altro
  if (c >= 2 && (j >= 0.3 || c / Math.max(1, min) >= 0.66) && settoriUguali) return "affini";
  return null;
}
/** Radici dei nomi di settore (escluse dal confronto tra temi: due articoli sulle pulizie non sono per questo lo stesso articolo). */
const RADICI_SETTORE = new Set(["pulizi", "sanifi", "facili", "multis", "manute", "portie", "vigila", "facchi", "traslo", "ausili", "ristor", "mensa", "mense", "sanita", "sanit", "soci", "socio", "assist", "inform", "digita", "lavor", "edilizi", "edili", "traspo", "ospeda"]);
const senzaSettori = (r: Set<string>) => new Set([...r].filter((x) => !RADICI_SETTORE.has(x)));

/**
 * Gruppi di proposte equivalenti e coppie affini tra gruppi diversi. Raggruppamento «a rappresentante»: le proposte, in ordine di
 * importanza, entrano nel primo gruppo il cui RAPPRESENTANTE è equivalente; niente catene transitive (A≈B, B≈C non porta C da A).
 */
export function raggruppa(elementi: ElementoGruppo[]): { gruppi: ElementoGruppo[][]; affini: [string, string][] } {
  const gruppi: ElementoGruppo[][] = [];
  for (const e of [...elementi].sort(ordineRappresentante)) {
    const g = gruppi.find((x) => relazione(x[0].valutazione, e.valutazione) === "equivalenti");
    if (g) g.push(e);
    else gruppi.push([e]);
  }
  const affini: [string, string][] = [];
  for (let i = 0; i < gruppi.length; i++)
    for (let k = i + 1; k < gruppi.length; k++)
      if (gruppi[i].some((a) => gruppi[k].some((b) => relazione(a.valutazione, b.valutazione) === "affini"))) affini.push([gruppi[i][0].chiave, gruppi[k][0].chiave]);
  return { gruppi, affini };
}
const PESO_PRIORITA = { P1: 0, P2: 1, P3: 2 } as const;
/** Rappresentante del gruppo: priorità più alta, poi le regole deterministiche, poi l'analisi strategica, poi più evidenze. */
export const ordineRappresentante = (a: ElementoGruppo, b: ElementoGruppo) =>
  PESO_PRIORITA[a.priorita] - PESO_PRIORITA[b.priorita] ||
  (a.livello === "deterministico" ? 0 : 1) - (b.livello === "deterministico" ? 0 : 1) ||
  (a.strategica ? 0 : 1) - (b.strategica ? 0 : 1) ||
  b.evidenze - a.evidenze ||
  a.chiave.localeCompare(b.chiave);

// ───── Unione delle evidenze ─────
/** Tetto dell'unione: il database accetta al massimo 32 KB di evidenze per opportunità. */
export const MAX_EVIDENZE_UNITE = 24;
const MAX_BYTE_EVIDENZE = 30_000;
/** Unione senza doppioni (stessa fonte e stesso testo), le evidenze già presenti per prime: nessuna evidenza originale si perde finché c'è spazio. */
export function unisciEvidenze(prima: Evidenza[], poi: Evidenza[]): { evidenze: Evidenza[]; escluse: number } {
  const visto = new Set<string>();
  const out: Evidenza[] = [];
  let escluse = 0;
  for (const e of [...prima, ...poi]) {
    const k = `${e.fonte}|${e.testo}`;
    if (visto.has(k)) continue;
    visto.add(k);
    if (out.length >= MAX_EVIDENZE_UNITE || new TextEncoder().encode(JSON.stringify([...out, e])).length > MAX_BYTE_EVIDENZE) {
      escluse++;
      continue;
    }
    out.push(e);
  }
  return { evidenze: out, escluse };
}

/** Fonti distinte di un'opportunità (per il riepilogo «raccoglie N fonti»). */
export const fontiDi = (o: Pick<Opportunita, "evidenze">) => [...new Set(o.evidenze.map((e) => e.fonte.split(" · ").slice(0, 2).join(" · ")))];

// ───── Proposte nuove ↔ opportunità già registrate ─────
const TIPI_MIGLIORAMENTO = MIGLIORAMENTO;
/** Titoli prodotti dalle conversioni (vecchia regola o AUT-5 QUATER): la proposta descriveva un CONTENUTO, non un intervento su pagina. */
const RE_CONVERTITA = /^(rafforzare|integrare nella pagina pianificata)\s+\/[a-z0-9/-]*\s*:/i;
/** Valutazione di un'opportunità GIÀ REGISTRATA (dal database), con lo stesso metro delle proposte nuove. */
export function valutaRegistrata(o: { titolo: string; keyword: string | null; tipo: TipoOpportunita; urlProposto: string | null; motivazione?: string | null }, catalogo: PaginaCatalogo[]): Valutazione {
  const convertita = RE_CONVERTITA.test(o.titolo);
  return valutaProposta({ titolo: o.titolo, keyword: o.keyword, tipo: o.tipo, urlProposto: convertita ? null : o.urlProposto, motivazione: o.motivazione ?? null }, catalogo, convertita || !TIPI_MIGLIORAMENTO.has(o.tipo));
}

export type Registrata = Opportunita & { stato: string };
export type EsitoFusione = {
  /** righe da passare a seo_opportunita_registra: proposte nuove e unioni nelle opportunità equivalenti ancora da decidere */
  righe: Opportunita[];
  /** proposte unite a un'opportunità già registrata (stessa chiave, evidenze unite) */
  unite: { proposta: string; in: string }[];
  /** proposte NON registrate perché un'opportunità equivalente esiste già ed è decisa o deterministica (nessuna modifica a quella) */
  coperte: { proposta: string; da: string; stato: string; livello: string }[];
};
const STATI_APERTI = new Set(["nuova", "da_rivalutare"]);

/**
 * Fusione con le opportunità registrate PRIMA di chiamare seo_opportunita_registra (che sostituisce le evidenze di una chiave esistente):
 *  - equivalente AI ancora da decidere («nuova», «da_rivalutare») → stessa chiave, titolo e motivazione di quella, priorità più alta,
 *    evidenze UNITE (le sue per prime, nessuna persa finché c'è spazio) più un'evidenza «Raggruppamento» con la fonte aggiunta;
 *  - equivalente deterministica (rigenerata dal livello 1) o già decisa (approvata, pianificata, rinviata, scartata) → la proposta non
 *    viene registrata: resta nel job e nell'esito come «coperta da», senza toccare la decisione già presa;
 *  - nessuna equivalente → la proposta entra così com'è.
 */
export function fondiConEsistenti(nuove: Opportunita[], registrate: Registrata[], catalogo: PaginaCatalogo[]): EsitoFusione {
  const out: EsitoFusione = { righe: [], unite: [], coperte: [] };
  const valReg = registrate.map((r) => ({ r, v: valutaRegistrata(r, catalogo) }));
  const ordine = (r: Registrata): ElementoGruppo => ({ chiave: r.chiave, valutazione: valReg.find((x) => x.r === r)!.v, priorita: r.priorita, livello: r.livello ?? "ai", strategica: !r.chiave.startsWith("ai:conc:"), evidenze: r.evidenze.length });
  const unite = new Map<string, Opportunita>();
  for (const n of nuove) {
    const stessa = registrate.find((r) => r.chiave === n.chiave);
    const vn = valutaRegistrata(n, catalogo);
    const equivalenti = stessa ? [stessa] : valReg.filter((x) => relazione(x.v, vn) === "equivalenti").map((x) => x.r).sort((a, b) => ordineRappresentante(ordine(a), ordine(b)));
    const e = equivalenti[0];
    if (!e) {
      out.righe.push(n);
      continue;
    }
    if (e.livello === "deterministico" || !STATI_APERTI.has(e.stato)) {
      // stessa chiave e stato «pianificata»: la funzione SQL aggiorna solo le evidenze (comportamento originale, nessuna decisione cambia)
      if (stessa && e.stato === "pianificata") out.righe.push(n);
      else out.coperte.push({ proposta: n.chiave, da: e.chiave, stato: e.stato, livello: e.livello ?? "ai" });
      continue;
    }
    const base = unite.get(e.chiave) ?? e;
    // AUT-2: la riproposta della STESSA chiave aggiorna le evidenze senza una nota «Raggruppamento» che rimanda all'opportunità stessa
    const note: Evidenza[] = n.chiave === e.chiave ? [] : [{ fonte: "Raggruppamento", testo: `unita la proposta equivalente «${temaDi(n.titolo)}» (${n.chiave})`.slice(0, 400) }];
    const { evidenze } = unisciEvidenze(base.evidenze, [...n.evidenze, ...note]);
    const priorita = PESO_PRIORITA[n.priorita] < PESO_PRIORITA[base.priorita] ? n.priorita : base.priorita;
    const fusa: Opportunita = { ...n, chiave: e.chiave, tipo: e.tipo, titolo: e.titolo, urlProposto: e.urlProposto, keyword: e.keyword ?? n.keyword, motivazione: e.motivazione ?? n.motivazione, priorita, evidenze, impronta: e.impronta ?? n.impronta };
    unite.set(e.chiave, fusa);
    out.unite.push({ proposta: n.chiave, in: e.chiave });
  }
  out.righe.push(...unite.values());
  return out;
}

/**
 * Righe arricchite pronte per la registrazione: per le opportunità UNITE (chiave già esistente) concorrente e rilevazione vuoti, così la
 * funzione SQL conserva quelli originali (coalesce) e la provenienza della prima rilevazione non viene sovrascritta.
 */
export function conservaProvenienza<T extends { chiave: string; concorrente?: string | null; rilevazione?: string | null }>(righe: T[], f: EsitoFusione): T[] {
  const unite = new Set(f.unite.map((u) => u.in));
  return righe.map((r) => (unite.has(r.chiave) ? { ...r, concorrente: null, rilevazione: "" } : r));
}
