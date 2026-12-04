import { useListFilters } from "./useListFilters";

export function useCredentialPagination() {
  const { params, setFilters } = useListFilters();
  const size = params.get("page_size");
  const limit = size === "0" ? 0 : size === "100" ? 100 : 50;
  const rawOffset = Number(params.get("offset"));
  const offset = limit && Number.isSafeInteger(rawOffset) && rawOffset > 0 ? rawOffset : 0;

  return {
    params,
    setFilters,
    pagination: {
      limit,
      offset,
      onPageChange: (next: number) => setFilters({ offset: next ? String(next) : null }),
      onPageSizeChange: (value: string) => setFilters({ page_size: value === "50" ? null : value, offset: null }),
    },
  };
}
