# Gestione Demo — Guida e rapporto finale dello sviluppo locale

Data: 17/12/2026. Ramo `feature/gestione-demo` (copia di lavoro `.claude/worktrees/gestione-demo`, partita da `origin/master` 32bf11d).
Rapporto preliminare (Fase A): `GESTIONE-DEMO-RAPPORTO-PRELIMINARE.md`.

> **Stato: sviluppo locale completato e verificato con servizi finti. NON è pronto per la produzione.** Mancano passaggi che
> richiedono l'autorizzazione del titolare (§10): la migrazione 0155 non è mai stata eseguita su un database vero, il criterio
> che riconosce le demo non è stato provato sul calendario reale e la prova della conferma inviata da Google non è dimostrata.
> Tutto è spento per impostazione: anche dopo un deploy nessuna email partirebbe senza le accensioni descritte al §9.

---

## 1. Cosa fa il modulo

- Legge le prenotazioni delle demo da Google Calendar, **in sola lettura**. Google Calendar resta l'unica fonte autorevole.
- Per ogni demo prepara le **cinque comunicazioni**:

| N. | Comunicazione | Chi la invia | Quando |
|---|---|---|---|
| 01 | Conferma della prenotazione | **Google Calendar** (mai OMNIA) | subito, alla prenotazione |
| 02 | Promemoria 24 ore | OMNIA via Resend | 24 ore reali prima (finestra 60 min) |
| 03 | Promemoria 12 ore | OMNIA via Resend | 12 ore prima (finestra 30 min) |
| 04 | Promemoria 3 ore | OMNIA via Resend | 3 ore prima (finestra 15 min) |
| 05 | Promemoria 15 minuti | OMNIA via Resend | 15 minuti prima (finestra 5 min) |

- Tiene un **registro delle comunicazioni** con stato, fonte e livello di evidenza di ogni comunicazione, esportabile in PDF
  («Registro comunicazioni – Demo OMNIA AI») e in CSV.
- Mostra tutto nella console amministrativa, sezione **Gestione Demo** (gruppo «Comunicazioni», dopo Newsletter).

Il modulo **non** invia una seconda conferma, **non** crea, modifica o cancella eventi, **non** rigenera i link Meet, **non** tocca
i promemoria nativi di Google e **non** iscrive nessuno a newsletter o liste di marketing.

## 2. Regole di invio (come le applica il codice)

- **Testi fissi** della specifica (sezione 7). Il saluto usa il nome solo se Google lo fornisce («Gentile Mario,»), altrimenti
  «Buongiorno,». Nessun contenuto promozionale, nessun pixel, nessun link tracciato.
- **Pulsante «PARTECIPA ALLA DEMO»** = esattamente il link Meet dell'evento (`hangoutLink` / `conferenceData`, solo
  `https://meet.google.com/...`). Link assente, non valido o con due valori diversi nello stesso evento: **invio sospeso** e
  segnalazione in console; oltre la finestra il promemoria diventa «non inviato» con il motivo.
- **Oggetto del 24 ore**: «domani» solo se l'appuntamento è davvero il giorno di calendario successivo (cambio d'ora compreso),
  altrimenti la data.
- **Prenotazione tardiva**: nessun promemoria retroattivo. Prenotata a 20 ore → solo 12 h, 3 h, 15 min; a 6 ore → 3 h e 15 min;
  a 1 ora → solo 15 min; a 10 minuti → nessuno. Se più promemoria sono dovuti nello stesso giro ne parte **uno solo** (il più
  vicino all'inizio).
- **Verifica subito prima di ogni invio**: rilettura dell'evento (`events.get`). Annullato → nessun invio. Orario, link o
  destinatario cambiati → nuova versione, nessun invio con i dati vecchi. Calendario non raggiungibile → sospeso.
- **Riprogrammazione** = nuova versione dell'appuntamento: i promemoria non ancora partiti della versione precedente sono annullati,
  quelli già inviati restano nel registro, la nuova versione riceve i suoi (senza retroattivi). La conferma 01 non si duplica.
- **Annullamento** (evento cancellato o invito rifiutato dal prospect): nessun promemoria resta in attesa.
- **Dati storici** (demo già iniziate quando il modulo le legge la prima volta): importati come storici, **nessun promemoria,
  nessuna simulazione, nessuna evidenza inventata**.
- **Passaggio**: impostazione «promemoria OMNIA solo per prenotazioni create dal…» per evitare doppioni con i promemoria Google
  sulle prenotazioni già esistenti.
- **Una volta acquisita, una demo resta tale** anche se il titolo dell'evento viene rinominato: per fermarne i promemoria si
  annulla l'evento (o si usa l'arresto di emergenza, che vale per tutte).

