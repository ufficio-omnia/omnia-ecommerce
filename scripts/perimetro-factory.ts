// Perimetro di EDITORIAL FACTORY (report 85, 20/12/2026): i file che il modulo aggiunge o modifica. Lo usano i controlli di perimetro
// delle batterie precedenti (SEO, Radar, Tender Intelligence) che confrontano il ramo con origin/master, per ammettere la Factory PER
// NOME, come già fatto per AUT-3 e la Gestione Demo. Una sola migrazione (0156, NON applicata da remoto) e una voce cron in vercel.json
// (spenta finché manca SEO_LOTTI_CRON=1). Nessun file del sito pubblico. 20/12: correzioni del report 84 sul Visual (stima, soggetti
// di apertura, versioni delle figure, variante da 1536 px). 21/12 (85-bis): elaborazione/contesto e server (immagine di apertura dei
// lotti, categoria del Magazine dalla bozza). 21/12 (86, primo lotto reale): sigle dei fatti tra parentesi tonde tolte dal sito
// (src/lib/seo/sigle.ts, stessa regola già applicata alle quadre) e ripresa dopo l'ultima figura dalla scheda Visual (azioni/seo-visual.ts).
// 22/12 (86-bis, consolidamento): rappresentazioni grafiche (visual/rappresentazioni, miglioramenti-grafici; motore/agenti e tipi;
// cms/tipi; azioni/seo-cms per conservarle nell'editor; scheda dell'elaborazione), contatori della console dalla stessa fonte della
// sitemap (indicatori, piano, pagine panoramica/architettura/piano/indicizzazione, sitemap-estesa) e src/app/sitemap.ts, che ora usa la
// stessa funzione dei contatori con USCITA IDENTICA (67 URL su 67, verificato sul CMS reale); verifica-sotto-hub non conta più 59 fissi.
// 22/12 (collaudo delle 4 pagine): src/lib/seo/ambito.ts applica senzaTitoliDoppi e senzaDidascalieDoppie (sigle.ts) quando un contenuto
// del CMS diventa pagina: nessun titolo uguale due volte di fila, nessuna didascalia che ripete il titolo della sezione.
export const PERIMETRO_FACTORY =
  /^(supabase\/migrations\/0156_seo_lotti\.sql|supabase\/proposte\/seo_lotti_0156_(rollback|verifiche)\.sql|scripts\/(collaudo-0156-pglite\.mjs|verifica-seo-factory\.ts|perimetro-factory\.ts|verifica-[a-z0-9-]+\.ts)|package\.json|vercel\.json|src\/app\/api\/cron\/seo-lotti\/route\.ts|src\/app\/site-console\/\(app\)\/seo-geo\/(factory\/.+|impostazioni\/page\.tsx|contenuti\/\[id\]\/visual\/page\.tsx)|src\/app\/site-console\/azioni\/(seo-factory|seo-impostazioni|seo-revisione|seo-visual)\.ts|src\/lib\/seo\/(sigle|sitemap-estesa|ambito)\.ts|src\/app\/sitemap\.ts|scripts\/seo-produzione\/verifica-sotto-hub\.ts|src\/app\/site-console\/\(app\)\/seo-geo\/(page|architettura\/page|indicizzazione\/page|piano\/page|elaborazioni\/\[id\]\/page)\.tsx|src\/app\/site-console\/azioni\/seo-cms\.ts|src\/lib\/seo-console\/(indicatori|piano)\.ts|src\/lib\/seo-console\/visual\/(rappresentazioni|miglioramenti-grafici)\.ts|src\/lib\/seo-console\/motore\/(agenti|tipi)\.ts|src\/lib\/seo-console\/cms\/tipi\.ts|src\/app\/site-console\/_componenti\/seo-geo\/comuni\.tsx|src\/lib\/seo-console\/(factory\/.+|esecuzione-servizio\.ts|revisione-esecuzione\.ts|intelligence-db\.ts|interruttori\.ts|cms\/(collegamenti|contesto|pubblicazione|workflow)\.ts|elaborazione\/(contesto|server)\.ts|visual\/(immagini|piano|server)\.ts|motore\/porta-job-db\.ts))$/;

/** Un file cambiato rispetto a origin/master appartiene a EDITORIAL FACTORY? */
export const dellaFactory = (file: string) => PERIMETRO_FACTORY.test(file);

/** Le migrazioni della Factory (per le liste delle migrazioni del sito nelle batterie del Radar). */
export const MIGRAZIONI_FACTORY = ["0156_seo_lotti.sql"];
