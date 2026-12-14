import { useCallback, useEffect, useRef, useState } from "react";
import type { ToolRelease } from "@alp0/tool-core";
import {
  readCatalogCache,
  removeCatalogCache,
  writeCatalogCache,
} from "../lib/catalog-cache";
import { errorMessage } from "../lib/errors";
import { CatalogRequestError, fetchCatalog } from "../lib/github";

const AUTO_REFRESH_MS = 10 * 60 * 1000;

export interface CatalogState {
  releases: ToolRelease[];
  fetchedAt: string | null;
  loading: boolean;
  error: string | null;
  skipped: number;
}

export type CatalogRefreshResult =
  | { ok: true; count: number }
  | { ok: false; error: string; cancelled: boolean };

function cacheState(repository: string): CatalogState {
  const cache = readCatalogCache(repository);
  return {
    releases: cache?.releases ?? [],
    fetchedAt: cache?.fetchedAt ?? null,
    loading: false,
    error: null,
    skipped: cache?.skipped ?? 0,
  };
}

function isCacheFresh(fetchedAt: string | null): boolean {
  if (!fetchedAt) {
    return false;
  }
  const timestamp = Date.parse(fetchedAt);
  return Number.isFinite(timestamp) && Date.now() - timestamp < AUTO_REFRESH_MS;
}

export function useCatalog(repository: string, token: string) {
  const [state, setState] = useState<CatalogState>(() => cacheState(repository));
  const runIdRef = useRef(0);
  const repositoryRef = useRef(repository);
  const tokenRef = useRef(token);
  repositoryRef.current = repository;
  tokenRef.current = token;

  const refresh = useCallback(async (): Promise<CatalogRefreshResult> => {
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    const currentRepository = repositoryRef.current;
    setState((previous) => ({ ...previous, loading: true, error: null }));

    try {
      const result = await fetchCatalog(currentRepository, tokenRef.current);
      if (runId !== runIdRef.current) {
        return { ok: false, error: "", cancelled: true };
      }
      const fetchedAt = new Date().toISOString();
      writeCatalogCache(currentRepository, fetchedAt, result.skipped, result.releases);
      setState({
        releases: result.releases,
        fetchedAt,
        loading: false,
        error: null,
        skipped: result.skipped,
      });
      return { ok: true, count: result.releases.length };
    } catch (caught) {
      if (runId !== runIdRef.current) {
        return { ok: false, error: "", cancelled: true };
      }
      const message =
        caught instanceof CatalogRequestError ? caught.message : errorMessage(caught);
      setState((previous) => ({ ...previous, loading: false, error: message }));
      return { ok: false, error: message, cancelled: false };
    }
  }, []);

  useEffect(() => {
    runIdRef.current += 1;
    const nextState = cacheState(repository);
    setState(nextState);
    if (!isCacheFresh(nextState.fetchedAt)) {
      void refresh();
    }
    return () => {
      runIdRef.current += 1;
    };
  }, [repository, refresh]);

  const clearCache = useCallback(async (): Promise<CatalogRefreshResult> => {
    const currentRepository = repositoryRef.current;
    removeCatalogCache(currentRepository);
    runIdRef.current += 1;
    setState({
      releases: [],
      fetchedAt: null,
      loading: false,
      error: null,
      skipped: 0,
    });
    return refresh();
  }, [refresh]);

  return { ...state, refresh, clearCache };
}
