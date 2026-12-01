"""HTML pages of LAP for Blender, in Vietnamese and English. Every value from a link is escaped."""
import html
import time
from urllib.parse import quote

from . import engine

T = {
    'vi': {
        'brand': 'LAP cho Blender', 'home_h1': 'Blender đã sẵn sàng nhận link',
        'home_lead': 'Nhờ bất kỳ trợ lý AI nào viết một link. Mở link là thấy ảnh xem trước; bạn bấm Áp dụng thì Blender mới thay đổi, và luôn hoàn tác được.',
        'status': 'Đang chạy', 'scene': 'Cảnh đang mở', 'objects': 'vật thể', 'copy_h': 'Dán vào ChatGPT, Claude hoặc Gemini',
        'copy_lead': 'Chép đoạn này, dán vào khung chat rồi nói bạn muốn gì. AI sẽ trả lời bằng một link.',
        'copy_btn': 'Chép', 'copied': 'Đã chép', 'prompt_ask': 'Tôi muốn: ',
        'recent': 'Thay đổi gần đây', 'none_yet': 'Chưa có thay đổi nào.', 'for_ai': 'Cho AI',
        'edit_h1': 'Xem trước thay đổi', 'edit_new': 'Dựng cảnh mới', 'steps': 'Các bước', 'before': 'Trước', 'after': 'Sau',
        'rendering': 'Đang render ảnh xem trước…', 'render_failed': 'Không render được ảnh xem trước.',
        'apply': 'Áp dụng vào Blender', 'apply_new': 'Dựng cảnh mới trong Blender', 'applying': 'Đang áp dụng…',
        'safe': 'Mở link không thay đổi gì trong Blender. Chỉ nút Áp dụng mới thay đổi, và có thể hoàn tác.',
        'issues': 'Cần xem lại', 'warnings': 'Lưu ý', 'fix': 'Mở link đã sửa', 'blocked': 'Sửa các lỗi trên rồi mới áp dụng được.',
        'temp_light': 'Cảnh chưa có đèn: ảnh xem trước dùng ánh sáng tạm.',
        'receipt_h1': 'Đã áp dụng vào Blender', 'undone_h1': 'Đã hoàn tác', 'undo': 'Hoàn tác thay đổi này',
        'receipt_lead': 'Mỗi lần áp dụng là một bước, nên Ctrl+Z trong Blender cũng bỏ được.', 'back': 'Về trang chính',
        'missed': 'Không khôi phục được: ', 'busy': 'Blender đang bận (có thể đang render hoặc mở hộp thoại). Thử lại sau giây lát.',
        'not_found': 'Không có trang này.', 'origin': 'Chỉ trang xem trước của LAP cho Blender mới áp dụng được thay đổi.',
        'token': 'Link xem trước không hợp lệ hoặc đã cũ. Mở lại link từ trợ lý AI.',
        'stale': 'Cảnh đã thay đổi từ lúc xem trước. Mở lại để xem ảnh mới rồi áp dụng.', 'reopen': 'Xem trước lại',
        'expired': 'Bản xem trước đã quá 30 phút. Mở lại để xem ảnh mới.', 'at': 'lúc',
        'code_h': 'Code Python (chỉ chạy khi bấm Áp dụng)', 'code_note': 'Ảnh xem trước chưa gồm phần code: code không bao giờ chạy lúc mở link. Code Python đọc và sửa được mọi file trên máy bạn: chỉ bấm Áp dụng khi bạn hiểu đoạn code này.',
        'output': 'Kết quả in ra', 'error': 'Code bị lỗi', 'failed': 'Bước không làm được', 'code_undo': 'Phần code: hoàn tác bằng Ctrl+Z trong Blender.',
        'agent_h': 'Quyền cho agent', 'agent_on': 'Agent trên máy đang được tự áp dụng: còn {m} phút, {n} lần{c}.', 'agent_off': 'Chưa cấp quyền cho agent. Cấp trong tab LAP của Blender nếu muốn Claude Code tự áp dụng.',
        'with_code': ', được chạy code', 'by_agent': 'agent', 'code_on': 'Đang cho phép code từ link thêm {m} phút.',
    },
    'en': {
        'brand': 'LAP for Blender', 'home_h1': 'Blender is ready for links',
        'home_lead': 'Ask any AI assistant to write a link. Opening it shows a preview; Blender only changes when you click Apply, and you can always undo.',
        'status': 'Running', 'scene': 'Open scene', 'objects': 'objects', 'copy_h': 'Paste into ChatGPT, Claude or Gemini',
        'copy_lead': 'Copy this, paste it into the chat and say what you want. The AI answers with a link.',
        'copy_btn': 'Copy', 'copied': 'Copied', 'prompt_ask': 'I want: ',
        'recent': 'Recent changes', 'none_yet': 'No changes yet.', 'for_ai': 'For AI',
        'edit_h1': 'Preview the change', 'edit_new': 'Build a new scene', 'steps': 'Steps', 'before': 'Before', 'after': 'After',
        'rendering': 'Rendering the preview…', 'render_failed': 'The preview could not be rendered.',
        'apply': 'Apply to Blender', 'apply_new': 'Build the new scene in Blender', 'applying': 'Applying…',
        'safe': 'Opening a link changes nothing in Blender. Only Apply does, and it can be undone.',
        'issues': 'Needs a fix', 'warnings': 'Notes', 'fix': 'Open the corrected link', 'blocked': 'Fix the problems above to apply.',
        'temp_light': 'The scene has no lights: the preview uses temporary light.',
        'receipt_h1': 'Applied to Blender', 'undone_h1': 'Undone', 'undo': 'Undo this change',
        'receipt_lead': 'Each apply is one step, so Ctrl+Z in Blender takes it back too.', 'back': 'Home',
        'missed': 'Could not restore: ', 'busy': 'Blender is busy (a render or a dialog may be open). Try again in a moment.',
        'not_found': 'Page not found.', 'origin': 'Only the LAP for Blender preview page can apply changes.',
        'token': 'This preview link is not valid or too old. Open the link from your AI assistant again.',
        'stale': 'The scene changed since the preview. Open it again to see fresh images, then apply.', 'reopen': 'Preview again',
        'expired': 'This preview is older than 30 minutes. Open it again for fresh images.', 'at': 'at',
        'code_h': 'Python code (runs only when you click Apply)', 'code_note': 'The preview images do not include the code: code never runs when a link is opened. Python code can read and change any file on your computer: apply it only if you understand it.',
        'output': 'Printed output', 'error': 'The code failed', 'failed': 'Steps that could not be done', 'code_undo': 'The code part: undo with Ctrl+Z in Blender.',
        'agent_h': 'Agent permission', 'agent_on': 'An agent on this computer may apply changes: {m} minutes and {n} applies left{c}.', 'agent_off': 'No agent permission. Grant one in the LAP tab in Blender to let Claude Code apply by itself.',
        'with_code': ', code allowed', 'by_agent': 'agent', 'code_on': 'Code from links is allowed for {m} more minutes.',
    },
}

