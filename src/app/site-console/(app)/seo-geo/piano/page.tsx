import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { archivioCms, archivioDisponibile } from "@/lib/seo-console/cms/contesto";
import type { RigaPianoCms } from "@/lib/seo-console/piano";
import { riconciliazione, vociPiano, type VocePiano } from "@/lib/seo-console/piano";
import { calcolaIndicatori } from "@/lib/seo-console/indicatori";
import { Badge, Pannello } from "../../../_componenti/elementi";
import { intero, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Piano editoriale" };

const VISTE = [
  { id: "tabella", etichetta: "Tabella" },
  { id: "calendario", etichetta: "Calendario" },
  { id: "cluster", etichetta: "Per cluster" },
  { id: "priorita", etichetta: "Per priorità" },
  { id: "stato", etichetta: "Per stato" },
] as const;

const tono = (s: string) => (s === "pubblicata" || s === "pubblicato" ? "ok" : s === "in revisione" || s === "verifica" || s === "in_approvazione" ? "avviso" : s === "bloccata" ? "errore" : "neutro");

function Tabella({ voci }: { voci: VocePiano[] }) {
  return (
    <div className="cn-scorri">
      <table className="cn-tab">
        <thead>
          <tr>
            <th>URL</th>
            <th>Tipo</th>
            <th>Cluster</th>
            <th className="num">Tappa</th>
            <th>Pr.</th>
            <th>Stato</th>
            <th>Data prevista</th>
            <th>Dipendenze</th>
          </tr>
        </thead>
        <tbody>
          {voci.map((v) => (
            <tr key={v.url}>
              <td className="mono">{v.url}</td>
              <td>{v.tipo}</td>
              <td>{v.nomeCluster}</td>
              <td className="num">{v.tappa}</td>
              <td>{v.priorita}</td>
              <td>
                <Badge tono={tono(v.stato)}>{v.stato}</Badge>
              </td>
              <td className="nowrap">{v.dataPrevista ?? "—"}</td>
              <td className="tronca" title={v.dipendenze.join(" · ")}>
                {v.dipendenze.join(" · ") || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Piano editoriale: piano dei contenuti del motore + stato reale (registro) + date previste (CMS). Nessuna pubblicazione automatica,
// nessun processo schedulato: i promemoria sono elenchi calcolati all'apertura.
export default async function PaginaPiano({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const vista = VISTE.find((v) => v.id === p.vista)?.id ?? "tabella";
  // contenuti del CMS per il piano: a pagine da 200, al massimo 2.000 (oltre si filtra per stato nell'inventario)
  const { archivio } = await archivioCms();
  const cms: RigaPianoCms[] = [];
  if (!(await archivioDisponibile(archivio))) {
    for (let pagina = 1; pagina <= 10; pagina++) {
      const r = await archivio.elenca({ pagina, perPagina: 200 });
      cms.push(...r.righe);
      if (cms.length >= r.totale) break;
    }
  }
  const voci = vociPiano(cms);
  const r = riconciliazione();
  const ind = calcolaIndicatori(new Date());
  const gruppi = (chiave: (v: VocePiano) => string) => [...voci.reduce((m, v) => m.set(chiave(v), [...(m.get(chiave(v)) ?? []), v]), new Map<string, VocePiano[]>())];
  const conData = voci.filter((v) => v.dataPrevista).sort((a, b) => a.dataPrevista!.localeCompare(b.dataPrevista!));
  const mesi = gruppi((v) => v.dataPrevista?.slice(0, 7) ?? "senza data");

  return (
    <>
      <TestataSeoGeo attiva="piano" titolo="Piano editoriale" sottotitolo="Roadmap verso circa 318 pagine: obiettivi approvati invariati, avanzamento misurato sulle fonti reali." />
      <div className="cn-seo-griglia" style={{ marginTop: 0 }}>
        <Pannello titolo="Tappe">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Tappa</th>
                  <th className="num">Obiettivo</th>
                  <th className="num">Conteggio del piano</th>
                  <th>Avanzamento</th>
                </tr>
              </thead>
              <tbody>
                {r.tappe.map((t) => (
                  <tr key={t.tappa}>
                    <td>
                      {t.tappa}
                      {t.nota ? ` · ${t.nota}` : ""}
                    </td>
                    <td className="num">≈ {t.obiettivo}</td>
                    <td className="num">{t.conteggioPiano}</td>
                    <td style={{ minWidth: 140 }}>
                      <div className="cn-seo-barra" aria-label={`${Math.min(100, Math.round((r.urlSitemap / t.obiettivo) * 100))}%`}>
                        <span style={{ width: `${Math.min(100, (r.urlSitemap / t.obiettivo) * 100)}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo="Riconciliazione dei numeri">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>Schede del Master Registry: {r.schedeRegistro} (pubblicate {r.pubblicateRegistro}).</li>
              <li>
                URL in sitemap: {r.urlSitemap} = {r.urlSitemap - r.urlSitemapFissi - r.urlSitemapCategorie} pagine del registro indicizzabili + {r.urlSitemapFissi} pagine fisse del sito + {r.urlSitemapCategorie} sotto-HUB per categoria.
              </li>
              <li>Pagine del piano: {r.pagineDelPiano} singole, più le famiglie delle tappe 2–4 (glossario, Magazine, archivio…).</li>
              <li>Il conteggio del piano include anche 17 pagine pubbliche fuori dal registro (accesso, documenti legali…), non tutte in sitemap.</li>
            </ul>
          </div>
        </Pannello>
        <Pannello titolo={`Promemoria: fonti da ricontrollare (${ind.fontiDaRicontrollare.length})`}>
          <div className="cn-pannello-corpo">
            {ind.fontiDaRicontrollare.length === 0 ? (
              <p className="cn-vuoto">Nessuna fonte oltre i 180 giorni dalla verifica.</p>
            ) : (
              <ul className="cn-seo-elenco">
                {ind.fontiDaRicontrollare.slice(0, 20).map((f) => (
                  <li key={f.url + f.fonte}>
                    {f.url}: {f.fonte} ({f.verificataIl})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Pannello>
      </div>

      <div style={{ marginTop: 14 }}>
        <Pannello
          titolo={`Contenuti del piano · ${intero(voci.length)}`}
          azioni={
            <nav className="cn-filtri" aria-label="Vista">
              {VISTE.map((v) => (
                <Link key={v.id} href={`/seo-geo/piano?vista=${v.id}`} prefetch={false} style={v.id === vista ? { borderColor: "var(--cn-accento)", color: "var(--cn-testo)" } : undefined}>
                  {v.etichetta}
                </Link>
              ))}
            </nav>
          }
        >
          <div className="cn-pannello-corpo">
            {vista === "tabella" && <Tabella voci={voci} />}
            {vista === "calendario" && (
              <>
                {conData.length === 0 && <p className="cn-vuoto">Nessuna data prevista assegnata: le date si assegnano ai contenuti del CMS.</p>}
                {mesi.map(([mese, vv]) => (
                  <div key={mese} style={{ marginBottom: 12 }}>
                    <h3 style={{ fontSize: 13, margin: "6px 0" }}>{mese}</h3>
                    <Tabella voci={vv} />
                  </div>
                ))}
              </>
            )}
            {(vista === "cluster" || vista === "priorita" || vista === "stato") &&
              gruppi((v) => (vista === "cluster" ? v.nomeCluster : vista === "priorita" ? v.priorita : v.stato)).map(([g, vv]) => (
                <div key={g} style={{ marginBottom: 12 }}>
                  <h3 style={{ fontSize: 13, margin: "6px 0" }}>
                    {g} · {vv.length}
                  </h3>
                  <Tabella voci={vv} />
                </div>
              ))}
          </div>
        </Pannello>
      </div>
    </>
  );
}
