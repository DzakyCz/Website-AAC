import { notFound } from "next/navigation";
import SiteApp from "../site-app";
import { availableTabs, slugForTab, tabForSlug } from "../tabs";

// Only the slugs listed in app/tabs.js exist. Anything else is a 404 rather
// than a page that is merely hidden.
export const dynamicParams = false;

export function generateStaticParams() {
  return availableTabs().map((tab) => ({ tab: slugForTab(tab) }));
}

export default async function TabPage({ params }) {
  const { tab } = await params;
  const activeTab = tabForSlug(tab);
  if (!activeTab) notFound();

  return <SiteApp initialTab={activeTab} />;
}