## 3. Doppio invio impossibile (idempotenza)

1. Ogni promemoria è una riga con una **chiave unica** (appuntamento + versione + tipo). Più giri, cron doppi o riavvii non creano
   righe nuove.
2. **Blocco** nel database per il giro del cron (4 minuti).
3. **Riserva condizionata**: prima di chiamare Resend la riga passa da «programmata» a «in invio» con una scrittura che riesce a un
   solo processo; da quel momento contenuto e destinatario sono **congelati** (trigger del database).
4. **Idempotency-Key fissa** `omnia-demo-promemoria/<id>`: i nuovi tentativi (rete, 5xx, 429, risposta persa) usano la stessa
   chiave e lo stesso contenuto, entro 23 ore.
5. **Oltre le 24 ore della chiave di Resend** il doppione resta impossibile perché la riga non torna mai «in attesa» (trigger).
6. Esito sconosciuto oltre la finestra → resta **«incerta»**: nessun invio «al buio», da verificare in console.

## 4. Registro e livelli di evidenza

| Stato | Significato |
|---|---|
| programmata | in attesa dell'orario (non è una prova di nulla) |
| sospesa | bloccata (link Meet, calendario, permessi): riprova entro la finestra |
| in invio | riservata, richiesta a Resend in corso o da riprendere |
| accettata | Resend ha restituito l'ID: **non significa inviata** |
| inviata / consegnata | evento firmato di Resend (`email.sent` / `email.delivered`) |
| non recapitata | rimbalzo o soppressione |
| rifiutata | Resend ha rifiutato la richiesta |
| incerta | esito sconosciuto: da verificare, nessun nuovo invio automatico oltre la finestra |
| annullata / non applicabile / non inviata | appuntamento annullato o cambiato / prenotazione tardiva o storica / orario superato |
| simulata | DRY RUN o ambiente non reale: nessuna email trasmessa |
| gestita da Google | la conferma 01 |

Livelli di evidenza: `nessuna` → `risposta_api` (ID di Resend) → `webhook_provider` (evento firmato) / `consultazione` (GET su
Resend) → `audit_google` (registro di audit di Workspace, solo per la 01) → `manuale` (file allegato da un amministratore, con
autore, data, provenienza e impronta SHA-256). Senza prova la 01 è dichiarata così: **«Conferma gestita da Google Calendar –
evidenza di invio non disponibile»**.

- La programmazione non è mai usata come prova di invio.
- L'ID dell'evento Google, l'ID di Resend e il Message-ID sono campi distinti; nessun ID interno è mai scritto come ID del provider.
- Eventi ed evidenze sono **solo aggiunte** (trigger): non si modificano né si cancellano, salvo la procedura di conservazione.
- Le evidenze manuali non cambiano lo stato tecnico: si aggiungono con il loro livello «manuale».

## 5. Architettura e file

| Parte | File |
|---|---|
| Regole pure (pianificazione, permessi, finestre, ora di Roma) | `src/lib/demo-promemoria/calcoli.ts`, `tipi.ts` |
| Modelli delle email | `src/lib/demo-promemoria/template.ts` |
| Motore (sincronizzazione, invii, riconciliazione, conservazione) | `src/lib/demo-promemoria/motore.ts` |
| Archivio Supabase | `src/lib/demo-promemoria/archivio.ts` |
| Google Calendar (solo GET) | `src/lib/demo-promemoria/calendario.ts` |
| Google Reports API (solo GET, facoltativa) | `src/lib/demo-promemoria/google-reports.ts` |
| Resend | `src/lib/demo-promemoria/resend.ts` |
| Webhook (firma Svix, filtri) | `src/lib/demo-promemoria/webhook.ts`, `src/app/api/webhooks/resend-demo/route.ts` |
| Presentazione, CSV | `src/lib/demo-promemoria/presentazione.ts` |
| Cron ogni minuto | `src/app/api/cron/gestione-demo/route.ts`, `vercel.json` |
| Console | `src/app/site-console/(app)/gestione-demo/**`, `_componenti/gestione-demo/**`, `azioni/gestione-demo.ts`, `src/lib/console/gestione-demo*.ts` |
| Database | `supabase/migrations/0155_demo_promemoria.sql` |
| Test | `scripts/verifica-gestione-demo.ts`, `scripts/gestione-demo-finto.ts` |

