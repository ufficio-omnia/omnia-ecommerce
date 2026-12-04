import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { areeDi, ETICHETTA_LIVELLO, type LivelloAnalisi } from "@/lib/seo-console/concorrenti/modello";
import { MAX_RICHIESTE } from "@/lib/seo-console/concorrenti/rilevazione";
import { leggiAnalisiConcorrente, leggiConcorrente, leggiConfigEsplorazione, leggiEsplorazioni } from "@/lib/seo-console/intelligence-db";
import { esplorazioneSimulataAmmessa } from "@/lib/seo-console/concorrenti/sito-simulato";
import { SezioneEsplorazione } from "../../../../_componenti/seo-geo/esplorazione";
import { avviaRilevazione, importaAnalisi, salvaConcorrente } from "../../../../azioni/seo-concorrenti";
import { Badge, Pannello, Tessera } from "../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";
import AnalisiCoordinata from "../../../../_componenti/seo-geo/analisi-coordinata";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Concorrente" };

const TONO: Record<LivelloAnalisi, "ok" | "accento" | "avviso"> = { osservato: "ok", dichiarato: "accento", non_disponibile: "avviso" };
const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });
const oggi = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });

// Scheda del concorrente: analisi attive per area (con livello, fonte, data), storico delle rilevazioni, import e modifica.
export default async function PaginaConcorrente({ params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!/^[a-z0-9-]{2,60}$/.test(id)) notFound();
  const r = await leggiConcorrente(id);
  if (!r) notFound();
  const { concorrente: c, analisi, rilevazioni } = r;
  const [{ esplorazioni }, analisiAi, { valore: cfgEsplorazione }] = await Promise.all([leggiEsplorazioni(id), leggiAnalisiConcorrente(id), leggiConfigEsplorazione()]);
  const attive = analisi.filter((a) => a.attiva);
  const previste = areeDi(c.id);
  const aree = [...previste, ...[...new Set(attive.map((a) => a.area))].filter((a) => !previste.includes(a))];
  const n = (l: LivelloAnalisi) => attive.filter((a) => a.livello === l).length;
  const lotti = [...new Set(analisi.map((a) => a.lotto))];
  return (
    <>
      <TestataSeoGeo
        attiva="concorrenti"
        titolo={c.nome}
        sottotitolo={
          <>
            {c.domini.join(" · ")} · priorità {c.priorita} · {c.stato} · origine {c.origine}
            {c.domini.length > 1 && <> · ecosistema {c.ecosistemaVerificato ? "verificato" : "da verificare"}</>}
          </>
        }
        azioni={
          <Link className="cn-btn" href="/seo-geo/concorrenti" prefetch={false}>
            ← Registro
          </Link>
        }
      />
      <div className="cn-tessere">
        <Tessera etichetta="Osservato" valore={n("osservato")} dettaglio="verificato su pagina, sitemap o robots pubblici" tono="ok" />
        <Tessera etichetta="Dichiarato" valore={n("dichiarato")} dettaglio="affermato dal concorrente, non verificato" />
        <Tessera etichetta="Non disponibile" valore={n("non_disponibile")} dettaglio="dato non pubblico: non si stima" tono="avviso" />
        <Tessera etichetta="Aree coperte" valore={`${aree.filter((a) => attive.some((x) => x.area === a)).length}/${aree.length}`} dettaglio={`${lotti.length} lotti importati`} />
      </div>
      <Pannello titolo="Analisi per area">
        <div className="cn-pannello-corpo">
          {aree.map((area) => {
            const righe = attive.filter((a) => a.area === area);
            return (
              <details key={area} open={righe.length > 0 && righe.length <= 6}>
                <summary>
                  <b>{area}</b> · {righe.length ? `${righe.length} affermazioni` : <span className="cn-seo-fonte">nessuna analisi</span>}
                </summary>
                <ul className="cn-seo-elenco">
                  {righe.map((a) => (
                    <li key={a.id}>
                      <Badge tono={TONO[a.livello]}>{ETICHETTA_LIVELLO[a.livello]}</Badge> {a.testo}
                      <div className="cn-seo-fonte">
                        {a.fonte_url ? (
                          <a href={a.fonte_url} target="_blank" rel="noopener noreferrer nofollow">
                            {a.fonte_url}
                          </a>
                        ) : (
                          "senza URL"
                        )}{" "}
                        · {a.metodo} · rilevato il {a.rilevato_il} · importato da {a.importato_da}
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </Pannello>
      {c.stato === "attivo" && (
        <Pannello titolo="Analisi coordinata">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Esplorazione → analisi → proposte «nuove» nel Growth Engine, senza passaggi manuali; le proposte restano da approvare.</p>
            <AnalisiCoordinata concorrenti={[{ id: c.id, nome: c.nome }]} etichetta="Esplora, analizza e proponi" />
          </div>
        </Pannello>
      )}
      <SezioneEsplorazione id={c.id} attivo={c.stato === "attivo"} esplorazioni={esplorazioni} analisi={analisiAi} reali={cfgEsplorazione.attivo || esplorazioneSimulataAmmessa(process.env)} />
      <div className="cn-seo-griglia">
        <Pannello titolo="Rilevazione pubblica">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Legge robots.txt, le sitemap dichiarate e la pagina indicata (al massimo {MAX_RICHIESTE} richieste, con pause, robots.txt rispettato). Gli URL nelle sitemap sono URL pubblici, NON pagine indicizzate da Google.
            </p>
            {c.stato === "attivo" ? (
              <FormAzione azione={avviaRilevazione} etichetta="Avvia la rilevazione">
                <input type="hidden" name="id" value={c.id} />
                <label>
                  URL da leggere (facoltativo)
                  <input name="url" maxLength={300} placeholder={c.urlPrincipale} />
                </label>
              </FormAzione>
            ) : (
              <p>Concorrente sospeso: nessuna rilevazione.</p>
            )}
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Tipo</th>
                  <th>URL</th>
                  <th>Esito</th>
                  <th>Dati</th>
                </tr>
              </thead>
              <tbody>
                {rilevazioni.length === 0 && (
                  <tr>
                    <td colSpan={5}>Nessuna rilevazione.</td>
                  </tr>
                )}
                {rilevazioni.map((x) => (
                  <tr key={x.id}>
                    <td>{quando(x.rilevato_il)}</td>
                    <td>{x.tipo}</td>
                    <td className="mono">{x.url}</td>
                    <td>
                      <Badge tono={x.esito === "ok" ? "ok" : "avviso"}>{x.esito}</Badge>
                    </td>
                    <td className="cn-seo-fonte">{sintesi(x.dati)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo="Importa un'analisi">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Markdown con «## Area» e righe «- [OSSERVATO|DICHIARATO|NON DISPONIBILE] testo (fonte: https://…)». Le righe senza livello o senza fonte vengono scartate. Le aree importate sostituiscono le precedenti, che restano nello storico.
            </p>
            <FormAzione azione={importaAnalisi} etichetta="Importa" multipart>
              <input type="hidden" name="id" value={c.id} />
              <label>
                File Markdown
                <input type="file" name="file" accept=".md,text/markdown,text/plain" />
              </label>
              <label>
                oppure testo
                <textarea name="testo" rows={4} maxLength={400000} />
              </label>
              <label>
                Data della rilevazione
                <input type="date" name="data" required defaultValue={oggi()} max={oggi()} />
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Modifica">
          <div className="cn-pannello-corpo">
            <FormAzione azione={salvaConcorrente} etichetta="Salva">
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="revisione" value={c.revisione} />
              <label>
                Nome
                <input name="nome" defaultValue={c.nome} required maxLength={80} />
              </label>
              <label>
                Domini
                <input name="domini" defaultValue={c.domini.join(", ")} required maxLength={600} />
              </label>
              <label>
                URL principale
                <input name="url" defaultValue={c.urlPrincipale} maxLength={300} />
              </label>
              <label>
                Priorità
                <select name="priorita" defaultValue={c.priorita}>
                  <option>P1</option>
                  <option>P2</option>
                  <option>P3</option>
                </select>
              </label>
              <label>
                <input type="checkbox" name="ecosistema" defaultChecked={c.ecosistemaVerificato} /> Ecosistema dei domini verificato
              </label>
              <label>
                Note
                <textarea name="note" defaultValue={c.note ?? ""} rows={3} maxLength={1000} />
              </label>
            </FormAzione>
            <p className="cn-seo-fonte">
              Creato da {c.creatoDa} il {quando(c.creatoIl)}
              {c.aggiornatoIl && <> · aggiornato il {quando(c.aggiornatoIl)}</>} · revisione {c.revisione}
            </p>
          </div>
        </Pannello>
      </div>
    </>
  );
}

function sintesi(d: Record<string, unknown>): string {
  const p: string[] = [];
  if (typeof d.stato === "number") p.push(`HTTP ${d.stato}`);
  if (Array.isArray(d.sitemapDichiarate)) p.push(`${d.sitemapDichiarate.length} sitemap dichiarate`);
  if (typeof d.voci === "number") p.push(`${d.tipo === "indice" ? "indice con" : ""} ${d.voci} voci`.trim());
  if (typeof d.title === "string") p.push(`title «${d.title.slice(0, 80)}»`);
  if (Array.isArray(d.h1) && d.h1.length) p.push(`H1 «${String(d.h1[0]).slice(0, 80)}»`);
  const r = d.riepilogo as { urlInSitemapLette?: number; avvertenza?: string; famiglie?: { famiglia: string; url: number }[] } | undefined;
  if (r) p.push(`${r.urlInSitemapLette ?? 0} URL nelle sitemap lette`);
  if (r?.famiglie?.length) p.push(`famiglie: ${r.famiglie.slice(0, 5).map((f) => `${f.famiglia} ${f.url}`).join(", ")}`);
  if (r?.avvertenza) p.push(r.avvertenza);
  return p.join(" · ") || "—";
}
