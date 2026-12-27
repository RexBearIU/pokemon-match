# Extended accept queue so parallel browser contexts can fetch all script modules.
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
class Preview(ThreadingHTTPServer):
    request_queue_size = 128
with Preview(("127.0.0.1", 5277), SimpleHTTPRequestHandler) as server:
    server.serve_forever()
