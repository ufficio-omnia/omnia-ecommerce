"use client";

// Ispezione URL singola e MULTIPLA (FASE 09, M1). Il lotto è guidato da questa pagina: UN URL per richiesta al server (nessuna richiesta
// lunga su Vercel), avanzamento reale, annullamento (si ferma dopo l'URL in corso), ripresa dopo una ricarica (coda salvata nel browser),
// deduplicazione (senza «forza» un URL ispezionato nelle ultime 24 ore non consuma quota), stop al tetto giornaliero. Nessuna Indexing
// API, nessuna richiesta di indicizzazione: per quella resta il collegamento a Search Console.
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { chiudiLottoIspezioni, ispezionaUrlLotto, type EsitoIspezioneLotto } from "../../azioni/seo-geo";
import { Badge, type Tono } from "../elementi";

type Stato = "indicizzata" | "non_indicizzata" | "non_verificata" | "dati_non_disponibili" | "errore";
export type RigaIspezione = {
  url: string;
  percorso: string;
  origine: string;
  stato: Stato;
  etichetta: string;
  copertura: string | null;
  ultimaScansione: string | null;
  canonicalGoogle: string | null;
  canonicalDiverso: boolean;
  errore: string | null;
  acquisitoIl: string | null;
  recente: boolean;
  linkSearchConsole: string | null;
};

const TONO: Record<Stato, Tono> = { indicizzata: "ok", non_indicizzata: "avviso", non_verificata: "neutro", dati_non_disponibili: "neutro", errore: "errore" };
const CHIAVE_CODA = "seo-geo:ispezione-coda";
type Coda = { urls: string[]; forza: boolean; fatti: number; totale: number };

// coda salvata nel browser, letta come «negozio esterno» (useSyncExternalStore): nessuno stato impostato dentro un effetto
const ascoltatori = new Set<() => void>();
function testoCoda(): string | null {
  try {
    return window.localStorage.getItem(CHIAVE_CODA);
  } catch {
    return null;
  }
}
function iscriviCoda(f: () => void) {
  ascoltatori.add(f);
  window.addEventListener("storage", f);
  return () => {
    ascoltatori.delete(f);
    window.removeEventListener("storage", f);
  };
}
function scriviCoda(c: Coda | null) {
  try {
    if (c) window.localStorage.setItem(CHIAVE_CODA, JSON.stringify(c));
    else window.localStorage.removeItem(CHIAVE_CODA);
  } catch {
    /* archiviazione del browser non disponibile: la ripresa non c'è, il lotto funziona lo stesso */
  }
  for (const f of ascoltatori) f();
}

