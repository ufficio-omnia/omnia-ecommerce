# Gestione Demo — Rapporto preliminare (Fase A)

Data: 17/12/2026. Ramo `feature/gestione-demo` (copia di lavoro `.claude/worktrees/gestione-demo`, partita da `origin/master` 32bf11d).
Nessuna modifica al calendario, alla pagina di prenotazione, ai pulsanti del sito, al database o alle variabili di Vercel.

## 1. Cosa esiste già (verificato nel codice)

| Elemento | Dove | Stato |
|---|---|---|
| Console amministrativa | `console.omniaitalia.com`, cartella `src/app/site-console/` | ONLINE. Accesso solo con magic link; ruolo `admin` riletto sul server in ogni pagina (`richiediAdminPagina`) e in ogni azione (`richiediAdminAzione`), sessione al massimo 12 ore. |
| Prenotazione delle demo | link `https://calendar.app.google/uCs53hNYmtynF9R59` (pagina «Programmazione appuntamenti» di Google), un solo punto nel codice: `src/lib/omnia-ai-demo-link.ts` | Il nuovo modulo **non lo tocca**. |
| Lettura del calendario | `src/lib/demo-calendario-sync.ts` (+ `demo-calendario-calcoli.ts`, `google-oauth.ts`) dentro il cron `/api/cron/omnia-ai-demo-sync` ogni 10 minuti | ACCESA in produzione dal 04/11. Sola lettura (`calendar.readonly`), `events.list` con `syncToken` proprio. Serve al tracciamento delle conversioni (sezione «DEMO e Google Ads»). |
| Credenziali Google | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_CALENDAR_REFRESH_TOKEN`, `GOOGLE_CALENDAR_ID` | Solo su Vercel (Production). **In locale non ci sono**: in locale il calendario vero non è leggibile. |
| Resend | `src/lib/email.ts` (transazionali), `src/lib/newsletter/posta.ts` (newsletter, con `Idempotency-Key`), webhook della newsletter `omnia-ai.it/api/webhooks/resend` con `RESEND_WEBHOOK_SECRET` (firma Svix) | Dominio `omniaitalia.com` verificato, mittente `noreply@omniaitalia.com`. In `.env.local` c'è la chiave **vera**: per questo il nuovo modulo in locale non invia mai (vedi §5). |
| Cron e scheduler | `vercel.json`: già presenti cron ogni 10 e ogni 15 minuti | Il piano Vercel è **Pro** (lo provano i cron sotto l'ora). Nessuna coda esistente riutilizzabile per invii a orario. |
| Database | Supabase; `.env.local` punta alla **produzione** | Il nuovo modulo in locale non scrive nulla sul database: le prove usano un archivio in memoria. Ultima migrazione numerata: 0154 (la 0151 è un buco lasciato da una rinumerazione); proposta per il modulo: **0155**, da confermare prima del rilascio. |
| Grafica delle email | `src/lib/newsletter/template.ts` | Logo ufficiale `https://omnia-ai.it/site-omnia-ai/logo.png`, colori, impaginazione a tabelle compatibile con Outlook, testo giustificato; recapiti già pubblicati: «Omnia Consulting SRLS · P.IVA 02957590819», `info@omniaitalia.com`, `omnia-ai.it`, Privacy. I promemoria riprendono questo stile senza modificare la newsletter. |

## 2. Fatti dalla documentazione ufficiale (letta il 17/12/2026)

**Google Calendar API** (reference Events, guida sync):
- Il link Meet è in `hangoutLink` e in `conferenceData.entryPoints[]` con `entryPointType = "video"` (`conferenceSolution.key.type = "hangoutsMeet"`).
- **Nessun campo documentato identifica un evento creato da una pagina di prenotazione** (`eventType` vale solo default, birthday, focusTime, fromGmail, outOfOffice, workingLocation). Le demo si riconoscono quindi dal titolo, come già fa la sincronizzazione esistente: il criterio va **confermato con una prenotazione di prova** prima di accendere gli invii (il modulo lo impone: vedi §4).
- Eventi cancellati: in sincronizzazione incrementale è garantito solo l'`id`. Token scaduto: risposta 410, si rifà la lettura completa.
- `attendees[].displayName` è facoltativo («if available»): il nome del prospect può mancare e non si inventa.

