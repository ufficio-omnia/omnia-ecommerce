// La REGIA GRAFICA della copertina (richiesta dell'utente, 15/12/2026: «copertine ancora più top graficamente», con una copertina di riferimento).
// Regole pure, senza rete. Prima la copertina era una sola scena a tutta pagina, schiarita al centro, con gli angoli «vuoti» per i loghi: corretta ma
// povera. Adesso è IMPAGINATA come la copertina di un annual report: più scene della gara, superfici che le tagliano e le legano (nastri, lastre, archi…),
// una fascia scura per il titolo, un'icona del servizio, il profilo del territorio, e due campi chiari che fanno parte del disegno e accolgono i loghi.
//
// Chi decide cosa:
//   - COSA si vede (le scene, il territorio, l'icona, i colori) lo scrive il modello che legge il disciplinare (copertina-lettura-calcoli.ts);
//   - COME si impagina lo decide il codice: ogni generazione dello stesso stile usa un'impaginazione diversa (scegliImpianto), così le copertine di una gara
//     sono davvero alternative e due gare diverse non partono dalla stessa;
//   - i loghi li applica il codice, originali (copertina-loghi.ts): il modello lascia liberi i due campi e non disegna marchi.
// Il testo per il modello d'immagini è in inglese (il lessico grafico è più preciso e le prove del 15/12/2026 sono state fatte così); i testi che finiscono
// sulla pagina sono in italiano, tra virgolette, esatti.

import type { Settore } from "@/lib/gara-settore";
import type { DatiCopertina, Stile } from "@/lib/copertina-relazione-calcoli";

// ───── Le scene della gara ─────

export type SceneCopertina = {
  // il soggetto principale: il servizio della gara nel suo luogo vero, visto da vicino
  principale: string;
  // l'architettura o il luogo dell'ente, con il territorio
  secondaria: string;
  // i profili del territorio per lo skyline in basso (null se il documento non permette di riconoscerlo)
  orizzonte: string | null;
  // il piccolo simbolo del servizio nel filetto sotto il titolo
  icona: string;
  // i colori, il primo è quello scuro della fascia del titolo
  palette: string;
};

export const ICONA_PREDEFINITA = "simple emblem of quality and care (a ribbon rosette)";
export const PALETTE_PREDEFINITA = "deep navy, azure, silver, white";

// Se la lettura non ha dato una scena (non dovrebbe succedere) si ripiega sul genere di servizio
export const SCENE_PER_SETTORE: Record<Settore | "nessuno", SceneCopertina> = {
  pulizie: {
    principale: "a spotless, bright public interior with a mirror-polished floor reflecting large windows; in the foreground a professional cleaning trolley with colour-coded buckets and microfibre cloths",
    secondaria: "a contemporary Italian public building of glass and light stone under a clear blue sky, tidy forecourt and greenery",
    orizzonte: null,
    icona: "bucket, brush and sparkles",
    palette: "deep royal blue, azure, silver, white",
  },
  ristorazione_collettiva: {
    principale: "a close, appetising view of fresh balanced dishes on a bright canteen counter, crisp vegetables, steam and natural light; stainless steel professional kitchen in the background",
    secondaria: "a bright modern school or hospital canteen hall with large windows and neatly set tables",
    orizzonte: null,
    icona: "cloche and leaf",
    palette: "deep green, fresh lime, warm cream, white",
  },
  altro: {
    principale: "the real working environment of the service, seen close, bright and impeccably organised, professional equipment in the foreground",
    secondaria: "a contemporary Italian public building of glass and light stone under a clear blue sky",
    orizzonte: null,
    icona: ICONA_PREDEFINITA,
    palette: PALETTE_PREDEFINITA,
  },
  nessuno: {
    principale: "the real working environment of the service, seen close, bright and impeccably organised, professional equipment in the foreground",
    secondaria: "a contemporary Italian public building of glass and light stone under a clear blue sky",
    orizzonte: null,
    icona: ICONA_PREDEFINITA,
    palette: PALETTE_PREDEFINITA,
  },
};

// ───── Le impaginazioni ─────

