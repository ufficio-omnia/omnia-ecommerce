"use client";

// Editor VISUALE a blocchi del CMS (FASE 08 BIS). L'amministratore crea e modifica una pagina senza scrivere JSON, HTML, JavaScript o
// MDX: ogni blocco ha il suo modulo; i testi accettano solo grassetto (**), corsivo (*) e collegamenti interni [testo](/percorso).
// Sotto resta il formato strutturato e tipizzato (ContenutoPagina): il JSON è solo il mezzo di trasporto verso l'azione del server, che
// ricontrolla TUTTO (struttura, sanitizzazione, controlli SEO). Nessun controllo di sicurezza vive qui.
import { useActionState, useRef, useState, type ReactNode } from "react";
import { TIPI_CMS, type DatiVersione, type TipoContenuto } from "@/lib/seo-console/cms/tipi";
import type { Blocco, Cta } from "@/lib/seo/registro-tipi";
import type { EsitoAzione } from "../../azioni/seo-geo";

type Pagina = { id: string; url: string; etichetta: string };
type Props = {
  azione: (s: EsitoAzione | null, f: FormData) => Promise<EsitoAzione>;
  id: string;
  revisione: number;
  tipo: TipoContenuto;
  /** Solo pagine del registro trasferite: URL fisso (quello del registro). */
  urlFisso?: string;
  slug: string;
  slugBloccato: boolean;
  dati: DatiVersione;
  pagine: Pagina[];
  categorie: Record<string, string>;
  modificabile: boolean;
};

const AZIONI_CTA: { id: Cta; etichetta: string }[] = [
  { id: "demo", etichetta: "Richiedi la demo" },
  { id: "piani", etichetta: "Piani e prezzi" },
  { id: "contatti", etichetta: "Contatti" },
  { id: "scopri", etichetta: "Scopri OMNIA AI" },
  { id: "accedi", etichetta: "Accedi" },
];

type TipoEditor =
  | "risposta"
  | "prosa"
  | "elenco"
  | "passi"
  | "celle"
  | "tabella"
  | "riquadro"
  | "esempio"
  | "faq"
  | "checklist"
  | "collegamenti"
  | "indice"
  | "flusso"
  | "cta";
const NUOVI: Record<TipoEditor, { etichetta: string; crea: () => Blocco }> = {
  risposta: {
    etichetta: "Risposta in breve",
    crea: () => ({ tipo: "risposta", titolo: "In breve", testo: "" }),
  },
  prosa: {
    etichetta: "Paragrafi (con titolo)",
    crea: () => ({ tipo: "prosa", titolo: "", paragrafi: [""] }),
  },
  elenco: {
    etichetta: "Elenco puntato",
    crea: () => ({ tipo: "elenco", titolo: "", voci: [""] }),
  },
  passi: {
    etichetta: "Passi numerati",
    crea: () => ({
      tipo: "passi",
      titolo: "",
      passi: [{ titolo: "", testo: "" }],
    }),
  },
  celle: {
    etichetta: "Schede affiancate",
    crea: () => ({
      tipo: "celle",
      titolo: "",
      celle: [{ titolo: "", testo: "" }],
    }),
  },
  tabella: {
    etichetta: "Tabella",
    crea: () => ({
      tipo: "tabella",
      titolo: "",
      intestazioni: ["Colonna 1", "Colonna 2"],
      righe: [["", ""]],
    }),
  },
  riquadro: {
    etichetta: "Box informativo",
    crea: () => ({
      tipo: "riquadro",
      titolo: "",
      variante: "nota",
      paragrafi: [""],
    }),
  },
  esempio: {
    etichetta: "Esempio (box)",
    crea: () => ({
      tipo: "riquadro",
      titolo: "Esempio",
      variante: "nota",
      paragrafi: [""],
    }),
  },
  faq: {
    etichetta: "Domande frequenti",
    crea: () => ({
      tipo: "faq",
      titolo: "Domande frequenti",
      voci: [{ domanda: "", risposta: "" }],
    }),
  },
  checklist: {
    etichetta: "Lista di controllo",
    crea: () => ({ tipo: "checklist", titolo: "", voci: [""] }),
  },
  collegamenti: {
    etichetta: "Collegamenti interni",
    crea: () => ({
      tipo: "collegamenti",
      titolo: "Per approfondire",
      voci: [],
    }),
  },
  indice: {
    etichetta: "Indice della pagina (ancore)",
    crea: () => ({ tipo: "indice", titolo: "In questa guida", voci: [] }),
  },
  flusso: {
    etichetta: "Diagramma di flusso (fasi)",
    crea: () => ({
      tipo: "flusso",
      titolo: "",
      fasi: [
        { titolo: "", testo: "" },
        { titolo: "", testo: "" },
      ],
    }),
  },
  cta: {
    etichetta: "Chiamata all'azione",
    crea: () => ({
      tipo: "cta",
      titolo: "Scopri OMNIA AI",
      testo: "",
      azioni: ["demo"],
    }),
  },
};

