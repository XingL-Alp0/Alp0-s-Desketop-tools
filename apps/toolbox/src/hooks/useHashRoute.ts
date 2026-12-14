import { useCallback, useEffect, useState } from "react";

export type RoutePage = "installed" | "discover" | "settings" | "tool";

export interface Route {
  page: RoutePage;
  toolId: string | null;
}

const HOME_ROUTE: Route = { page: "installed", toolId: null };

export function parseHash(hash: string): Route {
  const value = hash.replace(/^#\/?/, "").replace(/\/+$/, "");
  if (!value) {
    return HOME_ROUTE;
  }
  const slash = value.indexOf("/");
  const page = slash === -1 ? value : value.slice(0, slash);
  if (page === "tool") {
    const encodedId = slash === -1 ? "" : value.slice(slash + 1);
    if (!encodedId) {
      return HOME_ROUTE;
    }
    try {
      return { page: "tool", toolId: decodeURIComponent(encodedId) };
    } catch {
      return HOME_ROUTE;
    }
  }
  if (page === "installed" || page === "discover" || page === "settings") {
    return { page, toolId: null };
  }
  return HOME_ROUTE;
}

export function routeToHash(route: Route): string {
  if (route.page === "tool" && route.toolId) {
    return `#/tool/${encodeURIComponent(route.toolId)}`;
  }
  return `#/${route.page}`;
}

export function useHashRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = useCallback((next: Route) => {
    const hash = routeToHash(next);
    if (window.location.hash === hash) {
      setRoute(parseHash(hash));
    } else {
      window.location.hash = hash;
    }
  }, []);

  return [route, navigate];
}