export default function IspezioneMultipla({ righe, configurata, quota }: { righe: RigaIspezione[]; configurata: boolean; quota: { tentativi: number; tetto: number } | null }) {
  const router = useRouter();
  const [selezione, setSelezione] = useState<Set<string>>(new Set());
  const [forza, setForza] = useState(false);
  const [proposta, setProposta] = useState<{ nome: string; urls: string[] } | null>(null);
  const [inCorso, setInCorso] = useState(false);
  const [avanzamento, setAvanzamento] = useState<{ fatti: number; totale: number; corrente: string | null }>({ fatti: 0, totale: 0, corrente: null });
  const [esiti, setEsiti] = useState<Map<string, EsitoIspezioneLotto>>(new Map());
  const [messaggio, setMessaggio] = useState<string | null>(null);
  const testo = useSyncExternalStore(iscriviCoda, testoCoda, () => null);
  const daRiprendere = useMemo<Coda | null>(() => {
    try {
      return testo ? (JSON.parse(testo) as Coda) : null;
    } catch {
      return null;
    }
  }, [testo]);
  const annulla = useRef(false);

  const per = useMemo(() => {
    const di = (s: Stato[]) => righe.filter((r) => s.includes(r.stato)).map((r) => r.url);
    return { tutti: righe.map((r) => r.url), nonVerificati: di(["non_verificata", "errore"]), nonIndicizzati: di(["non_indicizzata", "dati_non_disponibili"]) };
  }, [righe]);
  const recenti = useMemo(() => new Set(righe.filter((r) => r.recente).map((r) => r.url)), [righe]);
  const rimasti = quota ? Math.max(0, quota.tetto - quota.tentativi) : null;
  const stimaQuota = (urls: string[]) => (forza ? urls.length : urls.filter((u) => !recenti.has(u)).length);

  async function esegui(urls: string[], forzaLotto: boolean, giaFatti = 0, totale = urls.length) {
    const unici = [...new Set(urls)];
    annulla.current = false;
    setInCorso(true);
    setMessaggio(null);
    let fatti = giaFatti;
    const coda: Coda = { urls: unici, forza: forzaLotto, fatti, totale };
    scriviCoda(coda);
    for (let i = 0; i < unici.length; i++) {
      if (annulla.current) {
        setMessaggio(`Lotto annullato dopo ${fatti} di ${totale} URL: puoi riprenderlo.`);
        break;
      }
      const u = unici[i];
      setAvanzamento({ fatti, totale, corrente: u });
      let e: EsitoIspezioneLotto;
      try {
        e = await ispezionaUrlLotto(u, forzaLotto);
      } catch {
        e = { ok: false, url: u, stato: "errore", etichetta: "Errore di ispezione", messaggio: "Richiesta non riuscita (rete o server).", daCache: false, quotaEsaurita: false };
      }
      setEsiti((m) => new Map(m).set(u, e));
      fatti++;
      scriviCoda({ ...coda, urls: unici.slice(i + 1), fatti });
      if (e.quotaEsaurita) {
        setMessaggio(`Lotto fermato: ${e.messaggio} Ispezionati ${fatti} di ${totale}; il resto si riprende domani.`);
        break;
      }
      if (!e.daCache) await new Promise((r) => setTimeout(r, 400)); // ritmo prudente verso Google (limite per minuto della proprietà)
    }
    setAvanzamento((a) => ({ ...a, fatti, corrente: null }));
    if (fatti >= totale) {
      scriviCoda(null);
      setMessaggio((m) => m ?? `Lotto completato: ${totale} URL.`);
    }
    setInCorso(false);
    await chiudiLottoIspezioni();
    router.refresh();
  }

  function proponi(nome: string, urls: string[]) {
    if (!urls.length) {
      setMessaggio(`Nessun URL per «${nome}».`);
      return;
    }
    setProposta({ nome, urls });
  }

  const esitoDi = (r: RigaIspezione) => esiti.get(r.url);
  return (
    <div>
      {configurata && (
        <div className="cn-pannello-corpo" style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            <button type="button" className="cn-btn" disabled={inCorso || selezione.size === 0} onClick={() => proponi("URL selezionati", [...selezione])}>
              Ispeziona selezionati ({selezione.size})
            </button>
            <button type="button" className="cn-btn" disabled={inCorso} onClick={() => proponi("tutti gli URL in sitemap", per.tutti)}>
              Tutti in sitemap ({per.tutti.length})
            </button>
            <button type="button" className="cn-btn" disabled={inCorso} onClick={() => proponi("solo non verificati", per.nonVerificati)}>
              Solo non verificati ({per.nonVerificati.length})
            </button>
            <button type="button" className="cn-btn" disabled={inCorso} onClick={() => proponi("solo non indicizzati", per.nonIndicizzati)}>
              Solo non indicizzati ({per.nonIndicizzati.length})
            </button>
            <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={forza} disabled={inCorso} onChange={(e) => setForza(e.target.checked)} />
              ispeziona di nuovo anche gli URL verificati nelle ultime 24 ore
            </label>
          </div>
          {daRiprendere && !inCorso && (
            <p className="cn-seo-fonte">
              Lotto interrotto: {daRiprendere.urls.length} URL da ispezionare ({daRiprendere.fatti} di {daRiprendere.totale} già fatti).{" "}
              <button type="button" className="cn-btn primario" onClick={() => esegui(daRiprendere.urls, daRiprendere.forza, daRiprendere.fatti, daRiprendere.totale)}>
                Riprendi
              </button>{" "}
              <button type="button" className="cn-btn" onClick={() => scriviCoda(null)}>
                Scarta
              </button>
            </p>
          )}
          {proposta && !inCorso && (
            <div role="dialog" aria-label="Conferma dell'ispezione multipla" className="cn-seo-avvisi" style={{ border: "1px solid var(--cn-bordo)", padding: 10, borderRadius: 8 }}>
              <p>
                <b>Ispezione di {proposta.urls.length} URL</b> ({proposta.nome}). Chiamate a Google stimate: <b>{stimaQuota(proposta.urls)}</b>
                {forza ? "" : ` (gli altri ${proposta.urls.length - stimaQuota(proposta.urls)} hanno un'ispezione delle ultime 24 ore: nessuna chiamata)`}.
                {rimasti !== null && <> Tetto interno rimasto oggi: <b>{rimasti}</b> su {quota!.tetto}.</>}
              </p>
              {rimasti !== null && stimaQuota(proposta.urls) > rimasti && <p className="cn-seo-problemi">La stima supera il tetto rimasto: il lotto si fermerà al tetto e potrai riprenderlo domani.</p>}
              <p className="cn-seo-fonte">Una richiesta alla volta; puoi annullare in qualsiasi momento. È una lettura dell&apos;indice: nessuna richiesta di indicizzazione.</p>
              <button type="button" className="cn-btn primario" onClick={() => (setProposta(null), esegui(proposta.urls, forza))}>
                Conferma e avvia
              </button>{" "}
              <button type="button" className="cn-btn" onClick={() => setProposta(null)}>
                Annulla
              </button>
            </div>
          )}
          {(inCorso || avanzamento.totale > 0) && (
            <div>
              <div className="cn-seo-barra" aria-label={`Avanzamento ${avanzamento.fatti} di ${avanzamento.totale}`}>
                <span style={{ width: `${avanzamento.totale ? Math.round((avanzamento.fatti / avanzamento.totale) * 100) : 0}%` }} />
              </div>
              <p className="cn-seo-fonte" role="status">
                {inCorso ? `In corso: ${avanzamento.fatti} di ${avanzamento.totale}${avanzamento.corrente ? ` · ${avanzamento.corrente.replace("https://omnia-ai.it", "")}` : ""}` : `Ultimo lotto: ${avanzamento.fatti} di ${avanzamento.totale}`}
                {inCorso && (
                  <>
                    {" "}
                    <button type="button" className="cn-btn" onClick={() => (annulla.current = true)}>
                      Annulla
                    </button>
                  </>
                )}
              </p>
            </div>
          )}
          {messaggio && <p className="cn-seo-fonte" role="status">{messaggio}</p>}
        </div>
      )}
      <div className="cn-scorri">
        <table className="cn-tab">
          <thead>
            <tr>
              {configurata && (
                <th>
                  <input type="checkbox" aria-label="Seleziona tutti" checked={selezione.size === righe.length && righe.length > 0} onChange={(e) => setSelezione(e.target.checked ? new Set(per.tutti) : new Set())} />
                </th>
              )}
              <th>URL</th>
              <th>Origine</th>
              <th>Stato nell&apos;indice di Google</th>
              <th>Dettaglio di Google</th>
              <th>Ultima scansione</th>
              <th>Canonical scelto da Google</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {righe.map((r) => {
              const e = esitoDi(r);
              const stato = (e?.stato ?? r.stato) as Stato;
              const etichetta = e?.etichetta || r.etichetta;
              return (
                <tr key={r.url}>
                  {configurata && (
                    <td>
                      <input type="checkbox" aria-label={`Seleziona ${r.percorso}`} checked={selezione.has(r.url)} onChange={(ev) => setSelezione((s) => { const n = new Set(s); if (ev.target.checked) n.add(r.url); else n.delete(r.url); return n; })} />
                    </td>
                  )}
                  <td className="mono">{r.percorso}</td>
                  <td>{r.origine}</td>
                  <td>
                    <Badge tono={TONO[stato]}>{etichetta}</Badge>
                    {e && <small> · appena {e.daCache ? "letto (ispezione delle ultime 24 ore)" : "ispezionato"}</small>}
                  </td>
                  <td>{e ? e.messaggio : r.stato === "errore" ? r.errore : r.copertura ?? "—"}</td>
                  <td className="nowrap">{r.ultimaScansione?.slice(0, 10) ?? "—"}</td>
                  <td className="mono">
                    {r.canonicalGoogle ?? "—"}
                    {r.canonicalDiverso && <small className="cn-seo-problemi"> (diverso da quello dichiarato)</small>}
                  </td>
                  <td>
                    {configurata && (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="cn-btn" disabled={inCorso} onClick={() => esegui([r.url], true)}>
                          Ispeziona
                        </button>
                        {r.linkSearchConsole && (
                          <a className="cn-btn" href={r.linkSearchConsole} target="_blank" rel="noopener noreferrer">
                            Search Console
                          </a>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
