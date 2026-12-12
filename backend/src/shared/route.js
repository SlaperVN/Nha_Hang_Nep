import { sendSuccess } from './response.js';

/** Bọc handler: trả {success,data}; lỗi chuyển cho error-handler. */
export const h = (fn, status = 200) => async (req, res, next) => {
  try { sendSuccess(res, await fn(req, res), status); } catch (err) { next(err); }
};

/** Dựng câu UPDATE động từ các trường được phép. */
export function buildUpdate(table, idCol, id, data, allowed) {
  const sets = []; const vals = [];
  for (const k of allowed) {
    if (data[k] !== undefined) { vals.push(data[k]); sets.push(`${k} = $${vals.length}`); }
  }
  if (!sets.length) return null;
  vals.push(id);
  return { sql: `UPDATE ${table} SET ${sets.join(', ')} WHERE ${idCol} = $${vals.length} RETURNING *`, vals };
}
