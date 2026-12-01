import queue
import threading
import webbrowser
from pathlib import Path

from krita import Extension, Krita
from PyQt5.QtCore import QObject, QStandardPaths, QTimer
from PyQt5.QtWidgets import QApplication, QMessageBox

from .backend import KritaBackend
from .core import CONFIG, guide
from .server import LocalServer, Provider


class Job:
    def __init__(self, callback):
        self.callback = callback
        self.lock = threading.Lock()
        self.done = threading.Event()
        self.started = False
        self.cancelled = False
        self.result = None
        self.error = None


class Dispatcher(QObject):
    """No Krita API runs in an HTTP worker; timed-out queued jobs are cancelled."""
    def __init__(self):
        super().__init__()
        self.jobs = queue.Queue(maxsize=24)
        self.timer = QTimer(self)
        self.timer.timeout.connect(self.pump)
        self.timer.start(15)

    def call(self, callback):
        job = Job(callback)
        try:
            self.jobs.put_nowait(job)
        except queue.Full:
            raise TimeoutError('Krita queue full') from None
        if not job.done.wait(45):
            with job.lock:
                if not job.started:
                    job.cancelled = True
            # An already-running commit finishes and records its idempotency key.
            raise TimeoutError('Krita busy')
        if job.error:
            raise job.error
        return job.result

    def pump(self):
        try:
            job = self.jobs.get_nowait()
        except queue.Empty:
            return
        with job.lock:
            if job.cancelled:
                job.done.set()
                return
            job.started = True
        try:
            job.result = job.callback()
        except Exception as exc:
            job.error = exc
        finally:
            job.done.set()


class LapExtension(Extension):
    def __init__(self, parent):
        super().__init__(parent)
        self.backend = KritaBackend()
        self.dispatcher = None
        self.http = None
        self.provider = None

    def setup(self):
        self.dispatcher = Dispatcher()
        QApplication.instance().aboutToQuit.connect(self.stop)
        QTimer.singleShot(1500, self.start)

    def createActions(self, window):
        items = [('lap_open', 'LAP · Mở trang xem trước', self.open_page),
                 ('lap_share', 'LAP · Chia sẻ tài liệu đang mở', self.share),
                 ('lap_revoke', 'LAP · Ngừng chia sẻ tài liệu', self.revoke),
                 ('lap_copy', 'LAP · Sao chép hướng dẫn cho AI', self.copy_guide),
                 ('lap_start', 'LAP · Bật kết nối', self.start),
                 ('lap_stop', 'LAP · Tắt kết nối', self.stop)]
        for key, label, callback in items:
            action = window.createAction(key, label, 'tools/scripts')
            action.triggered.connect(callback)

    def start(self):
        if self.http:
            return
        port = CONFIG['port']
        base = 'http://127.0.0.1:%s' % port
        state = Path(QStandardPaths.writableLocation(QStandardPaths.AppDataLocation)) / 'lap-krita'
        provider = Provider(self.backend, self.dispatcher.call, base, state)
        try:
            self.http = LocalServer(provider, port)
        except OSError:
            self.message('Không bật được LAP', 'Cổng %s đang được dùng. Đóng bản Krita LAP khác rồi bật lại từ menu.' % port)
            return
        self.provider = provider
        self.thread = threading.Thread(target=self.http.serve_forever, kwargs={'poll_interval': .2}, daemon=True, name='lap-krita-http')
        self.thread.start()

    def stop(self):
        if self.http:
            self.provider.active = False
            with self.provider.lock:
                self.provider.previews.clear()
            self.http.shutdown()
            self.http.server_close()
            self.http = None
            self.provider = None
        self.backend.revoke()

    def open_page(self):
        self.start()
        if self.provider:
            webbrowser.open(self.provider.base + '/')

    def share(self):
        self.start()
        if not self.provider:
            return
        # INV-2: explicit native opt-in before exposing document pixels or metadata.
        parent = Krita.instance().activeWindow().qwindow()
        answer = QMessageBox.question(parent, 'Chia sẻ tài liệu với LAP?',
            'Ảnh và mã layer của tài liệu đang mở sẽ đọc được qua LAP trên máy này. '
            'Không chia sẻ tên file, đường dẫn hoặc tên layer gốc. Anh đồng ý chia sẻ tài liệu này?',
            QMessageBox.Yes | QMessageBox.No, QMessageBox.No)
        if answer != QMessageBox.Yes:
            return
        try:
            code = self.backend.share(Krita.instance().activeDocument())
            QApplication.clipboard().setText(guide(self.provider.base) + '\nShared document: ' + code)
            self.message('Đã chia sẻ', 'Đã sao chép hướng dẫn và mã tài liệu cho AI. Có thể ngừng chia sẻ bất cứ lúc nào trong menu LAP.')
        except ValueError as exc:
            self.message('Chưa chia sẻ được', str(exc))

    def revoke(self):
        self.backend.revoke()
        if self.provider:
            with self.provider.lock:
                self.provider.previews.clear()
        self.message('Đã ngừng chia sẻ', 'Các tài liệu đang mở không còn được liệt kê trên LAP.')

    def copy_guide(self):
        self.start()
        if self.provider:
            QApplication.clipboard().setText(guide(self.provider.base))
            self.message('Đã sao chép', 'Dán hướng dẫn vào cuộc trò chuyện AI và nói điều anh muốn vẽ.')

    @staticmethod
    def message(title, text):
        window = Krita.instance().activeWindow()
        QMessageBox.information(window.qwindow() if window else None, title, text)