const NOME_BLOCCO: Record<string, string> = {
  risposta: "Risposta in breve",
  prosa: "Paragrafi",
  elenco: "Elenco",
  passi: "Passi",
  celle: "Schede",
  tabella: "Tabella",
  riquadro: "Box",
  faq: "FAQ",
  checklist: "Lista di controllo",
  collegamenti: "Collegamenti",
  cta: "Chiamata all'azione",
};

/** Campo di testo con i pulsanti G, C e collegamento (inseriscono i segni nel testo selezionato). */
function CampoTesto({
  etichetta,
  valore,
  cambia,
  righe = 3,
  pagine,
  max,
  semplice = false,
}: {
  etichetta: string;
  valore: string;
  cambia: (v: string) => void;
  righe?: number;
  pagine: Pagina[];
  max?: number;
  semplice?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [scelta, setScelta] = useState("");
  const avvolgi = (prima: string, dopo: string) => {
    const t = ref.current;
    if (!t) return;
    const [a, b] = [t.selectionStart, t.selectionEnd];
    const sel = valore.slice(a, b) || "testo";
    cambia(valore.slice(0, a) + prima + sel + dopo + valore.slice(b));
  };
  const collega = () => {
    const p = pagine.find((x) => x.url === scelta);
    if (!p) return;
    const t = ref.current;
    const [a, b] = t
      ? [t.selectionStart, t.selectionEnd]
      : [valore.length, valore.length];
    const sel = valore.slice(a, b) || p.etichetta;
    cambia(valore.slice(0, a) + `[${sel}](${p.url})` + valore.slice(b));
  };
  return (
    <label className="cn-ev-campo">
      <span>
        {etichetta}
        {max ? (
          <small>
            {" "}
            · {valore.length}/{max}
          </small>
        ) : null}
      </span>
      {!semplice && (
        <span className="cn-ev-strumenti">
          <button
            type="button"
            className="cn-btn"
            onClick={() => avvolgi("**", "**")}
            title="Grassetto"
          >
            <b>G</b>
          </button>
          <button
            type="button"
            className="cn-btn"
            onClick={() => avvolgi("*", "*")}
            title="Corsivo"
          >
            <i>C</i>
          </button>
          <select
            value={scelta}
            onChange={(e) => setScelta(e.target.value)}
            aria-label="Pagina da collegare"
          >
            <option value="">collegamento interno…</option>
            {pagine.map((p) => (
              <option key={p.url} value={p.url}>
                {p.etichetta} ({p.url})
              </option>
            ))}
          </select>
          <button
            type="button"
            className="cn-btn"
            onClick={collega}
            disabled={!scelta}
          >
            Inserisci
          </button>
        </span>
      )}
      <textarea
        ref={ref}
        rows={righe}
        value={valore}
        maxLength={max}
        onChange={(e) => cambia(e.target.value)}
      />
    </label>
  );
}

function Riga({
  etichetta,
  valore,
  cambia,
  max,
  segnaposto,
}: {
  etichetta: string;
  valore: string;
  cambia: (v: string) => void;
  max?: number;
  segnaposto?: string;
}) {
  return (
    <label className="cn-ev-campo">
      <span>
        {etichetta}
        {max ? (
          <small>
            {" "}
            · {valore.length}/{max}
          </small>
        ) : null}
      </span>
      <input
        value={valore}
        maxLength={max ? max + 40 : 300}
        placeholder={segnaposto}
        onChange={(e) => cambia(e.target.value)}
      />
    </label>
  );
}

/** Lista di testi o di coppie con aggiungi/togli. */
function Lista<T>({
  voci,
  cambia,
  nuova,
  disegna,
  etichettaNuova,
}: {
  voci: T[];
  cambia: (v: T[]) => void;
  nuova: () => T;
  disegna: (v: T, c: (x: T) => void) => ReactNode;
  etichettaNuova: string;
}) {
  return (
    <div className="cn-ev-lista">
      {voci.map((v, i) => (
        <div key={i} className="cn-ev-voce">
          {disegna(v, (x) => cambia(voci.map((y, j) => (j === i ? x : y))))}
          <button
            type="button"
            className="cn-btn"
            onClick={() => cambia(voci.filter((_, j) => j !== i))}
            aria-label="Togli voce"
          >
            Togli
          </button>
        </div>
      ))}
      <button
        type="button"
        className="cn-btn"
        onClick={() => cambia([...voci, nuova()])}
      >
        + {etichettaNuova}
      </button>
    </div>
  );
}

function ModuloBlocco({
  b,
  cambia,
  pagine,
}: {
  b: Blocco;
  cambia: (b: Blocco) => void;
  pagine: Pagina[];
}) {
  const T = (k: string, et: string, righe = 3) => (
    <CampoTesto
      etichetta={et}
      valore={String((b as Record<string, unknown>)[k] ?? "")}
      cambia={(v) => cambia({ ...b, [k]: v } as Blocco)}
      righe={righe}
      pagine={pagine}
    />
  );
  const R = (k: string, et: string) => (
    <Riga
      etichetta={et}
      valore={String((b as Record<string, unknown>)[k] ?? "")}
      cambia={(v) => cambia({ ...b, [k]: v } as Blocco)}
    />
  );
  switch (b.tipo) {
    case "risposta":
      return (
        <>
          {R("titolo", "Titolo")}
          {T("testo", "Risposta (due o tre frasi)")}
        </>
      );
    case "prosa":
      return (
        <>
          {R("titolo", "Titolo della sezione (facoltativo)")}
          <Lista
            voci={b.paragrafi}
            cambia={(paragrafi) => cambia({ ...b, paragrafi })}
            nuova={() => ""}
            etichettaNuova="paragrafo"
            disegna={(v, c) => (
              <CampoTesto
                etichetta="Paragrafo"
                valore={v}
                cambia={c}
                righe={4}
                pagine={pagine}
              />
            )}
          />
        </>
      );
    case "elenco":
    case "checklist":
      return (
        <>
          {R("titolo", "Titolo")}
          <Lista
            voci={b.voci}
            cambia={(voci) => cambia({ ...b, voci })}
            nuova={() => ""}
            etichettaNuova="voce"
            disegna={(v, c) => (
              <CampoTesto
                etichetta="Voce"
                valore={v}
                cambia={c}
                righe={2}
                pagine={pagine}
              />
            )}
          />
        </>
      );
    case "passi":
      return (
        <>
          {R("titolo", "Titolo")}
          <Lista
            voci={b.passi}
            cambia={(passi) => cambia({ ...b, passi })}
            nuova={() => ({ titolo: "", testo: "" })}
            etichettaNuova="passo"
            disegna={(v, c) => (
              <>
                <Riga
                  etichetta="Passo"
                  valore={v.titolo}
                  cambia={(t) => c({ ...v, titolo: t })}
                />
                <CampoTesto
                  etichetta="Descrizione"
                  valore={v.testo}
                  cambia={(t) => c({ ...v, testo: t })}
                  righe={2}
                  pagine={pagine}
                />
              </>
            )}
          />
        </>
      );
    case "celle":
      return (
        <>
          {R("titolo", "Titolo")}
          <Lista
            voci={b.celle}
            cambia={(celle) => cambia({ ...b, celle })}
            nuova={() => ({ titolo: "", testo: "" })}
            etichettaNuova="scheda"
            disegna={(v, c) => (
              <>
                <Riga
                  etichetta="Titolo della scheda"
                  valore={v.titolo}
                  cambia={(t) => c({ ...v, titolo: t })}
                />
                <CampoTesto
                  etichetta="Testo"
                  valore={v.testo}
                  cambia={(t) => c({ ...v, testo: t })}
                  righe={2}
                  pagine={pagine}
                />
              </>
            )}
          />
        </>
      );
    case "tabella": {
      const colonne = b.intestazioni.length;
      return (
        <>
          {R("titolo", "Titolo")}
          <div className="cn-scorri">
            <table className="cn-tab cn-ev-tabella">
              <thead>
                <tr>
                  {b.intestazioni.map((h, i) => (
                    <th key={i}>
                      <input
                        value={h}
                        onChange={(e) =>
                          cambia({
                            ...b,
                            intestazioni: b.intestazioni.map((x, j) =>
                              j === i ? e.target.value : x,
                            ),
                          })
                        }
                        aria-label={`Intestazione ${i + 1}`}
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.righe.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((cella, ci) => (
                      <td key={ci}>
                        <input
                          value={cella}
                          onChange={(e) =>
                            cambia({
                              ...b,
                              righe: b.righe.map((x, j) =>
                                j === ri
                                  ? x.map((y, k) =>
                                      k === ci ? e.target.value : y,
                                    )
                                  : x,
                              ),
                            })
                          }
                          aria-label={`Riga ${ri + 1}, colonna ${ci + 1}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cn-ev-strumenti">
            <button
              type="button"
              className="cn-btn"
              onClick={() =>
                cambia({ ...b, righe: [...b.righe, Array(colonne).fill("")] })
              }
            >
              + riga
            </button>
            <button
              type="button"
              className="cn-btn"
              onClick={() => cambia({ ...b, righe: b.righe.slice(0, -1) })}
              disabled={b.righe.length <= 1}
            >
              − riga
            </button>
            <button
              type="button"
              className="cn-btn"
              onClick={() =>
                cambia({
                  ...b,
                  intestazioni: [...b.intestazioni, `Colonna ${colonne + 1}`],
                  righe: b.righe.map((r) => [...r, ""]),
                })
              }
              disabled={colonne >= 8}
            >
              + colonna
            </button>
            <button
              type="button"
              className="cn-btn"
              onClick={() =>
                cambia({
                  ...b,
                  intestazioni: b.intestazioni.slice(0, -1),
                  righe: b.righe.map((r) => r.slice(0, -1)),
                })
              }
              disabled={colonne <= 1}
            >
              − colonna
            </button>
          </div>
        </>
      );
    }
    case "riquadro":
      return (
        <>
          {R("titolo", "Titolo del box")}
          <label className="cn-ev-campo">
            <span>Tipo di box</span>
            <select
              value={b.variante}
              onChange={(e) =>
                cambia({ ...b, variante: e.target.value as "nota" | "limiti" })
              }
            >
              <option value="nota">Nota / esempio</option>
              <option value="limiti">Limiti e avvertenze</option>
            </select>
          </label>
          <Lista
            voci={b.paragrafi}
            cambia={(paragrafi) => cambia({ ...b, paragrafi })}
            nuova={() => ""}
            etichettaNuova="paragrafo"
            disegna={(v, c) => (
              <CampoTesto
                etichetta="Paragrafo"
                valore={v}
                cambia={c}
                righe={3}
                pagine={pagine}
              />
            )}
          />
        </>
      );
    case "faq":
      return (
        <>
          {R("titolo", "Titolo")}
          <Lista
            voci={b.voci}
            cambia={(voci) => cambia({ ...b, voci })}
            nuova={() => ({ domanda: "", risposta: "" })}
            etichettaNuova="domanda"
            disegna={(v, c) => (
              <>
                <Riga
                  etichetta="Domanda"
                  valore={v.domanda}
                  cambia={(t) => c({ ...v, domanda: t })}
                />
                <CampoTesto
                  etichetta="Risposta"
                  valore={v.risposta}
                  cambia={(t) => c({ ...v, risposta: t })}
                  righe={3}
                  pagine={pagine}
                />
              </>
            )}
          />
        </>
      );
    case "collegamenti":
      return (
        <>
          {R("titolo", "Titolo")}
          <Lista
            voci={b.voci}
            cambia={(voci) => cambia({ ...b, voci })}
            nuova={() => ({ rif: pagine[0]?.url ?? "/", testo: "" })}
            etichettaNuova="collegamento"
            disegna={(v, c) => (
              <>
                <label className="cn-ev-campo">
                  <span>Pagina</span>
                  <select
                    value={v.rif}
                    onChange={(e) => c({ ...v, rif: e.target.value })}
                  >
                    {pagine.map((p) => (
                      <option key={p.url} value={p.url}>
                        {p.etichetta} ({p.url})
                      </option>
                    ))}
                  </select>
                </label>
                <Riga
                  etichetta="Descrizione breve"
                  valore={v.testo}
                  cambia={(t) => c({ ...v, testo: t })}
                />
              </>
            )}
          />
        </>
      );
    case "indice":
      return (
        <>
          {R("titolo", "Titolo")}
          <Lista
            voci={b.voci}
            cambia={(voci) => cambia({ ...b, voci })}
            nuova={() => ({ testo: "", ancora: "" })}
            etichettaNuova="voce dell'indice"
            disegna={(v, c) => (
              <>
                <Riga etichetta="Testo" valore={v.testo} cambia={(t) => c({ ...v, testo: t })} />
                <Riga
                  etichetta="Ancora del blocco di destinazione (minuscole e trattini)"
                  valore={v.ancora}
                  cambia={(t) => c({ ...v, ancora: t.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
                />
              </>
            )}
          />
        </>
      );
    case "flusso":
      return (
        <>
          {R("titolo", "Titolo")}
          <Lista
            voci={b.fasi}
            cambia={(fasi) => cambia({ ...b, fasi })}
            nuova={() => ({ titolo: "", testo: "" })}
            etichettaNuova="fase"
            disegna={(v, c) => (
              <>
                <Riga etichetta="Fase" valore={v.titolo} cambia={(t) => c({ ...v, titolo: t })} />
                <CampoTesto etichetta="Descrizione (facoltativa)" valore={v.testo ?? ""} cambia={(t) => c({ ...v, testo: t })} righe={2} pagine={pagine} />
              </>
            )}
          />
          {R("didascalia", "Didascalia (facoltativa)")}
        </>
      );
    case "cta":
      return (
        <>
          {R("titolo", "Titolo")}
          {T("testo", "Testo", 2)}
          <fieldset className="cn-ev-scelte">
            <legend>Pulsanti (il primo è il principale)</legend>
            {AZIONI_CTA.map((a) => (
              <label key={a.id}>
                <input
                  type="checkbox"
                  checked={b.azioni.includes(a.id)}
                  onChange={(e) =>
                    cambia({
                      ...b,
                      azioni: e.target.checked
                        ? [...b.azioni, a.id].slice(0, 2)
                        : b.azioni.filter((x) => x !== a.id),
                    })
                  }
                />{" "}
                {a.etichetta}
              </label>
            ))}
          </fieldset>
        </>
      );
    default:
      return (
        <p className="cn-seo-fonte">
          Blocco non modificabile dall&apos;editor ({b.tipo}): resta com&apos;è.
        </p>
      );
  }
}

/** Anteprima INDICATIVA del risultato di ricerca: Google può mostrare titolo ed estratto diversi. */
function AnteprimaRisultato({
  url,
  title,
  description,
}: {
  url: string;
  title: string;
  description: string;
}) {
  const tronca = (s: string, n: number) =>
    s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
  return (
    <div
      className="cn-ev-serp"
      aria-label="Anteprima indicativa del risultato di ricerca"
    >
      <div className="cn-ev-serp-url">
        omnia-ai.it{" "}
        {url
          .split("/")
          .filter(Boolean)
          .map((p) => `› ${p}`)
          .join(" ")}
      </div>
      <div className="cn-ev-serp-titolo">
        {tronca(title || "(title mancante)", 60)}
      </div>
      <div className="cn-ev-serp-testo">
        {tronca(
          description || "(description mancante: Google sceglierà un estratto)",
          158,
        )}
      </div>
      <p className="cn-seo-fonte">
        Anteprima indicativa: Google può riscrivere titolo ed estratto. Nessun
        posizionamento è garantito.
      </p>
    </div>
  );
}

export default function EditorVisuale(p: Props) {
  const [d, setD] = useState<DatiVersione>(p.dati);
  const [slug, setSlug] = useState(p.slug);
  const [scheda, setScheda] = useState<"contenuto" | "seo">("contenuto");
  const [nuovo, setNuovo] = useState<TipoEditor>("prosa");
  const [esito, invia, inCorso] = useActionState(p.azione, null);
  const prefisso = p.tipo === "pagina_registro" ? "/" : TIPI_CMS[p.tipo].prefisso;
  const url = p.urlFisso ?? `${prefisso}${slug}`;
  const hub = p.tipo === "pagina_registro" ? "indice del Master Registry" : `/${TIPI_CMS[p.tipo].hub}`;
  const blocchi = d.contenuto.blocchi;
  const setBlocchi = (b: Blocco[]) =>
    setD({ ...d, contenuto: { ...d.contenuto, blocchi: b } });
  const sposta = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= blocchi.length) return;
    const b = [...blocchi];
    [b[i], b[j]] = [b[j], b[i]];
    setBlocchi(b);
  };
  const set = <K extends keyof DatiVersione>(k: K, v: DatiVersione[K]) =>
    setD({ ...d, [k]: v });

  return (
    <form action={invia} className="cn-ev">
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="revisione" value={p.revisione} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="dati" value={JSON.stringify(d)} />
      <div className="cn-schede" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={scheda === "contenuto"}
          className={`cn-scheda${scheda === "contenuto" ? " attiva" : ""}`}
          onClick={() => setScheda("contenuto")}
        >
          Contenuto
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={scheda === "seo"}
          className={`cn-scheda${scheda === "seo" ? " attiva" : ""}`}
          onClick={() => setScheda("seo")}
        >
          SEO
        </button>
      </div>
      <fieldset disabled={!p.modificabile} className="cn-ev-corpo">
        {scheda === "contenuto" ? (
          <>
            <Riga
              etichetta="Occhiello"
              valore={d.contenuto.occhiello}
              cambia={(v) =>
                setD({ ...d, contenuto: { ...d.contenuto, occhiello: v } })
              }
            />
            <Riga
              etichetta="Titolo principale (H1)"
              valore={d.h1}
              cambia={(v) => set("h1", v)}
              max={120}
            />
            <CampoTesto
              etichetta="Sottotitolo"
              valore={d.contenuto.sottotitolo}
              cambia={(v) =>
                setD({ ...d, contenuto: { ...d.contenuto, sottotitolo: v } })
              }
              righe={2}
              pagine={p.pagine}
            />
            {blocchi.map((b, i) => (
              <section key={i} className="cn-ev-blocco">
                <header>
                  <b>
                    {i + 1}. {NOME_BLOCCO[b.tipo] ?? b.tipo}
                  </b>
                  <span className="cn-ev-strumenti">
                    <button
                      type="button"
                      className="cn-btn"
                      onClick={() => sposta(i, -1)}
                      disabled={i === 0}
                      aria-label="Sposta su"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="cn-btn"
                      onClick={() => sposta(i, 1)}
                      disabled={i === blocchi.length - 1}
                      aria-label="Sposta giù"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="cn-btn"
                      onClick={() =>
                        setBlocchi([
                          ...blocchi.slice(0, i + 1),
                          structuredClone(b),
                          ...blocchi.slice(i + 1),
                        ])
                      }
                    >
                      Duplica
                    </button>
                    <button
                      type="button"
                      className="cn-btn"
                      onClick={() =>
                        setBlocchi(blocchi.filter((_, j) => j !== i))
                      }
                    >
                      Elimina
                    </button>
                  </span>
                </header>
                <ModuloBlocco
                  b={b}
                  cambia={(x) =>
                    setBlocchi(blocchi.map((y, j) => (j === i ? x : y)))
                  }
                  pagine={p.pagine}
                />
              </section>
            ))}
            <div className="cn-ev-strumenti">
              <select
                value={nuovo}
                onChange={(e) => setNuovo(e.target.value as TipoEditor)}
                aria-label="Tipo di blocco da aggiungere"
              >
                {(Object.keys(NUOVI) as TipoEditor[]).map((k) => (
                  <option key={k} value={k}>
                    {NUOVI[k].etichetta}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="cn-btn"
                onClick={() => {
                  // il nuovo blocco va prima della chiamata all'azione finale, che resta l'ultima
                  const fine =
                    blocchi.at(-1)?.tipo === "cta" && nuovo !== "cta"
                      ? blocchi.length - 1
                      : blocchi.length;
                  setBlocchi([
                    ...blocchi.slice(0, fine),
                    NUOVI[nuovo].crea(),
                    ...blocchi.slice(fine),
                  ]);
                }}
              >
                + Aggiungi blocco
              </button>
            </div>
          </>
        ) : (
          <div className="cn-ev-seo">
            <div>
              <Riga
                etichetta="Title"
                valore={d.title}
                cambia={(v) => set("title", v)}
                max={70}
              />
              <CampoTesto
                etichetta="Meta description"
                valore={d.description}
                cambia={(v) => set("description", v)}
                righe={3}
                pagine={[]}
                max={170}
                semplice
              />
              <Riga
                etichetta="H1"
                valore={d.h1}
                cambia={(v) => set("h1", v)}
                max={120}
              />
              <label className="cn-ev-campo">
                <span>
                  Slug{" "}
                  {p.slugBloccato
                    ? "(bloccato: il contenuto è già stato pubblicato)"
                    : ""}
                </span>
                <input
                  value={slug}
                  disabled={p.slugBloccato}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  onChange={(e) =>
                    setSlug(
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
                    )
                  }
                />
              </label>
              <p className="cn-seo-fonte">
                URL: <span className="mono">{url}</span> · canonical:{" "}
                <span className="mono">{url}</span> (sempre uguale all&apos;URL)
                · HUB:{" "}
                <span className="mono">{hub}</span>
              </p>
              <Riga
                etichetta="Testo del collegamento negli HUB"
                valore={d.etichetta}
                cambia={(v) => set("etichetta", v)}
                max={80}
              />
              <CampoTesto
                etichetta="Riassunto per le schede degli HUB"
                valore={d.riassunto}
                cambia={(v) => set("riassunto", v)}
                righe={2}
                pagine={[]}
                max={240}
                semplice
              />
              <AnteprimaRisultato
                url={url}
                title={d.title}
                description={d.description}
              />
            </div>
            <div>
              <Riga
                etichetta="Keyword primaria"
                valore={d.keywordPrincipale}
                cambia={(v) => set("keywordPrincipale", v)}
              />
              <Riga
                etichetta="Keyword secondarie (separate da virgola)"
                valore={d.keywordSecondarie.join(", ")}
                cambia={(v) =>
                  set(
                    "keywordSecondarie",
                    v
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean)
                      .slice(0, 15),
                  )
                }
              />
              <label className="cn-ev-campo">
                <span>Intento di ricerca</span>
                <select
                  value={d.intento}
                  onChange={(e) =>
                    set("intento", e.target.value as DatiVersione["intento"])
                  }
                >
                  {[
                    "informativo",
                    "commerciale",
                    "comparativo",
                    "transazionale",
                    "navigazionale",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <Riga
                etichetta="Cluster"
                valore={d.cluster}
                cambia={(v) => set("cluster", v)}
              />
              {p.tipo === "caso_studio" && (
                <Riga
                  etichetta="Autorizzazione scritta del cliente (data e riferimento del documento)"
                  valore={d.autorizzazione ?? ""}
                  cambia={(v) => set("autorizzazione", v || undefined)}
                  max={300}
                />
              )}
              {(p.tipo === "guida" || p.tipo === "magazine") && (
                <label className="cn-ev-campo">
                  <span>{p.tipo === "magazine" ? "Categoria del Magazine (obbligatoria)" : "Categoria del Knowledge Center (sotto-HUB)"}</span>
                  <select
                    value={d.categoria ?? ""}
                    onChange={(e) =>
                      set("categoria", e.target.value || undefined)
                    }
                  >
                    <option value="">nessuna</option>
                    {Object.entries(p.categorie).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="cn-ev-campo">
                <span>Contenuti correlati («Per approfondire»)</span>
                <select
                  multiple
                  size={6}
                  value={d.collegamenti}
                  onChange={(e) =>
                    set(
                      "collegamenti",
                      [...e.target.selectedOptions]
                        .map((o) => o.value)
                        .slice(0, 6),
                    )
                  }
                >
                  {p.pagine.map((x) => (
                    <option key={x.url} value={x.id}>
                      {x.etichetta}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="cn-ev-scelte">
                <legend>
                  Pulsanti nell&apos;intestazione (al massimo due)
                </legend>
                {AZIONI_CTA.map((a) => (
                  <label key={a.id}>
                    <input
                      type="checkbox"
                      checked={d.cta.includes(a.id)}
                      onChange={(e) =>
                        set(
                          "cta",
                          e.target.checked
                            ? [...d.cta, a.id].slice(0, 2)
                            : d.cta.filter((x) => x !== a.id),
                        )
                      }
                    />{" "}
                    {a.etichetta}
                  </label>
                ))}
              </fieldset>
              <label className="cn-ev-scelte">
                <input
                  type="checkbox"
                  checked={d.indicizzabile}
                  onChange={(e) => set("indicizzabile", e.target.checked)}
                />{" "}
                Indicizzabile (nella sitemap e nei risultati di ricerca)
              </label>
              <div className="cn-ev-campo">
                <span>
                  Fonti ufficiali (obbligatorie se il testo cita norme)
                </span>
                <Lista
                  voci={d.fonti}
                  cambia={(fonti) => set("fonti", fonti)}
                  nuova={() => ({
                    titolo: "",
                    url: "https://www.normattiva.it/",
                    verificataIl: new Date().toISOString().slice(0, 10),
                  })}
                  etichettaNuova="fonte"
                  disegna={(f, c) => (
                    <>
                      <Riga
                        etichetta="Come si cita"
                        valore={f.titolo}
                        cambia={(t) => c({ ...f, titolo: t })}
                        segnaposto="D.Lgs. 31 marzo 2023, n. 36, art. 108"
                      />
                      <Riga
                        etichetta="URL ufficiale (https)"
                        valore={f.url}
                        cambia={(t) => c({ ...f, url: t })}
                      />
                      <label className="cn-ev-campo">
                        <span>Verificata il</span>
                        <input
                          type="date"
                          value={f.verificataIl}
                          onChange={(e) =>
                            c({ ...f, verificataIl: e.target.value })
                          }
                        />
                      </label>
                    </>
                  )}
                />
              </div>
            </div>
          </div>
        )}
      </fieldset>
      {p.modificabile ? (
        <div className="cn-ev-strumenti">
          <button type="submit" className="cn-btn primario" disabled={inCorso}>
            {inCorso ? "Salvataggio…" : "Salva bozza (nuova versione)"}
          </button>
          <span className="cn-seo-fonte">
            Il server ricontrolla struttura, sicurezza e regole SEO.
            L&apos;anteprima mostra l&apos;ultima versione salvata.
          </span>
        </div>
      ) : (
        <p className="cn-nota">
          Contenuto in sola lettura in questo stato: per modificarlo riportalo
          in bozza dal workflow (l&apos;eventuale approvazione decade).
        </p>
      )}
      {esito && (
        <p
          role="status"
          className={esito.ok ? "cn-seo-fonte" : "cn-seo-problemi"}
          style={esito.ok ? { color: "var(--cn-ok)" } : undefined}
        >
          {esito.messaggio}
        </p>
      )}
    </form>
  );
}
