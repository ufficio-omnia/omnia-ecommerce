import type { EsitoAnalisiConcorrente } from "@/lib/seo-console/concorrenti/analisi-ai";
import type { EsplorazioneDb, JobDb } from "@/lib/seo-console/intelligence-db";
import { analizzaConcorrente, annullaEsplorazione, avviaEsplorazione, continuaEsplorazione, trasferisciAnalisi } from "../../azioni/seo-esplorazione";
import { Badge, Pannello } from "../elementi";
import FormAzione from "./form-azione";

const quando = (s: string | null) => (s ? new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }) : "—");

// Competitor Intelligence autonoma (FASE 09 TER): avanzamento dell'esplorazione a turni, riepilogo, analisi AI e trasferimento.
export function SezioneEsplorazione({ id, attivo, esplorazioni, analisi, reali }: { id: string; attivo: boolean; esplorazioni: EsplorazioneDb[]; analisi: JobDb[]; reali: boolean }) {
  const inCorso = esplorazioni.find((e) => e.stato === "in_corso");
  const ultima = esplorazioni.find((e) => e.stato === "completata");
  const r = ultima?.riepilogo ?? null;
  const a = analisi[0];
  const u = a?.uscita as (EsitoAnalisiConcorrente & { simulata?: boolean }) | null;
  return (
    <Pannello titolo="Esplorazione autonoma e analisi strategica">
      <div className="cn-pannello-corpo">
        <p className="cn-seo-fonte">
          Robots.txt, sitemap e pagine pubbliche (title, H1, H2, description, canonical, funzionalità dichiarate, link interni), a turni con checkpoint: un turno = al massimo il numero di richieste configurato, con le pause di robots.txt. Nuove, aggiornate e rimosse rispetto alla cache; le rimozioni solo se la lettura è completa. Le pagine con istruzioni nascoste per un modello restano fuori dall&apos;analisi.
          {!reali && <b> Richieste reali NON autorizzate: in locale funziona solo il sito simulato.</b>}
        </p>
        {inCorso ? (
          <div className="cn-seo-stato" style={{ display: "block" }}>
            <p>
              <Badge tono="accento">in corso</Badge> fase «{inCorso.fase}» · turno {inCorso.checkpoint.turni} · {Object.keys(inCorso.checkpoint.urls ?? {}).length} URL elencati · {inCorso.checkpoint.pagineLette?.length ?? 0} pagine lette · coda {inCorso.checkpoint.codaSitemap?.length ?? 0} sitemap / {inCorso.checkpoint.codaPagine?.length ?? 0} pagine · {inCorso.richieste} richieste · avviata il {quando(inCorso.avviata_il)}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <FormAzione azione={continuaEsplorazione} etichetta="Continua (un turno)">
                <input type="hidden" name="esplorazione" value={inCorso.id} />
              </FormAzione>
              <FormAzione azione={annullaEsplorazione} etichetta="Annulla" secondario>
                <input type="hidden" name="esplorazione" value={inCorso.id} />
                <input type="hidden" name="id" value={id} />
              </FormAzione>
            </div>
          </div>
        ) : attivo ? (
          <FormAzione azione={avviaEsplorazione} etichetta="Avvia l'esplorazione">
            <input type="hidden" name="id" value={id} />
          </FormAzione>
        ) : (
          <p>Concorrente sospeso.</p>
        )}
        {r && (
          <>
            <h4>Ultima esplorazione completata ({quando(ultima!.completata_il)})</h4>
            <ul className="cn-seo-elenco">
              <li>
                {r.urlElencati}
                {r.urlTroncati ? "+ (elenco troncato al limite)" : ""} URL nelle sitemap · {r.sitemapLette} sitemap lette{r.sitemapNonLette ? `, ${r.sitemapNonLette} non lette` : ""} · {r.pagineLette} pagine lette · {r.richieste} richieste
              </li>
              <li>
                Frequenza: {r.frequenza.ultimi30} URL con lastmod negli ultimi 30 giorni, {r.frequenza.ultimi90} negli ultimi 90 · {r.frequenza.nota}
              </li>
              <li>
                Differenze: {r.differenze.nuove.length} nuove · {r.differenze.aggiornate.length} aggiornate · {r.differenze.rimozioniAffidabili ? `${r.differenze.rimosse.length} rimosse` : "rimozioni non dichiarabili"}
              </li>
              <li>Sezioni: {r.famiglie.slice(0, 8).map((f) => `${f.famiglia} ${f.url} (${f.ultimi90} recenti)`).join(" · ") || "—"}</li>
              <li>Funzionalità dichiarate: {r.funzionalita.map((f) => `${f.nome} (${f.pagine})`).join(" · ") || "nessuna rilevata"}</li>
              {r.pagineSegnalate > 0 && (
                <li>
                  <Badge tono="avviso">{r.pagineSegnalate} pagine con testo sospetto</Badge> escluse dal dossier dei modelli
                </li>
              )}
              {r.avvertenze.map((x) => (
                <li key={x} className="cn-seo-fonte">
                  {x}
                </li>
              ))}
            </ul>
            <FormAzione azione={analizzaConcorrente} etichetta="Analisi strategica (AI)" secondario>
              <input type="hidden" name="id" value={id} />
            </FormAzione>
          </>
        )}
        {u && (
          <div className="cn-seo-stato" style={{ display: "block" }}>
            <p>
              <b>Analisi del {quando(a.creato_il)}</b> {u.simulata && <Badge tono="avviso">SIMULATA</Badge>} · {a.fornitore} · costo {Number(a.costo_effettivo_usd ?? 0).toFixed(4)} USD
            </p>
            {u.sintesi && <p>{u.sintesi}</p>}
            <ul className="cn-seo-elenco">
              {u.opportunita.map((o) => (
                <li key={o.chiave}>
                  <Badge tono="accento">{o.tipo}</Badge> {o.titolo} {o.urlProposto && <span className="mono">{o.urlProposto}</span>} · {o.priorita}
                </li>
              ))}
              {u.scarti.map((s) => (
                <li key={s.titolo} className="cn-seo-fonte">
                  Scartata: {s.titolo} — {s.motivo}
                </li>
              ))}
            </ul>
            {u.opportunita.length > 0 && (
              <FormAzione azione={trasferisciAnalisi} etichetta="Trasferisci al Growth Engine">
                <input type="hidden" name="job" value={a.id} />
                <input type="hidden" name="id" value={id} />
              </FormAzione>
            )}
          </div>
        )}
        {esplorazioni.length > 0 && (
          <details>
            <summary>Storico delle esplorazioni ({esplorazioni.length})</summary>
            <ul className="cn-seo-elenco">
              {esplorazioni.map((e) => (
                <li key={e.id}>
                  {quando(e.avviata_il)} · {e.stato} · {e.richieste} richieste · versione {e.versione} · {e.avviata_da}
                  {e.eventi?.length ? ` · ultimi eventi: ${e.eventi.slice(-3).map((x) => `${x.tipo} ${x.esito}`).join(", ")}` : ""}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Pannello>
  );
}
