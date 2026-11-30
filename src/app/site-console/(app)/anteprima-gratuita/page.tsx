import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ANTEPRIMA_BUCKET,
  ANTEPRIMA_NOME_DOWNLOAD,
  ANTEPRIMA_PERCORSO,
  ANTEPRIMA_PERCORSO_PRECEDENTE,
  type DownloadAnteprima,
} from "@/lib/anteprima-gratuita";
import { BASE_URL } from "@/lib/zone";
import { Badge, Pannello, Tessera } from "../../_componenti/elementi";
import CaricamentoAnteprima from "../../_componenti/caricamento-anteprima";
import ModuloAzione from "../../_componenti/modulo-azione";
import PulsanteAzione from "../../_componenti/pulsante-azione";
import { formattaDataOra } from "../../_componenti/formati";
import {
  eliminaDownloadAnteprima,
  importaDownloadAnteprima,
  recuperaStoricoResend,
  ripristinaAnteprimaPrecedente,
} from "../../azioni/anteprima-gratuita";

export const metadata: Metadata = { title: "Anteprima gratuita" };
// il recupero dallo storico di Resend legge una notifica alla volta
export const maxDuration = 60;

const PAGINA_PUBBLICA = `${BASE_URL}/offerta-tecnica-gare-appalto-pulizia`;
const LIMITE_RIGHE = 5000;

const PROVENIENZA: Record<DownloadAnteprima["provenienza"], string> = {
  sito: "dal sito",
  storico_resend: "recuperato da Resend",
  importazione: "importato a mano",
};

type InfoFile = { dimensione: number | null; aggiornatoIl: string | null };

function megabyte(byte: number | null): string {
  return byte === null ? "—" : `${(byte / 1024 / 1024).toLocaleString("it-IT", { maximumFractionDigits: 1 })} MB`;
}

