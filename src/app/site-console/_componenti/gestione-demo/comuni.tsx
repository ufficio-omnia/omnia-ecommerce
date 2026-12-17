import Link from "next/link";
import type { ReactNode } from "react";
import type { Configurazione, Lettura } from "@/lib/console/gestione-demo";
import { ETICHETTA_STATO_BREVE, statoDichiarato, tonoDichiarato } from "@/lib/demo-promemoria/presentazione";
import type { Comunicazione, Impostazioni } from "@/lib/demo-promemoria/tipi";
import { Badge } from "../elementi";

// Gestione Demo — testata comune con le cinque sezioni e la fascia di stato (modulo, invii, DRY RUN, arresto di emergenza): chi apre una
// qualunque pagina vede subito se le email partono davvero.

export type SezioneGestioneDemo = "cruscotto" | "prenotazioni" | "registro" | "impostazioni" | "diagnostica";

const SEZIONI: { id: SezioneGestioneDemo; etichetta: string; href: string }[] = [
  { id: "cruscotto", etichetta: "Dashboard", href: "/gestione-demo" },
  { id: "prenotazioni", etichetta: "Prenotazioni", href: "/gestione-demo/prenotazioni" },
  { id: "registro", etichetta: "Registro comunicazioni", href: "/gestione-demo/registro" },
  { id: "impostazioni", etichetta: "Impostazioni", href: "/gestione-demo/impostazioni" },
  { id: "diagnostica", etichetta: "Diagnostica", href: "/gestione-demo/diagnostica" },
];

export function TestataGestioneDemo({ attiva, sottotitolo, azioni }: { attiva: SezioneGestioneDemo; sottotitolo: string; azioni?: ReactNode }) {
  return (
    <>
      <div className="cn-testata">
        <div>
          <h1>Gestione Demo</h1>
          <p>{sottotitolo}</p>
        </div>
        {azioni}
      </div>
      <nav className="cn-schede" aria-label="Sezioni della Gestione Demo">
        <ul>
          {SEZIONI.map((s) => (
            <li key={s.id} className="cn-scheda">
              {s.id === attiva ? (
                <span aria-current="page">{s.etichetta}</span>
              ) : (
                <Link href={s.href} prefetch={false}>
                  {s.etichetta}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

export function FasciaStato({ imp, conf }: { imp: Impostazioni; conf: Configurazione }) {
  const reali = imp.moduloAttivo && imp.inviiAttivi && !imp.dryRun && !imp.arrestoEmergenza && imp.identificazioneVerificata && conf.invioReale.possibile;
  return (
    <div className="cn-gd-fascia" role="status">
      {imp.arrestoEmergenza && <Badge tono="errore">ARRESTO DI EMERGENZA ATTIVO</Badge>}
      <Badge tono={conf.deployAttivo ? "ok" : "neutro"}>deploy {conf.deployAttivo ? "acceso" : "spento"}</Badge>
      <Badge tono={imp.moduloAttivo ? "ok" : "neutro"}>modulo {imp.moduloAttivo ? "attivo" : "spento"}</Badge>
      {imp.dryRun ? <Badge tono="avviso">DRY RUN</Badge> : <Badge tono={imp.inviiAttivi ? "accento" : "neutro"}>invii {imp.inviiAttivi ? "attivi" : "spenti"}</Badge>}
      {reali ? <Badge tono="accento">{imp.soloDestinatariAutorizzati ? "invii reali solo agli indirizzi autorizzati" : "INVII REALI AI PROSPECT"}</Badge> : <Badge>nessuna email reale verso i prospect</Badge>}
      <span className="cn-gd-ambiente">ambiente: {conf.ambiente}</span>
    </div>
  );
}

export function EsitoLettura({ lettura }: { lettura: Exclude<Lettura<unknown>, { stato: "ok" }> }) {
  if (lettura.stato === "schema_assente") {
    return (
      <p className="cn-esito avviso" role="status">
        Le tabelle della Gestione Demo non esistono ancora nel database: va eseguita la migrazione 0155 (solo con l&apos;autorizzazione del titolare). Finché non ci sono il modulo non legge il calendario e non invia nulla.
      </p>
    );
  }
  return (
    <p className="cn-esito errore" role="alert">
      {lettura.messaggio}
    </p>
  );
}

// Un pallino per ciascuna delle cinque comunicazioni (elenco prenotazioni).
export function PallinoComunicazione({ numero, c }: { numero: string; c: Comunicazione | null }) {
  if (!c) return <span className="cn-gd-pallino" title={`${numero}: non registrata`}>{numero}</span>;
  return (
    <span className={`cn-gd-pallino ${tonoDichiarato(c)}`} title={`${numero}: ${statoDichiarato(c)}`}>
      {numero} <small>{c.tipo === "conferma_google" ? (c.livelloEvidenza === "nessuna" ? "Google" : "Google ✓") : ETICHETTA_STATO_BREVE[c.stato]}</small>
    </span>
  );
}
