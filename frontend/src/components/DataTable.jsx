/**
 * Bảng dữ liệu theo phong cách thiết kế: đầu bảng xám-xanh, chữ hoa nhỏ, dòng chân bảng.
 * columns: [{ key, header, render?(row), width?, align? }]
 */
export default function DataTable({ columns, rows, rowKey = 'id', footer, empty, caption, className = '', rowProps }) {
  return (
    <div className={`table-card ${className}`}>
      <div className="table-scroll">
        <table className="table">
          {caption ? <caption className="visually-hidden">{caption}</caption> : null}
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} style={{ width: c.width, textAlign: c.align }} scope="col">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="table__empty">
                  {empty ?? 'Chưa có dữ liệu.'}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row[rowKey]} {...(rowProps ? rowProps(row) : {})}>
                  {columns.map((c) => (
                    <td key={c.key} style={{ textAlign: c.align }}>
                      {c.render ? c.render(row) : row[c.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {footer ? <div className="table-card__footer">{footer}</div> : null}
    </div>
  );
}
