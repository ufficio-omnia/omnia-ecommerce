// Keyword Intelligence Engine 1.0 — dal patrimonio delle fonti al Keyword Intelligence Master (funzione pura e deterministica).
import { classifica } from "./classifica";
import { chiaveBase, chiaveIntento, chiaveOrtografica, idStabile, relazione } from "./normalizza";
import { priorita, punteggio, volumeIndicativo, type Pesi, PESI_PREDEFINITI, type StatoFunzionalita } from "./opportunita";
import { CLUSTER, PAGINE, type PaginaPiano } from "./piano-contenuti";
import type { FonteKeyword, IntentoKeyword, KeywordMaster, RigaKeyword } from "./tipi";

export type VoceStrategica = { keyword: string; pagina?: string; priorita?: string; note?: string };

export type Ingresso = {
  fonti: FonteKeyword[];
  righe: RigaKeyword[]; // di tutte le fonti, nell'ordine di lettura
  listaStrategica: VoceStrategica[];
  statoFunzionalita: (id: string) => StatoFunzionalita | undefined;
  pesi?: Pesi;
};

export type Statistiche = {
  righeTotali: number;
  righePerFonte: Record<string, number>;
  keywordOriginaliDistinte: number; // stringhe identiche contate una volta
  duplicatiIdentici: number; // righe in più per stringhe già viste (anche tra fonti diverse)
  gruppi: number; // keyword uniche dopo la deduplicazione intelligente
  perRelazione: Record<string, number>;
  volumeNonDisponibile: number;
  coppieSimiliIntentoDiverso: number;
  soloListaStrategica: number;
  anomalieMetriche: string[];
};

/** Pagina a cui assegnare una keyword: la prima pagina del cluster il cui schema corrisponde, altrimenti il pilastro del cluster. */
export function paginaPer(keyword: string, cluster: string, intento?: IntentoKeyword): PaginaPiano | undefined {
  const k = chiaveOrtografica(keyword);
  // 1. Pagine trasversali con uno schema molto specifico (confronto tra AI, dichiarazione sull'IA): valgono per ogni cluster.
  const trasversale = PAGINE.find((p) => TRASVERSALI.includes(p.url) && p.attira.test(k));
  if (trasversale) return trasversale;
  // 2. Pagina del cluster con uno schema specifico.
  const candidate = PAGINE.filter((p) => p.cluster === cluster && p.attira.source !== "^$");
  const specifica = candidate.find((p) => p.attira.source !== "." && p.attira.test(k));
  if (specifica) return specifica;
  // 3. Intenzione commerciale o transazionale → la pagina commerciale del cluster, se c'è; altrimenti il pilastro.
  if (intento && intento !== "informativo" && intento !== "navigazionale") {
    const commerciale = candidate.find((p) => p.tipo === "commerciale" || p.tipo === "settore");
    if (commerciale) return commerciale;
  }
  const pilastro = CLUSTER.find((c) => c.id === cluster)?.pilastro;
  return PAGINE.find((p) => p.url === pilastro) ?? candidate.find((p) => p.attira.source === ".");
}

const TRASVERSALI = ["/ai-specialistica-vs-ai-generica", "/guide/dichiarazione-intelligenza-artificiale-gare", "/strumenti/codici-cpv"];

