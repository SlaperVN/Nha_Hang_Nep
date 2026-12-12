// Chạy một lệnh với TEMP/TMP trỏ vào D:\nha-hang\tools\tmp (chỉ cho tiến trình này và tiến trình con).
// Không đổi biến môi trường User/Machine. Dùng: node scripts/with-tmp.mjs <lệnh> [tham số...]
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TOOLS_TMP = path.resolve(webDir, '..', 'tools', 'tmp');
mkdirSync(path.join(TOOLS_TMP, 'chrome-profile'), { recursive: true });

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error('Thiếu lệnh. Ví dụ: node scripts/with-tmp.mjs playwright test');
  process.exit(2);
}

const env = { ...process.env, TEMP: TOOLS_TMP, TMP: TOOLS_TMP, TMPDIR: TOOLS_TMP };
// Cache npm cạnh dự án (thay cho dòng cache=... trong .npmrc đã bỏ): chỉ cho tiến trình con, không đổi cấu hình npm toàn máy.
// Người chạy đã tự đặt npm_config_cache thì giữ nguyên.
if (!env.npm_config_cache && !env.NPM_CONFIG_CACHE) env.npm_config_cache = path.resolve(webDir, '..', 'tools', 'npm-cache');
// Dùng lệnh trong node_modules/.bin của dự án.
env.PATH = `${path.join(webDir, 'node_modules', '.bin')}${path.delimiter}${env.PATH ?? env.Path ?? ''}`;
delete env.Path;

// Ghép thành một dòng lệnh (bọc nháy tham số có khoảng trắng) để dùng shell mà không truyền mảng tham số (tránh DEP0190).
const quote = (a) => (/[\s"&|<>^()%!]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
const child = spawn([cmd, ...args].map(quote).join(' '), { cwd: webDir, env, stdio: 'inherit', shell: true });
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
