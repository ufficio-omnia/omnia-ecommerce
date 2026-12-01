// Semina del CMS sul Supabase LOCALE isolato per il collaudo end-to-end e il dossier (FASE 08 BIS). Dati DICHIARATI di collaudo
// («[COLLAUDO]», collaudo = true), creati con il workflow vero e una sessione di amministratore reale del database locale.
// GUARDIA: solo indirizzi locali. Uso: SEO_COLLAUDO_SUPABASE_URL=… SEO_COLLAUDO_ANON_KEY=… SEO_COLLAUDO_SERVICE_KEY=… npx tsx scripts/semina-collaudo-cms.ts
import { createClient } from "@supabase/supabase-js";
import { ArchivioSupabase } from "../src/lib/seo-console/cms/archivio-supabase";
import { datiVuoti, impronta, type Attore, type DatiVersione } from "../src/lib/seo-console/cms/tipi";
import { ETICHETTE_CATEGORIE } from "../src/lib/seo/categorie";

const URL_DB = process.env.SEO_COLLAUDO_SUPABASE_URL ?? "";
const ANON = process.env.SEO_COLLAUDO_ANON_KEY ?? "";
const SERVICE = process.env.SEO_COLLAUDO_SERVICE_KEY ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(URL_DB)) throw new Error("solo Supabase locale");

const categorie = Object.keys(ETICHETTE_CATEGORIE);

function dati(n: number, titolo: string, categoria?: string): DatiVersione {
  const d = datiVuoti("guida", titolo);
  return {
    ...d,
    title: `${titolo}: guida di collaudo`,
    description: `Contenuto di collaudo numero ${n} del CMS della console: serve a verificare HUB paginati, sitemap e pubblicazione.`,
    etichetta: titolo,
    riassunto: `Guida di collaudo ${n}: nessun contenuto reale.`,
    keywordPrincipale: `collaudo cms guida ${n}`,
    ...(categoria ? { categoria } : {}),
    contenuto: {
      occhiello: "Guida · collaudo",
      sottotitolo: "Contenuto dichiarato di collaudo, creato con il workflow della console.",
      blocchi: [
        { tipo: "risposta", titolo: "In breve", testo: `Testo di **collaudo** numero ${n}, con un [collegamento interno](/guide) e del *corsivo*.` },
        { tipo: "passi", titolo: "Come procedere", passi: [{ titolo: "Leggere", testo: "Leggere i documenti di gara." }, { titolo: "Organizzare", testo: "Organizzare il lavoro." }] },
        { tipo: "riquadro", titolo: "Esempio", variante: "nota", paragrafi: ["Un esempio di collaudo, senza dati reali."] },
        { tipo: "faq", titolo: "Domande frequenti", voci: [{ domanda: "È un contenuto reale?", risposta: "No: è un dato di collaudo del CMS." }] },
        { tipo: "cta", titolo: "Scopri OMNIA AI", testo: "La piattaforma per l'ufficio gare.", azioni: ["demo", "piani"] },
      ],
    },
  };
}

async function main() {
  const service = createClient(URL_DB, SERVICE, { auth: { persistSession: false } });
  const email = "admin-seo@collaudo.invalid";
  const s = await createClient(URL_DB, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password: "collaudo-Admin-2026!" });
  if (!s.data.session) throw new Error("eseguire prima scripts/collaudo-sql-seo.ts (crea l'amministratore di collaudo)");
  const a = new ArchivioSupabase(createClient(URL_DB, ANON, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${s.data.session.access_token}` } } }));
  const admin: Attore = { tipo: "amministratore", id: s.data.user!.id, email };
  void service;

  const fino = async (id: string, stato: "bozza" | "verifica" | "in_approvazione" | "approvato" | "pubblicato") => {
    const passi = ["verifica", "in_approvazione", "approvato", "pubblicato"] as const;
    for (const p of passi) {
      const x = (await a.leggi(id))!;
      if (x.contenuto.stato === stato) return;
      if (p === "pubblicato") await a.pubblica(id, x.contenuto.revisione, x.contenuto.versioneApprovata!, x.contenuto.improntaApprovata!, admin);
      else await a.passa(id, x.contenuto.revisione, p, admin, p === "approvato" ? impronta(x.lavoro) : undefined);
      if (p === stato) return;
    }
  };
  const crea = async (slug: string, d: DatiVersione, stato: Parameters<typeof fino>[1]) => {
    const c = await a.crea({ url: `/guide/${slug}`, tipo: "guida", dati: d, collaudo: true }, admin);
    const c2 = await a.salva(c.id, c.revisione, d, admin);
    await fino(c2.id, stato);
    return c2.id;
  };

  for (let i = 1; i <= 40; i++) await crea(`collaudo-guida-${String(i).padStart(2, "0")}`, dati(i, `[COLLAUDO] Guida ${String(i).padStart(2, "0")}`, categorie[i % categorie.length]), "pubblicato");
  await crea("collaudo-bozza", dati(41, "[COLLAUDO] Guida in bozza"), "bozza");
  await crea("collaudo-approvata", dati(42, "[COLLAUDO] Guida approvata da pubblicare", "offerta-tecnica"), "approvato");
  const r = await crea("collaudo-archiviata-redirect", dati(43, "[COLLAUDO] Guida archiviata con reindirizzamento"), "pubblicato");
  let x = (await a.leggi(r))!;
  await a.archivia(r, x.contenuto.revisione, "redirect", "/guide", admin);
  const n4 = await crea("collaudo-archiviata-404", dati(44, "[COLLAUDO] Guida archiviata con 404"), "pubblicato");
  x = (await a.leggi(n4))!;
  await a.archivia(n4, x.contenuto.revisione, "404", null, admin);
  // una guida pubblicata con una nuova bozza in corso (online resta la versione pubblicata)
  const conBozza = await crea("collaudo-pubblicata-con-bozza", dati(45, "[COLLAUDO] Guida pubblicata con bozza in corso", "criteri-punteggi"), "pubblicato");
  x = (await a.leggi(conBozza))!;
  const c3 = await a.passa(conBozza, x.contenuto.revisione, "da_aggiornare", admin);
  await a.salva(conBozza, c3.revisione, { ...x.lavoro, riassunto: "BOZZA NON ONLINE: questo testo non deve comparire sul sito." }, admin);
  const el = await a.elenca({ perPagina: 1 });
  console.log(`seminati: ${el.totale} contenuti di collaudo (40 guide pubblicate + bozza, approvata, 2 archiviate, pubblicata con bozza)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
