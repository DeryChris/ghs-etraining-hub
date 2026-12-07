import { heatLevel, heatMax, heatStyle } from "@/lib/heat";

/**
 * Where the activity is, district by period.
 *
 * A real `<table>` with coloured cells rather than a canvas or a chart library's
 * matrix: the rows and columns are already a table, the numbers stay selectable
 * and searchable, and a screen reader reads "Wa Municipal, Feb 26, 4 records"
 * without any ARIA to invent. The colour only ranks cells that are already
 * labelled with their own figure.
 *
 * No map is drawn. The districts in this data are administrative names, not
 * polygons — a map would be an assertion about geography that the records cannot
 * support.
 */
export function ActivityHeatmap({
  columns,
  rows,
  unit = "records",
}: {
  columns: string[];
  rows: { label: string; values: number[] }[];
  unit?: string;
}) {
  const max = heatMax(rows.map((row) => row.values));

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-sm">
        <caption className="sr-only">
          Training records by district and period, coloured by intensity. The busiest cell is {max.toLocaleString("en-GB")}.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-muted">
              District
            </th>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-0.5 py-1 text-center text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted sm:text-[11px]"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="max-w-[7.5rem] px-2 py-1 text-left text-[11px] font-semibold leading-tight text-ink sm:text-xs">
                {row.label}
              </th>
              {row.values.map((value, index) => {
                const level = heatLevel(value, max);
                const style = heatStyle(level);
                return (
                  <td key={`${row.label}-${columns[index]}`} className="p-0">
                    <span
                      className="flex h-8 items-center justify-center rounded-[6px] px-1 text-[11px] font-semibold tabular-nums transition-colors duration-fast sm:h-9 sm:text-xs"
                      style={style}
                      title={`${row.label}, ${columns[index]}: ${value.toLocaleString("en-GB")} ${unit}`}
                    >
                      {value === 0 ? "" : value.toLocaleString("en-GB")}
                      <span className="sr-only">
                        {`${row.label}, ${columns[index]}: ${value.toLocaleString("en-GB")} ${unit}`}
                      </span>
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <span>None</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <span
            key={level}
            className="h-3.5 w-6 rounded-[3px]"
            style={heatStyle(level as 0 | 1 | 2 | 3 | 4)}
            aria-hidden
          />
        ))}
        <span>Busiest ({max.toLocaleString("en-GB")})</span>
        <span className="ml-auto">Colour is relative to the busiest cell in this period.</span>
      </div>
    </div>
  );
}