e = html.escape


def page(lang, title, body):
    other = 'en' if lang == 'vi' else 'vi'
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} · {T[lang]['brand']}</title>
<link rel="icon" href="/static/icon.svg" type="image/svg+xml">
<link rel="describedby" href="/.well-known/lap.json" type="application/json">
<link rel="stylesheet" href="/static/lap.css">
</head>
<body>
<header class="top"><a class="brand" href="/?lang={lang}"><img src="/static/icon.svg" alt="" width="26" height="26"><strong>LAP</strong><span>{'cho' if lang == 'vi' else 'for'} Blender</span></a>
<nav><a href="/llms.txt">{T[lang]['for_ai']}</a><a href="?lang={other}" hreflang="{other}">{'English' if lang == 'vi' else 'Tiếng Việt'}</a></nav></header>
<main>{body}</main>
<script src="/static/lap.js"></script>
</body>
</html>"""


def prompt_text(state, lang, summary):
    t = T[lang]
    head = ('Read https://linkactionprotocol.com/blender/llms.txt (or ' + state.base + '/llms.txt if you can open it), '
            'then give me ONE link to ' + state.base + '/edit that does what I ask. Use the object names below exactly.')
    return f'{head}\n\n{summary}\n\n{t["prompt_ask"]}'


def home(lang, state, info):
    t = T[lang]
    recent = ''.join(_receipt_row(lang, state.receipts[r]) for r in state.order[:8]) or f'<p class="muted">{t["none_yet"]}</p>'
    prompt = prompt_text(state, lang, info['summary'])
    body = f"""