**Admin SDK Reports API** (attività del Calendario, `activities.list`):
- Esiste l'evento `notification_triggered` con i parametri `event_id`, `calendar_id`, `recipient_email`, `notification_message_id`, `notification_method`, `notification_type` (valori: `new_event`, `changed_event`, `cancelled_event`, `event_reminder`, …), `secs_in_advance`.
- Ambito: `https://www.googleapis.com/auth/admin.reports.audit.readonly`. La pagina dell'API non dice quale ruolo serve: in pratica i report di audit sono leggibili da un amministratore di Google Workspace con il privilegio «Report» (da verificare al momento dell'autorizzazione).
- Ritardo dei dati del Calendario: «decine di minuti, fino a un paio d'ore»; conservazione 6 mesi; Google avverte che «in rari casi» gli eventi possono non essere registrati.
- **Non è documentato** che la conferma della pagina di prenotazione venga registrata come `notification_triggered`: va provato con una prenotazione reale (Fase E).

**Resend**:
- `POST /emails` restituisce solo `id`. `Idempotency-Key` conservata **24 ore** (max 256 caratteri); stessa chiave e stesso contenuto = stessa risposta senza nuovo invio; contenuto diverso = 409 `invalid_idempotent_request`; richieste contemporanee = 409 `concurrent_idempotent_requests`.
- `GET /emails/{id}` restituisce `message_id` (il Message-ID RFC) e `last_event` (queued, sent, delivered, delivery_delayed, bounced, failed, suppressed, complained, …).
- Webhook: `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed`, `email.suppressed` (+ opened/clicked, che qui non servono). Il `data` contiene `email_id`, `message_id`, `tags`. Firma Svix con segreto **diverso per ogni endpoint**; i tentativi ripetuti hanno lo stesso `svix-id`; l'ordine di arrivo **non è garantito**; ripetizioni per circa 32 ore.
- Limite: 10 richieste al secondo per tutto il team.

**Vercel Cron (piano Pro)**: intervallo minimo **un minuto**, precisione al minuto («entro il minuto indicato»); consegna «best effort»: una chiamata può saltare o arrivare due volte, non viene ripetuta se fallisce, possono sovrapporsi due esecuzioni (serve un blocco). Nessun costo a parte: ogni giro è un'invocazione di funzione.

## 3. Architettura proposta

Modulo indipendente `src/lib/demo-promemoria/` con tabelle proprie (`demo_pm_*`): **non modifica** la sincronizzazione del tracciamento, le sue tabelle, il webhook della newsletter né le email esistenti.

1. **Lettura del calendario, solo lettura**: riusa le stesse credenziali (`calendar.readonly`) con un proprio `syncToken`; nessuna chiamata di scrittura esiste nel codice del modulo (lo verifica un test che cerca metodi diversi da GET verso Google).
2. **Pianificazione**: per ogni demo e per ogni sua *versione* (orario, link Meet, destinatario) quattro righe di promemoria con stato; la conferma Google è una quinta riga «gestita da Google», mai inviata da OMNIA.
3. **Cron ogni minuto** `/api/cron/demo-promemoria` (stesso `CRON_SECRET`), con blocco nel database: sincronizzazione incrementale, poi invio dei promemoria dovuti. Prima di ogni invio rilegge l'evento (`events.get`) e confronta stato, orario, destinatario e link.
4. **Invio con Resend**: chiave di idempotenza fissa per comunicazione, contenuto congelato al momento della riserva, tag `categoria=demo_promemoria` e `comunicazione=<id>`. Il doppio invio è impedito anche oltre le 24 ore della chiave: la riga passa di stato con una scrittura condizionata e non torna mai indietro.
5. **Webhook dedicato** `https://app.omniaitalia.com/api/webhooks/resend-demo` con un **segreto proprio** (`RESEND_DEMO_WEBHOOK_SECRET`): ignora le email non del modulo; eventi doppi (stesso `svix-id`) registrati una volta; eventi fuori ordine non fanno tornare indietro lo stato.
6. **Registro delle evidenze** solo-aggiunte (trigger che vieta modifiche e cancellazioni, salvo la procedura di conservazione), con fonte e livello di ogni prova; file caricati a mano in un bucket privato con impronta SHA-256, autore e data.
7. **Console «Gestione Demo»**: Dashboard, Prenotazioni (con scheda e timeline delle 5 comunicazioni), Registro comunicazioni, Impostazioni, Diagnostica; esportazione PDF e CSV.

