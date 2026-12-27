import { useSyncExternalStore } from "react";

function onHash(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

/** What's in the address after the #, or null while the page is being prepared on the server. */
export const useHash = () => useSyncExternalStore(onHash, () => location.hash.slice(1), () => null);
