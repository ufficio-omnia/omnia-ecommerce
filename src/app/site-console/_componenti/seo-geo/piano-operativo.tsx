"use client";

// Piano editoriale OPERATIVO (FASE 09 M1): viste (tabella, calendario, kanban, cluster, priorità, stato), selezione multipla con azioni per
// lotto ed esiti per voce, azioni per voce derivate dallo STATO reale (calcolate dal server: qui si mostrano, le regole stanno nelle azioni).
// Approvare e pubblicare restano nella scheda del contenuto (versione esatta, impronta, frase di conferma): dal piano ci si arriva con un clic.
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AzionePiano, VocePiano } from "@/lib/seo-console/piano";
import { creaBozzeDaPiano, elaboraDaPiano, inviaInVerificaLotto, pianificaLotto, salvaPianificazione, type EsitoLotto } from "../../azioni/seo-piano";
import { Badge, type Tono } from "../elementi";
import FormAzione from "./form-azione";

export type Vista = "tabella" | "calendario" | "kanban" | "cluster" | "priorita" | "stato";
const ORDINE_STATI = ["pianificata", "pianificato", "bozza", "verifica", "in_approvazione", "approvato", "pubblicato", "da_aggiornare", "in revisione", "pubblicata", "archiviato", "bloccata"];
const ETICHETTE_STATO: Record<string, string> = {
  pianificata: "pianificata (solo piano)",
  pianificato: "pianificato nel CMS",
  bozza: "bozza",
  verifica: "in verifica",
  in_approvazione: "in approvazione",
  approvato: "approvato",
  pubblicato: "pubblicato nel CMS",
  da_aggiornare: "da aggiornare",
  "in revisione": "in revisione (registro)",
  pubblicata: "pubblicata (registro)",
  archiviato: "archiviato",
  bloccata: "bloccata",
};
const tono = (s: string): Tono => (s === "pubblicata" || s === "pubblicato" ? "ok" : s === "in revisione" || s === "verifica" || s === "in_approvazione" || s === "approvato" ? "avviso" : s === "bloccata" ? "errore" : "neutro");

function Azioni({ v, onBozza, inCorso }: { v: VocePiano; onBozza: (u: string[]) => void; inCorso: boolean }) {
  const ha = (a: AzionePiano) => v.azioni.includes(a);
  const scheda = v.contenutoId ? `/seo-geo/contenuti/${v.contenutoId}` : null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {ha("visualizza") && (
        <a className="cn-btn" href={`https://omnia-ai.it${v.url}`} target="_blank" rel="noopener noreferrer">
          Visualizza
        </a>
      )}
      {ha("modifica") && scheda && (
        <Link className="cn-btn" href={scheda} prefetch={false}>
          Modifica
        </Link>
      )}
      {ha("anteprima") && v.contenutoId && (
        <a className="cn-btn" href={`/anteprima-seo/${v.contenutoId}`} target="_blank" rel="noopener noreferrer">
          Anteprima
        </a>
      )}
      {ha("crea_bozza") && (
        <button type="button" className="cn-btn primario" disabled={inCorso} onClick={() => onBozza([v.url])}>
          Crea bozza
        </button>
      )}
      {(ha("approva") || ha("pubblica") || ha("archivia") || ha("invia_in_verifica")) && scheda && (
        <Link className="cn-btn" href={scheda} prefetch={false} title="Approvazione, pubblicazione e archiviazione si fanno nella scheda, sulla versione esatta">
          {ha("approva") ? "Approva…" : ha("pubblica") ? "Pubblica…" : ha("invia_in_verifica") ? "Invia in verifica…" : "Archivia…"}
        </Link>
      )}
      {ha("genera") && (
        <form action={elaboraDaPiano}>
          <input type="hidden" name="voce" value={v.url} />
          <button type="submit" className="cn-btn primario" title="Elaborazione orchestrata con il contesto della voce e dell'eventuale opportunità: stima mostrata prima dell'avvio, nessuna spesa senza autorizzazione">
            ELABORA PAGINA COMPLETA
          </button>
        </form>
      )}
      {ha("trasferisci") && (
        <Link className="cn-btn" href={`/seo-geo/contenuti/trasferimenti?url=${encodeURIComponent(v.url)}`} prefetch={false} title="Trasferimento controllato della pagina dal repository al CMS">
          Trasferisci al CMS…
        </Link>
      )}
    </div>
  );
}

