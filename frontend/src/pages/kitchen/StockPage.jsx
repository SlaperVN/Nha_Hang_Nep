import { useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { LoadingState } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getDishes, getCategories } from '../../api/menu.js';
import { reportOutOfStock, restockDish } from '../../api/kitchen.js';
import { formatMoney } from '../../utils/format.js';

/**
 * Tình trạng món (bổ sung ngoài thiết kế): đầu bếp báo hết nguyên liệu -> món chuyển "Hết món"
 * trên thực đơn khách và nhân viên phục vụ được thông báo (TC-KIT-11).
 */
export default function StockPage() {
  const { user } = useAuth();
  const toast = useToast();
  const res = useLive(() => Promise.all([getDishes(), getCategories()]), ['menu-status'], []);
  const [confirm, setConfirm] = useState(null);

  if (res.status === 'loading' && !res.data) return <LoadingState message="Đang tải tình trạng món…" cards={2} chart={false} />;
  const [dishes, cats] = res.data ?? [[], []];
  const catName = Object.fromEntries(cats.map((c) => [c.id, c.name]));
  const soldOut = dishes.filter((d) => d.status === 'SOLD_OUT').length;

  return (
    <div data-testid="stock-page">
      <PageHeader
        eyebrow="Nhân viên bếp · Tình trạng món"
        title="Tình trạng món"
        description={`Báo hết nguyên liệu để món chuyển "Hết món" ngay trên thực đơn của khách. Hiện có ${soldOut} món hết.`}
      />
      <ul className="stock-list">
        {dishes.map((d) => {
          const out = d.status === 'SOLD_OUT';
          return (
            <li key={d.id} className={`stock-row ${out ? 'is-out' : ''}`} data-testid="stock-row" data-dish-id={d.id}>
              <img src={d.image} alt="" className="stock-row__img" />
              <div className="stock-row__info">
                <p className="stock-row__name">{d.name}</p>
                <p className="subtle">
                  {catName[d.categoryId]} · {formatMoney(d.price)}
                </p>
              </div>
              <StatusBadge label={out ? 'Hết món' : 'Đang bán'} tone={out ? 'danger' : 'success'} data-testid="stock-status" />
              {out ? (
                <Button variant="secondary" size="sm" icon="refresh" onClick={() => setConfirm({ dish: d, out: false })} data-testid="btn-restock">
                  Mở bán lại
                </Button>
              ) : (
                <Button variant="danger" size="sm" icon="alertTriangle" onClick={() => setConfirm({ dish: d, out: true })} data-testid="btn-out-of-stock">
                  Báo hết món
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={Boolean(confirm)}
        icon={confirm?.out ? 'alertTriangle' : 'refresh'}
        tone={confirm?.out ? 'danger' : 'primary'}
        title={confirm?.out ? `Báo hết ${confirm?.dish.name}?` : `Mở bán lại ${confirm?.dish.name}?`}
        description={
          confirm?.out
            ? 'Món sẽ chuyển "Hết món" trên thực đơn, khách không đặt được nữa và nhân viên phục vụ nhận thông báo.'
            : 'Món sẽ hiển thị lại là đang bán trên thực đơn.'
        }
        confirmLabel={confirm?.out ? 'Báo hết món' : 'Mở bán lại'}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const { dish, out } = confirm;
          try {
            if (out) await reportOutOfStock(dish.id, user);
            else await restockDish(dish.id, user);
            toast.show(out ? `Đã báo hết ${dish.name}` : `Đã mở bán lại ${dish.name}`);
          } catch (e) {
            toast.show(e.message, 'error');
          }
          setConfirm(null);
        }}
      />
    </div>
  );
}
