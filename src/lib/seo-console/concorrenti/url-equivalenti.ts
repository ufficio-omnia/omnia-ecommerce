// AUT-SERP BIS (R19): equivalenza PRUDENTE degli URL delle evidenze competitive e selezione rappresentativa entro un tetto.
// Due URL sono la stessa pagina SOLO se differiscono per «www.», per la barra finale, per lo schema (http/https), per il frammento (#) o
// per le maiuscole del nome host: lo stesso contenuto servito in due varianti. NON si uniscono mai domini distinti (fareappalti.it ≠
// fareappalti.ai), sottodomini diversi (blog.x.it ≠ x.it), percorsi diversi o query diverse. Le evidenze originali restano intatte:
// la deduplicazione riguarda solo la SELEZIONE mostrata al livello 1 e passata ai dossier del livello 2.

/** Chiave di equivalenza: host senza «www.» in minuscolo + percorso senza barre finali + query. Mai ricavata da URL non validi. */
export function chiaveUrlEquivalente(url: string): string {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const percorso = u.pathname.replace(/\/+$/, "") || "/";
    return `${host}${percorso}${u.search}`;
  } catch {
    return `non-url:${url.trim()}`;
  }
}

/**
 * Selezione RAPPRESENTATIVA: (1) scarta le varianti equivalenti dello stesso URL (resta la prima, nell'ordine dato); (2) sceglie a turno
 * una voce per gruppo (concorrente), nell'ordine di prima comparsa, finché non si raggiunge il tetto. Così più varianti o più pagine dello
 * stesso concorrente non occupano tutti i posti. Deterministica: stesso ingresso → stessa uscita. Le voci senza URL non si deduplicano.
 */
export function selezionaRappresentative<T>(voci: T[], max: number, gruppo: (x: T) => string, url: (x: T) => string | null): T[] {
  const viste = new Set<string>();
  const uniche: T[] = [];
  for (const v of voci) {
    const u = url(v);
    if (u) {
      const k = chiaveUrlEquivalente(u);
      if (viste.has(k)) continue;
      viste.add(k);
    }
    uniche.push(v);
  }
  const perGruppo = new Map<string, T[]>();
  for (const v of uniche) perGruppo.set(gruppo(v), [...(perGruppo.get(gruppo(v)) ?? []), v]);
  const code = [...perGruppo.values()];
  const out: T[] = [];
  for (let giro = 0; out.length < max && code.some((c) => c.length > giro); giro++)
    for (const c of code) {
      if (out.length >= max) break;
      if (c[giro] !== undefined) out.push(c[giro]);
    }
  return out;
}
