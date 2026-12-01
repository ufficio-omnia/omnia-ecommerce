// Scenario del CMS (FASE 08 BIS) eseguito IDENTICO su due archivi: ArchivioFile (batteria, nessuna rete) e ArchivioSupabase (collaudo
// degli adattatori sul Supabase locale con una vera sessione di amministratore). Stesse regole, stessi esiti attesi.
import { ErroreCms, type ArchivioCms } from "../src/lib/seo-console/cms/archivio";
import { datiVuoti, impronta, type Attore, type DatiVersione } from "../src/lib/seo-console/cms/tipi";

type Atteso = (nome: string, cond: boolean, dettaglio?: unknown) => void;

async function rifiutato(p: Promise<unknown>, codice?: ErroreCms["codice"]): Promise<boolean> {
  try {
    await p;
    return false;
  } catch (e) {
    return e instanceof ErroreCms && (!codice || e.codice === codice);
  }
}

export async function scenarioCms(arch: ArchivioCms, atteso: Atteso, opz: { admin: Attore; agente: Attore; prefisso: string; nome: string; archAgente?: ArchivioCms }) {
  const { admin, agente } = opz;
  // su Supabase il ruolo è quello della SESSIONE: le operazioni dell'agente passano da un archivio con sessione di servizio
  const ag = opz.archAgente ?? arch;
  const t = (s: string) => `[${opz.nome}] ${s}`;
  const url = `/guide/${opz.prefisso}-scenario`;
  const base = datiVuoti("guida", "[COLLAUDO] Scenario del CMS");
  const d1: DatiVersione = {
    ...base,
    title: "[COLLAUDO] Scenario del CMS per la console",
    description: "Contenuto di collaudo del CMS: verifica di versioni, approvazione, pubblicazione e ripristino.",
    etichetta: "Scenario del CMS",
    riassunto: "Collaudo.",
    keywordPrincipale: `collaudo scenario ${opz.prefisso}`,
    contenuto: { occhiello: "Guida · collaudo", sottotitolo: "Collaudo.", blocchi: [{ tipo: "risposta", titolo: "In breve", testo: "Testo di **collaudo** con [un collegamento](/guide)." }, { tipo: "cta", titolo: "Scopri OMNIA AI", testo: "La piattaforma.", azioni: ["demo"] }] },
  };

  atteso(t("URL fuori dai percorsi del CMS rifiutato"), await rifiutato(arch.crea({ url: "/piani", tipo: "guida", dati: d1 }, admin)));
  atteso(t("struttura non valida rifiutata alla creazione"), await rifiutato(arch.crea({ url: `${url}-x`, tipo: "guida", dati: { ...d1, contenuto: { occhiello: "", sottotitolo: "", blocchi: [{ tipo: "passi", titolo: "x", voci: [] } as never] } } }, admin), "struttura"));
  let c = await arch.crea({ url, tipo: "guida", dati: d1, collaudo: true }, admin);
  atteso(t("creato: pianificato, versione 1, revisione 0"), c.stato === "pianificato" && c.versioneLavoro === 1 && c.revisione === 0);
  atteso(t("URL duplicato nel CMS rifiutato"), await rifiutato(arch.crea({ url, tipo: "guida", dati: d1 }, admin)));

  const d2 = { ...d1, description: `${d1.description} Versione 2.` };
  c = await ag.salva(c.id, c.revisione, d2, agente);
  atteso(t("l'agente salva una bozza (versione 2)"), c.stato === "bozza" && c.versioneLavoro === 2);
  atteso(t("revisione vecchia → conflitto"), await rifiutato(arch.salva(c.id, c.revisione - 1, d2, admin), "conflitto"));
  const [a, b] = await Promise.allSettled([arch.salva(c.id, c.revisione, { ...d2, riassunto: "A" }, admin), arch.salva(c.id, c.revisione, { ...d2, riassunto: "B" }, admin)]);
  atteso(t("due salvataggi simultanei sulla stessa revisione: uno solo riesce"), [a, b].filter((x) => x.status === "fulfilled").length === 1, [a.status, b.status]);
  c = (await arch.leggi(c.id))!.contenuto;

  c = await ag.passa(c.id, c.revisione, "verifica", agente);
  atteso(t("l'agente manda in verifica"), c.stato === "verifica");
  atteso(t("l'agente NON manda in approvazione"), await rifiutato(ag.passa(c.id, c.revisione, "in_approvazione", agente), "non_autorizzato"));
  c = await arch.passa(c.id, c.revisione, "in_approvazione", admin);
  const lav = (await arch.leggi(c.id))!.lavoro;
  atteso(t("l'agente NON approva, nemmeno con l'impronta giusta"), await rifiutato(ag.passa(c.id, c.revisione, "approvato", agente, impronta(lav)), "non_autorizzato"));
  atteso(t("approvazione con un'impronta diversa da quella esaminata: rifiutata"), await rifiutato(arch.passa(c.id, c.revisione, "approvato", admin, "0".repeat(64))));
  c = await arch.passa(c.id, c.revisione, "approvato", admin, impronta(lav));
  atteso(t("approvato: versione e impronta registrate"), c.stato === "approvato" && c.versioneApprovata === c.versioneLavoro && c.improntaApprovata === impronta(lav));
  atteso(t("un contenuto approvato non si modifica"), await rifiutato(arch.salva(c.id, c.revisione, d1, admin)));
  atteso(t("l'agente NON pubblica"), await rifiutato(ag.pubblica(c.id, c.revisione, c.versioneApprovata!, c.improntaApprovata!, agente), "non_autorizzato"));
  atteso(t("pubblicare una versione diversa dall'approvata: rifiutato"), await rifiutato(arch.pubblica(c.id, c.revisione, 1, c.improntaApprovata!, admin)));
  const vPub = c.versioneApprovata!;
  const pid = await arch.pubblica(c.id, c.revisione, vPub, c.improntaApprovata!, admin);
  let x = (await arch.leggi(c.id))!;
  atteso(t("pubblicato: online la versione approvata, approvazione consumata, riga di pubblicazione aperta"), x.contenuto.versionePubblicata === vPub && x.contenuto.stato === "pubblicato" && x.contenuto.versioneApprovata === null && typeof pid === "number");
  atteso(t("operazione da completare finché cache e URL non sono confermati"), (await arch.pubblicazioniAperte()).some((p) => p.id === pid));
  await arch.esitoPubblicazione(pid, "invalidata", "ok", "collaudo", admin);
  atteso(t("esito registrato: operazione completata"), !(await arch.pubblicazioniAperte()).some((p) => p.id === pid));

  // nuova bozza su pagina pubblicata: online resta la versione pubblicata
  c = await ag.passa(x.contenuto.id, x.contenuto.revisione, "da_aggiornare", agente);
  const d3 = { ...d2, riassunto: "Bozza nuova, non online." };
  c = await arch.salva(c.id, c.revisione, d3, admin);
  x = (await arch.leggi(c.id))!;
  atteso(t("nuova bozza: versione di lavoro avanti, online invariata (dati pubblicati ≠ bozza)"), x.contenuto.versionePubblicata === vPub && x.contenuto.versioneLavoro > vPub && x.pubblicata?.riassunto !== d3.riassunto && x.lavoro.riassunto === d3.riassunto);
  atteso(t("l'URL di un contenuto pubblicato non cambia"), await rifiutato(arch.salva(c.id, c.revisione, d3, admin, `${url}-nuovo`)));

  // ripristino e ripubblicazione
  atteso(t("l'agente NON ripristina"), await rifiutato(ag.ripristina(c.id, c.revisione, 1, agente), "non_autorizzato"));
  c = await arch.ripristina(c.id, c.revisione, 1, admin);
  const v = await arch.versione(c.id, c.versioneLavoro);
  atteso(t("ripristino: nuova versione uguale alla 1, bozza, online invariato"), c.stato === "bozza" && v?.derivataDa === 1 && v?.impronta === impronta(d1) && c.versionePubblicata === vPub);
  atteso(t("ripubblicare una versione mai pubblicata: rifiutato"), await rifiutato(arch.ripubblica(c.id, c.revisione, 1, admin)));

  // archiviazione
  atteso(t("archiviazione con reindirizzamento alla home: rifiutata"), await rifiutato(arch.archivia(c.id, c.revisione, "redirect", "/", admin)));
  atteso(t("l'agente NON archivia"), await rifiutato(ag.archivia(c.id, c.revisione, "404", null, agente), "non_autorizzato"));
  const pa = await arch.archivia(c.id, c.revisione, "redirect", "/guide", admin);
  x = (await arch.leggi(c.id))!;
  atteso(t("archiviato con 308 verso una pagina pertinente; riga di pubblicazione (uscita dal sito)"), x.contenuto.stato === "archiviato" && x.contenuto.redirectA === "/guide" && typeof pa === "number");
  atteso(t("un archiviato non si ripristina (si ripubblica)"), await rifiutato(arch.ripristina(c.id, x.contenuto.revisione, 1, admin)));
  const pr = await arch.ripubblica(c.id, x.contenuto.revisione, vPub, admin);
  x = (await arch.leggi(c.id))!;
  atteso(t("rollback del sito: la versione pubblicata torna online"), typeof pr === "number" && x.contenuto.archiviatoIl === null && x.contenuto.versionePubblicata === vPub && x.contenuto.stato === "pubblicato");

  const versioni = await arch.versioni(c.id);
  const eventi = await arch.eventi(c.id);
  atteso(t("cronologia: una versione per creazione, modifica e ripristino; ordine dalla più recente"), versioni.length === x.contenuto.versioneLavoro && versioni[0].numero === x.contenuto.versioneLavoro);
  atteso(t("registro delle operazioni completo"), ["creazione", "modifica", "approvazione", "pubblicazione", "ripristino", "archiviazione", "ripubblicazione"].every((az) => eventi.some((e) => e.azione === az)), eventi.map((e) => e.azione));
  atteso(t("chi ha fatto cosa: amministratore e agente distinti nel registro"), eventi.some((e) => e.da.startsWith("agente")) && eventi.some((e) => e.da.startsWith("amministratore")));
  const el = await arch.elenca({ testo: opz.prefisso, perPagina: 5 });
  atteso(t("elenco paginato con titolo e keyword della versione di lavoro"), el.totale >= 1 && el.righe.some((r) => r.id === c.id && r.titolo === x.lavoro.h1));
  return c.id;
}
