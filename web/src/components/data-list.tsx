// One list component for every table in the app. From 768px up it's a real <table>; on phones
// each row becomes a stacked card with "label: value" lines, so nothing scrolls sideways.
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** The first column is the card title on mobile; set this to hide a column there. */
  hideOnMobile?: boolean;
}

export function DataList<T>({
  rows,
  columns,
  rowKey,
  rowHref,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string;
}) {
  const navigate = useNavigate();
  const [titleColumn, ...restColumns] = columns;

  return (
    <>
      <div className="hidden overflow-x-auto rounded-card border border-line-soft bg-bg md:block">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-line-soft">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.header}
                  scope="col"
                  className={`px-4 py-2.5 tag-mono font-normal whitespace-nowrap text-ink-3 ${column.align === 'right' ? 'text-right' : ''}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={rowHref ? () => navigate(rowHref(row)) : undefined}
                className={`border-t border-line-soft first:border-t-0 transition-colors duration-150 ${rowHref ? 'cursor-pointer hover:bg-surface' : ''}`}
              >
                {columns.map((column) => (
                  <td key={column.header} className={`px-4 py-2.5 align-middle ${column.align === 'right' ? 'text-right whitespace-nowrap' : ''}`}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            onClick={rowHref ? () => navigate(rowHref(row)) : undefined}
            className={`rounded-card border border-line-soft bg-bg p-4 ${rowHref ? 'cursor-pointer' : ''}`}
          >
            <div className="mb-2">{titleColumn.cell(row)}</div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {restColumns
                .filter((column) => !column.hideOnMobile)
                .map((column) => (
                  <div key={column.header} className="contents">
                    <dt className="tag-mono text-ink-3">{column.header}</dt>
                    <dd className="m-0 text-right">{column.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
