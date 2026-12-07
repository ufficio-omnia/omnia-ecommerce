// Funzionalità commerciali di OMNIA AI EFFETTIVAMENTE dichiarate al pubblico (FASE 09 BIS). Modulo PURO, fonte del Growth Engine.
//
// Regola: qui entra solo ciò che il sito già promette nei piani (src/lib/omnia-ai-plans.ts, pagina /piani). Niente servizi con la vendita
// spenta, niente funzioni «in arrivo» come se fossero disponibili, nessun dato commerciale inventato (prezzi, clienti, risultati).
// «pagina» è la pagina pubblica dedicata che il Growth Engine si aspetta; se non è pubblicata né nel piano, propone una landing nel CMS
// (/soluzioni/…, tipologia «landing»), che resta una PROPOSTA per la persona.
import { PIANI } from "@/lib/omnia-ai-plans";

export type Funzionalita = {
  id: string;
  nome: string;
  stato: "disponibile" | "in_arrivo";
  /** testo dei piani da cui risulta (verificato all'avvio: se il testo sparisce dai piani, la funzionalità non viene proposta) */
  riscontro: string;
  pagina: string;
  temi: string[];
};

export const FUNZIONALITA: Funzionalita[] = [
  { id: "relazione-tecnica", nome: "Generazione della relazione tecnica in Word", stato: "disponibile", riscontro: "Generazione relazione tecnica in Word", pagina: "/offerta-tecnica", temi: ["relazione tecnica", "offerta tecnica"] },
  { id: "criteri-valutazione", nome: "Estrazione automatica dei criteri di valutazione", stato: "disponibile", riscontro: "Estrazione automatica dei criteri di valutazione", pagina: "/analisi-documenti-gara", temi: ["criteri di valutazione", "analisi documenti di gara"] },
  { id: "copertina", nome: "Copertina della relazione tecnica", stato: "disponibile", riscontro: "Copertina della relazione tecnica", pagina: "/soluzioni/copertina-relazione-tecnica", temi: ["copertina relazione tecnica", "copertina offerta tecnica"] },
  { id: "servizi-settore", nome: "Servizi dedicati al settore", stato: "disponibile", riscontro: "Servizi dedicati al tuo settore", pagina: "/settori", temi: ["servizi per settore"] },
  { id: "revisione-umana", nome: "Revisione umana dell'offerta tecnica", stato: "disponibile", riscontro: "Revisione umana", pagina: "/revisione-offerta-tecnica", temi: ["revisione offerta tecnica"] },
  { id: "api", nome: "Accesso API", stato: "in_arrivo", riscontro: "Accesso API (in arrivo)", pagina: "/soluzioni/api", temi: ["api gare d'appalto"] },
];

/** Solo le funzionalità disponibili il cui riscontro compare DAVVERO nei piani pubblicati (controllo contro testi superati). */
export function funzionalitaVerificate(): (Funzionalita & { fonte: string })[] {
  const voci = Object.values(PIANI).flatMap((p) => [...p.voci, ...(p.servizi?.punti ?? [])]);
  return FUNZIONALITA.filter((f) => f.stato === "disponibile" && voci.some((v) => v.includes(f.riscontro))).map((f) => ({ ...f, fonte: `piani pubblicati (/piani): «${f.riscontro}»` }));
}
