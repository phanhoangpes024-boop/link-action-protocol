const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

const paths = {
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M4 10h16M8 14h2m3 0h2m-7 3h2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  pin: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.4"/>',
  medical: '<path d="M4 4v5a5 5 0 0 0 10 0V4m-8 0H4m8 0h2M9 14v1a5 5 0 0 0 10 0v-2"/><circle cx="19" cy="10" r="2.5"/>',
  heart: '<path d="M3 9c0-5 6-7 9-2 3-5 9-3 9 2 0 4-5 8-9 11-4-3-9-7-9-11Z"/><path d="M5 12h4l1-3 3 6 1-3h5"/>',
  tooth: '<path d="M4 8c-1-5 3-7 7-5l1 .5L13 3c4-2 8 0 7 5l-2 10c-.5 3-3 4-3 1l-.5-3c-.4-3-4.6-3-5 0L9 19c0 3-2.5 2-3-1Z"/>',
  people: '<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  book: '<path d="M4 5.5A3 3 0 0 1 7 3h13v16H7a3 3 0 0 0-3 2.5Zm0 0v16M8 7h7m-7 4h5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
};
function icon(name, size = 20) {
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
}

const styles = `
:root{color-scheme:light;--pine:#123e34;--green:#205847;--fern:#389168;--ink:#172e28;--muted:#526961;--line:#d6e2db;--soft:#e9f2eb;--white:#fff;--shell:min(1180px,calc(100% - 72px));font:16px/1.55 "Segoe UI",Arial,sans-serif;color:var(--ink);background:#fff}
*{box-sizing:border-box}body{margin:0}a{color:var(--green);text-underline-offset:3px}button,input,select,textarea{font:inherit}button,select{cursor:pointer}button:focus-visible,a:focus-visible,summary:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid #a65b19;outline-offset:3px}button:disabled{cursor:default}h1,h2,h3,p{margin:0}h1,h2,h3{line-height:1.22;letter-spacing:-.035em}svg{flex:none}a,button{touch-action:manipulation}[hidden]{display:none!important}
.top{border-bottom:1px solid #e5ece6;background:#fff}.top-in,.footer-in{width:var(--shell);margin:auto;display:flex;align-items:center;justify-content:space-between;gap:24px}.top-in{min-height:76px}.brand{display:inline-flex;gap:11px;align-items:center;text-decoration:none;color:var(--pine);font-size:1.57rem;letter-spacing:-.058em;font-weight:750;white-space:nowrap}.brandmark{width:34px;height:34px;position:relative;display:inline-block;color:#2c7356}.brandmark::before,.brandmark::after{content:"";display:block;background:currentColor;position:absolute;border-radius:2px 16px 2px 16px;transform:rotate(-5deg);width:15px;height:19px;left:1px;top:11px}.brandmark::after{border-radius:17px 2px 17px 2px;transform:rotate(4deg);left:17px;top:2px;width:16px;height:25px}.top nav{display:flex;align-items:center;gap:31px;margin-left:auto}.top nav a,.footer-in a{text-decoration:none;color:var(--muted);font-weight:600;font-size:.95rem}.top nav a:hover,.footer-in a:hover{text-decoration:underline;color:var(--pine)}.top .nav-cta,.primary,a.primary,button.primary,.content-area button[type=submit]{display:inline-flex;align-items:center;justify-content:center;gap:9px;padding:10px 19px;color:white;background:var(--pine);border:1px solid var(--pine);border-radius:9px;font-weight:650;text-decoration:none}.top .nav-cta:hover,.primary:hover,.content-area button[type=submit]:hover{background:#245d4a;color:#fff;text-decoration:none}
main{display:flex;flex-direction:column}.hero-shell,.directory,.how,.agent-guide,.content-area{width:var(--shell);margin-inline:auto}.hero-shell{margin-top:25px}.hero{isolation:isolate;position:relative;overflow:hidden;border-radius:25px;display:grid;grid-template-columns:1.08fr 1fr;align-items:stretch;background:#dfede2;min-height:342px}.hero-copy{padding:38px 24px 50px 48px;align-self:center;z-index:1}.demo-note{font-size:.79rem;font-weight:680;color:#265640;letter-spacing:.035em;display:inline-flex;gap:7px;align-items:center;margin-bottom:17px}.demo-note::before{content:"";height:1px;width:23px;background:currentColor}.hero h1{font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:clamp(2.6rem,4.45vw,4.25rem);line-height:1.07;letter-spacing:-.052em;color:var(--pine);margin-bottom:15px}.hero h1 em{font-weight:400;color:#386b50}.hero p{color:#3b584a;max-width:390px;line-height:1.55}.hero-image{position:relative;overflow:hidden;min-height:100%;border-top-left-radius:95px;border-bottom-left-radius:10px;margin:12px 12px 12px 0;min-height:300px;background:#bbd3be}.hero-image img{position:absolute;width:100%;height:100%;inset:0;object-fit:cover;object-position:center 46%}
.quick-form{position:relative;margin:-22px auto 0;width:calc(100% - 74px);z-index:2;display:grid;grid-template-columns:1.1fr .95fr auto;gap:16px;padding:18px 21px 18px 25px;align-items:end;border:1px solid var(--line);border-radius:16px;background:white;box-shadow:0 9px 25px #1736290c}.quick-form label{display:grid;gap:4px;font-size:.79rem;color:var(--muted);font-weight:630}.select-wrap{display:flex;align-items:center;position:relative;color:var(--pine);gap:7px}.select-wrap select{font-size:1rem;font-weight:600;padding:4px 23px 4px 0;appearance:none;border:0;background:transparent;width:100%;min-width:0;color:var(--ink)}.select-wrap .down{position:absolute;right:1px;pointer-events:none;display:flex}.quick-form label+label{padding-left:18px;border-left:1px solid var(--line)}.quick-form button{min-height:46px}.directory{padding-top:44px;scroll-margin-top:16px}.directory-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:22px}.section-title{font-size:clamp(1.65rem,3vw,2.3rem);font-weight:640;color:var(--pine);letter-spacing:-.055em}.section-desc{color:var(--muted);font-size:.97rem;margin-top:5px}.search{display:flex;align-items:center;border:1px solid #cbdacf;gap:9px;border-radius:9px;padding:8px 13px;color:var(--muted);width:270px;background:white}.search input{border:0;min-width:0;width:100%;background:transparent;color:var(--ink);font-size:.93rem;padding:2px}.search input:focus-visible{outline:none}.search:focus-within{outline:2px solid var(--fern)}.chips{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:19px}.chip{background:#fff;border:1px solid var(--line);border-radius:30px;padding:7px 15px;color:#435e50;font-size:.89rem;font-weight:600}.chip[aria-pressed=true]{background:var(--pine);border-color:var(--pine);color:white}.chip:hover{border-color:var(--green)}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}.service-card{display:flex;flex-direction:column;min-width:0;border:1px solid var(--line);border-radius:15px;padding:20px;background:white}.service-card:hover{border-color:#8eae9b;box-shadow:0 3px 13px #123e340a}.card-icon{width:42px;height:42px;background:#e3efe7;color:#347152;display:grid;place-items:center;border-radius:12px;margin-bottom:14px}.service-card:nth-child(3n+2) .card-icon{background:#f5e9dc;color:#906137}.service-card:nth-child(3n) .card-icon{background:#e4edf0;color:#3e6a77}.service-card h3{font-size:1.17rem;font-weight:680;color:var(--pine);margin-bottom:4px}.service-card .clinic-name{font-size:.95rem;color:var(--muted)}.service-card .location{display:flex;align-items:center;gap:5px;color:#4c6658;font-size:.86rem;margin-top:8px}.card-bottom{display:flex;justify-content:space-between;flex-wrap:wrap;gap:9px;border-top:1px solid #e4ede6;margin-top:17px;padding-top:12px;align-items:center}.card-bottom a{font-size:.9rem;font-weight:650}.book-first{display:inline-flex;align-items:center;gap:5px;text-decoration:none;padding:4px 8px;border-radius:6px;background:#edf3ec;color:#315d46}.empty{border:1px dashed var(--line);border-radius:15px;padding:24px;color:var(--muted)}
.how{border-top:1px solid var(--line);padding:28px 0;margin-top:37px}.how .section-title{font-size:1.45rem}.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:15px;margin-top:18px}.step{display:flex;align-items:flex-start;gap:10px;color:var(--muted);font-size:.94rem}.step svg{margin-top:3px;color:#4c765c}.step b{display:block;color:var(--ink);margin-bottom:1px}
.agent-guide{order:2;padding:12px 0 23px;scroll-margin-top:12px}.agent-guide details{border-top:1px solid var(--line);padding-top:14px;color:var(--muted)}.agent-guide summary{cursor:pointer;font-size:.91rem;font-weight:650;color:var(--green)}.agent-guide pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:.88rem;max-width:900px}.footer{border-top:1px solid var(--line);background:#f5f8f4}.footer-in{padding-block:18px;font-size:.89rem;color:var(--muted)}.footer .brand{font-size:1.1rem}.footer .brandmark{transform:scale(.65);margin-right:-8px}.footer-in a{font-weight:500}
.content-area{max-width:820px;padding:35px 0 48px;min-height:54vh}.content-area h1{font:500 clamp(2.1rem,5vw,3.2rem)/1.17 Georgia,serif;color:var(--pine);margin:12px 0 20px}.content-area h2,.content-area h3{margin:20px 0 10px;color:var(--pine)}.content-area p{margin:.7em 0}.content-area form,.content-area .panel,.content-area article{display:grid;gap:12px;background:#f6f9f5;border:1px solid var(--line);border-radius:15px;padding:22px;margin:18px 0}.content-area label{font-weight:600}.content-area input:not([type=checkbox]),.content-area select,.content-area textarea{display:block;width:100%;background:#fff;border:1px solid #9eb5a5;border-radius:7px;color:var(--ink);padding:9px 12px}.content-area button{padding:8px 13px;border:1px solid var(--line);background:white;border-radius:8px;color:var(--pine)}.content-area ul{padding-left:1.3rem}.content-area li{padding:5px 0}.content-area dt{color:var(--muted)}.content-area dd{margin:0 0 9px;font-weight:600}.content-area code,.content-area pre{overflow-wrap:anywhere}.content-area[role=status]{color:var(--pine)}
@media(max-width:850px){:root{--shell:calc(100% - 40px)}.top nav{gap:18px}.hero-copy{padding:29px}.hero{min-height:305px}.hero-image{min-height:260px}.quick-form{width:calc(100% - 28px)}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){:root{--shell:calc(100% - 28px)}.top-in{min-height:61px}.brand{font-size:1.36rem}.top nav a:not(.nav-cta){display:none}.top .nav-cta{padding:7px 11px;font-size:.86rem}.hero-shell{margin-top:13px}.hero{grid-template-columns:1fr;border-radius:19px}.hero-copy{padding:24px 24px 0}.hero h1{font-size:2.48rem;margin-bottom:9px}.hero h1 br{display:none}.hero p{font-size:.94rem}.demo-note{margin-bottom:10px}.hero-image{height:160px;min-height:0;margin:14px 12px 13px;border-radius:50px 9px 13px 9px}.hero-image img{object-position:center 40%}.quick-form{margin:8px auto 0;width:100%;grid-template-columns:1fr 1fr;padding:13px;gap:11px}.quick-form label+label{padding-left:9px}.select-wrap select{font-size:.93rem}.select-wrap>svg{display:none}.quick-form button{grid-column:1/-1;min-height:39px}.directory{padding-top:29px}.directory-head{display:block;margin-bottom:13px}.search{margin-top:12px;width:100%}.chips{gap:6px}.chip{padding:6px 11px}.cards{grid-template-columns:1fr}.service-card{padding:17px}.steps{grid-template-columns:1fr}.footer-in{align-items:flex-start;flex-direction:column;gap:5px}.footer .brand{display:none}.content-area{padding:20px 0 30px}.content-area form,.content-area article,.content-area .panel{padding:15px}}
@media(prefers-reduced-motion:no-preference){button,a,.service-card{transition:background-color .13s,border-color .13s,box-shadow .13s}}
`;

