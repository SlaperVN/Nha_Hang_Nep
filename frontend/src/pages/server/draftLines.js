/** Thêm một món vào danh sách món đang chọn (tối đa 99 phần mỗi món). */
export function addLine(lines, dish) {
  const found = lines.find((l) => l.dishId === dish.id);
  if (found) return lines.map((l) => (l.dishId === dish.id ? { ...l, qty: Math.min(99, l.qty + 1) } : l));
  return [...lines, { dishId: dish.id, name: dish.name, price: dish.price, qty: 1, note: '' }];
}
