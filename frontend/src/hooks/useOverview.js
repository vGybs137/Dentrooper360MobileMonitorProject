import { useQuery } from "@tanstack/react-query";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useSettings } from "@/lib/settings";

/**
 * Overview data for the selected range and clinic scope.
 *
 * Uses the provider's async API (the same call shape a production REST client
 * would expose) and keeps the previous payload while the next one resolves, so
 * the dashboard never flashes empty on a range change.
 */
export function useOverview({ rangeKey, customerId }) {
  const { provider, snapshot } = useMonitoring();
  const { settings } = useSettings();
  const staleAfterMs = settings.staleAfterSeconds * 1000;

  const query = useQuery({
    queryKey: ["monitoring-overview", rangeKey, customerId ?? "all", snapshot.version, staleAfterMs],
    queryFn: () => provider.getOverview({ rangeKey, customerId, staleAfterMs }),
    placeholderData: (previous) => previous,
    staleTime: Infinity,
    gcTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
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