function brand() {
  return '<a class="brand" href="/" aria-label="Lịch Mộc, trang chủ"><span class="brandmark" aria-hidden="true"></span>Lịch Mộc</a>';
}

function guideBlock(guide) {
  if (!guide) return '';
  // INV-11: make the fixed read pages clickable even when the guide is collapsed for people.
  const linked = escape(guide).replace(/https?:\/\/[^\s<>]+/g, (url) => '<a href="' + url + '">' + url + '</a>');
  return '<aside class="agent-guide" id="agent-guide"><details><summary>Dành cho trợ lý AI</summary><pre lang="en">' + linked + '</pre></details></aside>';
}

function layout({ title, content, guide, head = '' }) {
  return '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#123e34"><title>' + escape(title) + ' · Lịch Mộc</title><link rel="describedby" type="application/json" href="/.well-known/lap.json"><style>' + styles + '</style>' + head + '</head><body><header class="top"><div class="top-in">' + brand() + '<nav aria-label="Điều hướng chính"><a href="/#directory">Chuyên khoa</a><a href="/#how">Cách đặt lịch</a><a class="nav-cta" href="/slots">' + icon('calendar',18) + 'Lịch khám</a></nav></div></header><main>' + guideBlock(guide) + content + '</main><footer class="footer"><div class="footer-in">' + brand() + '<span>Lịch khám và cơ sở mô phỏng · Dành cho trải nghiệm đặt lịch</span><a href="/llms.txt">Hướng dẫn LAP</a></div></footer></body></html>';
}

