import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "30mb",
    },
  },
  // exceljs (piano di lavoro) resta fuori dal bundle: usa stream e zip di Node e non va impacchettato.
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas", "sharp", "exceljs"],
  // src/lib/prompts.ts legge prompts/*.md e src/lib/org-chart.ts legge i
  // font in src/assets/fonts/ con fs.readFileSync a runtime: un percorso
  // costruito con process.cwd() non viene tracciato automaticamente dal
  // build Vercel, quindi va incluso esplicitamente nel bundle serverless —
  // senza, i font mancano in produzione (bug osservato in pratica: nessun
  // errore, ma il font non risolvibile fa disegnare a librsvg riquadri
  // vuoti al posto del testo, vedi org-chart.ts).
  // legal/*.md (Allegato A, condizioni v2) si leggono con fs a runtime: stessa ragione.
  outputFileTracingIncludes: {
    "/**": ["./prompts/**", "./src/assets/fonts/**", "./legal/**"],
    // FASE 08 BIS: il foglio di stile del sito servito SOLO all'anteprima della console (route letta con fs a runtime): senza questa
    // riga su Vercel il file non sarebbe nel bundle e l'anteprima comparirebbe senza stile.
    "/site-console/anteprima-seo-stile": ["./src/app/site-omnia-ai/omnia-ai.css"],
    // FASE 09 TER: il logo UFFICIALE applicato dal codice alle immagini del Visual Design (letto con fs nelle azioni della console)
    // Gestione Demo: il logo di OMNIA AI nella testata del PDF «Registro comunicazioni – Demo OMNIA AI» (letto con fs nella route)
    "/site-console/**": ["./public/omnia-logo.png", "./public/site-omnia-ai/logo.png"],
  },
  // Next ammette un solo favicon.ico, al livello più alto di app/ (quindi
  // src/app/favicon.ico, quello dell'e-commerce), condiviso da tutti i
  // domini: senza questa regola omnia-ai.it serviva l'icona dell'e-commerce
  // su /favicon.ico — l'URL che i browser richiedono da soli per le pagine
  // senza <head>, come sitemap.xml e robots.txt — e la dichiarava per prima
  // nel proprio <head>. Solo per l'host omnia-ai.it la richiesta viene
  // deviata sul file di OMNIA AI; per ogni altro host non cambia nulla.
  // beforeFiles: va valutata prima delle rotte dell'app, dove vive
  // /favicon.ico. Il proxy non passa da qui (il suo matcher esclude
  // favicon.ico), quindi l'host va riconosciuto in questa regola.
  // www.omnia-ai.it è incluso per coerenza con ZONE_HOSTS in
  // src/lib/zone.ts, anche se oggi fa già un 308 verso l'apex.
  // Intestazioni solo per l'host della console. X-Robots-Tag copre ogni
  // risposta, anche gli asset che il matcher del proxy non intercetta e le
  // pagine di errore: la console non deve mai finire in un indice, nemmeno se
  // qualcuno ne diffondesse un URL (robots.txt da solo non impedisce
  // l'indicizzazione di un URL già noto). Le altre tre limitano l'incorniciamento
  // in altre pagine, la fuga dell'URL nel Referer e lo sniffing dei tipi.
  //
  // Intestazioni di sicurezza anche per i due siti pubblici (omnia-ai.it e app.omniaitalia.com), in una
  // regola per tutti gli host, messa PRIMA: se due regole impostano la stessa intestazione vince l'ultima
  // (documentazione di Next, «Header Overriding Behavior»), quindi la console tiene le sue, più severe.
  //   X-Frame-Options SAMEORIGIN: nessun altro sito può incorniciare le nostre pagine (clickjacking: pulsanti
  //     nascosti sopra il login o il pagamento); SAMEORIGIN e non DENY perché le nostre pagine possono
  //     incorniciarsi tra loro. Oggi l'app non usa iframe.
  //   X-Content-Type-Options nosniff: il browser non «indovina» il tipo di un file.
  //   Referrer-Policy strict-origin-when-cross-origin: verso altri siti esce solo il dominio, mai il percorso
  //     (indirizzi di gare, account); dentro il sito non cambia nulla.
  // HSTS lo aggiunge già Vercel. La Content-Security-Policy NON c'è di proposito: va tarata sul codice che il
  // sito carica davvero (Stripe, Turnstile, font) e fatta male può bloccare un pagamento.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "console.omniaitalia.com" }],
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      // Eccezione minima (FASE 08, sezione SEO & GEO): l'anteprima dei contenuti si mostra in un iframe DENTRO la console. Solo queste
      // pagine passano a SAMEORIGIN (le può incorniciare solo la console stessa, mai un altro sito); tutto il resto della console resta DENY.
      // Messa dopo la regola della console: a parità di intestazione vince l'ultima.
      {
        source: "/anteprima-seo/:path*",
        has: [{ type: "host", value: "console.omniaitalia.com" }],
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/favicon.ico",
          has: [{ type: "host", value: "(?:www\\.)?omnia-ai\\.it" }],
          destination: "/site-omnia-ai/favicon.ico",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