export function costruisciMaster(ing: Ingresso): { master: KeywordMaster[]; statistiche: Statistiche } {
  const fontiOrdinate = [...ing.fonti].sort((a, b) => a.id.localeCompare(b.id));
  const ordineFonte = new Map(fontiOrdinate.map((f, i) => [f.id, i]));
  const righe = [...ing.righe].sort((a, b) => ordineFonte.get(a.fonteId)! - ordineFonte.get(b.fonteId)! || a.riga - b.riga);
  const perFonte: Record<string, number> = {};
  for (const r of righe) perFonte[r.fonteId] = (perFonte[r.fonteId] ?? 0) + 1;

  // Gruppi di equivalenza (livelli 1–5) per chiaveIntento.
  const gruppi = new Map<string, RigaKeyword[]>();
  for (const r of righe) {
    const c = chiaveIntento(r.keywordOriginale);
    if (!c) continue;
    if (!gruppi.has(c)) gruppi.set(c, []);
    gruppi.get(c)!.push(r);
  }
  const anomalie: string[] = [];
  const perRelazione: Record<string, number> = {};
  const viste = new Set<string>();
  let duplicati = 0;
  for (const r of righe) {
    if (viste.has(r.keywordOriginale)) duplicati++;
    viste.add(r.keywordOriginale);
  }

  const strategiche = new Map<string, VoceStrategica>();
  for (const v of ing.listaStrategica) strategiche.set(chiaveIntento(v.keyword), v);

  const master: KeywordMaster[] = [];
  const chiaviBase = new Map<string, string[]>();
  for (const [chiave, gruppo] of gruppi) {
    // Rappresentativa: volume più alto; a parità, la prima vista.
    const rapp = gruppo.reduce((best, r) => ((volumeIndicativo(r.volume) ?? -1) > (volumeIndicativo(best.volume) ?? -1) ? r : best), gruppo[0]);
    // La stessa stringa in fonti diverse con metriche diverse è un'anomalia da segnalare (non si fa la media).
    const stesse = gruppo.filter((r) => r.keywordOriginale === rapp.keywordOriginale);
    const volumi = new Set(stesse.map((r) => JSON.stringify(r.volume)));
    if (volumi.size > 1) anomalie.push(`«${rapp.keywordOriginale}»: volumi diversi tra le fonti (${[...volumi].join(" / ")}); usato quello della fonte ${rapp.fonteId}`);

    // Ogni variante conserva i propri dati originali (volume e righe di provenienza): accorpare non vuol dire perdere.
    const varianti = new Map<string, { keyword: string; fonti: Set<string>; righe: string[]; volume: RigaKeyword["volume"]; relazione: ReturnType<typeof relazione> }>();
    for (const r of gruppo) {
      const v = varianti.get(r.keywordOriginale);
      if (v) {
        v.fonti.add(r.fonteId);
        v.righe.push(`${r.fonteId}:${r.riga}`);
      } else varianti.set(r.keywordOriginale, { keyword: r.keywordOriginale, fonti: new Set([r.fonteId]), righe: [`${r.fonteId}:${r.riga}`], volume: r.volume, relazione: relazione(rapp.keywordOriginale, r.keywordOriginale) });
    }
    for (const v of varianti.values()) if (v.keyword !== rapp.keywordOriginale) perRelazione[v.relazione] = (perRelazione[v.relazione] ?? 0) + 1;

    const cl = classifica(rapp.keywordOriginale);
    const meta = CLUSTER.find((c) => c.id === cl.cluster);
    const strategica = strategiche.get(chiave);
    const pagina = paginaPer(rapp.keywordOriginale, cl.cluster, cl.intento);
    const fonti = [...new Set(gruppo.map((r) => r.fonteId))];
    const fonteRapp = ing.fonti.find((f) => f.id === rapp.fonteId);
    master.push({
      id: idStabile(chiave),
      keyword: rapp.keywordOriginale,
      keywordNormalizzata: chiaveOrtografica(rapp.keywordOriginale),
      varianti: [...varianti.values()]
        .filter((v) => v.keyword !== rapp.keywordOriginale)
        .map((v) => ({
          keyword: v.keyword,
          fonti: [...v.fonti].sort(),
          relazione: v.relazione,
          volume: v.volume,
          righe: v.righe,
          // Volume proprio diverso dalla rappresentativa: domanda distinta, da valutare per una scheda propria (mai scartata).
          domandaDistinta: JSON.stringify(v.volume) !== JSON.stringify(rapp.volume),
        })),
      righeRappresentativa: gruppo.filter((r) => r.keywordOriginale === rapp.keywordOriginale).map((r) => `${r.fonteId}:${r.riga}`),
      fonti,
      periodo: fonteRapp?.periodo ?? null,
      volumeMedioMensile: rapp.volume,
      variazioneTrimestrale: rapp.variazioneTrimestrale,
      variazioneAnnuale: rapp.variazioneAnnuale,
      concorrenzaAds: rapp.concorrenzaAds,
      indiceConcorrenzaAds: rapp.indiceConcorrenzaAds,
      offertaMinPaginaSuperiore: rapp.offertaMinPaginaSuperiore,
      offertaMaxPaginaSuperiore: rapp.offertaMaxPaginaSuperiore,
      cpcEffettivo: null,
      cluster: cl.cluster,
      intento: cl.intento,
      pertinenzaCommerciale: cl.pertinenza,
      opportunitaEditoriale: !meta?.pilastro && meta?.presidio === "escluso" ? "nessuna" : !pagina ? "nuovo_contenuto" : pagina.stato === "pianificata" || pagina.stato === "bloccata" ? "pagina_pianificata" : "pagina_esistente",
      settore: cl.settore,
      paginaAssociata: meta?.presidio === "escluso" ? null : (pagina?.url ?? null),
      priorita: "P4",
      punteggio: null,
      componentiPunteggio: {},
      statoValidazione: rapp.volume ? "volume_verificato" : "volume_non_disponibile",
      motivazione: [...cl.motivazione, ...(pagina && meta?.presidio !== "escluso" ? [`pagina: ${pagina.url} (${pagina.stato})`] : ["pagina: nessuna (cluster non presidiato)"]), ...(strategica ? ["presente nella lista strategica FASE 03 BIS"] : [])],
      gruppoEquivalenza: idStabile(chiave),
      similiIntentoDiverso: [],
      dallaListaStrategica: Boolean(strategica),
    });
    const base = chiaveBase(rapp.keywordOriginale);
    if (base) chiaviBase.set(base, [...(chiaviBase.get(base) ?? []), idStabile(chiave)]);
  }

  // Keyword della lista strategica mai passate da Keyword Planner: entrano «non misurate», senza volumi inventati.
  let soloStrategiche = 0;
  for (const [chiave, v] of strategiche) {
    if (gruppi.has(chiave)) continue;
    soloStrategiche++;
    const cl = classifica(v.keyword);
    const meta = CLUSTER.find((c) => c.id === cl.cluster);
    const pagina = paginaPer(v.keyword, cl.cluster, cl.intento);
    master.push({
      id: idStabile(chiave),
      keyword: v.keyword,
      keywordNormalizzata: chiaveOrtografica(v.keyword),
      varianti: [],
      righeRappresentativa: [],
      fonti: ["fase03bis-keyword-100"],
      periodo: null,
      volumeMedioMensile: null,
      variazioneTrimestrale: null,
      variazioneAnnuale: null,
      concorrenzaAds: "sconosciuta",
      indiceConcorrenzaAds: null,
      offertaMinPaginaSuperiore: null,
      offertaMaxPaginaSuperiore: null,
      cpcEffettivo: null,
      cluster: cl.cluster,
      intento: cl.intento,
      pertinenzaCommerciale: cl.pertinenza,
      opportunitaEditoriale: !pagina ? "nuovo_contenuto" : pagina.stato === "pianificata" || pagina.stato === "bloccata" ? "pagina_pianificata" : "pagina_esistente",
      settore: cl.settore,
      paginaAssociata: meta?.presidio === "escluso" ? null : (pagina?.url ?? null),
      priorita: "P4",
      punteggio: null,
      componentiPunteggio: {},
      statoValidazione: "non_misurata",
      motivazione: [...cl.motivazione, "solo nella lista strategica FASE 03 BIS: da passare in Keyword Planner"],
      gruppoEquivalenza: idStabile(chiave),
      similiIntentoDiverso: [],
      dallaListaStrategica: true,
    });
    const base = chiaveBase(v.keyword);
    if (base) chiaviBase.set(base, [...(chiaviBase.get(base) ?? []), idStabile(chiave)]);
  }

  // Simili con intenzione diversa: stessa base, modificatori d'intento diversi.
  let coppie = 0;
  const perId = new Map(master.map((m) => [m.id, m]));
  for (const ids of chiaviBase.values()) {
    if (ids.length < 2) continue;
    coppie += (ids.length * (ids.length - 1)) / 2;
    for (const id of ids) perId.get(id)!.similiIntentoDiverso = ids.filter((x) => x !== id).sort();
  }

  // Cannibalizzazione: più gruppi con intenzione diversa puntano alla stessa pagina come candidati principali.
  const perPagina = new Map<string, KeywordMaster[]>();
  for (const m of master) if (m.paginaAssociata) perPagina.set(m.paginaAssociata, [...(perPagina.get(m.paginaAssociata) ?? []), m]);

  for (const m of master) {
    const meta = CLUSTER.find((c) => c.id === m.cluster);
    const pagina = PAGINE.find((p) => p.url === m.paginaAssociata);
    const concorrenti = (perPagina.get(m.paginaAssociata ?? "") ?? []).filter((x) => x.id !== m.id && x.intento !== m.intento && x.pertinenzaCommerciale !== "nessuna");
    const e = punteggio(
      {
        classificazione: { cluster: m.cluster as never, intento: m.intento, pertinenza: m.pertinenzaCommerciale, settore: m.settore, motivazione: [] },
        cluster: meta,
        volume: m.volumeMedioMensile,
        statoPagina: pagina?.stato ?? null,
        statoFunzionalita: ing.statoFunzionalita,
        rischioCannibalizzazione: concorrenti.length > 0 && m.intento !== pagina?.intento,
      },
      ing.pesi ?? PESI_PREDEFINITI,
    );
    m.punteggio = e.punteggio;
    m.componentiPunteggio = e.componenti;
    m.priorita = priorita(e.punteggio, m.pertinenzaCommerciale, e.domandaMisurata);
  }

  master.sort((a, b) => a.priorita.localeCompare(b.priorita) || (b.punteggio ?? 0) - (a.punteggio ?? 0) || (volumeIndicativo(b.volumeMedioMensile) ?? -1) - (volumeIndicativo(a.volumeMedioMensile) ?? -1) || a.id.localeCompare(b.id));
  return {
    master,
    statistiche: {
      righeTotali: righe.length,
      righePerFonte: perFonte,
      keywordOriginaliDistinte: viste.size,
      duplicatiIdentici: duplicati,
      gruppi: gruppi.size,
      perRelazione,
      volumeNonDisponibile: master.filter((m) => m.statoValidazione === "volume_non_disponibile").length,
      coppieSimiliIntentoDiverso: coppie,
      soloListaStrategica: soloStrategiche,
      anomalieMetriche: anomalie,
    },
  };
}
