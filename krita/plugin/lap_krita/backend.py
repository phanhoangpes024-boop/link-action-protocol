"""Krita adapter. Every method is called on Qt's main thread.

Design references: cyyprezz/krita-codex-mcp (Qt dispatch, projection sync,
stable layer IDs) and SanSaSane/krita-mcp (canvas feedback). Independently
implemented for LAP; no upstream MCP server or arbitrary code execution.
"""
import hashlib
import json
import secrets

from krita import Krita
from PyQt5.QtCore import QBuffer, QByteArray, QIODevice, QPointF, QRectF, Qt
from PyQt5.QtGui import QColor, QFont, QImage, QLinearGradient, QPainter, QPainterPath, QPen, QPolygonF
from .core import CONFIG


PROFILE = 'sRGB-elle-V2-srgbtrc.icc'


def sync(doc):
    doc.waitForDone()
    doc.refreshProjection()
    doc.waitForDone()


def png(image):
    data = QByteArray()
    buffer = QBuffer(data)
    buffer.open(QIODevice.WriteOnly)
    if not image.save(buffer, 'PNG'):
        raise ValueError('Không tạo được ảnh xem trước.')
    buffer.close()
    return bytes(data)


def qcolor(raw):
    # Colors in the language are RGBA, while QColor's string form is ARGB.
    return QColor(int(raw[:2], 16), int(raw[2:4], 16), int(raw[4:6], 16),
                  int(raw[6:8], 16) if len(raw) == 8 else 255)


