"""Pure LAP parsing, discovery and resolution. No Krita imports or effects."""
import copy
import difflib
import hashlib
import json
import math
import re
from pathlib import Path
from urllib.parse import parse_qs, urlencode

CONFIG = json.loads(Path(__file__).with_name('config.json').read_text(encoding='utf-8'))
CODE = re.compile(r'^[a-z][a-z0-9_-]{0,39}$')
TRACKING = {'fbclid', 'gclid', 'gbraid', 'wbraid', 'dclid', 'msclkid', 'yclid', 'twclid', 'ttclid', 'igshid', 'mc_cid', 'mc_eid', '_ga', '_gl', 'ref', 'ref_src', 'srsltid', 'si'}


def link(base, path, params=None):
    return base + path + ('?' + urlencode(params, safe='/:,;|') if params else '')


def issue(code, param, message, url):
    # INV-2/INV-8: do not echo arbitrary query text into structured responses.
    return {'code': code, 'param': param, 'message': message,
            'suggestions': [{'label': 'Xem phương án hợp lệ', 'url': url}]}


def number(raw, low, high):
    value = float(raw)
    if not math.isfinite(value) or not low <= value <= high:
        raise ValueError('range')
    return value


def color(raw, config=CONFIG):
    raw = raw.lower()
    value = config['colors'].get(raw, raw)
    if not re.fullmatch(r'[0-9a-f]{6}([0-9a-f]{2})?', value):
        raise ValueError('color')
    return value


def typed(raw, kind, config):
    if kind in ('code', 'existing'):
        if not CODE.fullmatch(raw):
            raise ValueError('code')
        return raw
    if kind in ('box', 'line', 'point'):
        values = [number(v, -4096, 4096) for v in raw.split('/')]
        if len(values) != (2 if kind == 'point' else 4):
            raise ValueError('coordinates')
        if kind == 'box' and (values[2] <= 0 or values[3] <= 0):
            raise ValueError('size')
        return values
    if kind == 'points':
        values = [typed(v, 'point', config) for v in raw.split('|')]
        if not 2 <= len(values) <= 256:
            raise ValueError('points')
        return values
    if kind == 'colors':
        values = [color(v, config) for v in raw.split('/')]
        if len(values) != 2:
            raise ValueError('colors')
        return values
    if kind == 'color':
        return color(raw, config)
    if kind == 'boolean':
        if raw not in ('true', 'false'):
            raise ValueError('boolean')
        return raw == 'true'
    if kind == 'blend':
        if raw not in config['blend_modes']:
            raise ValueError('blend')
        return config['blend_modes'][raw]
    bounds = {'radius': (0, 2048), 'width': (0.1, 200), 'font_size': (8, 300),
              'percent': (0, 100), 'index': (0, 99)}
    value = number(raw, *bounds[kind])
    if kind == 'index' and int(value) != value:
        raise ValueError('index')
    return int(value) if kind == 'index' else value


def parse_ops(raw, layer_codes, config=CONFIG):
    """A bounded declarative language; never eval, exec, file or network commands."""
    if not isinstance(raw, str) or len(raw) > config['limits']['ops_length']:
        raise ValueError('Lệnh quá dài; hãy chia thành các bước nhỏ hơn.')
    chunks = [s.strip() for s in raw.split(';') if s.strip()]
    if not 1 <= len(chunks) <= config['limits']['operations']:
        raise ValueError('Cần từ 1 đến %s lệnh.' % config['limits']['operations'])
    known = set(layer_codes)
    plan = []
    last_created = 'artwork' if layer_codes == ['background', 'artwork'] else None
    current = last_created
    changed_properties = set()
    text_started = False
    for index, chunk in enumerate(chunks):
        head, *pairs = chunk.split(',')
        name, separator, target = head.partition(':')
        spec = config['operations'].get(name)
        if not spec or not separator:
            matches = difflib.get_close_matches(name, config['operations'], n=1)
            suggestion = (' Thử ' + matches[0] + '.') if matches else ' Xem bảng lệnh.'
            raise ValueError('Lệnh %s không được khai báo.%s' % (index + 1, suggestion))
        try:
            if text_started and name != 'text':
                raise ValueError('Tên lệnh: đặt toàn bộ text ở cuối phương án, trên layer mới trên cùng.')
            parsed_target = typed(target, spec['target'], config)
            args = {}
            for pair in pairs:
                key, sep, value = pair.partition('=')
                if not sep or key not in spec['params'] or key in args:
                    raise ValueError('Tên tham số sai hoặc lặp; dùng: ' + ', '.join(spec['params']))
                args[key] = typed(value, spec['params'][key], config)
            required = {'opacity': 'value', 'visible': 'value', 'move': 'by',
                        'blend': 'value', 'duplicate': 'as'}
            if name in required and required[name] not in args:
                raise ValueError('Thiếu ' + required[name])
            if spec['target'] == 'existing' and target not in known:
                nearest = difflib.get_close_matches(target, sorted(known), n=1)
                raise ValueError('Không có mã layer này.' + (' Thử ' + nearest[0] + '.' if nearest else ' Dùng layer:artwork trước.'))
            if name == 'layer':
                if target not in known:
                    last_created = target
                known.add(target)
                current = target
            if name == 'duplicate':
                if args['as'] in known:
                    raise ValueError('Mã layer mới đã tồn tại.')
                known.add(args['as'])
                current = args['as']
                last_created = None
            if name in ('opacity', 'visible', 'move', 'blend'):
                changed_properties.add(target)
            if name == 'text':
                if current is None or current != last_created or current in changed_properties:
                    raise ValueError('Tên lệnh: thêm layer:caption mới trước các lệnh text cuối cùng.')
                text_started = True
            if len(known) > config['limits']['layers']:
                raise ValueError('Vượt giới hạn số layer.')
            plan.append({'op': name, 'target': parsed_target, **args})
        except (ValueError, KeyError, TypeError) as exc:
            # Internal parse details never echo the supplied drawing/text.
            detail = str(exc) if str(exc).startswith(('Tên ', 'Thiếu ', 'Không ', 'Mã ', 'Vượt ')) else 'Sai kiểu hoặc ngoài giới hạn.'
            raise ValueError('Lệnh %s (%s): %s' % (index + 1, name, detail)) from None
    return plan, len(known)


