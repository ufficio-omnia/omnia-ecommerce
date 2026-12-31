"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { preparaAllegatiChat, sendGaraMessage, type ChatState } from "@/app/actions/gara-chat";
import { createClient } from "@/lib/supabase/client";
import { downloadGaraMessaggioFile, downloadAllegatoMessaggio } from "@/app/actions/download";
import OpenInNewTabButton from "@/components/open-in-new-tab-button";
import BrandMark from "@/components/omnia-ai/brand-mark";
import ThinkingIndicator from "./thinking-indicator";
import type { AvvisoRiferimentoEconomico } from "@/lib/riferimenti-economici";

const initialState: ChatState = {};

const ESTENSIONI_ACCETTATE = ".png,.jpg,.jpeg,.gif,.webp,.pdf,.docx,.xlsx,.xls,.csv";
const MAX_ALLEGATI = 5;

function iconaAllegato(nomeFile: string): string {
  const estensione = nomeFile.toLowerCase().split(".").pop() ?? "";
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(estensione)) return "🖼️";
  if (estensione === "pdf") return "📕";
  if (estensione === "docx") return "📄";
  if (["xlsx", "xls", "csv"].includes(estensione)) return "📊";
  return "📎";
}

export type GaraMessaggioAllegato = {
  id: string;
  nome_file: string;
};

export type GaraMessaggio = {
  id: string;
  ruolo: string;
  contenuto: string;
  created_at: string;
  file_nome: string | null;
  file_path: string | null;
  pagine_stimate: number | null;
  // Riferimenti all'offerta economica (R8) rimasti nel documento: sempre
  // mostrati in rosso accanto al pulsante di scaricamento.
  avvisi_economici: AvvisoRiferimentoEconomico[] | null;
  allegati: GaraMessaggioAllegato[];
};

// Solo una stima (vedi stima-pagine.ts): non un conteggio Word reale, che
// dipende da font/renderer installati sul computer di chi apre il file.
function stimaPagineEtichetta(pagineStimate: number | null, limitePagineTotale: number | null): string | null {
  if (pagineStimate == null) return null;
  const arrotondate = Math.ceil(pagineStimate);
  return limitePagineTotale
    ? `~${arrotondate} pagine stimate (limite disciplinare: ${limitePagineTotale})`
    : `~${arrotondate} pagine stimate`;
}

// Confronto deterministico su un dato già persistito (pagine_stimate del
// messaggio, limite già disponibile lato client dalla scheda gara) — non
// un avviso che dipende da come l'AI formula la sua risposta in chat: la
// generazione tenta un taglio deciso quando serve (vedi
// componiRelazioneFinale), ma se anche quello non basta il cliente deve
// vederlo qui, in modo esplicito, PRIMA di scaricare — mai un documento
// oltre il limite consegnato senza segnalarlo.
function superaLimitePagine(pagineStimate: number | null, limitePagineTotale: number | null): boolean {
  return pagineStimate != null && limitePagineTotale != null && Math.ceil(pagineStimate) > limitePagineTotale;
}

