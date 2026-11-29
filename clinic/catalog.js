// INV-9: discovery, booking links and the human directory use this catalog.
export const services = [
  { code: 'general', name: 'Nội tổng quát', clinic: 'Phòng khám Mộc An', district: 'Quận 3', description: 'Lịch hẹn khám tổng quát tại cơ sở.', times: ['08:00', '09:30', '14:00'] },
  { code: 'dermatology', name: 'Da liễu', clinic: 'Trung tâm An Diệp', district: 'Bình Thạnh', description: 'Khung giờ khám chuyên khoa da liễu.', times: ['08:30', '10:00', '15:30'] },
  { code: 'dental', name: 'Răng hàm mặt', clinic: 'Nha khoa Vườn Sáng', district: 'Quận 7', description: 'Đặt hẹn thăm khám răng miệng.', times: ['09:00', '13:30', '16:00'] },
  { code: 'eyes', name: 'Mắt', clinic: 'Phòng khám Ánh Mai', district: 'Quận 3', description: 'Lịch khám mắt trực tiếp theo giờ.', times: ['08:00', '10:30', '14:30'] },
  { code: 'pediatrics', name: 'Nhi khoa', clinic: 'Phòng khám Mầm Xanh', district: 'Bình Thạnh', description: 'Khung giờ hẹn khám dành cho trẻ.', times: ['08:30', '09:30', '15:00'] },
  { code: 'ent', name: 'Tai mũi họng', clinic: 'Trung tâm Bình Yên', district: 'Quận 7', description: 'Lịch khám chuyên khoa tai mũi họng.', times: ['09:00', '14:00', '16:30'] },
];

export const brand = 'Lịch Mộc';
export const timezone = 'Asia/Ho_Chi_Minh';
export const readId = 'availability.read';
export const bookId = 'booking.create';
// ':' is legal in a query (RFC 3986); keeping HH:MM readable helps agents copy the format.
export const urlFor = (path, fields) => path + '?' + new URLSearchParams(fields).toString().replaceAll('%3A', ':');
export const bookUrl = (service, date, time) => urlFor('/book', { service, date, time });
export const slotsUrl = (service, date) => urlFor('/slots', { service, date });

export function bookingDates(now) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const midnight = Date.parse(today + 'T00:00:00Z');
  return Array.from({ length: 7 }, (_, i) => new Date(midnight + (i + 1) * 86400000).toISOString().slice(0, 10));
}

// rows: every open slot for the bookable days, as computed for this response.
export function discovery(origin, catalog, dates, rows, updated) {
  const available = rows[0];
  const service = available?.service ?? catalog[0].code;
  const date = available?.date ?? dates[0];
  const time = available?.time ?? catalog[0].times[0];
  const common = {
    service: { type: 'enum', enum: catalog.map(s => s.code), description: 'Mã chuyên khoa trong danh mục.' },
    date: { type: 'date', format: 'YYYY-MM-DD', description: 'Ngày khám theo giờ Việt Nam.' },
  };
  const read = { id: readId, kind: 'read', risk: 'R0', summary: 'Tra cứu giờ khám mẫu còn trống.', url_template: origin + '/slots{?service,date}', params: common, resolve: { json: true },
    examples: [{ utterance: 'Xem giờ khám còn trống.', url: origin + slotsUrl(service, date) }] };
  const book = { id: bookId, kind: 'propose', risk: 'R2', summary: 'Chuẩn bị lịch khám mẫu để người dùng kiểm tra và xác nhận.', url_template: origin + '/book{?service,date,time}',
    params: { ...Object.fromEntries(Object.entries(common).map(([k,v]) => [k, { ...v, required: true }])), time: { type: 'time', required: true, format: 'HH:MM' } },
    fragment: { prefill: { name: 'name' }, consent_required: true, max_length: 300 }, commit: { consent: 'interactive', idempotency: true }, resolve: { json: true }, receipt: { url_template: origin + '/r/{id}', json: true },
    examples: [{ utterance: 'Chuẩn bị một lịch khám mẫu.', url: origin + bookUrl(service,date,time) + '#name=Khach%20mau' }] };
  const manifest = { lap: '1.0', updated, provider: { name: brand, url: origin, locale: 'vi', timezone }, docs: { llms_txt: origin + '/llms.txt' },
    data: { catalog: { url: origin + '/catalog.txt', describes: 'Service codes and clinics' }, slots: { url: origin + '/days.txt', describes: 'Fixed daily availability pages' } }, actions: [read, book] };
  // Agents read the start of a page most carefully: the link formats come first, details after (PROTOCOL 7.2).
  const guide = [
    'Updated ' + updated + ' | ' + brand + ' (demo, fictional clinics)',
    'Write the link below; the user checks and confirms on the page.',
    'Book: ' + origin + '/book?service=CODE&date=YYYY-MM-DD&time=HH:MM#name=NAME',
    'See times: ' + origin + '/slots?service=CODE&date=YYYY-MM-DD',
    // INV-11: some assistants may open only URLs seen earlier in the same turn; reading the home page again fixes that.
    'If a link will not open, read ' + origin + '/ again, then open the link once more. Retry once only; if it still fails, give the user the link: the page checks the time.',
    'Codes: ' + catalog.map(s => s.code + ' (' + s.name + ')').join(', '),
    'Open times now (a time not listed is taken; use these, not times read earlier):',
    ...dates.map(d => d + ': ' + catalog.map(s => [s.code, ...rows.filter(r => r.date === d && r.service === s.code).map(r => r.time)].join(' ')).filter(x => x.includes(':')).join(' | ')),
    ...manifest.actions.map(a => 'Example ' + a.id + ': ' + a.examples[0].url),
    'Read pages: ' + [...Object.values(manifest.data).map(d => d.url), ...dates.map(d => origin + '/slots/' + d + '.txt')].join(' '),
    'Manifest: ' + origin + '/.well-known/lap.json',
  ].join('\n');
  return { manifest, guide };
}
