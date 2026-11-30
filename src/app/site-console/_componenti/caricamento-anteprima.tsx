"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { confermaCaricamentoAnteprima, preparaCaricamentoAnteprima } from "../azioni/anteprima-gratuita";

// Sostituzione del PDF dell'anteprima gratuita. Il file va dal browser direttamente su Supabase
// (con un permesso firmato creato dal server per un solo percorso), perché supera il limite di
// dimensione di una richiesta al server; poi il server lo controlla e lo pubblica.
export default function CaricamentoAnteprima() {
  const router = useRouter();
  const campo = useRef<HTMLInputElement>(null);
  const [inCorso, setInCorso] = useState(false);
  const [esito, setEsito] = useState<{ errore?: string; ok?: string }>({});

  async function carica() {
    const file = campo.current?.files?.[0];
    if (!file) return setEsito({ errore: "Scegli un file PDF." });
    if (file.type && file.type !== "application/pdf") return setEsito({ errore: "Il file deve essere un PDF." });
    if (!window.confirm(`Sostituire il PDF che le persone scaricano con «${file.name}»? Il file attuale resta da parte e si può ripristinare.`)) return;
    setInCorso(true);
    setEsito({});
    try {
      const permesso = await preparaCaricamentoAnteprima();
      if (permesso.errore || !permesso.percorso || !permesso.token || !permesso.bucket) return setEsito({ errore: permesso.errore ?? "Caricamento non preparato." });
      const { error } = await createClient().storage.from(permesso.bucket).uploadToSignedUrl(permesso.percorso, permesso.token, file, { contentType: "application/pdf" });
      if (error) return setEsito({ errore: `Caricamento non riuscito: ${error.message}` });
      const conferma = await confermaCaricamentoAnteprima(permesso.percorso);
      if (conferma.errore) return setEsito({ errore: conferma.errore });
      if (campo.current) campo.current.value = "";
      setEsito({ ok: "Nuovo PDF pubblicato: da adesso si scarica questo." });
      router.refresh();
    } catch {
      setEsito({ errore: "Caricamento non riuscito. Riprova." });
    } finally {
      setInCorso(false);
    }
  }

  return (
    <div className="cn-modulo">
      <input ref={campo} type="file" accept="application/pdf,.pdf" className="cn-file" aria-label="Nuovo PDF dell'anteprima" disabled={inCorso} />
      <div className="cn-azione">
        <button type="button" className="cn-btn piccolo primario" onClick={carica} disabled={inCorso}>
          {inCorso ? "Caricamento…" : "Sostituisci il PDF"}
        </button>
        {esito.errore && (
          <span className="cn-azione-errore" role="alert">
            {esito.errore}
          </span>
        )}
        {esito.ok && (
          <span className="cn-azione-ok" role="status">
            {esito.ok}
          </span>
        )}
      </div>
    </div>
  );
}