// `tecnica`: di che cosa è fatta l'immagine (solo lo stile stilizzato: il realistico è fotografia). Va detta per prima e ripetuta: le scene scritte da chi legge
// il disciplinare parlano di luce e inquadratura come una foto, e nella prima prova del 15/12/2026 gli «stilizzati» erano quasi fotografie, tutti con i nastri.
export type Impianto = { nome: string; tecnica?: string; descrizione: string };

export const IMPIANTI: Record<Stile, Impianto[]> = {
  realistico: [
    {
      nome: "nastri",
      descrizione: `The two photographs are cut and connected by large flowing sculpted RIBBONS sweeping across the page in elegant S-curves: the dominant deep colour, its luminous lighter tone, brushed metal and pearl-white satin, with fine metallic edges, soft shadows and real depth. The SECONDARY photograph opens in the upper right; the HERO photograph fills the lower left, large and close. In the middle the deep ribbon widens into a smooth band, dark at the top and fading to luminous white below.`,
    },
    {
      nome: "lastre",
      descrizione: `An ARCHITECTURAL composition of large crisp angled PLANES, like sheets of tinted glass and brushed metal leaning against each other, with thin bright edges, precise soft shadows and subtle transparency. The HERO photograph fills a very large angled window in the lower half, reaching the left and bottom edges; the SECONDARY photograph fills a tall angled window in the upper right. Between them a broad plane of the dominant deep colour crosses the page, dark at the top and turning into a luminous white glass plane below. Straight, confident lines only, no curves; the photographs stay large and the planes few, so the page is bold and uncluttered.`,
    },
    {
      nome: "grande-scena",
      descrizione: `One spectacular CINEMATIC panorama: the HERO scene is a single immersive wide-angle photograph filling the whole lower half of the page edge to edge, with strong perspective and glossy reflections; at the top it dissolves seamlessly, through light and atmosphere, into the SECONDARY scene in the upper right. A deep translucent veil of the dominant colour descends from the upper middle, dark behind the title and melting into a soft luminous white haze behind the subject lines. Two or three razor-thin arcs of light cross the page and give it rhythm.`,
    },
    {
      nome: "archi",
      descrizione: `A composition of monumental CONCENTRIC ARCS, like the cross-section of a great circular architecture: wide polished rings in the dominant deep colour, its lighter tone, brushed metal and white, with fine edges and deep soft shadows, centred beyond the left edge of the page. The HERO photograph fills the largest circular segment in the lower left; the SECONDARY photograph fills a sweeping arc segment in the upper right. The ring between them becomes a broad smooth band, dark at the top and luminous white below.`,
    },
  ],
  stilizzato: [
    {
      nome: "isometrico",
      tecnica: "a premium 3D ISOMETRIC MINIATURE render: tiny architectural dioramas seen from high above at 45 degrees, clean toy-like geometry, rounded edges, smooth matte and glossy materials, soft studio light, delicate contact shadows",
      descrizione: `One large floating ISOMETRIC DIORAMA dominates the lower half of the page, slightly to the left: the HERO place as a precious scale model, cut open like a doll's house so that the interior is visible, full of tiny charming details of the service. A smaller floating diorama in the upper right shows the SECONDARY place with its landscape in miniature. Slim elegant walkways and small floating platforms connect them. The background is a perfectly smooth seamless studio backdrop, with no ribbons: the dominant deep colour across the upper middle of the page, behind the title, melting into luminous white around it and below.`,
    },
    {
      nome: "carta",
      tecnica: "a hand-crafted LAYERED PAPER-CUT artwork: everything is made of cut sheets of coloured premium paper, with visible sheet edges, fine paper grain, stacked depth and soft drop shadows, simplified shapes, tone-on-tone colours and a few metallic foil accents",
      descrizione: `A deep paper theatre: many layers of cut paper frame the page from its edges towards the middle, like looking into a sculpted shadow box. The SECONDARY place with its landscape is built plane after plane in the upper right; the HERO scene, larger and richer, rises from the lower left and the bottom edge, with tools and objects as crisp paper silhouettes in the foreground. In the middle one wide smooth sheet of the dominant deep colour, with a gently torn lower edge, carries the title; under it lies a clean white sheet.`,
    },
    {
      nome: "editoriale",
      tecnica: "a bold contemporary FLAT VECTOR EDITORIAL ILLUSTRATION: simplified geometric shapes, crisp edges, large areas of pure colour, a limited palette, subtle grain gradients and long elegant shadows, like the illustrated cover of an international design magazine",
      descrizione: `A MODULAR GEOMETRIC MOSAIC in the tradition of Swiss graphic design: the page is built on a strict grid of large squares, quarter circles and half circles in the dominant deep colour, its lighter tone, one bright accent and white. The SECONDARY place is illustrated inside the large shapes of the upper right; the HERO scene, big and simplified, fills the large shapes of the lower left, with oversized tools of the service as iconic forms. No ribbons, no waves. In the middle a full-width solid block of the dominant deep colour carries the title, and a clean white block below it carries the subject lines.`,
    },
  ],
};

