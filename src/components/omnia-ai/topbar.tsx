import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import ProfiloMenu from "./profilo-menu";
import NotificationBell from "./notification-bell";
import ToggleTema from "./toggle-tema";
import { AuguriNatalizi } from "./tema-natalizio";

// L'Ufficio Gare ha «Nuova gara» ed «Esci»: niente campanella (le notifiche sono del titolare) né menu del profilo
// (che porta alle impostazioni dell'account, riservate al titolare).
// natale: la scritta «BUONE FESTE» sopra il saluto, solo finché dura il tema natalizio (lo decide dashboard-shell.tsx).
export default function Topbar({ nomeSaluto, email, ufficioGare = false, natale = false }: { nomeSaluto: string; email: string; ufficioGare?: boolean; natale?: boolean }) {
  return (
    <div className="omnia-topbar">
      <div className="omnia-topbar-saluto">
        {natale && <AuguriNatalizi />}
        Ciao, {nomeSaluto}
        <span className="sotto">Ecco lo stato delle tue gare.</span>
      </div>

      <div className="omnia-topbar-azioni">
        {/* prefetch={false}: menu dell'area riservata, vedi sidebar-nav.tsx */}
        <Link href="/dashboard/omnia-ai/gare" prefetch={false} className="omnia-btn omnia-btn-nuova-gara">
          Nuova gara
        </Link>
        {!ufficioGare && <NotificationBell />}
        {!ufficioGare && <ProfiloMenu email={email} />}
        <ToggleTema />
        {/* «Esci» sta anche dentro il menu del profilo, ma nascosto dietro un clic sull'email:
            un cliente non lo trova. Qui è sempre visibile. */}
        <form action={signOut}>
          <button type="submit" className="omnia-btn omnia-btn-s omnia-btn-esci">
            Esci
          </button>
        </form>
      </div>
    </div>
  );
}
