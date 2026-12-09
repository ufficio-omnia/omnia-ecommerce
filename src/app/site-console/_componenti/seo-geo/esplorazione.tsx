import type { EsitoAnalisiConcorrente } from "@/lib/seo-console/concorrenti/analisi-ai";
import { ETICHETTA_LIVELLO_EVIDENZA } from "@/lib/seo-console/concorrenti/contenuto";
import { differenzeLette } from "@/lib/seo-console/concorrenti/esplorazione";
import type { EsplorazioneDb, JobDb } from "@/lib/seo-console/intelligence-db";
import { analizzaConcorrente, annullaEsplorazione, avviaEsplorazione, continuaEsplorazione, trasferisciAnalisi } from "../../azioni/seo-esplorazione";
import { Badge, Pannello } from "../elementi";
import FormAzione from "./form-azione";

const quando = (s: string | null) => (s ? new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }) : "—");

// Competitor Intelligence autonoma (FASE 09 TER): avanzamento dell'esplorazione a turni, riepilogo, analisi AI e trasferimento.
export function SezioneEsplorazione({ id, attivo, esplorazioni, analisi, reali, perimetro }: { id: string; attivo: boolean; esplorazioni: EsplorazioneDb[]; analisi: JobDb[]; reali: boolean; perimetro: string }) {
  const inCorso = esplorazioni.find((e) => e.stato === "in_corso");
  const ultima = esplorazioni.find((e) => e.stato === "completata");
  const r = ultima?.riepilogo ?? null;
  // AUT-1 BIS: la prima esplorazione completata è la BASELINE (correzione in lettura dei riepiloghi salvati con il calcolo errato)
  const primaCompletata = !!ultima && esplorazioni.length < 10 && !esplorazioni.some((x) => x !== ultima && x.stato === "completata" && x.avviata_il < ultima.avviata_il);
  const d = r ? differenzeLette(r, primaCompletata) : null;
  const a = analisi[0];
  const u = a?.uscita as (EsitoAnalisiConcorrente & { simulata?: boolean }) | null;
  return (
    <Pannello titolo="Esplorazione autonoma e analisi strategica">
      <div className="cn-pannello-corpo">
        <p className="cn-seo-fonte">
          Robots.txt, sitemap e pagine pubbliche (title, H1, H2, description, canonical, funzionalità dichiarate, link interni), a turni con checkpoint: un turno = al massimo il numero di richieste configurato, con le pause di robots.txt. La prima esplorazione è la baseline; dalle successive: nuove, aggiornate, invariate, riapparse e rimosse (le rimozioni solo con un censimento completo). Perimetro della prossima esplorazione: {perimetro}. Le pagine con istruzioni nascoste per un modello restano fuori dall&apos;analisi.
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
                {d!.baseline ? (
                  <>
                    <Badge tono="accento">Prima rilevazione</Badge> {r.urlElencati} URL acquisiti come <b>baseline iniziale</b>: differenze non ancora disponibili (saranno calcolate dalla prossima esplorazione).
                    {d!.corretta && <span className="cn-seo-fonte"> Il riepilogo salvato allora indicava {r.differenze.nuove.length}+ «nuove» per un errore di calcolo, corretto in lettura (dato originale invariato).</span>}
                  </>
                ) : (
                  <>
                    Differenze: {d!.nuoveTotale ?? d!.nuove.length} nuove · {d!.aggiornateTotale ?? d!.aggiornate.length} aggiornate · {d!.invariate ?? "—"} già presenti nella baseline con lastmod invariato (contenuto non riletto né verificato) · {(d!.riapparse ?? []).length} riapparse ·{" "}
                    {d!.rimozioniAffidabili ? `${d!.rimosseTotale ?? d!.rimosse.length} rimosse` : `${d!.nonVerificabili ?? "—"} rimozioni non verificabili`}
                  </>
                )}
              </li>
              {r.perimetro && <li>Perimetro di questa esplorazione: {r.perimetro}</li>}
              <li>Sezioni: {r.famiglie.slice(0, 8).map((f) => `${f.famiglia} ${f.url} (${f.ultimi90} recenti)`).join(" · ") || "—"}</li>
              <li>
                Funzionalità:{" "}
                {r.versione
                  ? r.funzionalita.map((f) => `${f.nome} (${f.livello ? ETICHETTA_LIVELLO_EVIDENZA[f.livello] : "—"}${f.pagine ? `, ${f.pagine} pagine nel contenuto` : ""})`).join(" · ") || "nessuna rilevata"
                  : "conteggio precedente ad AUT-1 BIS (testo integrale con i menu): non attendibile, serve una nuova acquisizione autorizzata"}
              </li>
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
