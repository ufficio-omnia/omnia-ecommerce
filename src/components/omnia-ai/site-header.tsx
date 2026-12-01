import SiteHeaderClient from "./site-header-client";
import { vociMenu } from "@/lib/seo/navigazione";

// Intestazione di omnia-ai.it: le voci del menu si calcolano sul server dal registro (navigazione.ts), con un tetto fisso; il
// comportamento (menu mobile, tema) resta nel componente client.
export default function SiteHeader() {
  return <SiteHeaderClient voci={vociMenu(process.env)} />;
}
