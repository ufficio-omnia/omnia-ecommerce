// Profili professionali di autori e revisori delle pagine editoriali di omnia-ai.it (FASE 03 BIS, esteso in FASE 06). Modulo puro.
//
// REGOLA: qui entrano SOLO persone reali, con i dati forniti e autorizzati per iscritto dalla persona stessa. Nessun nome, qualifica o
// credenziale inventati, nessun segnaposto pubblicato, nessun consenso presunto. Finché l'elenco è vuoto nessuna pagina editoriale può
// essere pubblicata (lo impedisce scripts/verifica-registro-seo.ts) e le pagine /autori/<id> non esistono.
//
// La scheda da compilare è SEO_GEO_GROWTH_ENGINE/23-scheda-responsabile-editoriale.md: un profilo, riutilizzabile in tutti i contenuti.

/**
 * Ambiti di revisione (FASE 06). Ogni persona firma SOLO gli ambiti che le sono attribuiti, sulla base di ciò che sa fare davvero:
 * - «commerciale»: coerenza con il prodotto, i prezzi e le offerte reali dell'azienda;
 * - «tecnica»: correttezza professionale del metodo (come si prepara un'offerta, cosa valuta una commissione, prassi);
 * - «normativa»: corrispondenza delle affermazioni DESCRITTIVE con le fonti ufficiali citate (testo, articolo, versione) — è un
 *   controllo di fedeltà alla fonte, non un parere giuridico;
 * - «legale»: valutazione delle INTERPRETAZIONI giuridiche controverse; solo per professionisti abilitati (es. avvocati), con titolo
 *   verificabile.
 */
export type AmbitoRevisione = "commerciale" | "tecnica" | "normativa" | "legale";

export type RiferimentoVerificabile = {
  /** Es. «Profilo LinkedIn», «Iscrizione all'albo …», «Pubblicazione …». */
  etichetta: string;
  url: string;
};

export type ProfiloProfessionale = {
  /** Slug stabile, usato nell'URL /autori/<id>. */
  id: string;
  nome: string;
  /** Ruolo in azienda, come lo indica la persona. */
  ruolo: string;
  /** Biografia professionale breve (2–4 frasi), scritta o approvata dalla persona. */
  presentazione: string;
  /** Settori di specializzazione (es. «pulizie e sanificazione», «facility management»). */
  settori: string[];
  /** Competenze dichiarate e documentabili. */
  competenze: string[];
  /** Esperienza documentabile: anni di attività, tipologia di gare seguite (senza nominare clienti senza consenso). */
  esperienza: string[];
  /** Titoli, abilitazioni, certificazioni: SOLO se esistono e sono verificabili. */
  titoli: string[];
  riferimenti: RiferimentoVerificabile[];
  /** Ambiti che la persona può firmare. «legale» solo con un titolo abilitante verificabile in `titoli`. */
  ambitiRevisione: AmbitoRevisione[];
  /** Data (AAAA-MM-GG) del consenso scritto alla pubblicazione del profilo, e dove è conservato. Senza consenso non si pubblica. */
  consensoPubblicazione: string | null;
  consensoRiferimento?: string;
};

export const AUTORI: ProfiloProfessionale[] = [];

export function profilo(id: string): ProfiloProfessionale | undefined {
  return AUTORI.find((p) => p.id === id);
}

/** Un profilo è pubblicabile solo con il consenso scritto e almeno una competenza e un'esperienza documentabili. */
export function profiloPubblicabile(p: ProfiloProfessionale): boolean {
  return p.consensoPubblicazione !== null && p.competenze.length > 0 && p.esperienza.length > 0 && p.nome.trim().length > 0;
}

/** Il profilo può firmare quell'ambito? «legale» richiede anche almeno un titolo dichiarato (abilitazione verificabile). */
export function puoFirmare(p: ProfiloProfessionale, ambito: AmbitoRevisione): boolean {
  if (!profiloPubblicabile(p) || !p.ambitiRevisione.includes(ambito)) return false;
  return ambito !== "legale" || p.titoli.length > 0;
}
