import { ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { IconButton } from "./IconButton";
import { Select } from "./ThemedControls";

export function TablePagination({ offset, limit, count, total, hasMore, pending, onPageChange, onPageSizeChange, alwaysShow = false }: {
  offset: number;
  limit: number;
  count: number;
  total?: number;
  hasMore?: boolean;
  pending: boolean;
  onPageChange: (offset: number) => void;
  onPageSizeChange?: (size: string) => void;
  alwaysShow?: boolean;
}) {
  const { t } = useI18n();
  const paged = limit > 0;
  const hasNext = paged && (hasMore ?? (total === undefined ? count === limit : offset + limit < total));
  if (!offset && !hasNext && !alwaysShow && !onPageSizeChange) return null;
  return <div className="employee-keys-pagination">
    <span className="muted-cell">{paged ? `${t("Page {page}", { page: Math.floor(offset / limit) + 1 })} · ` : ""}{t("{count} records", { count: total ?? count })}</span>
    {paged ? <>
      <IconButton label={t("Previous page")} type="button" disabled={!offset || pending} onClick={() => onPageChange(Math.max(0, offset - limit))}><ChevronLeft size={16} /></IconButton>
      <IconButton label={t("Next page")} type="button" disabled={!hasNext || pending} onClick={() => onPageChange(offset + limit)}><ChevronRight size={16} /></IconButton>
    </> : null}
    {onPageSizeChange ? <Select aria-label={t("Rows per page")} value={limit} onChange={event => onPageSizeChange(event.target.value)}>
      <option value="50">50</option>
      <option value="100">100</option>
      <option value="0">{t("All")}</option>
    </Select> : null}
  </div>;
}
