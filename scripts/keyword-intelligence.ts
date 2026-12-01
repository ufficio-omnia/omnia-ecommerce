// Keyword Intelligence Engine 1.0 — riga di comando (FASE 04). Solo locale: nessun database, nessuna rete, nessuna variabile d'ambiente.
//
// L'archivio vive FUORI dal repository (mai nel bundle, mai pubblico): per default la cartella permanente SEO_GEO_GROWTH_ENGINE.
//
//   npx tsx scripts/keyword-intelligence.ts importa --archivio=<cartella> --lotto=<lotto.json>
//       Copia ogni file del lotto in <archivio>/fonti/originali senza modificarlo (stesso SHA-256), lo registra in fonti/manifest.json.
//       Idempotente: un file con un checksum già registrato non viene importato due volte.
//   npx tsx scripts/keyword-intelligence.ts elabora --archivio=<cartella>   (lista strategica del motore SEMPRE inclusa; vedi strategiche.ts)
//       Rilegge TUTTE le fonti dall'archivio e rigenera le uscite in <archivio>/uscite (stesso input → stessi file).
import { IMPRONTA_STRATEGICHE, LISTA_STRATEGICA } from "../src/lib/seo/keyword-intelligence/strategiche";
import fs from "node:fs";
import path from "node:path";
import { leggiEsportazione, sha256, dividiRiga, decodifica, separatore } from "../src/lib/seo/keyword-intelligence/importatore";
import { costruisciMaster, type VoceStrategica } from "../src/lib/seo/keyword-intelligence/motore";
import { CLUSTER, PAGINE, FAMIGLIE } from "../src/lib/seo/keyword-intelligence/piano-contenuti";
import { volumeIndicativo } from "../src/lib/seo/keyword-intelligence/opportunita";
import type { FonteKeyword, KeywordMaster, RigaKeyword, Volume } from "../src/lib/seo/keyword-intelligence/tipi";
import { funzionalita } from "../src/lib/seo/funzionalita";

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const comando = process.argv[2];
const archivio = path.resolve(arg("archivio") ?? path.join(__dirname, "../../../../SEO_GEO_GROWTH_ENGINE/keyword-intelligence"));
const dirFonti = path.join(archivio, "fonti");
const dirOriginali = path.join(dirFonti, "originali");
const fileManifest = path.join(dirFonti, "manifest.json");
const dirUscite = path.join(archivio, "uscite");

type Manifest = { versione: 1; fonti: FonteKeyword[] };
const leggiManifest = (): Manifest => (fs.existsSync(fileManifest) ? JSON.parse(fs.readFileSync(fileManifest, "utf8")) : { versione: 1, fonti: [] });
const scriviJson = (f: string, v: unknown) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + "\n");

type VoceLotto = { file: string; gruppoRicerca: string; associazioneGruppo: string; righeAttese?: number };
type Lotto = { acquisitaIl: string; provenienza: string; localita: string; lingua: string; rete: string; prefissoId: string; file: VoceLotto[] };

function importa() {
  const fileLotto = arg("lotto");
  if (!fileLotto) throw new Error("--lotto=<file json> obbligatorio");
  const lotto: Lotto = JSON.parse(fs.readFileSync(fileLotto, "utf8"));
  fs.mkdirSync(dirOriginali, { recursive: true });
  const manifest = leggiManifest();
  lotto.file.forEach((v, i) => {
    const buf = fs.readFileSync(v.file);
    const somma = sha256(buf);
    const gia = manifest.fonti.find((f) => f.checksumSha256 === somma);
    if (gia) {
      console.log(`= già importata: ${path.basename(v.file)} (${gia.id})`);
      return;
    }
    const id = `${lotto.prefissoId}-${String(i + 1).padStart(2, "0")}`;
    if (manifest.fonti.some((f) => f.id === id)) throw new Error(`id ${id} già usato da un file diverso: nuovo lotto con un altro prefisso`);
    const nome = path.basename(v.file);
    const destinazione = path.join(dirOriginali, `${id}__${nome}`);
    fs.copyFileSync(v.file, destinazione);
    fs.chmodSync(destinazione, 0o444); // sola lettura: l'originale non si modifica
    if (sha256(fs.readFileSync(destinazione)) !== somma) throw new Error(`copia alterata: ${nome}`);
    const lettura = leggiEsportazione(buf, id);
    const anomalie = [...lettura.anomalie];
    if (v.righeAttese !== undefined && v.righeAttese !== lettura.righe.length) anomalie.push(`righe attese ${v.righeAttese}, lette ${lettura.righe.length}`);
    if (lettura.colonneNonRiconosciute.length) anomalie.push(`colonne non riconosciute: ${lettura.colonneNonRiconosciute.join(", ")}`);
    const senzaVolume = lettura.righe.filter((r) => !r.volume).length;
    if (senzaVolume) anomalie.push(`${senzaVolume} righe senza volume (Keyword Planner non lo ha restituito: non significa domanda zero)`);
    const valute = [...new Set(lettura.righe.map((r) => r.valuta).filter(Boolean))];
    if (valute.length > 1) anomalie.push(`valute diverse: ${valute.join(", ")}`);
    manifest.fonti.push({
      id,
      nomeFile: nome,
      fileArchivio: path.relative(archivio, destinazione).replace(/\\/g, "/"),
      provenienza: lotto.provenienza,
      gruppoRicerca: v.gruppoRicerca,
      associazioneGruppo: v.associazioneGruppo,
      acquisitaIl: lotto.acquisitaIl,
      periodo: lettura.periodo,
      periodoTesto: lettura.periodoTesto,
      localita: lotto.localita,
      lingua: lotto.lingua,
      rete: lotto.rete,
      righeDati: lettura.righe.length,
      checksumSha256: somma,
      codifica: lettura.codifica,
      separatore: lettura.separatore === "\t" ? "tabulazione" : lettura.separatore,
      anomalie,
    });
    console.log(`+ importata: ${nome} → ${id} (${lettura.righe.length} righe)`);
  });
  manifest.fonti.sort((a, b) => a.id.localeCompare(b.id));
  scriviJson(fileManifest, manifest);
}