// Un numero stabile da un testo (per far partire gare diverse da impaginazioni diverse)
function numeroDa(testo: string): number {
  let n = 0;
  for (const c of testo) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return n;
}

// L'impaginazione di questa generazione: la partenza dipende dalla gara, poi si va avanti di una a ogni copertina dello stesso stile già fatta. Dentro la
// stessa gara non si ripete finché non sono state usate tutte (al massimo 3 generazioni per stile: sempre diverse).
export function scegliImpianto(stile: Stile, garaId: string, giaFatte: number): Impianto {
  const elenco = IMPIANTI[stile];
  const passo = Number.isFinite(giaFatte) && giaFatte > 0 ? Math.floor(giaFatte) : 0;
  return elenco[(numeroDa(garaId) + passo) % elenco.length];
}

// ───── Il comando per il modello d'immagini ─────

// Nel comando i testi della pagina stanno tra virgolette doppie: quelle dentro il testo (rare) diventano virgolette basse, che non chiudono la citazione
const traVirgolette = (testo: string) => `"${testo.replace(/["“”]/g, (c, i: number, t: string) => (i === 0 || /\s/.test(t[i - 1]) ? "«" : "»"))}"`;

// Sulla pagina i due testi sono in maiuscolo: si danno già così, perché «scrivi esattamente» e «in maiuscolo» insieme sono ambigui (nella prova del
// 15/12/2026 un sottotitolo su quattro era uscito in minuscolo)
const maiuscolo = (testo: string) => testo.toLocaleUpperCase("it-IT");

// Il titolo corto va su due righe impilate e pareggiate («RELAZIONE» sopra, «TECNICA» sotto, come nella copertina di riferimento dell'utente): su una riga sola
// resta più piccolo e ha meno forza. Un titolo lungo lo spezza il modello, pareggiando le righe.
export function righeTitolo(titolo: string): string {
  const parole = titolo.split(" ");
  if (parole.length < 2 || titolo.length > 34) return `on two to four balanced lines: ${traVirgolette(titolo)}`;
  let taglio = 1;
  const lungo = (i: number) => Math.max(parole.slice(0, i).join(" ").length, parole.slice(i).join(" ").length);
  for (let i = 2; i < parole.length; i++) if (lungo(i) < lungo(taglio)) taglio = i;
  return `stacked on TWO lines, as large as the margins allow, so that it dominates the page: first line ${traVirgolette(parole.slice(0, taglio).join(" "))}, second line ${traVirgolette(parole.slice(taglio).join(" "))}`;
}