class KritaBackend:
    def __init__(self):
        self.shared = {}

    def share(self, doc):
        self._supported(doc)
        for code, known in self.shared.items():
            if known == doc:
                return code
        code = 'd-' + secrets.token_hex(6)
        self.shared[code] = doc
        return code

    def revoke(self):
        self.shared.clear()

    def _document(self, code):
        doc = self.shared.get(code)
        if doc is None:
            raise ValueError('Tài liệu không được chia sẻ.')
        try:
            present = any(d == doc for d in Krita.instance().documents())
        except RuntimeError:
            present = False
        if not present:
            raise ValueError('Tài liệu đã đóng. Hãy chia sẻ lại trong Krita.')
        self._supported(doc)
        return doc

    @staticmethod
    def _supported(doc):
        if doc is None:
            raise ValueError('Mở một tài liệu trước.')
        if doc.colorModel() != 'RGBA' or doc.colorDepth() != 'U8' or doc.colorProfile() != PROFILE:
            raise ValueError('Bản đầu hỗ trợ RGBA 8-bit với profile sRGB-elle-V2-srgbtrc.icc. Hãy dùng bản chuyển đổi riêng.')
        if max(doc.width(), doc.height()) > CONFIG['limits']['canvas']:
            raise ValueError('Tài liệu vượt giới hạn kích thước của bản đầu.')
        pending = list(doc.rootNode().childNodes())
        count = 0
        while pending:
            node = pending.pop()
            count += 1
            if count > CONFIG['limits']['layers']:
                raise ValueError('Tài liệu vượt giới hạn số layer của bản đầu.')
            if node.type() not in ('paintlayer', 'grouplayer') or node.animated():
                raise ValueError('Bản đầu hỗ trợ paint layer và group layer tĩnh. Dùng bản sao đã chuyển đổi cho mask, vector hoặc animation.')
            rect = node.bounds()
            if rect.width() * rect.height() > 4194304:
                raise ValueError('Có layer vượt giới hạn 4 triệu pixel. Thu nhỏ một bản sao trước khi chia sẻ.')
            pending.extend(node.childNodes())

    @staticmethod
    def nodes(doc):
        result = []

        def walk(parent):
            for node in parent.childNodes():
                result.append(node)
                walk(node)
        walk(doc.rootNode())
        if len(result) > CONFIG['limits']['layers']:
            raise ValueError('Tài liệu vượt giới hạn số layer của bản đầu.')
        return result

    def description(self, code):
        doc = self._document(code)
        sync(doc)
        digest = hashlib.sha256()
        layers = []
        for index, node in enumerate(self.nodes(doc)):
            # INV-2: names and filesystem paths never leave the adapter.
            item = {'code': 'l%02d' % (index + 1), 'type': node.type(),
                    'visible': node.visible(), 'opacity': round(node.opacity() * 100 / 255, 2)}
            rect = node.bounds()
            private = [str(node.uniqueId()), node.name(), node.position().x(), node.position().y(), node.blendingMode(),
                       rect.x(), rect.y(), rect.width(), rect.height(),
                       node.locked(), str(node.parentNode().uniqueId()), item]
            digest.update(json.dumps(private, sort_keys=True).encode())
            # INV-3: include hidden and off-canvas pixels, not just the visible thumbnail.
            if rect.width() > 0 and rect.height() > 0:
                reader = node.pixelData if node.type() == 'paintlayer' else node.projectionPixelData
                digest.update(bytes(reader(rect.x(), rect.y(), rect.width(), rect.height())))
            layers.append(item)
        digest.update(('%s:%s:%s:%s:%s' % (doc.width(), doc.height(), doc.colorProfile(), doc.xRes(), doc.yRes())).encode())
        return {'id': code, 'width': doc.width(), 'height': doc.height(),
                'layers': layers, 'version': digest.hexdigest()}

    def documents(self):
        result = []
        for code in list(self.shared):
            try:
                result.append(self.description(code))
            except (ValueError, RuntimeError):
                # Closed/revoked documents are unavailable; never fall back to activeDocument.
                continue
        return result

    def source_image(self, code):
        doc = self._document(code)
        sync(doc)
        return png(doc.thumbnail(min(doc.width(), 1024), min(doc.height(), 1024)))

    def render(self, plan, publish=False):
        """INV-1: detached temporary document, no view and no file writes for previews.

        Commit publishes the same rendered pixels as a new editable document.
        The source is never mutated, even if rendering or display fails.
        """
        app = Krita.instance()
        doc = None
        shown = False
        before = None
        try:
            if plan['mode'] == 'edit':
                source = self._document(plan['id'])
                before = self.source_image(plan['id'])
                doc = source.clone()
                if doc is None:
                    raise ValueError('Krita không tạo được bản sao.')
                # A clone must never inherit an on-disk save destination.
                doc.setFileName('')
                doc.setName('LAP · Bản chỉnh sửa')
                layers = {'l%02d' % (i + 1): n for i, n in enumerate(self.nodes(doc))}
                current = next((n for n in reversed(list(layers.values())) if n.type() == 'paintlayer'), None)
            else:
                doc = app.createDocument(plan['width'], plan['height'], 'LAP · Tranh mới', 'RGBA', 'U8', PROFILE, 100.0)
                if doc is None:
                    raise ValueError('Krita không tạo được tài liệu.')
                # Do not assume whether a Krita build creates an initial layer.
                for node in doc.rootNode().childNodes():
                    node.remove()
                layers = {}
                background = self._new_layer(doc, 'background')
                image = QImage(doc.width(), doc.height(), QImage.Format_ARGB32)
                image.fill(qcolor(plan['background']))
                self._write(background, image)
                layers['background'] = background
                current = self._new_layer(doc, 'artwork')
                layers['artwork'] = current
                sync(doc)
                before = png(doc.thumbnail(min(doc.width(), 1024), min(doc.height(), 1024)))
            for command in plan['operations']:
                name, target = command['op'], command['target']
                if name == 'layer':
                    if target not in layers:
                        layers[target] = self._new_layer(doc, target)
                    current = layers[target]
                elif name == 'duplicate':
                    if layers[target].type() != 'paintlayer':
                        raise ValueError('Bản đầu chỉ nhân bản paint layer.')
                    new = layers[target].duplicate()
                    if new is None:
                        raise ValueError('Không nhân bản được layer.')
                    new.setName(command['as'])
                    parent = layers[target].parentNode()
                    parent.addChildNode(new, layers[target])
                    layers[command['as']] = new
                    current = new
                elif name in ('opacity', 'visible', 'move', 'blend'):
                    node = layers[target]
                    if name == 'opacity':
                        node.setOpacity(round(command['value'] * 255 / 100))
                    elif name == 'visible':
                        node.setVisible(command['value'])
                    elif name == 'move':
                        pos = node.position()
                        node.move(pos.x() + round(command['by'][0]), pos.y() + round(command['by'][1]))
                    else:
                        node.setBlendingMode(command['value'])
                else:
                    if name == 'text' and not plan['text']:
                        # SEC-5: text is composed locally by the preview page.
                        # It reaches Krita only with the person's commit.
                        continue
                    if current is None or current.type() != 'paintlayer' or current.locked():
                        raise ValueError('Chọn hoặc thêm một paint layer không khóa trước khi vẽ.')
                    self._draw(doc, current, command, plan['text'])
            sync(doc)
            self._supported(doc)
            after = png(doc.thumbnail(min(doc.width(), 1024), min(doc.height(), 1024)))
            if publish:
                if plan['mode'] == 'edit':
                    # Krita 5.2 clone()+addView does not register a clone in
                    # app.documents(). Publish its layer tree into a registered
                    # document instead; previews remain detached throughout.
                    registered = app.createDocument(doc.width(), doc.height(), 'LAP · Bản chỉnh sửa', 'RGBA', 'U8', PROFILE, doc.xRes())
                    try:
                        registered.setYRes(doc.yRes())
                        for node in registered.rootNode().childNodes():
                            node.remove()
                        for node in doc.rootNode().childNodes():
                            registered.rootNode().addChildNode(node.duplicate(), None)
                        sync(registered)
                    except Exception:
                        registered.setModified(False)
                        registered.close()
                        raise
                    doc.setModified(False)
                    doc.close()
                    doc = registered
                window = app.activeWindow()
                if window is None:
                    raise ValueError('Không có cửa sổ Krita để mở kết quả.')
                doc.setModified(True)
                view = window.addView(doc)
                if view is None:
                    raise ValueError('Không mở được kết quả trong Krita.')
                shown = True
                app.setActiveDocument(doc)
                code = self.share(doc)
                return {'id': code, 'width': doc.width(), 'height': doc.height(), 'layers': len(self.nodes(doc))}
            return before, after
        finally:
            if doc is not None and not shown:
                doc.setModified(False)
                doc.close()

    @staticmethod
    def _new_layer(doc, code):
        node = doc.createNode(code, 'paintlayer')
        doc.rootNode().addChildNode(node, None)
        return node

    @staticmethod
    def _write(node, image, x=0, y=0):
        image = image.convertToFormat(QImage.Format_ARGB32)
        ptr = image.constBits()
        ptr.setsize(image.byteCount())
        # Krita 5.2's Python binding returns None even when the write succeeds.
        written = node.setPixelData(QByteArray(bytes(ptr)), x, y, image.width(), image.height())
        if written is False:
            raise ValueError('Krita từ chối ghi pixel vào layer.')

    def _draw(self, doc, node, cmd, text):
        w, h = doc.width(), doc.height()
        # Krita RGBA/U8 is BGRA in memory on little-endian hosts (Qt ARGB32).
        # Only this exact format/profile is admitted by _supported.
        raw = bytes(node.pixelData(0, 0, w, h))
        if len(raw) != w * h * 4:
            raise ValueError('Dữ liệu pixel không đúng định dạng RGBA 8-bit.')
        image = QImage(raw, w, h, w * 4, QImage.Format_ARGB32).copy()
        painter = QPainter(image)
        painter.setRenderHint(QPainter.Antialiasing)
        painter.setRenderHint(QPainter.TextAntialiasing)
        try:
            tint = qcolor(cmd.get('color', 'ff765e'))
            painter.setPen(Qt.NoPen)
            painter.setBrush(tint)
            op, values = cmd['op'], cmd['target']
            if op == 'rect':
                painter.drawRoundedRect(QRectF(*values), cmd.get('radius', 0), cmd.get('radius', 0))
            elif op == 'ellipse':
                painter.drawEllipse(QRectF(*values))
            elif op in ('stroke', 'line'):
                painter.setBrush(Qt.NoBrush)
                painter.setPen(QPen(tint, cmd.get('width', 4), Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin))
                points = [values[:2], values[2:]] if op == 'line' else values
                path = QPainterPath(QPointF(*points[0]))
                for point in points[1:]:
                    path.lineTo(QPointF(*point))
                painter.drawPath(path)
            elif op == 'polygon':
                painter.drawPolygon(QPolygonF([QPointF(*p) for p in values]))
            elif op == 'gradient':
                gradient = QLinearGradient(0, 0, 0, h)
                gradient.setColorAt(0, qcolor(values[0]))
                gradient.setColorAt(1, qcolor(values[1]))
                painter.fillRect(0, 0, w, h, gradient)
            elif op == 'text':
                font = QFont('Segoe UI')
                font.setPixelSize(round(cmd.get('size', 48)))
                painter.setFont(font)
                painter.setPen(tint)
                painter.drawText(QPointF(*cmd.get('at', [40, 80])), text.splitlines()[values])
        finally:
            painter.end()
        # Coordinates are canvas-relative, even on a moved layer.
        self._write(node, image)
