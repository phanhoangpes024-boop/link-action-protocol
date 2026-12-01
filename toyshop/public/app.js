(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const toast = message => { const el=$('#toast');el.textContent=message;el.classList.add('visible');clearTimeout(window.toastTimeout);window.toastTimeout=setTimeout(()=>el.classList.remove('visible'),2800); };
  const storage = { get(k,fallback){try{return JSON.parse(localStorage.getItem(k))??fallback;}catch{return fallback;}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{}} };
  const menu=$('#menu-toggle'), dropdown=$('#category-dropdown');
  menu?.addEventListener('click',()=>{dropdown.hidden=!dropdown.hidden;menu.setAttribute('aria-expanded',String(!dropdown.hidden));});
  document.addEventListener('click',e=>{if(!menu?.contains(e.target)&&!dropdown?.contains(e.target)){if(dropdown)dropdown.hidden=true;menu?.setAttribute('aria-expanded','false');}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dropdown){dropdown.hidden=true;menu?.setAttribute('aria-expanded','false');}});
  const draft=storage.get('megatoys-draft',null);
  if(draft){$('#cart-link').href=draft.url;$('#cart-count').textContent=draft.qty;}
  $('#cart-link')?.addEventListener('click',()=>{if(!draft)toast('Chọn một món đồ chơi để bắt đầu nhé!');});
  const favorites=new Set(storage.get('megatoys-favorites',[]));
  $$('[data-favorite]').forEach(button=>{button.setAttribute('aria-pressed',String(favorites.has(button.dataset.favorite)));button.addEventListener('click',()=>{const key=button.dataset.favorite;favorites.has(key)?favorites.delete(key):favorites.add(key);button.setAttribute('aria-pressed',String(favorites.has(key)));storage.set('megatoys-favorites',[...favorites]);toast(favorites.has(key)?'Đã lưu món đồ chơi yêu thích':'Đã bỏ khỏi mục yêu thích');});});
  $$('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);toast('Đã sao chép mã đơn hàng');}catch{const range=document.createRange();range.selectNodeContents($('#receipt-id'));getSelection().removeAllRanges();getSelection().addRange(range);toast('Mã đơn đã được chọn. Bạn có thể sao chép.');}}));
  let filter='all',search='';
  function filterCards(){let count=0;$$('.products-section .product-card').forEach(card=>{const matches=(filter==='all'||card.dataset.category===filter)&&card.dataset.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(search.normalize('NFD').replace(/[\u0300-\u036f]/g,''));card.hidden=!matches;if(matches)count++;});if($('#no-results'))$('#no-results').hidden=count>0;}
  $$('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;$$('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));filterCards();}));
  const searchForm=$('.search-form');
  if($('#products')){searchForm?.addEventListener('submit',e=>{e.preventDefault();search=$('#search').value.toLowerCase().trim();filterCards();const r=$('#search-result');r.textContent=search?`Kết quả tìm kiếm cho “${$('#search').value.trim()}”`:'';r.hidden=!search;$('#products').scrollIntoView({behavior:'smooth'});});const q=new URL(location.href).searchParams.get('q');if(q){$('#search').value=q;search=q.toLowerCase().trim();filterCards();$('#search-result').textContent=`Kết quả tìm kiếm cho “${q}”`;$('#search-result').hidden=false;$('#products').scrollIntoView();}}
  const tracking=$('#tracking-form');
  tracking?.addEventListener('submit',e=>{e.preventDefault();const id=$('#order-code').value.trim().toUpperCase();if(!/^MT-[A-F0-9]{32}$/.test(id)){$('#tracking-error').textContent='Nhập đầy đủ mã MT- và 32 ký tự ở trang xác nhận đơn.';return;}location.assign('/r/'+id);});
  const detailQty=$('#detail-qty'),detailLink=$('[data-product-checkout]');
  function updateDetail(){const qty=Math.max(1,Math.min(10,Number(detailQty.value)||1));detailQty.value=qty;detailLink.href=`/checkout?item=${detailLink.dataset.productCheckout}&qty=${qty}&payment=cod`;}
  $$('[data-qty]').forEach(b=>b.addEventListener('click',()=>{detailQty.value=Number(detailQty.value)+Number(b.dataset.qty);updateDetail();}));detailQty?.addEventListener('change',updateDetail);
  const form=$('#checkout-form');
  if(!form)return;
  // INV-2, SEC-5: fragments are consumed locally, removed immediately, never autosaved.
  if(location.hash){const fragment=new URLSearchParams(location.hash.slice(1));let filled=false;for(const key of ['name','phone','address']){if(fragment.has(key)&&fragment.get(key)){form.elements[key].value=fragment.get(key).slice(0,key==='address'?300:80);filled=true;}}history.replaceState(null,'',location.pathname+location.search);$('#prefill-notice').hidden=!filled;}
  let seenVersion=form.dataset.version, canonicalItem=form.dataset.item, challenge=null,verified=false;
  let key=crypto.randomUUID(),busy=false,refreshing=false;
  const payment=()=>form.querySelector('input[name="payment"]:checked').value;
  const qty=Number(form.elements.qty.value), dialog=$('#captcha-dialog');
  function saveDraft(){storage.set('megatoys-draft',{url:`/checkout?item=${canonicalItem}&qty=${qty}&payment=${payment()}`,qty});$('#cart-link').href=`/checkout?item=${canonicalItem}&qty=${qty}&payment=${payment()}`;$('#cart-count').textContent=qty;}
  saveDraft();
  const showError=message=>{const el=$('#checkout-error');el.textContent=message;el.hidden=false;el.scrollIntoView({behavior:'smooth',block:'nearest'});};
  const setBusy=value=>{busy=value;$('#place-order').disabled=value||refreshing;$('#place-order').classList.toggle('loading',value);};
  async function api(path,data,extra={}){const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',...extra},body:JSON.stringify(data)});let result;try{result=await response.json();}catch{throw Error('Máy chủ chưa phản hồi đúng. Vui lòng thử lại.');}return {response,result};}
  async function newChallenge(){verified=false;challenge=null;$('#captcha-answer').value='';$('#captcha-error').textContent='';$('#captcha-question').textContent='Đang chuẩn bị câu hỏi…';$('#captcha-label').textContent='Tôi không phải người máy';$('#captcha-check').classList.remove('verified');try{const {response,result}=await api('/challenge',{});if(!response.ok)throw Error(result.error);challenge=result;$('#captcha-question').textContent=result.question;$('#captcha-answer').focus();}catch(e){$('#captcha-error').textContent=e.message;}}
  $('#captcha-open').addEventListener('click',()=>{dialog.showModal();newChallenge();});
  $('#captcha-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();}});
  $('#captcha-refresh').addEventListener('click',newChallenge);
  $('#captcha-form').addEventListener('submit',e=>{e.preventDefault();if(!challenge){$('#captcha-error').textContent='Chưa có câu hỏi. Hãy bấm đổi câu hỏi.';return;}const values=challenge.question.match(/\d+/g).map(Number);if(Number($('#captcha-answer').value)!==values[0]+values[1]){$('#captcha-error').textContent='Chưa đúng rồi, bạn thử lại nhé.';return;}verified=true;$('#captcha-check').classList.add('verified');$('#captcha-label').textContent='Đã xác minh mô phỏng';dialog.close();toast('Đã xác minh. Bạn có thể gửi đơn hàng demo.');});
  form.querySelectorAll('input[name="payment"]').forEach(input=>input.addEventListener('change',async()=>{
    $('#cod-panel').hidden=payment()!=='cod';$('#qr-panel').hidden=payment()!=='qr';$('#place-order-label').textContent=payment()==='cod'?'Gửi đơn hàng demo':'Giả lập đã thanh toán & gửi đơn';$('#checkout-error').hidden=true;
    key=crypto.randomUUID();refreshing=true;$('#place-order').disabled=true;
    const selected=payment();
    try{const response=await fetch(`/checkout?item=${canonicalItem}&qty=${qty}&payment=${selected}&lap=json`);const r=await response.json();if(r.status!=='ready')throw Error('Không thể cập nhật phương thức. Hãy tải lại trang.');if(payment()!==selected)return;seenVersion=r.understood.seen_version;saveDraft();history.replaceState(null,'',`/checkout?item=${canonicalItem}&qty=${qty}&payment=${selected}`);}catch(e){showError(e.message);}finally{refreshing=false;$('#place-order').disabled=busy;}
  }));
  // Any changed payload receives a fresh idempotency key after a previous attempt.
  form.addEventListener('input',e=>{if(['name','phone','address'].includes(e.target.name)&&!busy)key=crypto.randomUUID();});
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||refreshing)return;
    if(!form.reportValidity())return;
    if(payment()==='cod'&&!verified){dialog.showModal();await newChallenge();return;}
    setBusy(true);$('#checkout-error').hidden=true;
    const values=new FormData(form);
    const body={item:canonicalItem,qty,payment:payment(),seen_version:seenVersion,name:values.get('name'),phone:values.get('phone'),address:values.get('address'),confirmed:true,payment_confirmed:payment()==='qr',challenge_id:challenge?.id,challenge_answer:$('#captcha-answer').value};
    try{const {response,result}=await api('/orders',body,{'Idempotency-Key':key});if(!response.ok){if(result.code==='captcha'){verified=false;$('#captcha-check').classList.remove('verified');$('#captcha-label').textContent='Xác minh lại để gửi đơn';}if(result.code==='changed'&&result.resolution){const u=result.resolution.understood;seenVersion=u.seen_version;$('#summary-subtotal').textContent=new Intl.NumberFormat('vi-VN').format(u.subtotal)+'₫';$('#summary-shipping').textContent=u.shipping?new Intl.NumberFormat('vi-VN').format(u.shipping)+'₫':'Miễn phí';$('#summary-total').textContent=new Intl.NumberFormat('vi-VN').format(u.total)+'₫';$('#qr-total').textContent=new Intl.NumberFormat('vi-VN').format(u.total)+'₫';}throw Error(result.error??'Chưa gửi được đơn. Vui lòng thử lại.');}storage.set('megatoys-draft',null);location.assign(result.receipt_url);}catch(err){showError(err.message||'Kết nối bị gián đoạn. Bấm lại để thử gửi an toàn, không tạo đơn trùng.');setBusy(false);}
  });
})();