function Pianifica({ v }: { v: VocePiano }) {
  return (
    <details>
      <summary>Pianifica</summary>
      <FormAzione azione={salvaPianificazione} etichetta="Salva la pianificazione">
        <input type="hidden" name="url" value={v.url} />
        <input type="hidden" name="revisione" value={v.revisionePiano ?? ""} />
        <label>
          Priorità{" "}
          <select name="priorita" defaultValue={v.priorita}>
            <option>P1</option>
            <option>P2</option>
            <option>P3</option>
          </select>
        </label>
        <label>
          Data prevista <input type="date" name="data" defaultValue={v.dataPrevista ?? ""} />
        </label>
        <label>
          Tipologia <input name="tipo" defaultValue={v.tipo} maxLength={40} />
        </label>
        <label>
          Cluster <input name="cluster" defaultValue={v.cluster} maxLength={80} />
        </label>
        <label>
          Intento{" "}
          <select name="intento" defaultValue={v.intento ?? ""}>
            <option value="">—</option>
            {["commerciale", "transazionale", "informativo", "navigazionale", "comparativo"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Keyword principale <input name="keyword" defaultValue={v.keywordPrincipale} maxLength={200} />
        </label>
        <label>
          Keyword secondarie (separate da virgola) <input name="keyword_secondarie" defaultValue={v.keywordSecondarie.join(", ")} />
        </label>
        <label>
          Dipendenze (separate da virgola) <input name="dipendenze" defaultValue={v.dipendenze.join(", ")} />
        </label>
        <label>
          Motivazione <textarea name="motivazione" defaultValue={v.motivazione ?? ""} maxLength={2000} rows={2} />
        </label>
        <label>
          Note <textarea name="note" defaultValue={v.note ?? ""} maxLength={2000} rows={2} />
        </label>
      </FormAzione>
    </details>
  );
}

type Ctx = { sel: Set<string>; toggle: (u: string, on: boolean) => void; setSel: (f: (s: Set<string>) => Set<string>) => void; modificabile: boolean; inCorso: boolean; onBozza: (u: string[]) => void };

function RigaVoce({ v, ctx }: { v: VocePiano; ctx: Ctx }) {
  return (
    <tr>
      {ctx.modificabile && (
        <td>
          <input type="checkbox" aria-label={`Seleziona ${v.url}`} checked={ctx.sel.has(v.url)} onChange={(e) => ctx.toggle(v.url, e.target.checked)} />
        </td>
      )}
      <td className="mono">{v.url}</td>
      <td>{v.tipo}</td>
      <td>{v.nomeCluster}</td>
      <td>{v.priorita}</td>
      <td>
        <Badge tono={tono(v.stato)}>{ETICHETTE_STATO[v.stato] ?? v.stato}</Badge>
        {v.origineVoce !== "piano" && <small> · da {v.origineVoce}</small>}
      </td>
      <td className="nowrap">{v.dataPrevista ?? "—"}</td>
      <td className="tronca" title={v.motivazione ?? v.dipendenze.join(" · ")}>
        {v.motivazione ?? (v.dipendenze.join(" · ") || "—")}
      </td>
      <td>
        <Azioni v={v} inCorso={ctx.inCorso} onBozza={ctx.onBozza} />
        {ctx.modificabile && <Pianifica v={v} />}
      </td>
    </tr>
  );
}

function TabellaVoci({ vv, ctx }: { vv: readonly VocePiano[]; ctx: Ctx }) {
  return (
    <div className="cn-scorri">
      <table className="cn-tab">
        <thead>
          <tr>
            {ctx.modificabile && (
              <th>
                <input
                  type="checkbox"
                  aria-label="Seleziona tutte le voci del gruppo"
                  checked={vv.length > 0 && vv.every((v) => ctx.sel.has(v.url))}
                  onChange={(e) =>
                    ctx.setSel((s) => {
                      const n = new Set(s);
                      for (const v of vv) {
                        if (e.target.checked) n.add(v.url);
                        else n.delete(v.url);
                      }
                      return n;
                    })
                  }
                />
              </th>
            )}
            <th>URL</th>
            <th>Tipo</th>
            <th>Cluster</th>
            <th>Pr.</th>
            <th>Stato</th>
            <th>Data prevista</th>
            <th>Motivazione / dipendenze</th>
            <th>Azioni</th>
          </tr>
        </thead>
        <tbody>
          {vv.map((v) => (
            <RigaVoce key={v.url} v={v} ctx={ctx} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PianoOperativo({ voci, vista, modificabile }: { voci: VocePiano[]; vista: Vista; modificabile: boolean }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [esito, setEsito] = useState<EsitoLotto | null>(null);
  const [inCorso, avvia] = useTransition();
  const [data, setData] = useState("");
  const esegui = (f: () => Promise<EsitoLotto>) =>
    avvia(async () => {
      const e = await f();
      setEsito(e);
      setSel(new Set());
      router.refresh();
    });
  const scelte = [...sel];
  const selVoci = voci.filter((v) => sel.has(v.url));
  const conta = (a: AzionePiano) => selVoci.filter((v) => v.azioni.includes(a)).length;
  const toggle = (u: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(u); else n.delete(u); return n; });

  const gruppi = useMemo(() => {
    const chiave = (v: VocePiano) => (vista === "cluster" ? v.nomeCluster : vista === "priorita" ? v.priorita : vista === "calendario" ? (v.dataPrevista?.slice(0, 7) ?? "senza data") : v.stato);
    const m = new Map<string, VocePiano[]>();
    for (const v of voci) m.set(chiave(v), [...(m.get(chiave(v)) ?? []), v]);
    const chiavi = [...m.keys()];
    if (vista === "calendario") chiavi.sort((a, b) => (a === "senza data" ? 1 : b === "senza data" ? -1 : a.localeCompare(b)));
    else if (vista === "stato" || vista === "kanban") chiavi.sort((a, b) => ORDINE_STATI.indexOf(a) - ORDINE_STATI.indexOf(b));
    else chiavi.sort();
    return chiavi.map((k) => [k, vista === "calendario" ? m.get(k)!.sort((a, b) => (a.dataPrevista ?? "").localeCompare(b.dataPrevista ?? "")) : m.get(k)!] as const);
  }, [voci, vista]);

  const ctx: Ctx = { sel, toggle, setSel, modificabile, inCorso, onBozza: (u) => esegui(() => creaBozzeDaPiano(u)) };
  return (
    <div>
      {modificabile && (
        <div className="cn-seo-filtri" style={{ flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 10 }}>
          <span className="cn-seo-fonte">{sel.size} selezionate</span>
          <button type="button" className="cn-btn primario" disabled={inCorso || conta("crea_bozza") + selVoci.filter((v) => v.contenutoId && v.revisionePiano === null).length === 0} onClick={() => esegui(() => creaBozzeDaPiano(scelte))}>
            Crea bozze nel CMS ({conta("crea_bozza")})
          </button>
          <button type="button" className="cn-btn" disabled={inCorso || conta("invia_in_verifica") === 0} onClick={() => esegui(() => inviaInVerificaLotto(scelte))}>
            Invia in verifica ({conta("invia_in_verifica")})
          </button>
          {(["P1", "P2", "P3"] as const).map((p) => (
            <button key={p} type="button" className="cn-btn" disabled={inCorso || sel.size === 0} onClick={() => esegui(() => pianificaLotto(scelte, { priorita: p }))}>
              Priorità {p}
            </button>
          ))}
          <input type="date" aria-label="Data prevista per le voci selezionate" value={data} onChange={(e) => setData(e.target.value)} />
          <button type="button" className="cn-btn" disabled={inCorso || sel.size === 0} onClick={() => esegui(() => pianificaLotto(scelte, { dataPrevista: data || null }))}>
            {data ? "Assegna la data" : "Togli la data"}
          </button>
          {sel.size > 0 && (
            <button type="button" className="cn-btn" onClick={() => setSel(new Set())}>
              Deseleziona
            </button>
          )}
        </div>
      )}
      {inCorso && <p className="cn-seo-fonte" role="status">Elaborazione in corso…</p>}
      {esito && (
        <div role="status" className={esito.ok ? "cn-seo-fonte" : "cn-seo-problemi"} style={{ marginBottom: 10 }}>
          <b>{esito.messaggio}</b>
          {esito.voci.length > 0 && (
            <ul className="cn-seo-avvisi">
              {esito.voci.map((e) => (
                <li key={e.url}>
                  <Badge tono={e.ok ? "ok" : "avviso"}>{e.ok ? "ok" : "no"}</Badge> <span className="mono">{e.url}</span>: {e.messaggio}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {vista === "tabella" && <TabellaVoci vv={voci} ctx={ctx} />}
      {vista === "kanban" && (
        <div style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "minmax(240px, 1fr)", gap: 10, overflowX: "auto" }} aria-label="Kanban editoriale">
          {gruppi.map(([stato, vv]) => (
            <section key={stato} style={{ border: "1px solid var(--cn-bordo)", borderRadius: 8, padding: 8 }} aria-label={ETICHETTE_STATO[stato] ?? stato}>
              <h3 style={{ fontSize: 13, margin: "0 0 8px" }}>
                <Badge tono={tono(stato)}>{ETICHETTE_STATO[stato] ?? stato}</Badge> {vv.length}
              </h3>
              {vv.map((v) => (
                <article key={v.url} style={{ borderTop: "1px solid var(--cn-bordo)", padding: "6px 0" }}>
                  {modificabile && <input type="checkbox" aria-label={`Seleziona ${v.url}`} checked={sel.has(v.url)} onChange={(e) => toggle(v.url, e.target.checked)} />}{" "}
                  <span className="mono" style={{ fontSize: 12 }}>{v.url}</span>
                  <div className="cn-seo-fonte">
                    {v.priorita} · {v.tipo} · {v.dataPrevista ?? "senza data"}
                  </div>
                  <Azioni v={v} inCorso={inCorso} onBozza={(u) => esegui(() => creaBozzeDaPiano(u))} />
                </article>
              ))}
            </section>
          ))}
        </div>
      )}
      {(vista === "calendario" || vista === "cluster" || vista === "priorita" || vista === "stato") &&
        gruppi.map(([g, vv]) => (
          <div key={g} style={{ marginBottom: 12 }}>
            <h3 style={{ fontSize: 13, margin: "6px 0" }}>
              {vista === "stato" ? (ETICHETTE_STATO[g] ?? g) : g} · {vv.length}
            </h3>
            <TabellaVoci vv={vv} ctx={ctx} />
          </div>
        ))}
    </div>
  );
}
