import { useMemo, useState } from "react";
import { ChevronsUpDown, ChevronUp, ChevronDown } from "lucide-react";
import { SearchInput } from "@/components/monitoring/SearchInput";
import { TablePagination } from "@/components/monitoring/TablePagination";
import { EmptyState, LoadingSkeleton } from "@/components/monitoring/StateBlocks";
import { cn } from "@/lib/utils";

function cellValue(row, column) {
  if (column.sortValue) return column.sortValue(row);
  return row[column.key];
}

function compare(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

/**
 * Dense, sortable, searchable table.
 *
 * Local mode (default): the table filters, sorts and paginates the rows it is
 * given. Manual mode (`manual`): the data provider already filtered, sorted and
 * paginated, so the table renders `rows` as-is and reports page/sort/search
 * changes upward — the shape a real paginated API needs.
 *
 * columns: [{ key, header, render(row), sortValue(row), align, className, headerClassName, sortable }]
 */
export function DataTable({
  columns,
  rows,
  getRowId = (row) => row.id ?? row.outboxId,
  pageSize = 8,
  searchable = false,
  searchPlaceholder = "Search",
  onRowSelect,
  emptyTitle,
  emptyDescription,
  loading = false,
  initialSort = null,
  className,
  footer,
  manual = false,
  total,
  pageCount: pageCountProp,
  page: pageProp,
  onPageChange,
  searchValue,
  onSearchChange,
  sort: sortProp,
  onSortChange,
}) {
  const [localQuery, setLocalQuery] = useState("");
  const [localPage, setLocalPage] = useState(1);
  const [localSort, setLocalSort] = useState(initialSort);

  const query = manual ? searchValue ?? "" : localQuery;
  const sort = manual ? sortProp ?? null : localSort;

  const filtered = useMemo(() => {
    if (manual || !query.trim()) return rows;
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => columns.some((column) => String(cellValue(row, column) ?? "").toLowerCase().includes(needle)));
  }, [rows, query, columns, manual]);

  const sorted = useMemo(() => {
    if (manual || !sort) return filtered;
    const column = columns.find((item) => item.key === sort.key);
    if (!column) return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => (sort.dir === "asc" ? compare(cellValue(a, column), cellValue(b, column)) : compare(cellValue(b, column), cellValue(a, column))));
    return copy;
  }, [filtered, sort, columns, manual]);

  const resolvedPageCount = manual ? Math.max(1, pageCountProp ?? 1) : Math.max(1, Math.ceil(sorted.length / pageSize));
  const resolvedPage = manual ? Math.max(1, pageProp ?? 1) : Math.min(localPage, resolvedPageCount);
  const pageRows = manual ? rows : sorted.slice((resolvedPage - 1) * pageSize, resolvedPage * pageSize);
  const resolvedTotal = manual ? total ?? rows.length : sorted.length;

  const changePage = (next) => {
    if (manual) onPageChange?.(next);
    else setLocalPage(next);
  };

  const changeQuery = (value) => {
    if (manual) onSearchChange?.(value);
    else setLocalQuery(value);
    changePage(1);
  };

  const toggleSort = (column) => {
    if (column.sortable === false) return;
    const next =
      sort?.key !== column.key ? { key: column.key, dir: "desc" } : { key: column.key, dir: sort.dir === "desc" ? "asc" : "desc" };
    if (manual) onSortChange?.(next);
    else setLocalSort(next);
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {searchable ? (
        <SearchInput
          value={query}
          onChange={changeQuery}
          placeholder={searchPlaceholder}
          className="max-w-[220px]"
        />
      ) : null}

      <div className="-mx-1 overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border">
              {columns.map((column) => {
                const active = sort?.key === column.key;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                    className={cn(
                      "whitespace-nowrap px-2 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted-foreground",
                      column.align === "right" && "text-right",
                      column.headerClassName,
                    )}
                  >
                    {column.sortable === false ? (
                      column.header
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleSort(column)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                          column.align === "right" && "flex-row-reverse",
                          active && "text-foreground",
                        )}
                      >
                        {column.header}
                        {active ? (
                          sort.dir === "asc" ? (
                            <ChevronUp className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3 w-3" aria-hidden="true" />
                          )
                        ) : (
                          <ChevronsUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="px-2 py-3">
                  <LoadingSkeleton rows={4} />
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <EmptyState title={emptyTitle ?? "No records"} description={emptyDescription} />
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr
                  key={getRowId(row)}
                  onClick={onRowSelect ? () => onRowSelect(row) : undefined}
                  onKeyDown={
                    onRowSelect
                      ? (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onRowSelect(row);
                          }
                        }
                      : undefined
                  }
                  tabIndex={onRowSelect ? 0 : undefined}
                  role={onRowSelect ? "button" : undefined}
                  className={cn(
                    "border-b border-border/60 align-middle transition-colors last:border-0",
                    onRowSelect && "cursor-pointer hover:bg-accent/50 focus-visible:bg-accent/60 focus-visible:outline-none",
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        "px-2 py-1.5 text-[12px] text-foreground",
                        column.align === "right" && "text-right",
                        column.className,
                      )}
                    >
                      {column.render ? column.render(row) : row[column.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-3">
        {footer ? <div className="text-[11px] text-muted-foreground">{footer}</div> : <span />}
        <TablePagination page={resolvedPage} pageCount={resolvedPageCount} pageSize={pageSize} total={resolvedTotal} onPageChange={changePage} />
      </div>
    </div>
  );
}