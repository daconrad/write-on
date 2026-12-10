#!/usr/bin/env python3
"""Minimal local dev server for Write_On."""

import argparse
import http.server
import io
import os
import zipfile


FILES_TO_ZIP = [
    "index.html",
    "styles.css",
    "app.js",
    "ai_engine.js",
    "sample_doc.js",
    "server.py",
    "README.md",
]


def make_handler(directory):
  class WriteOnHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
      super().__init__(*args, directory=directory, **kwargs)

    def do_GET(self):
      if self.path.split("?")[0] == "/write_on.zip":
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
          for fname in FILES_TO_ZIP:
            fpath = os.path.join(directory, fname)
            if os.path.isfile(fpath):
              zf.write(fpath, arcname=os.path.join("write_on", fname))
        data = buf.getvalue()
        self.send_response(200)
        self.send_header("Content-Type", "application/zip")
        self.send_header("Content-Disposition", 'attachment; filename="write_on.zip"')
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
        return
      super().do_GET()

  return WriteOnHandler


def main():
  parser = argparse.ArgumentParser(description="Serve Write_On locally")
  parser.add_argument("--port", type=int, default=8091)
  parser.add_argument("--host", default="0.0.0.0")
  args = parser.parse_args()

  directory = os.path.dirname(os.path.abspath(__file__))
  handler = make_handler(directory)
  class ReusableThreadingHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
  with ReusableThreadingHTTPServer((args.host, args.port), handler) as httpd:
    print(f"Write_On serving {directory} at http://{args.host}:{args.port}", flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
  main()
