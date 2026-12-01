// Destinazione degli strumenti di collaudo SEO & GEO (FASE 08 TER).
// - Senza «--staging»: SOLO il Supabase LOCALE (http://127.0.0.1 o localhost), come nella FASE 08 BIS.
// - Con «--staging»: SOLO lo staging verificato dalla guardia (ref dello staging, mai la produzione) e, per gli script che scrivono,
//   SOLO dal lanciatore esegui-autorizzato.mjs con un'autorizzazione registrata dal coordinatore (porta del registro).
// Nessun segreto viene stampato: i messaggi d'errore passano da senzaSegreti().
import { ambienteStaging, caricaStagingSeo, porta, senzaSegreti, type CredenzialiStaging } from "./guardia";

export type Destinazione = { staging: boolean; url: string; anon: string; service: string; cred: CredenzialiStaging | null; pulisci: (t: string) => string };

export async function destinazione(script: string, o: { scrive: boolean }): Promise<Destinazione> {
  if (ambienteStaging()) {
    const cred = await caricaStagingSeo();
    if (o.scrive) await porta(script);
    console.log(`destinazione: STAGING ${cred.ref} (guardia superata${o.scrive ? ", autorizzazione registrata verificata" : ", sola lettura"})`);
    return { staging: true, url: cred.url, anon: cred.chiavePubblica, service: cred.chiaveServizio, cred, pulisci: (t) => senzaSegreti(t, cred) };
  }
  const url = process.env.SEO_COLLAUDO_SUPABASE_URL ?? "";
  const anon = process.env.SEO_COLLAUDO_ANON_KEY ?? "";
  const service = process.env.SEO_COLLAUDO_SERVICE_KEY ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url) || !service) throw new Error("senza --staging: solo il Supabase LOCALE (http://127.0.0.1 o localhost) con le sue chiavi");
  return { staging: false, url, anon, service, cred: null, pulisci: (t) => t };
}

/** Utenti di collaudo: SOLO questi indirizzi (dominio riservato .invalid), creati e poi rimossi dallo script di pulizia. */
export const UTENTI_COLLAUDO = {
  admin: { email: "admin-seo@collaudo.invalid", password: "collaudo-Admin-2026!" },
  cliente: { email: "cliente-seo@collaudo.invalid", password: "collaudo-Cliente-2026!" },
} as const;

const opz = { auth: { persistSession: false, autoRefreshToken: false } };

/**
 * Sessione VERA di un utente di collaudo (nessun accesso simulato). Crea l'utente se manca (email confermata: nessuna email inviata),
 * imposta il ruolo con la service role. Sullo STAGING la password è CASUALE e nuova a ogni esecuzione (nessuna password nota nel
 * repository per un amministratore di uno staging condiviso); in locale resta quella fissa della FASE 08 BIS.
 */
export async function sessioneCollaudo(d: Destinazione, tipo: keyof typeof UTENTI_COLLAUDO): Promise<{ id: string; email: string; token: string; password: string }> {
  const { createClient } = await import("@supabase/supabase-js");
  const { randomBytes } = await import("node:crypto");
  const { email } = UTENTI_COLLAUDO[tipo];
  const password = d.staging ? `Coll-${randomBytes(24).toString("base64url")}!9a` : UTENTI_COLLAUDO[tipo].password;
  const service = createClient(d.url, d.service, opz);
  const elenco = await service.auth.admin.listUsers({ perPage: 1000 });
  if (elenco.error) throw new Error(d.pulisci(elenco.error.message));
  let id = elenco.data.users.find((u) => u.email === email)?.id;
  if (!id) {
    const c = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { collaudo: "seo-08ter" } });
    if (c.error || !c.data.user) throw new Error(d.pulisci(c.error?.message ?? "utente non creato"));
    id = c.data.user.id;
  } else if (d.staging) {
    const u = await service.auth.admin.updateUserById(id, { password });
    if (u.error) throw new Error(d.pulisci(u.error.message));
  }
  const r = await service.from("users").update({ role: tipo === "admin" ? "admin" : "cliente" }).eq("id", id).eq("email", email);
  if (r.error) throw new Error(d.pulisci(r.error.message));
  const s = await createClient(d.url, d.anon, opz).auth.signInWithPassword({ email, password });
  if (!s.data.session) throw new Error(d.pulisci(s.error?.message ?? "accesso non riuscito"));
  return { id, email, token: s.data.session.access_token, password };
}