export default function ChatSection({
  garaId,
  messaggi,
  limitePagineTotale,
  spenta = false,
}: {
  garaId: string;
  messaggi: GaraMessaggio[];
  limitePagineTotale: number | null;
  // gare del piano, crediti o gare gratuite finite e questa gara non ne ha consumata una: niente
  // modulo di invio (la sola lettura dei messaggi già scambiati resta). Il vero blocco è in sendGaraMessage.
  spenta?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileSelezionati, setFileSelezionati] = useState<File[]>([]);
  // I file da mandare si leggono da qui e non dal campo file del modulo: dopo un'azione React azzera il modulo anche
  // quando l'invio è fallito, e al secondo tentativo i file (ancora mostrati sotto) sarebbero spariti in silenzio.
  const fileDaInviareRef = useRef<File[]>([]);

  function sincronizzaInput(file: File[]) {
    fileDaInviareRef.current = file;
    if (!fileInputRef.current) return;
    const dt = new DataTransfer();
    file.forEach((f) => dt.items.add(f));
    fileInputRef.current.files = dt.files;
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const nuovi = Array.from(event.target.files ?? []);
    const combinati = [...fileSelezionati, ...nuovi].slice(0, MAX_ALLEGATI);
    setFileSelezionati(combinati);
    sincronizzaInput(combinati);
  }

  function rimuoviFile(indice: number) {
    const combinati = fileSelezionati.filter((_, i) => i !== indice);
    setFileSelezionati(combinati);
    sincronizzaInput(combinati);
  }

  // Gli allegati non viaggiano dentro la richiesta della Server Action: su Vercel una richiesta non può superare 4,5 MB e
  // con più PDF la pagina si rompeva («This page couldn't load», SMAC 31/12/2026). Il server prepara un URL firmato per
  // ogni file, il browser li carica direttamente nel bucket e al messaggio passano solo i percorsi.
  async function caricaAllegati(file: File[]): Promise<{ caricati: string } | { error: string }> {
    const preparazione = await preparaAllegatiChat(
      garaId,
      file.map((f) => ({ nome: f.name, dimensione: f.size })),
    );
    if ("error" in preparazione) return { error: preparazione.error };
    const supabase = createClient();
    const esiti = await Promise.all(
      file.map(async (f, i) => {
        const { percorso, token } = preparazione.caricamenti[i];
        const { error } = await supabase.storage
          .from("gare")
          .uploadToSignedUrl(percorso, token, f, { contentType: f.type || "application/octet-stream" });
        return error ? { errore: f.name } : { percorso, nome: f.name, tipo: f.type };
      }),
    );
    const fallito = esiti.find((e) => "errore" in e);
    if (fallito && "errore" in fallito) {
      return { error: `Il caricamento di "${fallito.errore}" non è riuscito: controlla la connessione e riprova.` };
    }
    return { caricati: JSON.stringify(esiti) };
  }

  async function action(prevState: ChatState, formData: FormData) {
    try {
      const file = fileDaInviareRef.current.filter((f) => f.size > 0);
      formData.delete("allegati");
      if (file.length > 0) {
        const caricamento = await caricaAllegati(file);
        if ("error" in caricamento) return { error: caricamento.error };
        formData.set("allegatiCaricati", caricamento.caricati);
      }
      const result = await sendGaraMessage(prevState, formData);
      if (!result.error) {
        formRef.current?.reset();
        fileDaInviareRef.current = [];
        setFileSelezionati([]);
      }
      return result;
    } catch (err) {
      // I segnali di Next (redirect, notFound) devono proseguire; un errore di rete diventa un messaggio nel modulo
      // invece della pagina d'errore, e i file selezionati restano lì per riprovare.
      if (err && typeof err === "object" && "digest" in err && String((err as { digest?: unknown }).digest).startsWith("NEXT_")) throw err;
      console.error("Invio messaggio chat non riuscito:", err);
      return { error: "Invio non riuscito: controlla la connessione e riprova. Se il problema continua, scrivici." };
    }
  }

  const [state, formAction, pending] = useActionState(action, initialState);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messaggi.length, pending]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!pending) {
        formRef.current?.requestSubmit();
      }
    }
  }

  return (
    <section className="omnia-chat">
      <div className="omnia-chat-intestazione">
        <BrandMark stato="riposo" width={28} height={28} />
        <div>
          <h2>
            Chat con OMNIA AI
            {spenta && (
              <span className="omnia-badge ambra" style={{ marginLeft: 10 }}>
                Disattivata
              </span>
            )}
          </h2>
          <p>Documenti, criteri dell&apos;offerta tecnica, ricerche sul web e generazione documenti Word</p>
        </div>
      </div>

      {!spenta && (
        <>
          <p className="omnia-chat-nota">
            <strong>Come procedere:</strong> chiedi di sviluppare i criteri uno alla volta (ognuno genera
            una bozza a sé). Solo quando tutti i criteri sono stati sviluppati, chiedi di
            &quot;elaborare la relazione finale&quot; per comporli in un unico documento definitivo.
          </p>
          <p className="omnia-chat-nota">
            Il numero di pagine indicato sotto ogni documento è una stima: prima di consegnare, apri
            sempre il file in Word e controlla il numero di pagine effettivo — dipende dal computer su
            cui lo apri.
          </p>
        </>
      )}

      {spenta && (
        <p className="omnia-chat-nota">
          La chat è disattivata per questa gara (vedi l&apos;avviso in alto). I messaggi e i documenti già
          scambiati restano consultabili.
        </p>
      )}

      {(!spenta || messaggi.length > 0) && <div ref={scrollRef} className="omnia-chat-corpo">
        {messaggi.length ? (
          messaggi.map((m) => (
            <div key={m.id} className={`omnia-msg-riga ${m.ruolo}`}>
              <div className={`omnia-msg ${m.ruolo}`}>
                {m.file_nome && (
                  <div className="omnia-allegato-generato">
                    <span style={{ fontSize: 18 }}>📄</span>
                    <span className="nome">{m.file_nome}</span>
                    <OpenInNewTabButton
                      action={downloadGaraMessaggioFile}
                      hiddenFields={{ msgId: m.id }}
                      label="Scarica documento"
                      className="omnia-btn omnia-btn-verde omnia-btn-piccolo"
                    />
                    {stimaPagineEtichetta(m.pagine_stimate, limitePagineTotale) && (
                      <span
                        className={
                          superaLimitePagine(m.pagine_stimate, limitePagineTotale)
                            ? "omnia-stima-pagine avviso"
                            : "omnia-stima-pagine"
                        }
                      >
                        {superaLimitePagine(m.pagine_stimate, limitePagineTotale) && "⚠ "}
                        {stimaPagineEtichetta(m.pagine_stimate, limitePagineTotale)}
                        {superaLimitePagine(m.pagine_stimate, limitePagineTotale) &&
                          " — supera il limite, riduci il contenuto prima di consegnarlo"}
                      </span>
                    )}
                    {m.avvisi_economici && m.avvisi_economici.length > 0 && (
                      <div className="omnia-avviso-economico" role="alert">
                        <strong>
                          ⚠ Riferimento all&apos;offerta economica nel documento — causa di esclusione dalla gara. Toglilo
                          prima di consegnare:
                        </strong>
                        <ul>
                          {m.avvisi_economici.map((a, i) => (
                            <li key={i}>
                              <span className="dove">{a.sottoCriterio ? `${a.sezione} › ${a.sottoCriterio}` : a.sezione}</span>:
                              {" "}«{a.estratto}» <span className="formula">(formula «{a.formula}»)</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
                {m.allegati.length > 0 && (
                  <div className="omnia-allegati-pillole">
                    {m.allegati.map((a) => (
                      <div key={a.id} className="omnia-allegato-pillola">
                        <span>{iconaAllegato(a.nome_file)}</span>
                        <span className="nome">{a.nome_file}</span>
                        <OpenInNewTabButton
                          action={downloadAllegatoMessaggio}
                          hiddenFields={{ allegatoId: a.id }}
                          label="Apri"
                          className="omnia-btn omnia-btn-s omnia-btn-piccolo"
                        />
                      </div>
                    ))}
                  </div>
                )}
                {m.ruolo === "assistente" ? (
                  <div className="prose-chat">
                    <ReactMarkdown>{m.contenuto}</ReactMarkdown>
                  </div>
                ) : (
                  <p style={{ whiteSpace: "pre-wrap" }}>{m.contenuto}</p>
                )}
                <p className="omnia-msg-ora">{new Date(m.created_at).toLocaleString("it-IT", { timeZone: "Europe/Rome" })}</p>
              </div>
            </div>
          ))
        ) : (
          <div className="omnia-chat-vuota">
            <p>
              Nessun messaggio ancora. Chiedi qualcosa sui documenti caricati, su un criterio
              dell&apos;offerta tecnica o su un piano di lavoro da preparare.
            </p>
          </div>
        )}
        {pending && <ThinkingIndicator />}
      </div>}

      {!spenta && <form ref={formRef} action={formAction} className="omnia-chat-input">
        <input type="hidden" name="garaId" value={garaId} />
        <input
          ref={fileInputRef}
          type="file"
          name="allegati"
          multiple
          accept={ESTENSIONI_ACCETTATE}
          onChange={handleFileChange}
          disabled={pending || fileSelezionati.length >= MAX_ALLEGATI}
          hidden
        />
        {fileSelezionati.length > 0 && (
          <div className="omnia-chat-selezionati">
            {fileSelezionati.map((f, i) => (
              <span key={`${f.name}-${i}`} className="omnia-chat-selezionato">
                {iconaAllegato(f.name)}
                <span className="nome">{f.name}</span>
                <button
                  type="button"
                  onClick={() => rimuoviFile(i)}
                  disabled={pending}
                  aria-label={`Rimuovi ${f.name}`}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="omnia-chat-riga">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={pending || fileSelezionati.length >= MAX_ALLEGATI}
            title="Allega file (immagini, PDF, Word, Excel/CSV)"
            className="omnia-chat-allegabutton"
          >
            📎
          </button>
          <textarea
            ref={textareaRef}
            name="messaggio"
            rows={2}
            disabled={pending}
            onKeyDown={handleKeyDown}
            placeholder="Scrivi un messaggio a OMNIA AI... (Invio per inviare, Maiusc+Invio per andare a capo)"
            className="omnia-input"
          />
          <button type="submit" disabled={pending} className="omnia-btn omnia-btn-p">
            {pending ? "Inviato ✓" : "Invia"}
          </button>
        </div>
        {state.error && <p className="omnia-messaggio-stato errore">{state.error}</p>}
      </form>}
    </section>
  );
}
