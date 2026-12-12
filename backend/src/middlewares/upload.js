import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { AppError } from '../shared/app-error.js';

const UPLOAD_DIR = 'public/uploads/';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Cấu hình nơi lưu và tên file
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR); // Thư mục lưu ảnh
  },
  filename: (req, file, cb) => {
    // Tạo tên file ngẫu nhiên để không trùng (VD: 1a2b3c4d.jpg)
    const uniqueSuffix = crypto.randomBytes(8).toString('hex');
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  }
});

// Chỉ cho phép upload file ảnh
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(AppError.badRequest('Chỉ chấp nhận file ảnh (jpg, png, webp)', 'INVALID_FILE_TYPE'), false);
  }
};

export const upload = multer({ 
  storage, 
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 } // Giới hạn 2MB
});

// Bọc multer: file quá lớn hoặc sai loại trả 400 thay vì 500
export function uploadSingle(field) {
  const handler = upload.single(field);
  return (req, res, next) => {
    handler(req, res, (err) => {
      if (!err) return next();
      if (err instanceof AppError) return next(err);
      if (err.code === 'LIMIT_FILE_SIZE') return next(AppError.badRequest('Ảnh tối đa 2MB', 'FILE_TOO_LARGE'));
      return next(AppError.badRequest(err.message || 'Tải ảnh thất bại', 'UPLOAD_FAILED'));
    });
  };
}
