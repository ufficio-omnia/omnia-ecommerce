// Fase B5, 10/12/2026: le prove che descrivono il radar SENZA i settori della manutenzione fissano gli interruttori SPENTI.
//
// Su Vercel Production RADAR_SETTORI_MANUTENZIONE è accesa (e può esserlo RADAR_PVL_MANUTENZIONE) e il livello 1 gira nel «prebuild» con
// quell'ambiente: senza questo import quelle prove vedrebbero le righe dei quattro settori nuovi, la D-B5-03 (multiservizi A → B) e la PVL
// della manutenzione, e la build si ferma (deploy di aced0d5, 10/12). Il comportamento ACCESO lo prova verifica-radar-manutenzione.ts, che
// accende e spegne gli interruttori da sé, in ogni ambiente.
//
// Va importato PER PRIMO, prima dei moduli del radar: gli interruttori si leggono a ogni chiamata, ma così vale anche per ciò che un modulo
// calcolasse al caricamento.
import { INTERRUTTORI_MANUTENZIONE } from "../../src/lib/radar/settori-attivi";

for (const nome of INTERRUTTORI_MANUTENZIONE) delete process.env[nome];