function csvCella(valore: string): string {
  return /[";\n]/.test(valore) ? `"${valore.replace(/"/g, '""')}"` : valore;
}

export default async function PaginaAnteprimaGratuita({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await richiediAdminPagina();
  const q = ((await searchParams).q ?? "").trim().toLowerCase().slice(0, 100);
  const admin = createAdminClient();
  const archivio = admin.storage.from(ANTEPRIMA_BUCKET);

  const [elencoFile, firmato, firmatoPrecedente, registro] = await Promise.all([
    archivio.list("lead-magnets"),
    archivio.createSignedUrl(ANTEPRIMA_PERCORSO, 600, { download: ANTEPRIMA_NOME_DOWNLOAD }),
    archivio.createSignedUrl(ANTEPRIMA_PERCORSO_PRECEDENTE, 600, { download: "Anteprima-precedente.pdf" }),
    admin
      .from("anteprima_download")
      .select("id, email, azienda, gara, consenso_commerciale, scaricato_il, provenienza")
      .order("scaricato_il", { ascending: false })
      .limit(LIMITE_RIGHE),
  ]);

  const info = (percorso: string): InfoFile => {
    const nome = percorso.split("/").pop();
    const f = elencoFile.data?.find((x) => x.name === nome);
    return { dimensione: (f?.metadata?.size as number | undefined) ?? null, aggiornatoIl: f?.updated_at ?? f?.created_at ?? null };
  };
  const attuale = info(ANTEPRIMA_PERCORSO);
  const precedente = info(ANTEPRIMA_PERCORSO_PRECEDENTE);
  const haPrecedente = !!firmatoPrecedente.data;

  const tabellaMancante = !!registro.error;
  const tutti = (registro.data ?? []) as DownloadAnteprima[];
  const visibili = q
    ? tutti.filter((d) => d.email.includes(q) || (d.azienda ?? "").toLowerCase().includes(q) || (d.gara ?? "").toLowerCase().includes(q))
    : tutti;
  const emailDiverse = new Set(tutti.map((d) => d.email)).size;
  const adesso = new Date();
  const trentaGiorniFa = adesso.getTime() - 30 * 24 * 60 * 60 * 1000;
  const ultimi30 = tutti.filter((d) => new Date(d.scaricato_il).getTime() >= trentaGiorniFa).length;
  const conConsenso = tutti.filter((d) => d.consenso_commerciale === true).length;
  const piuVecchio = tutti.length ? tutti[tutti.length - 1].scaricato_il : null;

  const csv = [
    ["Data e ora", "Email", "Azienda", "Per quale gara", "Consenso commerciale", "Provenienza"].join(";"),
    ...visibili.map((d) =>
      [
        formattaDataOra(d.scaricato_il),
        d.email,
        d.azienda ?? "",
        d.gara ?? "",
        d.consenso_commerciale === null ? "" : d.consenso_commerciale ? "Sì" : "No",
        PROVENIENZA[d.provenienza],
      ]
        .map(csvCella)
        .join(";"),
    ),
  ].join("\n");
  const linkCsv = `data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${csv}`)}`;

  return (
    <>
      <div className="cn-testata">
        <div>
          <h1>Anteprima gratuita</h1>
          <p>
            Il PDF che si scarica dalla guida{" "}
            <a href={PAGINA_PUBBLICA} target="_blank" rel="noopener">
              Offerta tecnica gare di pulizia ↗
            </a>{" "}
            e chi l&apos;ha scaricato. A ogni download arriva anche l&apos;email a info@omniaitalia.com.
          </p>
        </div>
      </div>

      <div className="cn-tessere">
        <Tessera etichetta="Download registrati" valore={tutti.length} tono="accento" dettaglio={piuVecchio ? `dal ${formattaDataOra(piuVecchio).slice(0, 10)}` : undefined} />
        <Tessera etichetta="Email diverse" valore={emailDiverse} />
        <Tessera etichetta="Ultimi 30 giorni" valore={ultimi30} />
        <Tessera etichetta="Con consenso commerciale" valore={conConsenso} dettaglio="solo chi l'ha spuntato nel modulo" />
      </div>

      <div className="cn-sezione">
        <Pannello titolo="File scaricato dalle persone">
          <table className="cn-tab">
            <tbody>
              <tr>
                <td>File pubblicato</td>
                <td>
                  {firmato.data ? (
                    <a href={firmato.data.signedUrl}>{ANTEPRIMA_NOME_DOWNLOAD}</a>
                  ) : (
                    <Badge tono="errore">file non trovato: chi compila il modulo riceve un errore</Badge>
                  )}{" "}
                  <span className="cn-nota">
                    · {megabyte(attuale.dimensione)}
                    {attuale.aggiornatoIl ? ` · caricato il ${formattaDataOra(attuale.aggiornatoIl)}` : ""}
                  </span>
                </td>
              </tr>
              <tr>
                <td>File precedente</td>
                <td>
                  {haPrecedente ? (
                    <>
                      <a href={firmatoPrecedente.data!.signedUrl}>scarica per controllarlo</a>{" "}
                      <span className="cn-nota">
                        · {megabyte(precedente.dimensione)}
                        {precedente.aggiornatoIl ? ` · messo da parte il ${formattaDataOra(precedente.aggiornatoIl)}` : ""}
                      </span>
                    </>
                  ) : (
                    <span className="cn-nota">nessuno: si crea alla prima sostituzione</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="cn-nota" style={{ margin: "12px 14px 4px" }}>
            Il nuovo PDF prende subito il posto di quello attuale; il nome che riceve chi scarica resta «{ANTEPRIMA_NOME_DOWNLOAD}». Il file sostituito resta da parte e si può
            ripristinare.
          </p>
          <div style={{ margin: "0 14px 12px" }}>
            <CaricamentoAnteprima />
            {haPrecedente && (
              <PulsanteAzione
                azione={ripristinaAnteprimaPrecedente}
                campi={{}}
                conferma="Rimettere online il file precedente? Quello attuale diventa il «precedente»."
                etichetta="Ripristina il file precedente"
                etichettaInCorso="Ripristino…"
              />
            )}
          </div>
        </Pannello>
      </div>

      <div className="cn-sezione">
        <Pannello
          titolo={`Chi ha scaricato (${visibili.length})`}
          azioni={
            visibili.length > 0 ? (
              <a className="cn-btn piccolo" href={linkCsv} download="download-anteprima-gratuita.csv">
                Scarica in Excel (CSV)
              </a>
            ) : undefined
          }
        >
          {tabellaMancante ? (
            <p className="cn-nl-banner errore" style={{ margin: 14 }}>
              Il registro dei download non è ancora attivo: va eseguita la migrazione 0143 (supabase/migrations/0143_anteprima_download.sql).
            </p>
          ) : (
            <>
              <form action="/anteprima-gratuita" method="get" className="cn-ricerca" style={{ margin: "10px 14px" }}>
                <input name="q" className="cn-input" defaultValue={q} placeholder="Cerca email, azienda o gara" aria-label="Cerca" />
                <button className="cn-btn" type="submit">
                  Cerca
                </button>
              </form>
              {visibili.length === 0 ? (
                <p className="cn-vuoto">{q ? "Nessun download corrisponde alla ricerca." : "Nessun download registrato. Recupera lo storico qui sotto."}</p>
              ) : (
                <div className="cn-scorri">
                  <table className="cn-tab">
                    <thead>
                      <tr>
                        <th>Data e ora</th>
                        <th>Email</th>
                        <th>Azienda</th>
                        <th>Per quale gara</th>
                        <th>Consenso commerciale</th>
                        <th>Provenienza</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibili.map((d) => (
                        <tr key={d.id}>
                          <td>{formattaDataOra(d.scaricato_il)}</td>
                          <td>
                            <a href={`mailto:${d.email}`}>{d.email}</a>
                          </td>
                          <td>{d.azienda ?? "—"}</td>
                          <td>{d.gara ?? "—"}</td>
                          <td>{d.consenso_commerciale === null ? "—" : d.consenso_commerciale ? <Badge tono="ok">sì</Badge> : "no"}</td>
                          <td className="cn-nota">{PROVENIENZA[d.provenienza]}</td>
                          <td>
                            {d.provenienza !== "sito" && (
                              <PulsanteAzione
                                azione={eliminaDownloadAnteprima}
                                campi={{ id: d.id }}
                                conferma={`Togliere dal registro il download di ${d.email}?`}
                                etichetta="Togli"
                                etichettaInCorso="…"
                                variante="pericolo"
                              />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {tutti.length === LIMITE_RIGHE && <p className="cn-nota" style={{ margin: 14 }}>Sono mostrati i {LIMITE_RIGHE} download più recenti.</p>}
            </>
          )}
        </Pannello>
      </div>

      <div className="cn-sezione">
        <Pannello titolo="Download precedenti al registro">
          <p className="cn-nota" style={{ margin: "10px 14px" }}>
            Il registro esiste dal 30/11/2026. I download di prima risultano solo dalle email di notifica a info@omniaitalia.com.
          </p>
          <details className="cn-nl-sezione" open>
            <summary>Recupera dallo storico di Resend</summary>
            <p className="cn-nota">
              Resend, il servizio che invia le email, conserva le notifiche solo per alcune settimane: si recuperano tutte quelle ancora presenti, con email, azienda, gara e
              consenso. Si può ripetere: le notifiche già recuperate non si duplicano.
            </p>
            <ModuloAzione azione={recuperaStoricoResend} etichetta="Recupera dallo storico" etichettaInCorso="Recupero…" messaggioOk="Fatto." classe="cn-modulo">
              <span />
            </ModuloAzione>
          </details>
          <details className="cn-nl-sezione">
            <summary>Importa a mano i download più vecchi (dalla casella info@)</summary>
            <ModuloAzione azione={importaDownloadAnteprima} etichetta="Importa" etichettaInCorso="Importazione…" svuota messaggioOk="Fatto." classe="cn-modulo">
              <label className="cn-etichetta">
                Un download per riga: email e data, poi se vuoi azienda e gara, separati da «;» (va bene anche copiare le colonne da Excel). Esempi: «mario@impresa.it;
                17/09/2026 10:22; Impresa Srl» oppure «17 settembre 2026 alle ore 10:22; mario@impresa.it». Senza ora vale mezzogiorno. Le righe con stessa email e stesso giorno
                già presenti non si aggiungono.
                <textarea name="elenco" className="cn-input cn-nl-area" rows={6} required />
              </label>
            </ModuloAzione>
          </details>
        </Pannello>
      </div>
    </>
  );
}
