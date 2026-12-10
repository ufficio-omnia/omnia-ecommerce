// Fase B5, 10/12/2026: le prove che descrivono il radar SENZA i settori della manutenzione fissano l'interruttore SPENTO.
//
// Su Vercel Production la variabile RADAR_SETTORI_MANUTENZIONE è accesa e il livello 1 gira nel «prebuild» con quell'ambiente: senza questo
// import quelle prove vedrebbero le righe dei quattro settori nuovi e la D-B5-03 (multiservizi A → B), e la build si ferma (deploy di aced0d5,
// 10/12). Il comportamento ACCESO lo prova verifica-radar-manutenzione.ts, che accende e spegne l'interruttore da sé, in ogni ambiente.
//
// Va importato PER PRIMO, prima dei moduli del radar: l'interruttore si legge a ogni chiamata, ma così vale anche per ciò che un modulo
// calcolasse al caricamento.
import { NOME_INTERRUTTORE_MANUTENZIONE } from "../../src/lib/radar/settori-attivi";

delete process.env[NOME_INTERRUTTORE_MANUTENZIONE];