export function promptRegia(dati: DatiCopertina, impianto: Impianto, riga: string): string {
  const tecnica = impianto.tecnica ?? null;
  const scene = dati.direzione?.scene ?? SCENE_PER_SETTORE[dati.settore ?? "nessuno"];
  const tipo = dati.direzione?.tipoServizio || "";
  // i campi dei loghi sono parte del disegno, mai un riquadro (decisione dell'utente del 12/11/2026): lo stesso posto in tutte le impaginazioni
  const campi = [
    dati.logoStazione ? "TOP-LEFT corner, about 0-46% of the width and 0-26% of the height: a broad, generous, luminous white field" : null,
    dati.logoCliente ? "BOTTOM-RIGHT corner, about 50-100% of the width and 67-94% of the height: a very broad, generous, luminous white field" : null,
  ].filter((c): c is string => c !== null);

  const righe: (string | null)[] = [
    `Design a finished, print-ready A4 PORTRAIT COVER${tecnica ? ", entirely ILLUSTRATED," : ""} for the technical proposal of an Italian public tender. It must look like the work of a top corporate design studio: the cover of a premium annual report or of a high-end infrastructure brochure. Full bleed: no page border, no mockup, no white margins around the page.`,
    tecnica ? `\nMEDIUM, for every single element of the page: ${tecnica}. It is NOT a photograph and must never look like one: no photographic textures, no realistic camera look.` : null,
    "",
    `THE TENDER: ${dati.titolo}.${tipo ? ` Service: ${tipo}.` : ""}${dati.direzione?.luoghi.length ? ` Places and activities in the tender documents: ${dati.direzione.luoghi.join("; ")}.` : ""}${dati.direzione?.territorio ? ` Territory: ${dati.direzione.territorio}.` : ""} The cover must be unmistakably about THIS tender.`,
    "",
    tecnica
      ? "SUBJECTS (what to depict; where the notes mention camera, light or focus, translate them into the medium above): rich in meaningful detail, vivid clean colours, museum-quality craftsmanship, never generic clip-art, never washed-out."
      : "IMAGES: crisp, photorealistic, high-end commercial photography: bright natural light, vivid clean colours, razor-sharp detail, glossy reflections, professional retouching, one coherent colour grading across the whole page. Never a washed-out, foggy or faded picture.",
    `- HERO scene: ${scene.principale}`,
    `- SECONDARY scene: ${scene.secondaria}`,
    "",
    `COMPOSITION, rich, layered and dynamic: ${impianto.descrizione}`,
    scene.orizzonte ? `BOTTOM EDGE: within the last 5% of the height only, a delicate, very low, pale tone-on-tone silhouette of ${scene.orizzonte}, very subtle.` : null,
    "",
    campi.length
      ? `CLEAN LOGO FIELD${campi.length === 2 ? "S" : ""}, an integral part of the composition, shaped by its own surfaces: ${campi.join("; ")}. Keep ${campi.length === 2 ? "them" : "it"} COMPLETELY EMPTY, smooth and bright (${campi.length === 2 ? "the real logos are" : "the real logo is"} placed there later): no objects, no text, no symbols, no placeholder, no line crossing, no texture, no dark shadow, and never a rectangle, box or frame.`
      : "No logo will be placed on the page: let the composition reach every corner.",
    "",
    // i testi sempre dritti: nella prima prova l'impaginazione ad archi aveva incurvato il titolo
    "TYPOGRAPHY, centred, refined and powerful, perfectly legible, with generous margins (at least 8% of the width on each side). Every line sits on a perfectly STRAIGHT HORIZONTAL baseline, all letters upright and of equal height: never curved, arched, warped, tilted or in perspective, even when the surfaces behind are curved. The title never touches or leaves its dark band:",
    `- Main title, very large, elegant high-contrast serif capitals, pure white on the dark part of the central band, with subtle depth, ${righeTitolo(maiuscolo(dati.titoloPrincipale))}`,
    `- Below it, a thin horizontal hairline interrupted at its centre by one small elegant white icon: ${scene.icona}.`,
    `- Below, the subject of the tender in semi-bold serif capitals, very dark tone of the dominant colour on the luminous white part of the band, centred over balanced lines, clearly smaller than the title: ${traVirgolette(maiuscolo(riga))}`,
    // senza CIG non lo si nomina: sarebbe un invito a inventarne uno
    `Write these two texts EXACTLY as given, all in capital letters, letter by letter, in Italian, with every accent${dati.cig ? ", every character of the CIG code" : ""} and every punctuation mark: do not translate, shorten, correct or repeat them. Break long lines only between words. No other text anywhere on the page.`,
    "",
    `COLOURS: ${scene.palette}.${dati.coloriLoghi.length ? ` They must harmonise with the colours of the logos that will be placed later (${dati.coloriLoghi.join(", ")}).` : ""}`,
    "STRICT: no logos, emblems, coats of arms, brand names, flags, signs, licence plates, displays, labels, numbers or lettering on buildings, vehicles or objects. No people with recognisable faces (better no people at all). Nothing dirty, broken or disordered.",
  ];
  return righe.filter((r, i, tutte): r is string => r !== null && !(r === "" && (tutte[i - 1] === "" || tutte[i - 1] === undefined))).join("\n");
}
