import { z } from 'zod';

const itemSchema = z.object({
  ma_mon_an: z.number().int().positive(),
  so_luong: z.number().int().positive().max(20),
  ghi_chu: z.string().nullable().optional(),
});

export const createOrderSchema = z.object({
  loai_don: z.enum(['TAI_BAN', 'MANG_DI', 'GIAO_HANG']),
  ma_ban: z.number().int().positive().optional(),
  so_khach: z.number().int().positive().optional(),
  ghi_chu: z.string().optional(),
  ten_nguoi_nhan: z.string().optional(),
  so_dien_thoai_nhan: z.string().optional(),
  dia_chi_giao: z.string().optional(),
  gio_lay_mon: z.string().datetime({ offset: true, message: 'Giờ lấy món phải là ISO 8601 có múi giờ' }).optional(),
  items: z.array(
    z.object({
      ma_mon_an: z.number().int().positive(),
      so_luong: z.number().int().positive().max(20),
      ghi_chu: z.string().nullable().optional(),
    })
  ).min(1, 'Đơn hàng phải có ít nhất 1 món'),
});
export const addItemsSchema = z.object({ items: z.array(itemSchema).min(1, 'Cần ít nhất 1 món') });
export const updateQtySchema = z.object({ so_luong: z.number().int().positive('Số lượng phải từ 1 trở lên').max(20, 'Tối đa 20 phần mỗi dòng') });
export const cancelBodySchema = z.object({ ly_do: z.string().trim().max(500).optional() }).default({});
