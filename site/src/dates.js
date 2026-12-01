// Dates shown in sample chats follow today's date in Vietnam, so a sample link never points to a past day.
const TZ = 'Asia/Ho_Chi_Minh';
const DOW_VI = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
const DOW_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Today in Vietnam as YYYY-MM-DD. */
export function vnToday(now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}

/**
 * The next given weekday (0 Sunday ... 6 Saturday) strictly after today in Vietnam: 1 to 7 days ahead,
 * so it is always inside a 7-day booking window that starts tomorrow.
 */
export function nextWeekday(dow, now = Date.now()) {
  const today = new Date(vnToday(now) + 'T00:00:00Z');
  const ahead = ((dow - today.getUTCDay() + 7) % 7) || 7;
  const d = new Date(today.getTime() + ahead * 86400000);
  const day = d.getUTCDate(), month = d.getUTCMonth();
  const dd = String(day).padStart(2, '0'), mm = String(month + 1).padStart(2, '0');
  return {
    iso: d.toISOString().slice(0, 10),
    vi: `${DOW_VI[dow]} ${dd}/${mm}`,
    en: `${DOW_EN[dow]} ${day} ${MON_EN[month]}`,
  };
}
