// Pagine del Master Registry IN REVISIONE (FASE 09 M1, punto 5.2). Modulo puro.
//
// Rende gestibili le pagine ferme in revisione SENZA inventare dati e SENZA pubblicazione automatica: per ogni pagina dice perché è
// ferma (motivi documentati nei report della FASE 07), quali informazioni servono al titolare, se è trasferibile al CMS per modificarla
// con il workflow (versioni, approvazione) e che cosa la renderà pubblica. La pubblicazione di una pagina del registro resta legata
// all'approvazione del suo LOTTO (lotti.ts, riga aggiunta solo su autorizzazione espressa): nessuna azione della console la cambia.
import { APPROVAZIONI_LOTTI, LOTTI, lottoDi, type IdLotto } from "@/lib/seo/lotti";
import { REGISTRO } from "@/lib/seo/registro";
import { copiaDalRegistro } from "./trasferimento";

/** Motivi DOCUMENTATI (SEO_GEO_GROWTH_ENGINE, FASE 07: lotto A2 «restano in revisione per motivi commerciali»). Nessun dato inventato. */
export const MOTIVI_REVISIONE: Record<string, { motivo: string; informazioni: string[] }> = {
  "revisione-offerta-tecnica": {
    motivo: "Informazioni commerciali del servizio di revisione non ancora confermate.",
    informazioni: ["prezzo del servizio", "tempi di consegna", "modalità di consegna", "chi svolge la revisione (ruolo; nessun nome inventato)"],
  },
  "piano-di-lavoro-pulizie": {
    motivo: "Vendita del piano di lavoro non attiva (vendita spenta): la pagina non può promettere un acquisto che non c'è.",
    informazioni: ["conferma della messa in vendita", "prezzo e condizioni (Condizioni del piano di lavoro)"],
  },
  "chi-siamo": {
    motivo: "Dati societari da confermare.",
    informazioni: ["ragione sociale e dati societari", "sede", "storia e persone (solo dati reali e autorizzati)"],
  },
};

export type PaginaInRevisione = {
  id: string;
  url: string;
  h1: string;
  lotto: IdLotto | null;
  titoloLotto: string | null;
  approvazioneRegistrata: boolean;
  motivo: string;
  informazioni: string[];
  trasferibile: boolean;
  motiviNonTrasferibile: string[];
  /** Che cosa la rende pubblica (sempre una decisione umana registrata). */
  percorso: string;
};

export function pagineInRevisione(): PaginaInRevisione[] {
  return REGISTRO.filter((s) => s.stato !== "pubblicata").map((s) => {
    const l = lottoDi(s.id) ?? null;
    const m = MOTIVI_REVISIONE[s.id];
    const copia = copiaDalRegistro(s.id)!;
    return {
      id: s.id,
      url: s.url,
      h1: s.h1,
      lotto: l,
      titoloLotto: l ? LOTTI[l].titolo : null,
      approvazioneRegistrata: !!(l && APPROVAZIONI_LOTTI[l]),
      motivo: m?.motivo ?? "Motivo non documentato: da chiarire con il titolare prima di qualsiasi modifica.",
      informazioni: m?.informazioni ?? [],
      trasferibile: copia.motivi.length === 0,
      motiviNonTrasferibile: copia.motivi,
      percorso: l
        ? `Il titolare fornisce le informazioni; il testo si aggiorna (nel codice o, se trasferita, nel CMS con versioni e approvazione); la pagina diventa pubblica SOLO quando l'approvazione del lotto ${l} è registrata in lotti.ts su sua autorizzazione espressa.`
        : "Pagina senza lotto: va assegnata a un lotto prima di qualsiasi pubblicazione.",
    };
  });
}