export function page({ title, content, guide = '', head = '' }) {
  return layout({ title, content: '<div class="content-area">' + content + '</div>', guide, head });
}

function dateLabel(date) {
  return new Intl.DateTimeFormat('vi-VN', { weekday:'short', day:'2-digit', month:'2-digit', timeZone:'UTC' }).format(new Date(date + 'T12:00:00Z'));
}

function serviceIcon(name) {
  const text = name.toLocaleLowerCase('vi');
  if (/tim|mạch/.test(text)) return 'heart';
  if (/răng|nha/.test(text)) return 'tooth';
  if (/nhi|gia đình/.test(text)) return 'people';
  if (/mắt/.test(text)) return 'eye';
  return 'medical';
}

function serviceCard(service, date, bookUrl) {
  const query = new URLSearchParams({service:service.code, date}).toString();
  const time = service.times[0];
  const first = time ? '<a class="book-first" href="' + escape(bookUrl(service.code,date,time)) + '" aria-label="Xem trước lịch ' + escape(service.name + ' ' + dateLabel(date) + ' ' + time) + '">' + icon('clock',15) + escape(time) + '</a>' : '';
  return '<article class="service-card" data-district="' + escape(service.district) + '"><span class="card-icon">' + icon(serviceIcon(service.name),24) + '</span><h3>' + escape(service.name) + '</h3><p class="clinic-name">' + escape(service.clinic) + '</p><span class="location">' + icon('pin',15) + escape(service.district) + '</span><div class="card-bottom"><a href="/slots?' + escape(query) + '">Xem lịch khám</a>' + first + '</div></article>';
}

