// Âm báo phiếu mới ở bếp (Web Audio, không cần tệp âm thanh). Trình duyệt có thể chặn âm thanh khi
// người dùng chưa tương tác; khi đó bỏ qua im lặng. Bộ đếm số lần phát dùng cho kiểm thử/gỡ lỗi.
let ctx = null;
let count = 0;

export function playChime() {
  count += 1;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return count;
    ctx = ctx ?? new AC();
    const t = ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.2, t + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + i * 0.18);
      osc.stop(t + i * 0.18 + 0.17);
    });
  } catch {
    /* bỏ qua khi trình duyệt không cho phát âm thanh */
  }
  return count;
}

export function chimeCount() {
  return count;
}
