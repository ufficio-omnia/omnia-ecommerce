// Profili professionali di autori e revisori delle pagine editoriali di omnia-ai.it (FASE 03 BIS, 30/11/2026). Modulo puro.
//
// REGOLA: qui entrano SOLO persone reali, con i dati forniti e autorizzati per iscritto dal titolare e dalla persona stessa. Nessun nome,
// qualifica o credenziale inventati, nessun segnaposto pubblicato. Finché l'elenco è vuoto nessuna pagina può essere pubblicata (lo
// impedisce scripts/verifica-registro-seo.ts) e le pagine /autori/<id> non esistono.
//
// Le informazioni da raccogliere per ogni profilo sono elencate in SEO_GEO_GROWTH_ENGINE/scheda-autori-revisori.md.

export type RiferimentoVerificabile = {
  /** Es. «Profilo LinkedIn», «Iscrizione all'albo …», «Pubblicazione …». */
  etichetta: string;
  url: string;
};

export type ProfiloProfessionale = {
  /** Slug stabile, usato nell'URL /autori/<id>. */
  id: string;
  nome: string;
  /** Ruolo in azienda, come lo indica il titolare. */
  ruolo: string;
  /** Presentazione breve (2–4 frasi), scritta o approvata dalla persona. */
  presentazione: string;
  /** Ambiti di competenza dichiarati e documentabili. */
  competenze: string[];
  /** Esperienza documentabile: anni di attività, settori, tipologia di gare seguite (senza nominare clienti senza consenso). */
  esperienza: string[];
  /** Titoli, abilitazioni, certificazioni: SOLO se esistono e sono verificabili. */
  titoli: string[];
  riferimenti: RiferimentoVerificabile[];
  /** Data (AAAA-MM-GG) del consenso scritto alla pubblicazione del profilo. Senza consenso il profilo non si pubblica. */
  consensoPubblicazione: string | null;
};

export const AUTORI: ProfiloProfessionale[] = [];

export function profilo(id: string): ProfiloProfessionale | undefined {
  return AUTORI.find((p) => p.id === id);
}

/** Un profilo è pubblicabile solo con il consenso scritto e almeno una competenza e un'esperienza documentabili. */
export function profiloPubblicabile(p: ProfiloProfessionale): boolean {
  return p.consensoPubblicazione !== null && p.competenze.length > 0 && p.esperienza.length > 0 && p.nome.trim().length > 0;
}
