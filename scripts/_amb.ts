import { createClient } from "@supabase/supabase-js";
import { destinazione, sessioneCollaudo } from "./seo-staging/destinazione";
void (async () => {
  const d = await destinazione("_amb.ts", { scrive: false });
  const adm = await sessioneCollaudo(d, "admin");
  for (let i = 0; i < 3; i++) {
    const r = await createClient(d.url, d.anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${adm.token}` } } }).rpc("seo_stato_installazione");
    console.log("API:", JSON.stringify(r.data ?? r.error?.message));
  }
})();
