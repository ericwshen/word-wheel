"""
Tiny local web server for Word Wheel development.

What it does that the stock `python3 -m http.server` doesn't:

  1. Sends "do not cache" HTTP headers on every response. (Tells the browser
     to always ask the server for a fresh copy.)

  2. When it serves index.html, it rewrites the <link href="style.css"> and
     <script src="foo.js"> tags so each URL gets a cache-busting suffix like
     ?v=12345 — where the number is the file's last-modified timestamp.
     Whenever you edit one of those files, the number changes, the URL
     changes, and the browser is forced to fetch the new version instead
     of using its cached copy.

Together those mean: edit a file, refresh on your phone, see the change.
No manual cache-busting URLs, no cache-clearing rituals.

Run with:
    cd "/Users/ericshen/Projects/Word Wheel"
    python3 server.py

Then visit http://<your-mac-ip>:8000 on any device on the same WiFi.
"""

import http.server
import os
import re
import socketserver

PORT = 8000
ROOT = os.path.dirname(os.path.abspath(__file__))

# Regex patterns that match the asset tags we want to version-stamp.
# Group 1 = the bit before the filename, group 2 = the filename, group 3 = the closing quote.
CSS_LINK = re.compile(r'(href=")([^"?]+\.css)(")')
JS_SCRIPT = re.compile(r'(src=")([^"?]+\.js)(")')


def stamp(match):
    """Take a matched <link>/<script> tag and add ?v=<file mtime> after the filename."""
    filename = match.group(2)
    full_path = os.path.join(ROOT, filename)
    try:
        version = int(os.path.getmtime(full_path))
    except OSError:
        # File missing — leave the tag untouched rather than break the page.
        return match.group(0)
    return f'{match.group(1)}{filename}?v={version}{match.group(3)}'


class DevHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Belt-and-suspenders: also send no-cache headers, in case the
        # browser ever decides to revalidate (some do, some don't).
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def do_GET(self):
        # Strip any ?query so /?r=1 still maps to index.html.
        path = self.path.split('?', 1)[0]
        if path in ('/', '/index.html'):
            self._serve_index_with_versions()
            return
        super().do_GET()

    def _serve_index_with_versions(self):
        index_path = os.path.join(ROOT, 'index.html')
        try:
            with open(index_path, 'r', encoding='utf-8') as f:
                html = f.read()
        except OSError:
            self.send_error(404, "index.html not found")
            return

        html = CSS_LINK.sub(stamp, html)
        html = JS_SCRIPT.sub(stamp, html)

        body = html.encode('utf-8')
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("0.0.0.0", PORT), DevHandler) as httpd:
        print(f"Word Wheel serving at 0.0.0.0:{PORT} (no-cache + auto-versioning). Ctrl+C to stop.")
        httpd.serve_forever()
