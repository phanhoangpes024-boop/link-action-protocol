// Size comparison. Shared by the browser (size.compare runs entirely client-side) and the server tests.
// Three different things are often all called "chest":
// - nguc-phang: half chest of a garment laid flat (armpit to armpit), in cm
// - vong-nguc-ao: full chest circumference of a garment, = 2 x flat chest
// - vong-nguc-nguoi: the body's chest circumference; a garment needs extra room ("ease") over it
// The same applies to waists for trousers and skirts.

export const MEASURES = {
  'nguc-phang': { label: 'Ngang ngực áo đặt phẳng', dim: 'chest', kind: 'garment-flat' },
  'vong-nguc-ao': { label: 'Vòng ngực áo', dim: 'chest', kind: 'garment-round' },
  'vong-nguc-nguoi': { label: 'Vòng ngực cơ thể', dim: 'chest', kind: 'body' },
  'eo-phang': { label: 'Ngang eo quần đặt phẳng', dim: 'waist', kind: 'garment-flat' },
  'vong-eo-quan': { label: 'Vòng eo quần', dim: 'waist', kind: 'garment-round' },
  'vong-eo-nguoi': { label: 'Vòng eo cơ thể', dim: 'waist', kind: 'body' },
};

/**
 * Compare one measurement with a product's size chart.
 * chart: { S: { chest, length }, ... }, ease: cm of room over the body chest for this cut.
 * Returns rows per size with the difference in cm, a suggestion, and notes on how it was derived.
 */
export function compareSize({ chart, ease = 0, type, cm }) {
  const notes = [];
  const m = MEASURES[type];
  const value = Number(cm);
  if (!m) return { ok: false, reason: 'Chọn loại số đo: ngang ngực áo đặt phẳng, vòng ngực áo hay vòng ngực cơ thể.' };
  if (!Number.isFinite(value) || value <= 0 || value > 200) return { ok: false, reason: 'Nhập số đo bằng cm, ví dụ 52.' };
  const sizes = Object.keys(chart).filter((s) => chart[s][m.dim] !== undefined);
  if (!sizes.length) return { ok: false, reason: m.dim === 'chest' ? 'Món này không có bảng ngang ngực; thử số đo eo.' : 'Món này không có bảng ngang eo; thử số đo ngực.' };
  let flat;
  if (m.kind === 'garment-flat') flat = value;
  else if (m.kind === 'garment-round') { flat = value / 2; notes.push(`Vòng ${value} cm của áo tương ứng ngang phẳng ${flat} cm.`); }
  else {
    const room = m.dim === 'chest' ? ease : 2;
    flat = (value + room) / 2;
    notes.push(`Số đo cơ thể ${value} cm, cộng độ rộng ${room} cm của kiểu may này, ước tính áo cần ngang phẳng khoảng ${flat} cm. Đây là ước lượng, số đo một món bạn đang mặc vừa sẽ chính xác hơn.`);
  }
  const rows = sizes.map((s) => ({ size: s, value: chart[s][m.dim], diff: Math.round((chart[s][m.dim] - flat) * 10) / 10 }));
  // Prefer a size equal or slightly larger (0 to +2 cm); otherwise the closest.
  const within = rows.filter((r) => r.diff >= -0.5 && r.diff <= 2).sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff));
  const closest = [...rows].sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))[0];
  const best = within[0] ?? null;
  if (!best) {
    if (Math.abs(closest.diff) > 4) notes.push('Không size nào sát số đo này quá 4 cm, nên chưa đủ dữ liệu để gợi ý. Hãy thử trực tiếp tại cửa hàng.');
    else notes.push(`Size gần nhất là ${closest.size}, ${closest.diff > 0 ? 'rộng hơn' : 'chật hơn'} ${Math.abs(closest.diff)} cm.`);
  }
  return { ok: true, flat, rows, suggestion: best?.size ?? null, closest: closest.size, notes, label: m.label, dim: m.dim };
}
