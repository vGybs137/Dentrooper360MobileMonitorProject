import { useQuery } from "@tanstack/react-query";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useSettings } from "@/lib/settings";

/**
 * Generic read hook for every monitoring module.
 *
 * `queryKeyParts` must include everything the read depends on (range, scope,
 * filters, page) — the live snapshot version is appended automatically so each
 * simulated tick refreshes the view without a manual refetch.
 */
export function useMonitoringQuery(queryKeyParts, queryFn, { enabled = true } = {}) {
  const { snapshot } = useMonitoring();
  const { settings } = useSettings();
  const staleAfterMs = settings.staleAfterSeconds * 1000;

  const query = useQuery({
    queryKey: ["monitoring", ...queryKeyParts, snapshot.version, staleAfterMs],
    queryFn: () => queryFn({ staleAfterMs }),
    placeholderData: (previous) => previous,
    staleTime: Infinity,
    gcTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
    enabled,
  });

  return {
    data: query.data,
    isLoading: query.isPending,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}