<section class="hero">
  <p class="eyebrow"><span class="dot"></span>{t['status']} · {e(state.base)} · Blender {e(info['version'])}</p>
  <h1>{t['home_h1']}</h1>
  <p class="lead">{t['home_lead']}</p>
</section>
<section class="card">
  <h2>{t['copy_h']}</h2>
  <p class="muted">{t['copy_lead']}</p>
  <textarea id="prompt" readonly rows="9">{e(prompt)}</textarea>
  <button class="btn" type="button" data-copy="prompt" data-done="{t['copied']}">{t['copy_btn']}</button>
</section>
<section class="card">
  <h2>{t['agent_h']}</h2>
  <p class="muted">{_grant_line(lang, state)}</p>
</section>
<section class="card">
  <h2>{t['scene']}: {e(info['scene'])} <small>{info['objects']} {t['objects']}</small></h2>
  <ul class="list">{recent}</ul>
</section>"""
    return page(lang, t['home_h1'], body)


def _grant_line(lang, state):
    t = T[lang]
    bits = []
    if state.grant_live():
        g = state.grant
        bits.append(t['agent_on'].format(m=max(0, round((g['until'] - time.time()) / 60)), n=g['left'], c=t['with_code'] if g['code'] else ''))
    else:
        bits.append(t['agent_off'])
    if state.code_ok_on_page():
        bits.append(t['code_on'].format(m=max(1, round((state.code_until - time.time()) / 60))))
    return ' '.join(bits)


def _receipt_row(lang, r):
    t = T[lang]
    when = time.strftime('%H:%M', time.localtime(r['at']))
    label = r['title'] or (r['steps'][0] if lang == 'vi' else r['steps_en'][0]) if r['steps'] else r['id']
    state = ('' if r['status'] == 'applied' else f' <span class="tag">{t["undone_h1"]}</span>') + (f' <span class="tag">{t["by_agent"]}</span>' if r.get('by') == 'agent' else '')
    return f'<li><a href="/r/{r["id"]}?lang={lang}">{e(label)}</a> <span class="muted">{t["at"]} {when}</span>{state}</li>'


def edit(lang, state, r):
    t = T[lang]
    steps = ''.join(f'<li>{e(engine.describe(s, lang))}</li>' for s in r['steps'])
    errors = [i for i in r['issues'] if i['severity'] == 'error']
    notes = [i for i in r['issues'] if i['severity'] != 'error']
    issue_li = lambda i: f'<li>{"<b>" + str(i["step"]) + ".</b> " if i["step"] else ""}{e(i["message"][lang])}</li>'
    issues = ''
    if errors:
        issues += f'<div class="box bad"><h2>{t["issues"]}</h2><ul>{"".join(issue_li(i) for i in errors)}</ul>' + \
                  (f'<a class="btn" href="{e(r["fix_url"])}&lang={lang}">{t["fix"]}</a>' if r['fix_url'] else '') + '</div>'
    if notes:
        issues += f'<div class="box note"><h2>{t["warnings"]}</h2><ul>{"".join(issue_li(i) for i in notes)}</ul>' + \
                  (f'<a href="{e(r["fix_url"])}&lang={lang}">{t["fix"]}</a>' if r['fix_url'] and not errors else '') + '</div>'
    shot = lambda which, label: f"""<figure class="shot" data-shot>
      <figcaption>{label}</figcaption>
      <div class="frame"><img src="/preview/{r['key']}/{which}.png" alt="{label}" data-fail="{t['render_failed']}"><span class="wait">{t['rendering']}</span></div>
    </figure>"""
    shots = (shot('before', t['before']) if not r['new'] else '') + shot('after', t['after'])
    code = f'<h2>{t["code_h"]}</h2><pre class="code">{e(r["code"])}</pre><p class="muted small">{t["code_note"]}</p>' if r.get('code') else ''
    can_apply = r['status'] == 'ready'
    title = r['title'] or (t['edit_new'] if r['new'] else t['edit_h1'])
    form = f"""<form class="apply" method="post" action="/apply?lang={lang}" data-busy="{t['applying']}">
      <input type="hidden" name="key" value="{e(r['key'])}"><input type="hidden" name="token" value="{e(r['token'])}">
      <button class="btn big" type="submit">{t['apply_new'] if r['new'] else t['apply']}</button>
    </form>""" if can_apply else f'<p class="muted">{t["blocked"]}</p>'
    body = f"""
