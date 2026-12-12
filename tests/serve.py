# Statischer Testserver ohne Browser-Cache (damit E2E immer den aktuellen Code testet)
import http.server, functools, sys
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a): pass
root = sys.argv[1] if len(sys.argv) > 1 else 'app'
http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(H, directory=root)).serve_forever()