## 4. Sicurezza degli invii (tutto spento in partenza)

Un promemoria parte davvero solo se TUTTE queste condizioni sono vere:
- variabile `DEMO_PROMEMORIA_INVII=1` sul deploy e chiave Resend presente;
- ambiente Vercel `production` o `preview` (in locale: **mai**, sempre simulato);
- in console: modulo attivo, invii attivi, DRY RUN spento, arresto di emergenza spento;
- in console: «identificazione delle demo verificata» confermata dal titolare dopo la prenotazione di prova;
- destinatario nell'elenco autorizzato (`DEMO_PROMEMORIA_DESTINATARI_PROVA`) finché è attiva la modalità «solo destinatari autorizzati» (attiva per impostazione predefinita; sulle anteprime vale sempre).

## 5. Autorizzazioni e decisioni che servono dal titolare

| # | Cosa | Perché |
|---|---|---|
| D1 | Applicare la migrazione 0155 (prima allo staging, poi alla produzione) | Il modulo non funziona senza; non la applico io. |
| D2 | Cron ogni minuto su Vercel (`* * * * *`) | Necessario per la precisione del promemoria dei 15 minuti. Costo: circa 43.200 invocazioni al mese, comprese nel piano Pro; a modulo spento il giro termina senza leggere il database. |
| D3 | Endpoint webhook in Resend + `RESEND_DEMO_WEBHOOK_SECRET` su Vercel | Per sapere consegne e rimbalzi. |
| D4 | **Privilegi amministrativi Google Workspace** per la Reports API (nuovo refresh token `GOOGLE_REPORTS_REFRESH_TOKEN` con ambito `admin.reports.audit.readonly`) | Unico modo automatico per cercare una prova della conferma inviata da Google. Facoltativo: senza, la prova si allega a mano (file .eml, esportazione del log, schermata della Console di amministrazione). |
| D5 | Prenotazione di prova sul calendario reale con un indirizzo autorizzato | Per fissare il criterio di riconoscimento delle demo e verificare cosa registra Google. |
| D6 | Deploy, accensione, disattivazione dei promemoria nativi | Fasi F–H, ciascuna con un via separato. |

## 6. Rischi e limiti rilevati

- **Conferma Google**: non è documentato che la Reports API registri la conferma della pagina di prenotazione. Se la prova con prenotazione reale non la mostra, il requisito «cinque comunicazioni verificabili» **non sarà soddisfacibile automaticamente** con il sistema attuale; resterebbe solo l'evidenza allegata a mano.
- **Ritardo Google**: i dati di audit arrivano dopo decine di minuti o qualche ora: l'evidenza della conferma non sarà mai immediata.
- **Precisione**: il cron Vercel non è garantito al secondo e può saltare un giro: ogni promemoria ha una finestra di tolleranza (24 h: 60 min; 12 h: 30 min; 3 h: 15 min; 15 min: 5 min); oltre la finestra non parte e viene registrato «non inviato, orario superato».
- **Ora legale**: gli intervalli sono assoluti (24 ore = 24 ore reali). Nella notte del cambio d'ora un promemoria «24 ore prima» può cadere due giorni di calendario prima: l'oggetto dice «domani» solo quando l'appuntamento è davvero il giorno dopo, altrimenti indica la data.
- **Nome del prospect**: Google lo fornisce solo «se disponibile»; senza nome la mail apre con «Buongiorno».
- **Doppioni nel passaggio**: le prenotazioni già esistenti potrebbero ricevere sia i promemoria Google sia quelli OMNIA; il modulo ha un'impostazione «promemoria solo per prenotazioni create dal…» per evitarlo.
- **Database di sviluppo = produzione**: in locale non si scrive; le prove sono con archivio in memoria e servizi finti.

## 7. Costi stimati

Vercel: nessun costo aggiuntivo atteso (invocazioni e CPU minime, comprese nel Pro). Resend: al massimo 4 email per demo, trascurabile rispetto al piano. Google Calendar API e Reports API: gratuite entro le quote. Supabase: poche righe per demo.