def resolve(base, path, query, documents, config=CONFIG, text='', text_hash=None, text_lines=None):
    action = next((a for a in config['actions'] if a['path'] == path), None)
    if action is None:
        raise ValueError('Unknown action path')
    fallback = link(base, path, action['examples'][0]['query'])
    errors = []
    try:
        incoming = parse_qs(query, keep_blank_values=True, max_num_fields=30)
    except ValueError:
        incoming = {}
        errors.append(issue('invalid_param', 'query', 'Quá nhiều tham số.', fallback))
    params = {}
    for key, values in incoming.items():
        if key.startswith('utm_') or key in TRACKING or key == 'lap':
            continue
        if key not in action['params'] or len(values) != 1:
            errors.append(issue('invalid_param', 'query', 'Tham số không được khai báo hoặc bị lặp. Dùng: ' + ', '.join(action['params']), fallback))
        else:
            params[key] = values[0]
    canonical = link(base, path, params)
    result = {'lap': '1.0', 'action': action['id'], 'risk': action['risk'],
              'status': 'ready', 'summary': action['summary'], 'issues': errors,
              'canonical_url': canonical, 'commit': {'via': 'none' if action['kind'] == 'read' else 'page',
              'consent': 'none' if action['kind'] == 'read' else 'interactive'}}
    if action['kind'] == 'read':
        selected = params.get('id')
        result['understood'] = {'documents': [d for d in documents if not selected or d['id'] == selected]}
        if selected and not result['understood']['documents']:
            errors.append(issue('unknown_code', 'id', 'Tài liệu chưa được chia sẻ hoặc đã đóng.', base + '/documents.txt'))
        if errors:
            result['status'] = 'needs_input'
        return result, None
    plan = {'mode': 'create' if path == '/create' else 'edit', 'id': params.get('id', ''),
            'width': config['defaults']['width'], 'height': config['defaults']['height'],
            'background': config['defaults']['background'], 'operations': [], 'text': text}
    plan['text_hash'] = text_hash if text_hash is not None else hashlib.sha256(text.encode() if isinstance(text, str) else b'').hexdigest()
    layer_codes = ['background', 'artwork'] if path == '/create' else []
    source_version = 'new'
    if path == '/edit':
        doc = next((d for d in documents if d['id'] == plan['id']), None)
        if doc is None:
            errors.append(issue('unknown_code' if plan['id'] else 'missing_param', 'id', 'Chọn một tài liệu đã chia sẻ trong Krita.', base + '/documents.txt'))
        else:
            plan.update(width=doc['width'], height=doc['height'])
            layer_codes = [l['code'] for l in doc['layers']]
            source_version = doc['version']
    for key in ('width', 'height'):
        if key in params:
            try:
                value = number(params[key], 32, config['limits']['canvas'])
                if int(value) != value:
                    raise ValueError()
                plan[key] = int(value)
            except (ValueError, OverflowError):
                errors.append(issue('out_of_range', key, 'Kích thước phải là số nguyên từ 32 đến %s.' % config['limits']['canvas'], fallback))
    try:
        plan['background'] = color(params.get('background', plan['background']), config)
    except ValueError:
        errors.append(issue('unknown_code', 'background', 'Màu không hợp lệ; xem bảng màu.', base + '/commands.txt'))
    if not isinstance(text, str) or len(text) > config['limits']['text_length']:
        errors.append(issue('out_of_range', 'text', 'Nội dung chữ quá dài.', fallback))
        plan['text'] = ''
    try:
        plan['operations'], count = parse_ops(params.get('ops', ''), layer_codes, config)
    except ValueError as exc:
        count = len(layer_codes)
        errors.append(issue('invalid_param', 'ops', str(exc), fallback))
    line_count = text_lines if text_lines is not None else len(plan['text'].splitlines())
    if any(o['op'] == 'text' and o['target'] >= line_count for o in plan['operations']):
        errors.append(issue('missing_param', 'text', 'Điền nội dung chữ ở phần sau dấu # hoặc trên trang xem trước.', canonical + '#text=Hello'))
    if 'expected_layers' in params and params['expected_layers'] != str(count):
        # INV-3/C-05: quoted values never determine the actual document.
        errors.append(issue('value_updated', 'expected_layers', 'Số layer thực tế là %s.' % count, link(base, path, {k: v for k, v in params.items() if k != 'expected_layers'})))
    result['understood'] = {'width': plan['width'], 'height': plan['height'], 'layers': count, 'operations': len(plan['operations']), 'mode': plan['mode']}
    result['effects'] = [{'type': 'document.create', 'detail': 'Mở bản mới có layer và chia sẻ kết quả với LAP trên máy này. Giữ nguyên bản gốc, không lưu đè file.'}]
    # INV-3: bind both source and submitted text/operations to the seen version.
    version = hashlib.sha256(json.dumps([source_version, {k: v for k, v in plan.items() if k != 'text'}], ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    result['version'] = version
    blocking = [e for e in errors if e['code'] != 'value_updated']
    if blocking:
        result['status'] = 'needs_input'
    return result, plan


def manifest(base, config=CONFIG):
    actions = []
    for raw in config['actions']:
        action = {k: copy.deepcopy(raw[k]) for k in ('id', 'kind', 'risk', 'summary', 'params')}
        for param in action['params'].values():
            if 'source' in param:
                param['source'] = param['source'] + '#/'
        for size in ('width', 'height'):
            if size in action['params']:
                action['params'][size].update(maximum=config['limits']['canvas'], default=config['defaults'][size])
        keys = ','.join(action['params'])
        action['url_template'] = base + raw['path'] + ('{?' + keys + '}' if keys else '')
        action['resolve'] = {'json': True}
        action['examples'] = [{'utterance': e['utterance'], 'url': link(base, raw['path'], e['query'])} for e in raw['examples']]
        if raw['kind'] == 'propose':
            action['fragment'] = {'keys': {'text': {'type': 'text', 'description': 'Drawing text; lines indexed by text operations. Sent only on confirmation.'}}, 'max_length': 6000, 'uploads': base + '/commit'}
            action['commit'] = {'consent': 'interactive', 'idempotency': True}
            action['receipt'] = {'url_template': base + '/r/{id}', 'json': True}
        actions.append(action)
    return {'lap': '1.0', 'updated': config['updated'], 'provider': {'name': config['name'], 'url': base,
            'locale': 'vi', 'timezone': 'Asia/Ho_Chi_Minh'}, 'actions': actions,
            'docs': {'llms_txt': base + '/llms.txt', 'human': base + '/'},
            'data': {'documents': {'url': base + '/documents.txt', 'describes': 'Opted-in documents and layer codes'},
                     'colors': {'url': base + '/commands.txt', 'describes': 'Colors, operations, formats and limits'}}}


def guide(base, config=CONFIG):
    lines = ['Updated: ' + config['updated'], '# ' + config['name'],
             'Prepare an intent link for the person to open. The person reviews and confirms in the page; never commit for them.',
             'The provider opens a NEW layered document; it never overwrites the source or saves a file.',
             'Fixed read pages (follow these exact URLs):', base + '/documents.txt', base + '/commands.txt',
             'Manifest: ' + base + '/.well-known/lap.json',
             'Dimensions: 32..%s pixels; default %sx%s.' % (config['limits']['canvas'], config['defaults']['width'], config['defaults']['height']),
             'Colors: ' + ', '.join(config['colors']) + '; 6-digit RGB or 8-digit RGBA hex without # also accepted.',
             'Layer codes: background, artwork on new documents; use documents.txt for shared document IDs and existing layers.',
             'ops is a semicolon-separated list of op:target,key=value. Coordinates are pixels. No Python, paths, URLs or scripts.',
             'Text content belongs ONLY in #text=..., never in queries. text:0 uses line 0, text:1 line 1. Percent-encode reserved characters.',
             'Place text operations last, on a newly created top layer with default opacity/blend. Text stays in the browser until confirmation.',
             'Paste longer drawings into the page; links longer than 6000 characters are not required.']
    lines += [s['help'] for s in config['operations'].values()]
    lines.append('Blend modes: ' + ', '.join(config['blend_modes']))
    for a in manifest(base, config)['actions']:
        lines.append(a['id'] + ' (' + a['risk'] + '): ' + a['examples'][0]['url'])
    lines += ['Text example: ' + base + '/create?ops=text:0,at=50/100,size=48,color=navy#text=Hello',
              'document.edit needs id from documents.txt; if none is shared, ask the person to share a document in Krita.',
              'GET links and lap=json are read-only. POST /preview is page preparation, not consent.']
    return '\n'.join(lines) + '\n'
