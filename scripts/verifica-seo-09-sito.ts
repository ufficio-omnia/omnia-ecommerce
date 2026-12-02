// FASE 09 M1 — controlli PURI sul lato sito del trasferimento controllato e delle nuove tipologie (richiamati da verifica-seo-console).
// Nessun database, nessuna rete: l'ambito e la sitemap sono funzioni pure.
import fs from "node:fs";
import path from "node:path";
import { ambitoConCms, schedaDaCms, TIPOLOGIE_CMS, trasferibile, type PubblicatoCms, type TrasferitoCms } from "../src/lib/seo/ambito";
import { contenuto } from "../src/lib/seo/contenuti";
import { REGISTRO } from "../src/lib/seo/registro";
import { vociSitemapEstese } from "../src/lib/seo/sitemap-estesa";

type Atteso = (n: string, c: boolean, d?: unknown) => void;

const dati = (h1: string, extra: Partial<PubblicatoCms["dati"]> = {}): PubblicatoCms["dati"] => ({
  title: `${h1} | titolo CMS`,
  description: `Descrizione dal CMS per ${h1}`,
  h1,
  etichetta: h1,
  keywordPrincipale: "",
  contenuto: { occhiello: "CMS", sottotitolo: "testo dal CMS", blocchi: [{ tipo: "prosa", paragrafi: ["Paragrafo scritto nel CMS."] }] },
  ...extra,
});