File esistenti modificati (solo aggiunte): `navigazione.ts` (voce di menu), `console.css` (classi `.cn-gd-*`), `vercel.json` (un
cron), `next.config.ts` (logo nel PDF della console), `package.json` (test nel livello 1) e tredici test di altri filoni, solo per
ammettere la 0155, i file del modulo e il nuovo cron nei loro controlli di perimetro (elenco al §8).

**Migrazione 0155** (non eseguita): tabelle `demo_pm_impostazioni`, `demo_pm_stato`, `demo_pm_appuntamenti`, `demo_pm_versioni`,
`demo_pm_comunicazioni`, `demo_pm_eventi` (`id_esterno` unico = svix-id/ID di audit), `demo_pm_evidenze`, `demo_pm_audit`; trigger
delle regole delle comunicazioni, solo-aggiunte, divieto di cancellare appuntamenti; funzione `demo_pm_conservazione`; bucket
privato `demo-evidenze` (10 MB). RLS attiva su tutte le tabelle, nessun permesso ad `anon`/`authenticated`, accesso solo
`service_role` dal server. Anche a `service_role` si revoca tutto (su Supabase i privilegi predefiniti gli danno anche `DELETE` e
`TRUNCATE`, che svuoterebbero i registri scavalcando i trigger) e si concede solo ciò che il codice usa: lettura e inserimento
ovunque, modifica solo di impostazioni, stato, appuntamenti e comunicazioni. Mai cancellazioni: le fa solo la conservazione.

## 6. Console «Gestione Demo»

- **Dashboard**: stato del modulo (fascia con modalità effettiva), prossime demo, comunicazioni in attesa, anomalie.
- **Prenotazioni**: elenco (prossime, passate, annullate, prova, tutte, ricerca) e scheda con **timeline 01–05**, «Visualizza
  email» (contenuto congelato; per la 01 la spiegazione che è di Google), «Visualizza evidenza», eventi, versioni, caricamento di
  un'evidenza manuale, **esito commerciale manuale** (effettuata / mancata presentazione / annullata / da riprogrammare: mai
  automatico), esportazione PDF/CSV della singola prenotazione.
- **Registro comunicazioni**: filtri per periodo, stato, prove; esportazione PDF (fino a 100 appuntamenti) e CSV (formule
  neutralizzate).