export function home({ services, dates, bookUrl, guide = '', head = '' }) {
  const options = services.map(s => '<option value="' + escape(s.code) + '">' + escape(s.name + ' · ' + s.clinic) + '</option>').join('');
  const days = dates.map(d => '<option value="' + escape(d) + '">' + escape(dateLabel(d)) + '</option>').join('');
  const districts = [...new Set(services.map(s => s.district))];
  const chips = ['',...districts].map((district,i) => '<button type="button" class="chip" data-filter="' + escape(district) + '" aria-pressed="' + (i === 0) + '">' + escape(district || 'Tất cả') + '</button>').join('');
  const cards = services.map(s => serviceCard(s,dates[0],bookUrl)).join('');
  const content = `<div class="hero-shell"><section class="hero"><div class="hero-copy"><span class="demo-note">Phòng khám mô phỏng</span><h1>Tìm lịch khám<br> <em>phù hợp với bạn.</em></h1><p>Tra cứu chuyên khoa, chọn cơ sở và khung giờ trước khi xác nhận lịch hẹn.</p></div><div class="hero-image"><img src="/assets/consultation.webp" alt="Minh họa buổi trao đổi tại phòng khám" fetchpriority="high" width="820" height="540"></div></section>
  <form class="quick-form" action="/slots" method="get"><label>Chuyên khoa<span class="select-wrap">${icon('medical',20)}<select name="service">${options}</select><span class="down">${icon('chevron',16)}</span></span></label><label>Ngày khám<span class="select-wrap">${icon('calendar',20)}<select name="date">${days}</select><span class="down">${icon('chevron',16)}</span></span></label><button class="primary" type="submit">${icon('search',18)}Tìm khung giờ</button></form></div>
  <section class="directory" id="directory"><div class="directory-head"><div><h2 class="section-title">Khám theo chuyên khoa</h2><p class="section-desc" id="count" aria-live="polite">${services.length} dịch vụ khám</p></div><label class="search">${icon('search',18)}<input type="search" id="filter" autocomplete="off" placeholder="Tìm chuyên khoa hoặc cơ sở" aria-label="Tìm chuyên khoa hoặc cơ sở"></label></div><div class="chips" aria-label="Lọc theo khu vực">${chips}</div><div class="cards">${cards}</div><p class="empty" hidden>Chưa tìm thấy dịch vụ phù hợp. Hãy thử từ khóa hoặc khu vực khác.</p></section>
  <section class="how" id="how"><h2 class="section-title">Cách đặt lịch</h2><div class="steps"><div class="step">${icon('search')}<span><b>Chọn dịch vụ</b>Tìm chuyên khoa và cơ sở phù hợp.</span></div><div class="step">${icon('calendar')}<span><b>Xem khung giờ</b>Kiểm tra ngày và giờ còn nhận hẹn.</span></div><div class="step">${icon('check')}<span><b>Xác nhận lịch</b>Kiểm tra thông tin và nhận phiếu hẹn mẫu.</span></div></div></section>
  <script>
  (() => {
    const field = document.getElementById('filter');
    const buttons = [...document.querySelectorAll('[data-filter]')];
    const cards = [...document.querySelectorAll('.service-card')];
    const simplify = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').trim();
    let district = '';
    function update() {
      const query = simplify(field.value);
      let count = 0;
      for (const card of cards) {
        const visible = (!district || card.dataset.district === district) && simplify(card.textContent).includes(query);
        card.hidden = !visible;
        if (visible) count++;
      }
      document.getElementById('count').textContent = count + ' dịch vụ khám';
      document.querySelector('.empty').hidden = count > 0;
    }
    field.addEventListener('input', update);
    for (const button of buttons) button.addEventListener('click', () => {
      district = button.dataset.filter;
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      update();
    });
  })();
  </script>`;
  return layout({ title:'Tìm lịch khám', content, guide, head });
}
