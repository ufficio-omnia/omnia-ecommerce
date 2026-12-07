import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { leggiKeywordScoperte, type KeywordScopertaDb } from "@/lib/seo-console/intelligence-db";
import { decidiKeywordScoperta } from "../../../../../azioni/seo-crescita";
import { Badge, Pannello, Tessera } from "../../../../../_componenti/elementi";
import { NonConfigurata, TestataSeoGeo } from "../../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Keyword scoperte" };

const quando = (s: string) => new Date(s).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" });
const PROVENIENZE: Record<string, string> = { search_console: "Search Console (query reale)", geo: "GEO (domanda osservata)", concorrenti: "Concorrenti", ai_strategica: "Analisi strategica AI (ipotesi)", manuale: "Manuale" };
const STATI = { da_validare: "Da validare", approvata: "Approvate (da misurare)", integrata: "Integrate nel Master", rifiutata: "Rifiutate" } as const;
type Stato = keyof typeof STATI;

// Keyword fuori dal Keyword Master, con provenienza, data e stato di validazione (FASE 09 BIS). Nessun volume: le query di Search Console
// mostrano le IMPRESSIONI misurate del periodo, le altre nessuna misura. Il Master cambia solo dal flusso esistente: approvazione qui →
// misura con Keyword Planner (elenco da copiare) → caricamento dell'esportazione nelle fonti del Master → nuova versione → «integrata».
export default async function PaginaKeywordScoperte({ searchParams }: { searchParams: Promise<{ stato?: string }> }) {
  await richiediAdminPagina();
  const [{ stato }, kw] = await Promise.all([searchParams, leggiKeywordScoperte()]);
  const testata = <TestataSeoGeo attiva="piano" titolo="Keyword scoperte" sottotitolo={<>Fuori dal Keyword Master, da validare. <Link href="/seo-geo/piano/opportunita" prefetch={false}>Torna alle opportunità</Link></>} />;
  if (!kw.disponibile)
    return (
      <>
        {testata}
        <NonConfigurata titolo="Keyword scoperte" mancanti={["tabella seo_keyword_scoperte (proposta SQL della FASE 09 BIS)"]} />
      </>
    );
  const filtro: Stato = stato && stato in STATI ? (stato as Stato) : "da_validare";
  const conta = (s: Stato) => kw.righe.filter((r) => r.stato === s).length;
  const righe = kw.righe.filter((r) => r.stato === filtro);
  const daMisurare = kw.righe.filter((r) => r.stato === "approvata").map((r) => r.keyword);
  return (
    <>
      {testata}
      <div className="cn-tessere">
        {(Object.keys(STATI) as Stato[]).map((s) => (
          <Tessera key={s} etichetta={STATI[s]} valore={String(conta(s))} />
        ))}
      </div>
      <Pannello titolo="Da misurare con Keyword Planner">
        <div className="cn-pannello-corpo">
          <p className="cn-seo-fonte">Le keyword approvate entrano nel Master solo con una misura vera: copia l&apos;elenco in Keyword Planner, esporta il CSV e caricalo dalle fonti del <Link href="/seo-geo/keyword" prefetch={false}>Keyword Master</Link>. Alla rilevazione successiva diventano «integrate».</p>
          {daMisurare.length ? <textarea readOnly rows={Math.min(12, daMisurare.length + 1)} defaultValue={daMisurare.join("\n")} style={{ width: "100%" }} aria-label="Keyword approvate da misurare" /> : <p className="cn-seo-fonte">Nessuna keyword approvata in attesa di misura.</p>}
        </div>
      </Pannello>
      <Pannello titolo={STATI[filtro]}>
        <nav className="cn-pannello-corpo" aria-label="Stato delle keyword">
          {(Object.keys(STATI) as Stato[]).map((s) =>
            s === filtro ? (
              <b key={s}>
                {STATI[s]} ({conta(s)}){" "}
              </b>
            ) : (
              <Link key={s} href={s === "da_validare" ? "/seo-geo/piano/opportunita/keyword" : `/seo-geo/piano/opportunita/keyword?stato=${s}`} prefetch={false}>
                {STATI[s]} ({conta(s)}){" "}
              </Link>
            ),
          )}
        </nav>
        {righe.length === 0 ? (
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Nessuna keyword in questo stato. Le scoprono «Rileva adesso» (Search Console, GEO) e l&apos;analisi strategica AI.</p>
          </div>
        ) : (
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Keyword</th>
                  <th>Provenienza</th>
                  <th>Misura</th>
                  <th>Evidenze</th>
                  <th>Scoperta</th>
                  <th>{filtro === "da_validare" ? "Decisione" : "Esito"}</th>
                </tr>
              </thead>
              <tbody>
                {righe.slice(0, 300).map((r) => (
                  <Riga key={r.id} r={r} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Pannello>
    </>
  );
}

function Riga({ r }: { r: KeywordScopertaDb }) {
  return (
    <tr>
      <td>
        <b>{r.keyword}</b>
        {r.dettaglio ? <div className="cn-seo-fonte">{r.dettaglio}</div> : null}
      </td>
      <td>{r.provenienza === "ai_strategica" ? <Badge tono="neutro">{PROVENIENZE[r.provenienza]}</Badge> : (PROVENIENZE[r.provenienza] ?? r.provenienza)}</td>
      <td>{r.misura ? `${r.misura.valore} impressioni (${r.misura.periodo.replace("/", " – ")})` : "nessuna misura"}</td>
      <td>
        {r.evidenze.slice(0, 3).map((e, i) => (
          <div key={i} className="cn-seo-fonte">
            {e.fonte}: {e.testo}
          </div>
        ))}
      </td>
      <td>{quando(r.scoperta_il)}</td>
      <td>
        {r.stato === "da_validare" ? (
          <div className="cn-seo-azioni">
            <FormAzione azione={decidiKeywordScoperta} etichetta="Approva">
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="stato" value="approvata" />
            </FormAzione>
            <FormAzione azione={decidiKeywordScoperta} etichetta="Rifiuta" secondario>
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="stato" value="rifiutata" />
              <label>
                Motivo
                <input name="motivo" required minLength={3} maxLength={300} />
              </label>
            </FormAzione>
          </div>
        ) : (
          `${r.decisa_da ?? ""}${r.decisa_il ? ` il ${quando(r.decisa_il)}` : ""}${r.motivo ? ` · ${r.motivo}` : ""}`
        )}
      </td>
    </tr>
  );
}
