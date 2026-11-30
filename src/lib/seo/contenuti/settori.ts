import type { ContenutoPagina } from "../registro-tipi";

// /settori — indice dell'Industry Hub. Le schede dei settori le compone il componente dalle pagine figlie VISIBILI del registro: un settore
// non pubblicato non compare. La tabella comparativa riassume le pagine dei settori (stesse affermazioni, nessuna nuova) e cita solo norme
// già nelle loro fonti. Gli altri settori sono quelli della FAQ della home (manutenzioni, elisuperfici); la ristorazione collettiva resta
// fuori finché i servizi dedicati non sono disponibili (OMNIA FOOD MENU «sta arrivando»).
export const contenuto: ContenutoPagina = {
  occhiello: "Settori",
  sottotitolo:
    "OMNIA AI è una specializzazione verticale: le gare di soft e hard facility management. Ogni settore ha i suoi criteri ricorrenti, le sue norme e i suoi errori tipici: qui trovi una pagina per ciascuno.",
  blocchi: [
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Perché una pagina per ogni settore",
      paragrafi: [
        "Una gara di pulizia e una di vigilanza condividono il Codice dei contratti, ma non il modo in cui una commissione valuta l'offerta tecnica: cambiano l'organizzazione del servizio, il personale, le norme di settore, gli indicatori di qualità. Per questo non esiste un'offerta tecnica «universale», e diffidiamo dei testi che vanno bene per tutto.",
      ],
    },
    {
      tipo: "tabella",
      natura: "normativa",
      titolo: "I settori a confronto",
      intro: "In sintesi, cosa pesa di più nelle relazioni tecniche di ciascun settore. È una lettura di prassi: per ogni gara fanno fede il disciplinare e il capitolato.",
      intestazioni: ["Settore", "Cosa la commissione guarda per primo", "Norme da conoscere", "Errore tipico nella relazione"],
      righe: [
        ["Pulizie e sanificazione", "Organizzazione per aree omogenee, monte ore, controllo qualità", "CAM pulizie (DM 51/2021), UNI EN 13549, art. 57 del Codice", "Monte ore e organico che non reggono il confronto con l'offerta economica"],
        ["Facility management", "Governo del contratto e coordinamento tra servizi", "Art. 11 del Codice (contratti collettivi), UNI EN ISO 41001", "Capitoli dei singoli servizi senza una regia comune"],
        ["Portierato e vigilanza", "Presidi, turni, sostituzioni, procedure di emergenza", "Art. 134 TULPS, D.M. 269/2010", "Attribuire al portierato compiti che richiedono la licenza"],
        ["Facchinaggio", "Pianificazione degli interventi e tempi di risposta", "D.M. 221/2003 (imprese di facchinaggio)", "Squadre e mezzi dichiarati che l'impresa non ha davvero"],
        ["Ausiliariato", "Mansioni, fasce orarie, integrazione con il personale dell'ente", "Clausola sociale (art. 57), contratto collettivo applicato", "Trattarlo come un appalto di pulizia"],
      ],
    },
    {
      tipo: "riquadro",
      natura: "professionale",
      titolo: "Altri settori",
      variante: "nota",
      paragrafi: [
        "Lavoriamo anche su gare di manutenzione edile, idrica ed elettrica e di gestione e manutenzione di elisuperfici. La relazione tecnica si genera anche per gare di altri settori, ma senza lo stesso livello di specializzazione. Ambiti come la ristorazione collettiva saranno descritti qui quando i servizi dedicati saranno disponibili.",
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Il tuo settore non è in elenco?",
      testo: "Raccontaci la gara a cui stai lavorando: in demo valutiamo insieme se OMNIA AI fa al caso tuo.",
      azioni: ["demo", "contatti"],
    },
  ],
};
