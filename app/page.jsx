import { redirect } from "next/navigation";
import { pathForTab, DEFAULT_TAB } from "./tabs";

// The site has no content of its own at the root: every page lives at a
// named path, so "/" sends visitors to the first one.
export default function RootPage() {
  redirect(pathForTab(DEFAULT_TAB));
}
