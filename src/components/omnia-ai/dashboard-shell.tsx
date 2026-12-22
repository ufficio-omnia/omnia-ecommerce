import type { ReactNode } from "react";
import { MarchioStatoProvider } from "./marchio-stato-context";
import { StatoDashboardProvider } from "./stato-dashboard";
import SidebarNav from "./sidebar-nav";
import Topbar from "./topbar";
import { DecorazioniNatalizie } from "./tema-natalizio";
import { temaNatalizioAttivo } from "@/lib/omnia-ai-festivita";
import type { VoceMenu } from "@/lib/omnia-ai-account-calcoli";

// Monta il provider di stato del marchio (esisteva già ma non era mai
// stato agganciato dentro la dashboard) attorno a sidebar + contenuto:
// sono fratelli nel DOM, non genitore/figlio, quindi lo stato deve vivere
// sopra entrambi. Gli avvisi (sola lettura/fatturazione/profilo) restano
// fuori da .omnia-content-interno: sono barre a piena larghezza sopra il
// contenuto della pagina, non dentro il suo contenitore centrato.
export default function DashboardShell({
  nomeSaluto,
  email,
  nomeAzienda,
  avvisi,
  voci,
  ufficioGare = false,
  children,
}: {
  nomeSaluto: string;
  email: string;
  nomeAzienda: string | null;
  avvisi?: ReactNode;
  // voci della barra laterale (se mancano: quelle del titolare)
  voci?: VoceMenu[];
  // vista dell'Ufficio Gare: niente campanella né menu del profilo
  ufficioGare?: boolean;
  children: ReactNode;
}) {
  // Tema natalizio (neve, luci, «BUONE FESTE»): lo decide l'orologio a ogni pagina e dal 3 gennaio 2027 non si disegna più
  // (src/lib/omnia-ai-festivita.ts). Vale per il titolare e per l'Ufficio Gare.
  const natale = temaNatalizioAttivo();
  return (
    <MarchioStatoProvider>
      {/* Un solo controllo periodico per spia del marchio e campanella (l'Ufficio Gare non ha la campanella). */}
      <StatoDashboardProvider conNotifiche={!ufficioGare}>
        <div className="omnia-shell">
          <SidebarNav nomeAzienda={nomeAzienda} voci={voci} />
          <div className="omnia-content">
            {natale && <DecorazioniNatalizie />}
            {avvisi}
            <div className="omnia-content-interno">
              <Topbar nomeSaluto={nomeSaluto} email={email} ufficioGare={ufficioGare} natale={natale} />
              {children}
            </div>
          </div>
        </div>
      </StatoDashboardProvider>
    </MarchioStatoProvider>
  );
}
