import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { Pannello } from "../../../_componenti/elementi";
import { SezioneFutura, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · GEO Intelligence" };

// GEO (Generative Engine Optimization): architettura predisposta (tipo OsservazioneGeo in futuro.ts). Nessuna chiamata a modelli,
// nessun dato simulato, nessun punteggio GEO universale.
export default async function PaginaGeo() {
  await richiediAdminPagina();
  return (
    <>
      <TestataSeoGeo attiva="geo" titolo="GEO Intelligence" sottotitolo="Se e come OMNIA AI viene citata nelle risposte dei motori e degli assistenti AI: metodologia trasparente, dati solo osservati." />
      <SezioneFutura>
        <p>Nessuna misura disponibile: il monitoraggio non è attivo e nessuna chiamata a pagamento è autorizzata in questa fase.</p>
      </SezioneFutura>
      <div className="cn-seo-griglia">
        <Pannello titolo="Che cosa si registrerà">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>Dataset di prompt di monitoraggio, versionato (domande reali di chi prepara le gare, senza dati dei clienti).</li>
              <li>Per ogni osservazione: data, motore, modello, testo della risposta, citazioni, URL citati, concorrenti citati, contesto.</li>
              <li>Evoluzione nel tempo per prompt e per motore; confronto con i concorrenti citati.</li>
            </ul>
          </div>
        </Pannello>
        <Pannello titolo="Regole">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>Misure reali (risposte osservate) separate da indicatori stimati, sempre etichettati.</li>
              <li>Nessun «punteggio GEO» universale: solo conteggi spiegabili (es. prompt in cui OMNIA AI è citata).</li>
              <li>Nessun uso della knowledge base clienti; budget da decidere prima di attivare chiamate a pagamento.</li>
            </ul>
          </div>
        </Pannello>
      </div>
    </>
  );
}