export function provaSitoFase09(atteso: Atteso, radice: string) {
  console.log("--- FASE 09 M1: trasferimento dal registro al CMS e nuove tipologie (lato sito) ---");
  const chi = REGISTRO.find((s) => s.id === "chi-siamo")!;
  const strumento = REGISTRO.find((s) => s.tipo === "strumento")!;
  const copia: PubblicatoCms = { id: "11111111-1111-1111-1111-111111111111", tipo: "pagina_registro", url: chi.url, versione: 1, pubblicatoIl: "2026-12-02T10:00:00Z", aggiornatoIl: "2026-12-02T10:00:00Z", dati: dati("Chi siamo (CMS)") };
  const attivo: TrasferitoCms = { url: chi.url, contenutoId: copia.id, pubblicataIl: "2026-01-15", aggiornataIl: "2026-02-01", genitore: null };

  const senza = ambitoConCms([copia]);
  atteso("pagina_registro SENZA trasferimento attivo: invisibile, nessun avviso, il registro resta la fonte", senza.registro.find((s) => s.id === "chi-siamo")!.h1 === chi.h1 && senza.avvisi.length === 0 && senza.registro.length === REGISTRO.length && !senza.cms.has("chi-siamo"));

  const con = ambitoConCms([copia], [], [attivo]);
  const s = con.registro.find((x) => x.id === "chi-siamo")!;
  atteso("trasferimento attivo: stessa scheda (id, URL, canonical, genitore, sezione) con i TESTI del CMS", s.url === chi.url && s.canonical === chi.canonical && s.genitore === chi.genitore && s.sezione === chi.sezione && s.h1 === "Chi siamo (CMS)" && s.title === "Chi siamo (CMS) | titolo CMS", s);
  atteso("trasferimento attivo: data di pubblicazione ORIGINALE; aggiornamento dall'istantanea finché la versione è la copia fedele", s.pubblicataIl === "2026-01-15" && s.aggiornataIl === "2026-02-01", { p: s.pubblicataIl, a: s.aggiornataIl });
  atteso("trasferimento attivo: il corpo della pagina viene dalla versione pubblicata del CMS", con.contenutoDi("chi-siamo").sottotitolo === "testo dal CMS" && con.cms.get("chi-siamo")?.contenutoId === copia.id);
  atteso("trasferimento attivo: una sola scheda per l'URL (nessun doppione negli indici)", con.registro.filter((x) => x.url === chi.url).length === 1 && con.registro.length === REGISTRO.length);
  const v2 = ambitoConCms([{ ...copia, versione: 2, aggiornatoIl: "2026-12-05T09:00:00Z" }], [], [attivo]).registro.find((x) => x.id === "chi-siamo")!;
  atteso("versione successiva alla copia fedele: data di aggiornamento = pubblicazione della nuova versione", v2.aggiornataIl === "2026-12-05" && v2.pubblicataIl === "2026-01-15");
  atteso("trasferimento con un contenuto DIVERSO da quello pubblicato: ignorato (resta il registro)", ambitoConCms([copia], [], [{ ...attivo, contenutoId: "22222222-2222-2222-2222-222222222222" }]).registro.find((x) => x.id === "chi-siamo")!.h1 === chi.h1);
  atteso("strumenti e HUB non trasferibili: anche con un trasferimento attivo resta il registro", !trasferibile(strumento) && !trasferibile(REGISTRO.find((x) => x.tipo === "hub")!) && ambitoConCms([{ ...copia, url: strumento.url }], [], [{ ...attivo, url: strumento.url }]).registro.find((x) => x.id === strumento.id)!.h1 === strumento.h1);
  atteso("annullamento (nessun trasferimento attivo): il registro torna la fonte, testi e corpo originali", ambitoConCms([copia], [], []).contenutoDi("chi-siamo").sottotitolo === contenuto("chi-siamo").sottotitolo);
  atteso("contenuto ordinario del CMS con l'URL di una pagina del registro: ancora scartato e segnalato", ambitoConCms([{ ...copia, tipo: "guida" }]).avvisi.length === 1);

  // nuove tipologie
  const articolo: PubblicatoCms = { id: "33333333-3333-3333-3333-333333333333", tipo: "articolo", url: "/articoli/prova-articolo", versione: 1, pubblicatoIl: "2026-12-01T10:00:00Z", aggiornatoIl: "2026-12-01T10:00:00Z", dati: dati("Articolo di prova") };
  const sa = schedaDaCms(articolo);
  atteso("tipologia articolo: scheda senza HUB del registro (briciole Home → pagina), sezione risorse", sa.genitore === undefined && sa.sezione === "risorse" && sa.tipo === "guida");
  const settore = schedaDaCms({ ...articolo, tipo: "settore", url: "/settori/prova-settore" });
  atteso("tipologia settore: figlia dell'HUB «settori» del registro", settore.genitore === "settori" && settore.tipo === "settore" && settore.sezione === "settori");
  atteso("ogni tipologia ha un prefisso proprio e distinto (nessuna collisione)", new Set(Object.values(TIPOLOGIE_CMS).map((t) => t.prefisso)).size === Object.keys(TIPOLOGIE_CMS).length);
  const sm = vociSitemapEstese([articolo]).map((v) => v.path);
  atteso("sitemap: l'indice di una tipologia nuova compare solo con almeno un contenuto indicizzabile", sm.includes("/articoli") && sm.includes("/articoli/prova-articolo") && !vociSitemapEstese([]).some((v) => v.path === "/articoli"), sm);
  atteso("sitemap: una pagina del registro trasferita non viene duplicata", !vociSitemapEstese([copia]).some((v) => v.path === chi.url));

  // rotte: le tipologie nuove esistono solo dal CMS (nessuna generateStaticParams, nessun contenuto nel codice)
  const cartelle = ["articoli", "soluzioni", "confronti", "approfondimenti", "domande-frequenti", "casi-studio"];
  atteso("rotte delle tipologie nuove: foglia e indice presenti, instradati dall'indice del CMS", cartelle.every((c) => {
    const f = fs.readFileSync(path.join(radice, "src/app/site-omnia-ai", c, "[slug]/page.tsx"), "utf8");
    const h = fs.readFileSync(path.join(radice, "src/app/site-omnia-ai", c, "page.tsx"), "utf8");
    return f.includes(`<PaginaFoglia prefisso="/${c}/"`) && !f.includes("generateStaticParams") && h.includes("<IndiceTipologia");
  }));
  atteso("prefissi delle rotte = prefissi dei vincoli SQL (proposta 0149)", (() => {
    const sql = fs.readFileSync(path.join(radice, "supabase/proposte/seo_geo_09_crescita.sql"), "utf8");
    return Object.entries(TIPOLOGIE_CMS).every(([t, d]) => sql.includes(`(tipo = '${t}' and url ~ '^${d.prefisso}`));
  })());
}
