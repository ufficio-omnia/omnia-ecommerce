// Caricamento iniziale del Keyword Master nel database (FASE 08 BIS): dall'archivio permanente (SEO_GEO_GROWTH_ENGINE/keyword-intelligence:
// manifest + 7 esportazioni originali) alle tabelle seo_keyword_*. Idempotente: rieseguito non duplica fonti né versioni.
//
//   SEO_COLLAUDO_SUPABASE_URL=… SEO_COLLAUDO_SERVICE_KEY=… npx tsx scripts/keyword-caricamento-iniziale.ts --archivio=<cartella>
//
// GUARDIA: senza «--staging» SOLO il Supabase locale (http://127.0.0.1 o localhost). Con «--staging» (FASE 08 TER, autorizzata dall'utente
// SOLO sullo staging) passa dalla guardia dello staging (mai la produzione) e parte SOLO dal lanciatore con un'autorizzazione registrata
// di tipo «importazione» (scripts/seo-staging/destinazione.ts). Nessuna scrittura verso la produzione è possibile da qui.
// Verifica i conteggi attesi: 7 esportazioni, 1.270 righe, 1.221 keyword distinte, 867 gruppi, 953 voci, 229 varianti con domanda propria,
// 86 voci solo dalla lista strategica. Se non tornano, si ferma SENZA attivare nulla.
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { sha256 } from "../src/lib/seo/keyword-intelligence/importatore";
import type { FonteKeyword } from "../src/lib/seo/keyword-intelligence/tipi";
import { ArchivioKeywordSupabase } from "../src/lib/seo-console/keyword/archivio-supabase";
import { confronta, rigenera } from "../src/lib/seo-console/keyword/rigenerazione";
import { destinazione } from "./seo-staging/destinazione";
import { caricaProduzione } from "./seo-produzione/guardia";

export const ATTESI = { fonti: 7, righeOriginali: 1270, keywordDistinte: 1221, gruppi: 867, voci: 953, variantiConDomandaPropria: 229, soloListaStrategica: 86 } as const;

let fineProduzione: ((codice: number, nota?: string) => void) | null = null;

async function main() {
  // FASE 08 RELEASE: con «--produzione» guardia di PRODUZIONE dedicata (credenziali da file indicato, autorizzazione registrata,
  // 0147 definitiva verificata) e regole più severe: nessuna fonte estranea al manifest, nessuna sovrascrittura di una versione attiva.
  const produzione = process.argv.includes("--produzione");
  if (produzione && process.argv.includes("--staging")) throw new Error("STOP: --produzione e --staging insieme");
  const d = produzione ? await caricaProduzione("keyword-caricamento-iniziale.ts") : await destinazione("keyword-caricamento-iniziale.ts", { scrive: true });
  if ("fine" in d) fineProduzione = d.fine;
  const url = d.url;
  const chiave = d.service;
  const archivio = process.argv.find((a) => a.startsWith("--archivio="))?.slice(11);
  if (!archivio || !fs.existsSync(path.join(archivio, "fonti", "manifest.json"))) throw new Error("--archivio=<cartella keyword-intelligence> mancante o senza manifest");
  const manifest = JSON.parse(fs.readFileSync(path.join(archivio, "fonti", "manifest.json"), "utf8")) as { fonti: FonteKeyword[] };
  const a = new ArchivioKeywordSupabase(createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false } }));
  const esistenti = await a.fonti();
  if (produzione) {
    const ammessi = new Map(manifest.fonti.map((f) => [f.id, f.checksumSha256]));
    const estranee = esistenti.filter((x) => ammessi.get(x.id) !== x.checksumSha256);
    if (estranee.length) throw new Error(`STOP: nel database ci sono fonti estranee al manifest o con impronta diversa (${estranee.map((x) => x.id).join(", ")}): nessuna scrittura`);
    const attivaGia = await a.attiva();
    if (attivaGia && attivaGia.conteggi.voci !== ATTESI.voci) throw new Error(`STOP: esiste già una versione attiva diversa (${attivaGia.id}, ${attivaGia.conteggi.voci} voci): conflitto da documentare, nessuna sovrascrittura`);
  }
  const conFile = [];
  for (const f of manifest.fonti) {
    const buf = fs.readFileSync(path.join(archivio, f.fileArchivio));
    if (sha256(buf) !== f.checksumSha256) throw new Error(`checksum diverso per ${f.id}: originale modificato`);
    const gia = esistenti.find((x) => x.checksumSha256 === f.checksumSha256);
    if (!gia) {
      await a.carica(f, buf, "caricamento iniziale (script)");
      await a.decidi(f.id, "approvata", "caricamento iniziale (script)");
      console.log(`+ fonte ${f.id} caricata e approvata (${buf.length} byte)`);
    } else console.log(`= fonte ${f.id} già presente (${gia.stato})`);
    conFile.push({ fonte: f, contenuto: buf });
  }
  const r = rigenera(conFile);
  const diversi = Object.entries(ATTESI).filter(([k, v]) => (r.conteggi as unknown as Record<string, number>)[k] !== v);
  if (diversi.length) throw new Error(`conteggi diversi dagli attesi, nessuna attivazione: ${diversi.map(([k, v]) => `${k} ${(r.conteggi as unknown as Record<string, number>)[k]} ≠ ${v}`).join(", ")}`);
  console.log(`conteggi verificati: ${Object.entries(ATTESI).map(([k, v]) => `${k}=${v}`).join(" · ")}`);
  const attiva = await a.attiva();
  const c = confronta(attiva ? await a.master(attiva.id) : null, r);
  if (attiva && c.identico) {
    console.log(`= versione attiva ${attiva.id} già identica: nulla da fare`);
    return;
  }
  if (produzione && attiva) throw new Error(`STOP: la versione attiva ${attiva.id} è diversa da quella rigenerata dalle fonti originali: nessuna sovrascrittura in produzione, conflitto da documentare`);
  const id = await a.creaVersione(r, c, manifest.fonti.map((f) => f.id), "caricamento iniziale (script)");
  await a.attivaVersione(id, "caricamento iniziale (script)");
  console.log(`+ versione ${id} creata e attivata (${r.conteggi.voci} voci, lista strategica ${r.improntaStrategiche.slice(0, 12)}…)`);
}

if (require.main === module)
  main()
    .then(() => fineProduzione?.(0))
    .catch((e) => {
      console.error(`ERRORE: ${(e as Error).message}`);
      fineProduzione?.(1, String((e as Error).message).slice(0, 200));
      process.exit(1);
    });