<section class="hero">
  <p class="eyebrow">{t['edit_new'] if r['new'] else e(t['scene'] + ': ' + r['scene'])}</p>
  <h1>{e(title)}</h1>
  <p class="lead">{t['safe']}</p>
</section>
{issues}
<section class="shots{' one' if r['new'] else ''}">{shots}</section>
<p class="muted small" data-temp-light hidden>{t['temp_light']}</p>
<section class="card">
  <h2>{t['steps']} ({len(r['steps'])})</h2>
  <ol class="steps">{steps}</ol>
  {code}
  {form}
</section>"""
    return page(lang, title, body)


def receipt(lang, state, r):
    t = T[lang]
    steps = r['steps'] if lang == 'vi' else r['steps_en']
    missed = f'<p class="box note">{t["missed"]}{e(", ".join(r.get("missed") or []))}</p>' if r.get('missed') else ''
    if r.get('failed'):
        missed += f'<div class="box note"><h2>{t["failed"]}</h2><ul>' + ''.join(f'<li><b>{n}.</b> {e(msg)}</li>' for n, msg in r['failed']) + '</ul></div>'
    if r.get('error'):
        missed += f'<div class="box bad"><h2>{t["error"]}</h2><pre class="code">{e(r["error"])}</pre></div>'
    if r.get('output'):
        missed += f'<section class="card"><h2>{t["output"]}</h2><pre class="code">{e(r["output"])}</pre></section>'
    undo = f"""<form method="post" action="/r/{r['id']}/undo?lang={lang}" data-busy="…">
      <input type="hidden" name="token" value="{state.sign('undo:' + r['id'])}"><button class="btn ghost" type="submit">{t['undo']}</button></form>""" if r['status'] == 'applied' and not r.get('code') else (f'<p class="muted">{t["code_undo"]}</p>' if r.get('code') else '')
    body = f"""
<section class="hero">
  <p class="eyebrow">{t['scene']}: {e(r['scene'])} · {time.strftime('%H:%M:%S', time.localtime(r['at']))} · #{r['id']}</p>
  <h1>{t['receipt_h1'] if r['status'] == 'applied' else t['undone_h1']}</h1>
  <p class="lead">{t['receipt_lead']}</p>
</section>
{missed}
<section class="card"><ol class="steps">{''.join(f'<li>{e(s)}</li>' for s in steps)}</ol>{undo}
<p><a href="/?lang={lang}">{t['back']}</a></p></section>"""
    return page(lang, t['receipt_h1'], body)


def message(lang, key, job=None):
    t = T[lang]
    again = ''
    if job:
        again = f'<p><a class="btn" href="/edit?ops={quote(job["ops"], safe="/:,=;")}' + ('&scene=new' if job['new'] else '') + \
                (f'&title={quote(job["title"])}' if job['title'] else '') + f'&lang={lang}">{t["reopen"]}</a></p>'
    return page(lang, t['brand'], f'<section class="hero"><h1>{t["brand"]}</h1><p class="lead">{t[key]}</p>{again}<p><a href="/?lang={lang}">{t["back"]}</a></p></section>')