function leggiStrategiche(file: string | undefined): VoceStrategica[] {
  if (!file || !fs.existsSync(file)) return [];
  const { testo } = decodifica(fs.readFileSync(file));
  const linee = testo.split(/\r?\n/).filter(Boolean);
  const sep = separatore(linee[0]);
  const h = dividiRiga(linee[0], sep);
  return linee.slice(1).map((l) => {
    const c = dividiRiga(l, sep);
    const v = (n: string) => c[h.indexOf(n)] ?? "";
    return { keyword: v("keyword"), pagina: v("pagina"), priorita: v("priorita"), note: v("note") };
  });
}

const fmtVolume = (v: Volume | null) => (!v ? "" : v.tipo === "esatto" ? String(v.valore) : `${v.min}-${v.max}`);
const csv = (righe: (string | number | null | undefined)[][]) => "﻿" + righe.map((r) => r.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n") + "\r\n";

function elabora() {
  const manifest = leggiManifest();
  if (!manifest.fonti.length) throw new Error("archivio vuoto: prima «importa»");
  const righe: RigaKeyword[] = [];
  for (const f of manifest.fonti) {
    const buf = fs.readFileSync(path.join(archivio, f.fileArchivio));
    if (sha256(buf) !== f.checksumSha256) throw new Error(`checksum diverso per ${f.id}: l'originale in archivio è stato modificato`);
    righe.push(...leggiEsportazione(buf, f.id).righe);
  }
  // FASE 08 BIS: la lista strategica del motore (src/lib/seo/keyword-intelligence/strategiche.ts) è SEMPRE inclusa. Una lista diversa o
  // nessuna lista solo con un'autorizzazione esplicita nella riga di comando (errore della FASE 07: Master a 867 voci invece di 953).
  let strategiche = LISTA_STRATEGICA;
  if (process.argv.includes("--senza-strategiche")) {
    if (!process.argv.includes("--autorizzo-senza-strategiche")) throw new Error("rigenerazione SENZA lista strategica rifiutata: serve anche --autorizzo-senza-strategiche (perderebbe le voci presenti solo nella lista)");
    strategiche = [];
  } else if (arg("strategiche")) {
    if (!process.argv.includes("--autorizzo-lista-diversa")) throw new Error("lista strategica diversa da quella del motore: serve anche --autorizzo-lista-diversa");
    strategiche = leggiStrategiche(arg("strategiche"));
  }
  console.log(`lista strategica: ${strategiche.length} voci${strategiche === LISTA_STRATEGICA ? ` (quella del motore, impronta ${IMPRONTA_STRATEGICHE.slice(0, 12)}…)` : " (DIVERSA, autorizzata)"}`);
  const { master, statistiche } = costruisciMaster({
    fonti: manifest.fonti,
    righe,
    listaStrategica: strategiche,
    statoFunzionalita: (id) => funzionalita(id)?.commerciale,
  });
  fs.mkdirSync(dirUscite, { recursive: true });
  // Tracciabilità: ogni riga originale deve comparire una e una sola volta (rappresentativa o variante).
  const tracciate = master.flatMap((m) => [...m.righeRappresentativa, ...m.varianti.flatMap((v) => v.righe)]);
  const attese = righe.map((r) => `${r.fonteId}:${r.riga}`);
  if (tracciate.length !== attese.length || new Set(tracciate).size !== attese.length || attese.some((a) => !tracciate.includes(a))) throw new Error(`tracciabilità rotta: ${tracciate.length} righe tracciate su ${attese.length}`);
  console.log(`tracciabilità: ${tracciate.length}/${attese.length} righe originali conservate con fonte e dati`);
  scriviJson(path.join(dirUscite, "keyword-master.json"), { generatoDa: "scripts/keyword-intelligence.ts", fonti: manifest.fonti.map((f) => f.id), statistiche, keyword: master });

  const intest = ["id", "keyword", "varianti", "fonti", "periodo", "volume_medio_mensile", "variazione_trimestrale_%", "variazione_annua_%", "concorrenza_ads", "indice_concorrenza_ads", "offerta_min_parte_sup_pagina_EUR", "offerta_max_parte_sup_pagina_EUR", "cpc_effettivo", "cluster", "intento", "pertinenza_commerciale", "opportunita_editoriale", "settore", "pagina_associata", "priorita", "punteggio", "stato_validazione", "motivazione", "simili_intento_diverso"];
  fs.writeFileSync(
    path.join(dirUscite, "keyword-master.csv"),
    csv([
      intest,
      ...master.map((m) => [m.id, m.keyword, m.varianti.map((v) => `${v.keyword} (${v.relazione})`).join(" | "), m.fonti.join(" "), m.periodo ? `${m.periodo.da}/${m.periodo.a}` : "", fmtVolume(m.volumeMedioMensile), m.variazioneTrimestrale, m.variazioneAnnuale, m.concorrenzaAds, m.indiceConcorrenzaAds, m.offertaMinPaginaSuperiore, m.offertaMaxPaginaSuperiore, m.cpcEffettivo, m.cluster, m.intento, m.pertinenzaCommerciale, m.opportunitaEditoriale, m.settore, m.paginaAssociata, m.priorita, m.punteggio, m.statoValidazione, m.motivazione.join(" · "), m.similiIntentoDiverso.join(" ")]),
    ]),
  );
  // Duplicati e varianti: una riga per variante, con la forma rappresentativa e la relazione.
  fs.writeFileSync(
    path.join(dirUscite, "duplicati-varianti.csv"),
    csv([["gruppo", "rappresentativa", "volume_rappresentativa", "righe_rappresentativa", "variante", "relazione", "volume_variante", "domanda_distinta", "righe_variante", "fonti_variante"], ...master.flatMap((m) => m.varianti.map((v) => [m.id, m.keyword, fmtVolume(m.volumeMedioMensile), m.righeRappresentativa.join(" "), v.keyword, v.relazione, fmtVolume(v.volume), v.domandaDistinta ? "sì" : "no", v.righe.join(" "), v.fonti.join(" ")]))]),
  );
  fs.writeFileSync(
    path.join(dirUscite, "opportunita-prioritarie.csv"),
    csv([["priorita", "punteggio", "keyword", "volume", "cluster", "intento", "pertinenza", "pagina", "stato_validazione", ...Object.keys(master[0].componentiPunteggio).map((k) => `f_${k}`)], ...master.filter((m) => m.priorita !== "P4").map((m) => [m.priorita, m.punteggio, m.keyword, fmtVolume(m.volumeMedioMensile), m.cluster, m.intento, m.pertinenzaCommerciale, m.paginaAssociata, m.statoValidazione, ...Object.keys(master[0].componentiPunteggio).map((k) => m.componentiPunteggio[k] ?? "")])]),
  );
  // Content Map: per pagina, keyword assegnate e prove di domanda (mai volumi sommati: si elencano).
  const mappa = PAGINE.map((p) => {
    const kw = master.filter((m) => m.paginaAssociata === p.url).sort((a, b) => (volumeIndicativo(b.volumeMedioMensile) ?? -1) - (volumeIndicativo(a.volumeMedioMensile) ?? -1));
    return {
      ...p,
      attira: p.attira.source,
      keywordAssegnate: kw.length,
      evidenzaDomanda: kw.filter((m) => m.volumeMedioMensile).slice(0, 6).map((m) => `${m.keyword}: ${fmtVolume(m.volumeMedioMensile)}/mese`),
      daValidare: kw.filter((m) => !m.volumeMedioMensile).slice(0, 4).map((m) => m.keyword),
      prioritaDati: kw.reduce<string | null>((best, m) => (best === null || m.priorita < best ? m.priorita : best), null),
    };
  });
  scriviJson(path.join(dirUscite, "content-map.json"), { cluster: CLUSTER, pagine: mappa, famiglie: FAMIGLIE });

  // Report di importazione: per fonte, righe, cluster e quota di keyword sugli appalti (evidenza G, da NON leggere come posizionamento).
  const clusterDiRiga = new Map<string, string>();
  for (const m of master) {
    clusterDiRiga.set(m.keyword, m.cluster);
    for (const v of m.varianti) clusterDiRiga.set(v.keyword, m.cluster);
  }
  const NON_APPALTI = new Set(["ai-generica", "fuori-tema", "lavoro-carriera"]);
  const righeFonte = manifest.fonti.map((f) => {
    const rf = righe.filter((r) => r.fonteId === f.id);
    const perCluster: Record<string, number> = {};
    for (const r of rf) {
      const c = clusterDiRiga.get(r.keywordOriginale) ?? "?";
      perCluster[c] = (perCluster[c] ?? 0) + 1;
    }
    const appalti = rf.filter((r) => !NON_APPALTI.has(clusterDiRiga.get(r.keywordOriginale) ?? "")).length;
    const top = Object.entries(perCluster).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c} ${n}`).join(", ");
    return `| ${f.id} | ${f.gruppoRicerca} | ${f.nomeFile} | ${f.righeDati} | ${f.codifica}, ${f.separatore} | ${f.periodoTesto ?? "—"} | \`${f.checksumSha256.slice(0, 16)}…\` | ${rf.filter((r) => !r.volume).length} | ${Math.round((appalti / rf.length) * 100)}% | ${top} | ${f.anomalie.join("; ") || "—"} |`;
  });
  const conta = (pred: (m: KeywordMaster) => boolean) => master.filter(pred).length;
  const md = [
    "# Report di importazione — Keyword Intelligence Engine 1.0",
    "",
    "Generato da `scripts/keyword-intelligence.ts elabora` (deterministico: rieseguito sugli stessi file produce lo stesso report). Fonti: `fonti/manifest.json`.",
    "",
    "| Fonte | Gruppo | File | Righe | Codifica | Periodo | SHA-256 | Senza volume | Quota appalti¹ | Cluster principali | Anomalie |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...righeFonte,
    "",
    "¹ Righe classificate in un cluster diverso da «ai-generica», «fuori-tema», «lavoro-carriera». È una misura del contenuto dell'esportazione, NON del posizionamento organico né di come Google classifica un dominio.",
    "",
    "## Totali",
    "",
    `- Righe lette: **${statistiche.righeTotali}** (attese 1.270).`,
    `- Keyword originali distinte (stringhe identiche contate una volta): **${statistiche.keywordOriginaliDistinte}**; duplicati identici: **${statistiche.duplicatiIdentici}**.`,
    `- Keyword uniche dopo la deduplicazione intelligente (gruppi): **${statistiche.gruppi}**.`,
    `- Varianti assorbite nei gruppi: ${Object.entries(statistiche.perRelazione).map(([k, v]) => `${k} ${v}`).join(", ")}. I volumi delle varianti NON sono sommati.`,
    `- Coppie «simili, intenzione diversa» (schede separate): ${statistiche.coppieSimiliIntentoDiverso}.`,
    `- Gruppi senza volume nell'esportazione: ${statistiche.volumeNonDisponibile} (non significa domanda zero).`,
    `- Keyword della lista strategica FASE 03 BIS non presenti nelle esportazioni: ${statistiche.soloListaStrategica} (stato «non_misurata»).`,
    `- Keyword Intelligence Master: **${master.length}** voci (${conta((m) => m.priorita === "P1")} P1, ${conta((m) => m.priorita === "P2")} P2, ${conta((m) => m.priorita === "P3")} P3, ${conta((m) => m.priorita === "P4")} P4).`,
    `- Anomalie sulle metriche: ${statistiche.anomalieMetriche.length ? statistiche.anomalieMetriche.join("; ") : "nessuna"}.`,
    "",
  ].join("\n");
  fs.writeFileSync(path.join(dirUscite, "report-importazione.md"), md);
  console.log(JSON.stringify(statistiche, null, 2));
}

if (comando === "importa") importa();
else if (comando === "elabora") elabora();
else {
  console.error("uso: keyword-intelligence.ts importa|elabora --archivio=<cartella> [--lotto=<json>] [--strategiche=<csv>]");
  process.exit(2);
}