- **Impostazioni**: modulo, invii, DRY RUN, solo destinatari autorizzati, arresto di emergenza, identificazione verificata,
  «promemoria solo per prenotazioni create dal…», conservazione (6–120 mesi, predefinito 24), anteprima dei modelli, invio di prova
  (solo agli indirizzi autorizzati, al massimo 1 al minuto e 10 all'ora), sincronizzazione manuale in sola lettura.
- **Diagnostica**: ultimo giro, sincronizzazione, errori, verifica dei collegamenti Google e Resend, eventi recenti, audit.

Frasi di conferma richieste: «ATTIVA INVII REALI», «ATTIVA INVII AI PROSPECT», «IDENTIFICAZIONE VERIFICATA», «RIPRENDI» (per
togliere l'arresto di emergenza), «CONSERVAZIONE». Ogni azione rilegge il ruolo admin sul server e scrive una riga di audit (le note
interne non finiscono nell'audit).

## 7. Configurazione (variabili d'ambiente)

| Variabile | Uso | Valore iniziale consigliato |
|---|---|---|
| `DEMO_PROMEMORIA_ATTIVO` | interruttore del deploy: senza `1` il cron e il webhook non leggono nulla | assente |
| `DEMO_PROMEMORIA_INVII` | interruttore del deploy per gli invii reali | assente |
| `DEMO_PROMEMORIA_DESTINATARI_PROVA` | indirizzi autorizzati al collaudo (separati da virgola) | indirizzo interno del titolare |
| `DEMO_PROMEMORIA_TITOLO_REGEX` | criterio di riconoscimento delle demo dal titolo | da fissare con la prenotazione di prova |
| `DEMO_PROMEMORIA_GIORNI_STORICO` | giorni di storico letti alla prima sincronizzazione | 30 |
| `DEMO_PROMEMORIA_RISPONDI_A` | indirizzo «rispondi a» | `info@omniaitalia.com` |
| `DEMO_PROMEMORIA_GOOGLE_REPORTS` | `1` per cercare la prova della conferma nel registro di audit | assente |
| `GOOGLE_REPORTS_REFRESH_TOKEN` | token con ambito `admin.reports.audit.readonly` (privilegi Workspace, D4) | assente |
| `RESEND_DEMO_WEBHOOK_SECRET` | segreto dell'endpoint webhook dedicato | da Resend (D3) |
| esistenti | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_CALENDAR_REFRESH_TOKEN`, `GOOGLE_CALENDAR_ID`, `RESEND_API_KEY`, `CRON_SECRET` | già su Vercel |

Un promemoria parte davvero solo se: `DEMO_PROMEMORIA_ATTIVO=1` e `DEMO_PROMEMORIA_INVII=1` sul deploy, chiave Resend presente,
ambiente Vercel `production` o `preview` (**in locale mai**), e in console modulo attivo, invii attivi, DRY RUN spento, arresto di
emergenza spento, identificazione verificata; finché «solo destinatari autorizzati» è acceso (e sempre sulle anteprime) il
destinatario deve essere nell'elenco autorizzato. Valori iniziali in console: tutto spento, DRY RUN acceso.

## 8. Verifiche eseguite

Tutte in locale, **senza rete e senza database** (archivio in memoria che imita vincoli e trigger della 0155; servizi Google e
Resend finti, con l'idempotenza di Resend riprodotta).

- `scripts/verifica-gestione-demo.ts`: **185 verifiche superate** (182 + 3 sui permessi di `service_role` e sulla conservazione, 17/12), aggiunte al livello 1 (gira nel prebuild). Coprono:
  modelli (testi, «domani», nome assente, pulsante = link Meet, nessun tracciamento, nessun contenuto promozionale); pianificazione
  (anticipi, prenotazioni a <24 h, <12 h, <3 h, <15 min, ritardi della sincronizzazione, storico, passaggio); cambio d'ora di marzo
  2027 e conversione dell'ora di Roma; matrice dei permessi (locale sempre simulato, DRY RUN, arresto, identificazione, autorizzati);
  ciclo DRY RUN; invio reale con chiave, etichette, ID del provider; webhook doppi e fuori ordine, consegna, rimbalzo, segnalazione;
  riprogrammazione, verifica prima dell'invio, annullamento, invito rifiutato; link Meet assente, aggiunto, cambiato, doppio;
  calendario giù, Resend 5xx/429/422, risposta persa, crash dopo la riserva, cron saltato, giri contemporanei, gara persa contro un
  altro processo; invio di prova; conferma Google dal registro di audit (e notifiche diverse che **non** diventano prove); firma
  Svix (valida, segreto diverso, corpo alterato, scaduta, segreto assente) e filtri (altri sistemi, altri ambienti); CSV con formule
  neutralizzate e PDF valido; controlli statici (solo GET verso Google, nessun `createRequest`, RLS, bucket privato, cron protetto,
  **file della prenotazione esistente identici a origin/master**, nessun file dei siti pubblici modificato, URL di prenotazione
  invariato).
- **Prova di sensibilità**: 18 guasti introdotti apposta nel codice (promemoria retroattivi, più promemoria insieme, nessun
  controllo prima dell'invio, invio senza Meet, invio reale in locale, DRY RUN o arresto ignorati, autorizzati ignorati, stato che
  torna indietro, Meet di qualunque host, chiave variabile, conferma Google da qualunque notifica, firma senza scadenza, CSV senza
  neutralizzazione, pulsante con parametri, riserva non condizionata, trasmissione dopo una riserva persa): **tutti presi** dai test.
  Ripristino dei file dalla copia in memoria.
- `tsc --noEmit`: nessun errore nei file del modulo (resta l'errore già presente su master in `src/app/(ecommerce)/layout.tsx`,
  `LayoutProps`, estraneo).
- ESLint su tutti i file del modulo: pulito.
- `scripts/verifica-console.ts`: guardia admin come prima operazione in tutte le pagine, route e azioni della Gestione Demo.
- Catena completa `verifica:livello1` con `VERCEL=1 NODE_ENV=production` (quella del prebuild di Vercel, 165 script in sequenza):
  **superata**, uscita 0, nessun controllo fallito.
- Build di produzione **Turbopack** (`next build`, come su Vercel): **riuscita**, compilata in 47 s; le 12 route del modulo
  (`/api/cron/gestione-demo`, `/api/webhooks/resend-demo` e le 10 della console) sono tutte dinamiche. Nota sull'ambiente: in questa
  copia di lavoro `node_modules` è una giunzione verso un'altra copia e Turbopack la rifiuta; per la sola build di verifica è stata
  aggiunta **temporaneamente** `turbopack.root` a `next.config.ts`, ripristinato subito dopo dalla copia in memoria (nessun commit).
  Su Vercel la configurazione è quella del ramo, senza questa riga.

Modifiche ai test di altri filoni, **solo** per ammettere questo modulo nei loro controlli di perimetro (che confrontano il ramo con
`origin/master` e accettano migrazioni e cron elencati per nome), come già fatto dai rami di 0150, 0152, 0153 e 0154. Nessun altro
controllo è stato toccato o indebolito:

- `scripts/perimetro-gestione-demo.ts` (nuovo): elenco esatto dei file del modulo; `vercel.json` è ammesso solo se, rispetto a
  `origin/master`, aggiunge il cron `/api/cron/gestione-demo` e nient'altro.
- SEO: `verifica-seo-console.ts`, `verifica-seo-aut2.ts`, `verifica-seo-aut2bis.ts`, `verifica-seo-aut5bis.ts`,
  `verifica-seo-aut5quater.ts`, `verifica-seo-autserp-bis.ts`, `verifica-seo-autserp-quater-bis.ts` (escludono dal confronto i file
  del perimetro qui sopra); `verifica-seo-09ter.ts`, `verifica-seo-aut1bis.ts` (0155 aggiunta all'elenco delle migrazioni ammesse).
- Radar: `verifica-radar-fondamenta.ts`, `verifica-radar-b2.ts`, `verifica-radar-0121.ts` (0155 aggiunta agli elenchi delle
  migrazioni «del sito», con commento datato).
- Tracciamento demo: `verifica-demo-tracciamento-omnia-ai.ts` (il conteggio dei cron esclude `/api/cron/gestione-demo`, come già
  esclude radar e newsletter).
- Il cron si chiama `/api/cron/gestione-demo` (e non «…-promemoria») perché due test del radar contano i cron con «promemoria» nel
  percorso: così i loro controlli restano intatti.

## 9. Procedura di attivazione (ogni fase con un via separato del titolare)

| Fase | Cosa | Chi |
|---|---|---|
| D | Migrazione 0155 sullo **staging**, poi in produzione (D1): **FATTA il 17/12/2026** su entrambi (verbali `GESTIONE_DEMO_RILASCIO/03_…` e `05_…`) | titolare |
| E | Deploy con `DEMO_PROMEMORIA_ATTIVO=1`, invii spenti, DRY RUN acceso. Sincronizzazione in sola lettura, controllo delle demo riconosciute. Prenotazione di prova con un indirizzo autorizzato (D5): si fissa `DEMO_PROMEMORIA_TITOLO_REGEX`, si guarda cosa registra Google **Pacchetto pronto il 17/12**: `GESTIONE_DEMO_RILASCIO/06_PACCHETTO_FASE_E.md` (batteria 165 script e build con le condizioni di Vercel: tutto ok) | titolare |
| F | Endpoint webhook in Resend → `https://app.omniaitalia.com/api/webhooks/resend-demo` (eventi `email.*` tranne opened/clicked) e `RESEND_DEMO_WEBHOOK_SECRET` su Vercel (D3). Facoltativo: Reports API (D4) | titolare |
| G | `DEMO_PROMEMORIA_INVII=1`; in console «IDENTIFICAZIONE VERIFICATA», invii attivi con «ATTIVA INVII REALI», DRY RUN spento, **solo destinatari autorizzati acceso**: invio di prova e prenotazione di prova reale fino ai quattro promemoria | titolare |
| H | Data «promemoria solo per prenotazioni create dal…», poi «solo destinatari autorizzati» spento con «ATTIVA INVII AI PROSPECT» | titolare |
| I | Eventuale disattivazione dei promemoria email nativi di Google sul calendario (a mano, dal titolare: il modulo non la fa) | titolare |

**Ritorno indietro**, dal più rapido:
1. Console → **arresto di emergenza** (effetto al giro successivo, entro un minuto).
2. Vercel → togliere `DEMO_PROMEMORIA_INVII` (nessun invio reale) o `DEMO_PROMEMORIA_ATTIVO` (il cron e il webhook non leggono
   nulla) e ridistribuire.
3. Togliere il cron da `vercel.json`. Le tabelle `demo_pm_*` possono restare: non sono lette da nient'altro.

## 10. Problemi aperti (bloccanti per la produzione)

1. **Migrazione 0155 mai eseguita** su un Postgres vero: la sintassi SQL e i trigger sono verificati solo per analogia nei test
   (archivio finto). **Applicata sullo staging il 17/12/2026** dal titolare nel SQL Editor (verbale
   `GESTIONE_DEMO_RILASCIO/03_VERBALE_STAGING_0155.md`): la verifica
   esterna in sola lettura è tutta «ok», i controlli interni 18/18 e la **prova dei trigger e dei permessi su Postgres vero
   45 ok, 0 falliti** (nessuna riga rimasta). **Risolto per lo staging**; per la produzione serve un pacchetto suo (sentinelle
   invertite) e una nuova autorizzazione: **applicata in produzione il 17/12/2026** dal titolare nel SQL Editor
   (`GESTIONE_DEMO_RILASCIO/05_VERBALE_PRODUZIONE_0155.md`): verifica esterna in sola lettura 15/15, tabelle vuote, tutto spento.
   **Problema chiuso.**
2. **Riconoscimento delle demo**: Google non ha un campo che identifichi gli eventi della pagina di prenotazione; il criterio è il
   titolo. Va fissato e verificato con una prenotazione reale (D5) prima di accendere gli invii (il modulo lo impone con
   «identificazione verificata»).
3. **Prova della conferma 01**: non è documentato che la Reports API registri la conferma della pagina di prenotazione. Se la
   prova reale non la mostra, la 01 resterà «evidenza di invio non disponibile» salvo evidenza allegata a mano.
4. **Privilegi Workspace** per la Reports API (D4): richiedono l'autorizzazione del titolare; senza, la ricerca automatica resta
   spenta.

## 11. Dichiarazione delle attività NON eseguite

- **Migrazione 0155 applicata sullo staging e in produzione** (17/12/2026, dal titolare nel SQL Editor; tabelle vuote, tutto
  spento, nessun codice online che le usi). Nessuna scrittura da parte di Claude su nessun database (solo letture di verifica):
  `.env.local` punta alla produzione e il modulo in locale non scrive.
- **Nessun deploy**, nessun push, nessun merge. Solo commit locali sul ramo `feature/gestione-demo`.
- **Nessuna variabile** aggiunta o modificata su Vercel.
- **Nessuna chiamata reale** a Google Calendar, alla Reports API o a Resend; **nessuna email inviata**, nemmeno di prova.
- **Nessuna prenotazione di prova**, nessun endpoint webhook creato in Resend, nessuna richiesta di privilegi Workspace.
- **Nessuna modifica** a: sistema di prenotazione Google Calendar, pagina pubblica e URL di prenotazione, pulsanti di omnia-ai.it,
  calendario, disponibilità, link Meet, annullamenti e riprogrammazioni, conferma automatica di Google, tracciamento delle demo
  esistente, webhook della newsletter.
- **Nessuna prova nel browser** della console contro dati veri: le pagine richiedono la migrazione (senza tabelle mostrano «schema
  assente») e in locale il database è quello di produzione.
- Fasi D–I non eseguite: attendono l'autorizzazione del titolare.

## 12. Prova che la prenotazione esistente non è cambiata

`git diff --name-only 32bf11d -- src/lib/omnia-ai-demo-link.ts src/lib/demo-calendario-sync.ts src/lib/demo-calendario-calcoli.ts
src/app/api/cron/omnia-ai-demo-sync/route.ts src/lib/newsletter/webhook.ts src/app/site-omnia-ai/api/webhooks/resend/route.ts
src/app/site-omnia-ai src/app/(ecommerce) src/components` → **vuoto** (verificato anche dal test, a ogni esecuzione).
