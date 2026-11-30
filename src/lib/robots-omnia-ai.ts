// Policy robots.txt di omnia-ai.it (SOLO questa zona: e-commerce e console restano in src/app/robots.ts come prima).
// Modulo puro, senza dipendenze di server: lo usano src/app/robots.ts e scripts/verifica-seo-omnia-ai.ts.
//
// Policy approvata dall'utente il 30/11/2026 (FASE 03, punto B), verificata sulle pagine ufficiali dei fornitori lo stesso giorno:
//   - ricerca e consultazione su richiesta dell'utente: AMMESSE (gruppo «*»), aree riservate escluse;
//   - crawler ESCLUSIVAMENTE di addestramento: nessuna pagina. Solo i token che il fornitore stesso dichiara di addestramento:
//       GPTBot             (OpenAI, developers.openai.com/api/docs/bots: addestramento dei modelli, indipendente da OAI-SearchBot)
//       ClaudeBot          (Anthropic, support.claude.com/en/articles/8896518: addestramento; Claude-SearchBot e Claude-User restano ammessi)
//       Applebot-Extended  (Apple, support.apple.com/en-us/119829: solo opt-out dall'addestramento, non visita pagine, non incide sulla ricerca)
//       MistralAI-Training (Mistral, docs.mistral.ai/robots: dataset di addestramento; MistralAI-Index e MistralAI-User restano ammessi)
//   - Google-Extended NON è bloccato: controlla anche il «grounding» di Gemini (visibilità nelle risposte generative), e Google dichiara
//     che non incide sulla presenza in Google Search;
//   - restano nel gruppo «*» di proposito: meta-externalagent (uso misto: anche indicizzazione), CCBot (la pagina ufficiale non lo
//     dichiara di addestramento), Amazonbot (invariato per decisione dell'utente), Bytespider (nessuna documentazione ufficiale);
//   - NON usato il segnale «__usage_ai-training» (bozza IETF AIPREF, supporto annunciato per il 2027: direttiva non ancora consolidata).
//
// robots.txt NON è una misura di sicurezza: alcuni agenti avviati dall'utente dichiarano di poterlo ignorare. Le aree riservate sono
// protette da autenticazione e autorizzazioni (src/lib/supabase/middleware.ts e i controlli di ogni pagina), non da qui.

export const PERCORSI_PRIVATI_OMNIA_AI = ["/dashboard/", "/api/", "/auth/", "/attiva-account"] as const;

export const CRAWLER_SOLO_ADDESTRAMENTO = ["GPTBot", "ClaudeBot", "Applebot-Extended", "MistralAI-Training"] as const;

export type RegolaRobots = { userAgent: string | string[]; allow?: string | string[]; disallow?: string | string[] };

export function regoleRobotsOmniaAi(): RegolaRobots[] {
  return [
    { userAgent: "*", allow: "/", disallow: [...PERCORSI_PRIVATI_OMNIA_AI] },
    { userAgent: [...CRAWLER_SOLO_ADDESTRAMENTO], disallow: "/" },
  ];
}

// ───── Interprete minimo di robots.txt (RFC 9309), per le prove ─────
// Gruppi: righe User-agent consecutive + regole. Un crawler segue il gruppo con il token che lo nomina (confronto senza maiuscole sul
// product token); se nessuno lo nomina, il gruppo «*». Dentro il gruppo vince la regola più lunga che combacia; a parità, allow.

type Gruppo = { agenti: string[]; regole: { tipo: "allow" | "disallow"; percorso: string }[] };

export function leggiRobots(testo: string): Gruppo[] {
  const gruppi: Gruppo[] = [];
  let corrente: Gruppo | null = null;
  let ultimaEraAgente = false;
  for (const grezza of testo.split(/\r?\n/)) {
    const riga = grezza.replace(/#.*/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(riga);
    if (!m) continue;
    const chiave = m[1].toLowerCase();
    const valore = m[2].trim();
    if (chiave === "user-agent") {
      if (!corrente || !ultimaEraAgente) {
        corrente = { agenti: [], regole: [] };
        gruppi.push(corrente);
      }
      corrente.agenti.push(valore.toLowerCase());
      ultimaEraAgente = true;
    } else if ((chiave === "allow" || chiave === "disallow") && corrente) {
      if (valore !== "") corrente.regole.push({ tipo: chiave, percorso: valore });
      ultimaEraAgente = false;
    } else {
      ultimaEraAgente = false;
    }
  }
  return gruppi;
}

export function permesso(testo: string, agente: string, percorso: string): boolean {
  const gruppi = leggiRobots(testo);
  const token = agente.toLowerCase();
  const scelti = gruppi.filter((g) => g.agenti.includes(token));
  const applicabili = scelti.length > 0 ? scelti : gruppi.filter((g) => g.agenti.includes("*"));
  let migliore: { tipo: "allow" | "disallow"; lunghezza: number } | null = null;
  for (const g of applicabili) {
    for (const r of g.regole) {
      if (!percorso.startsWith(r.percorso)) continue;
      const l = r.percorso.length;
      if (!migliore || l > migliore.lunghezza || (l === migliore.lunghezza && r.tipo === "allow")) migliore = { tipo: r.tipo, lunghezza: l };
    }
  }
  return migliore === null || migliore.tipo === "allow";
}

/** Serializza le regole come le scrive Next (per le prove statiche, senza avviare il server). */
export function testoRobots(regole: RegolaRobots[], sitemap: string): string {
  const lista = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
  const blocchi = regole.map((r) =>
    [...lista(r.userAgent).map((a) => `User-Agent: ${a}`), ...lista(r.allow).map((p) => `Allow: ${p}`), ...lista(r.disallow).map((p) => `Disallow: ${p}`)].join("\n"),
  );
  return `${blocchi.join("\n\n")}\n\nSitemap: ${sitemap}\n`;
}
