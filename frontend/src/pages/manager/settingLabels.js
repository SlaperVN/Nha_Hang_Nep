// Tên gọi + mô tả + đơn vị dễ hiểu cho từng thông số cấu hình (thay cho tên kỹ thuật như NGUONG_CANH_BAO_VANG_PHUT).
// kind: 'number' (mặc định) | 'toggle' (1 = Có, 0 = Không).
export const SETTING_LABELS = {
  PHI_DICH_VU_PHAN_TRAM: { name: 'Phí dịch vụ', desc: 'Phần trăm phí dịch vụ cộng vào hóa đơn.', unit: '%' },
  VAT_PHAN_TRAM: { name: 'Thuế VAT', desc: 'Phần trăm thuế giá trị gia tăng trên hóa đơn.', unit: '%' },
  GIA_DA_BAO_GOM_VAT: { name: 'Giá món đã gồm VAT', desc: 'Chọn "Có" nếu giá ghi trên thực đơn đã bao gồm VAT. Chọn "Không" nếu VAT được cộng thêm khi thanh toán.', kind: 'toggle' },
  MON_SO_LUONG_TOI_DA: { name: 'Số phần tối đa mỗi lần gọi', desc: 'Một món chỉ được gọi tối đa bấy nhiêu phần trong một lần gọi.', unit: 'phần' },
  NGUONG_CANH_BAO_VANG_PHUT: { name: 'Cảnh báo vàng: đơn chờ bếp lâu', desc: 'Đơn đã chờ quá số phút này thì màn hình bếp hiện cảnh báo màu vàng.', unit: 'phút' },
  NGUONG_CANH_BAO_DO_PHUT: { name: 'Cảnh báo đỏ: đơn chờ quá lâu', desc: 'Đơn đã chờ quá số phút này thì màn hình bếp hiện cảnh báo màu đỏ (cần xử lý gấp).', unit: 'phút' },
  SO_LAN_DANG_NHAP_SAI_TOI_DA: { name: 'Số lần đăng nhập sai tối đa', desc: 'Nhập sai mật khẩu quá số lần này thì tài khoản bị khóa tạm thời.', unit: 'lần' },
  THOI_GIAN_KHOA_PHUT: { name: 'Thời gian khóa tài khoản tạm', desc: 'Tài khoản bị khóa do nhập sai mật khẩu sẽ tự mở lại sau số phút này.', unit: 'phút' },
  OTP_HIEU_LUC_PHUT: { name: 'Thời hạn mã xác thực (OTP)', desc: 'Mã xác thực gửi cho khách (đăng ký, quên mật khẩu) có hiệu lực trong bấy nhiêu phút.', unit: 'phút' },
  DAT_BAN_NHAN_SOM_PHUT: { name: 'Cho khách nhận bàn sớm tối đa', desc: 'Khách được quét mã bàn để nhận bàn sớm hơn giờ hẹn tối đa bấy nhiêu phút.', unit: 'phút' },
  DAT_BAN_QUA_HAN_PHUT: { name: 'Đặt bàn quá hạn sau', desc: 'Khách đến trễ hơn giờ hẹn quá số phút này thì lượt đặt bàn bị quá hạn và bàn được nhả cho khách khác.', unit: 'phút' },
  DAT_BAN_SUA_HUY_TRUOC_GIO: { name: 'Hạn cuối khách tự sửa/hủy đặt bàn', desc: 'Khách chỉ tự sửa hoặc hủy đặt bàn khi còn cách giờ hẹn ít nhất bấy nhiêu giờ.', unit: 'giờ' },
  THOI_LUONG_GIU_BAN_PHUT: { name: 'Thời gian giữ bàn cho mỗi lượt đặt', desc: 'Mỗi lượt đặt bàn giữ bàn trong bấy nhiêu phút kể từ giờ hẹn.', unit: 'phút' },
  QR_HET_HAN_PHUT: { name: 'Thời hạn mã QR thanh toán', desc: 'Mã QR thanh toán hết hiệu lực sau số phút này, khách phải tạo mã mới.', unit: 'phút' },
  QR_NHAN_CHO_PHUT: { name: 'Giữ chỗ khi khách quét mã bàn', desc: 'Khách quét mã nhận chỗ nhưng không gọi món thì bàn tự nhả sau số phút này.', unit: 'phút' },
  COC_MOI_NGUOI: { name: 'Tiền đặt cọc mỗi người', desc: 'Tiền cọc khi đặt bàn = số tiền này × số người. Nhập 0 nếu nhà hàng không thu cọc.', unit: 'đồng' },
  THOI_GIAN_GIU_COC_PHUT: { name: 'Thời gian chờ khách đặt cọc', desc: 'Đặt bàn chưa đặt cọc quá số phút này sẽ tự hủy để nhả bàn.', unit: 'phút' },
  PHUC_VU_GOI_MON_DAU: { name: 'Phục vụ gọi món lần đầu cho khách tới ăn', desc: 'Chọn "Có": khách tới ăn thì nhân viên phục vụ gọi món lần đầu và dẫn vào bàn, sau đó khách mới gọi thêm bằng mã QR. Chọn "Không": khách tự quét mã bàn và gọi món.', kind: 'toggle' },
  MON_MANG_DI_CHUAN_BI_PHUT: { name: 'Thời gian chuẩn bị món mang đi', desc: 'Giờ khách chọn lấy món phải sau giờ đặt ít nhất bấy nhiêu phút (bếp cần thời gian chuẩn bị).', unit: 'phút' },
  MON_MANG_DI_QUA_HAN_PHUT: { name: 'Món mang đi quá hạn sau', desc: 'Quá giờ lấy món bấy nhiêu phút mà khách chưa đến thì đơn bị đánh dấu "Quá hạn".', unit: 'phút' },
  CHAN_DAT_MON_NGOAI_GIO: { name: 'Không cho đặt món ngoài giờ mở cửa', desc: 'Chọn "Có": sau giờ đóng cửa (và trước giờ mở cửa) không tạo đơn, không mở bàn, không gọi thêm món được. Chọn "Không": vẫn đặt món bình thường.', kind: 'toggle' },
  CHAN_THANH_TOAN_NGOAI_GIO: { name: 'Không cho thanh toán ngoài giờ mở cửa', desc: 'Chọn "Có": sau giờ đóng cửa (và trước giờ mở cửa) hệ thống không nhận thanh toán. Chọn "Không" nếu còn khách ngồi lại sau giờ đóng cửa cần thanh toán.', kind: 'toggle' },
};

/** Khóa lạ (chưa có trong từ điển): dùng mô tả của backend, giữ khóa ở dòng nhỏ để quản trị biết. */
export const labelOf = (key, description = '') => SETTING_LABELS[key] ?? { name: description || key, desc: '', unit: '', unknown: true };
