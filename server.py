#!/usr/bin/env python3
"""Minimal local dev server for Write_On.

Besides serving the app, it stores documents as Markdown (.md) files in a
folder on disk (./documents by default, or --docs-dir), so they persist across
sessions and can be opened in any other editor.

Document API (JSON):
  GET    /api/docs                 -> {"docs": [{"name", "title", "modified", "size"}]}
  GET    /api/docs/<name>.md       -> {"name", "content", "modified"}
  POST   /api/docs                 body {"title", "content"} -> creates a new file, {"name", ...}
  PUT    /api/docs/<name>.md       body {"content", "rename_to"?} -> saves, {"name", ...}
"""

import argparse
import http.server
import io
import json
import os
import re
import tempfile
import urllib.parse
import zipfile


FILES_TO_ZIP = [
    "index.html",
    "styles.css",
    "app.js",
    "ai_engine.js",
    "sample_doc.js",
    "server.py",
    "README.md",
    "fonts/fonts.css",
    "fonts/OFL.txt",
]

MAX_BODY_BYTES = 10 * 1024 * 1024
SAFE_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{0,150}\.md$")


def slugify(text):
  slug = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
  return slug[:80].strip("-") or "untitled"


def is_safe_name(name):
  return bool(SAFE_NAME_RE.match(name)) and ".." not in name and "/" not in name and "\\" not in name


def unique_name(docs_dir, base, exclude=None):
  """Return '<base>.md', or '<base>-2.md', '<base>-3.md'... if taken."""
  candidate = f"{base}.md"
  n = 2
  while os.path.exists(os.path.join(docs_dir, candidate)) and candidate != exclude:
    candidate = f"{base}-{n}.md"
    n += 1
  return candidate


def read_title(path):
  """First Markdown heading (or first non-empty line) of a file."""
  try:
    with open(path, "r", encoding="utf-8") as f:
      for line in f:
        line = line.strip()
        if not line or line.startswith("<!--"):
          continue
        return line.lstrip("#").strip() or None
  except OSError:
    pass
  return None


def atomic_write(path, content):
  directory = os.path.dirname(path)
  fd, tmp = tempfile.mkstemp(dir=directory, prefix=".writeon-", suffix=".tmp")
  try:
    with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
      f.write(content)
    os.replace(tmp, path)
  except BaseException:
    if os.path.exists(tmp):
      os.unlink(tmp)
    raise


def doc_info(docs_dir, name):
  path = os.path.join(docs_dir, name)
  st = os.stat(path)
  return {
      "name": name,
      "title": read_title(path) or name[:-3],
      "modified": st.st_mtime,
      "size": st.st_size,
  }


def make_handler(directory, docs_dir):
  class WriteOnHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
      super().__init__(*args, directory=directory, **kwargs)

    # ---- helpers ----
    def _send_json(self, status, payload):
      data = json.dumps(payload).encode("utf-8")
      self.send_response(status)
      self.send_header("Content-Type", "application/json; charset=utf-8")
      self.send_header("Content-Length", str(len(data)))
      self.send_header("Cache-Control", "no-store")
      self.end_headers()
      self.wfile.write(data)

    def _error(self, status, message):
      self._send_json(status, {"error": message})

    def _read_json(self):
      length = int(self.headers.get("Content-Length") or 0)
      if length > MAX_BODY_BYTES:
        raise ValueError("Document too large")
      raw = self.rfile.read(length) if length else b"{}"
      body = json.loads(raw.decode("utf-8") or "{}")
      if not isinstance(body, dict):
        raise ValueError("Expected a JSON object")
      return body

    def _doc_name_from_path(self):
      """Returns (is_api, name). name is None for the collection URL."""
      path = urllib.parse.urlparse(self.path).path
      if path in ("/api/docs", "/api/docs/"):
        return True, None
      if path.startswith("/api/docs/"):
        return True, urllib.parse.unquote(path[len("/api/docs/"):])
      return False, None

    # ---- routes ----
    def do_GET(self):
      if self.path.split("?")[0] == "/write_on.zip":
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
          fonts_dir = os.path.join(directory, "fonts")
          font_files = sorted(
              os.path.join("fonts", f) for f in os.listdir(fonts_dir) if f.endswith(".woff2")
          ) if os.path.isdir(fonts_dir) else []
          for fname in FILES_TO_ZIP + font_files:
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

      is_api, name = self._doc_name_from_path()
      if not is_api:
        super().do_GET()
        return

      if name is None:
        docs = []
        for fname in os.listdir(docs_dir):
          if fname.endswith(".md") and is_safe_name(fname) and os.path.isfile(os.path.join(docs_dir, fname)):
            docs.append(doc_info(docs_dir, fname))
        docs.sort(key=lambda d: d["modified"], reverse=True)
        self._send_json(200, {"docs": docs, "folder": docs_dir})
        return

      if not is_safe_name(name):
        self._error(400, "Invalid document name")
        return
      path = os.path.join(docs_dir, name)
      if not os.path.isfile(path):
        self._error(404, "Document not found")
        return
      with open(path, "r", encoding="utf-8") as f:
        content = f.read()
      self._send_json(200, {"name": name, "content": content, "modified": os.stat(path).st_mtime})

    def do_POST(self):
      is_api, name = self._doc_name_from_path()
      if not is_api or name is not None:
        self._error(404, "Not found")
        return
      try:
        body = self._read_json()
      except (ValueError, json.JSONDecodeError) as e:
        self._error(400, str(e))
        return
      content = body.get("content", "")
      if not isinstance(content, str):
        self._error(400, "content must be a string")
        return
      new_name = unique_name(docs_dir, slugify(body.get("title")))
      atomic_write(os.path.join(docs_dir, new_name), content)
      self._send_json(201, doc_info(docs_dir, new_name))

    def do_PUT(self):
      is_api, name = self._doc_name_from_path()
      if not is_api or name is None:
        self._error(404, "Not found")
        return
      if not is_safe_name(name):
        self._error(400, "Invalid document name")
        return
      try:
        body = self._read_json()
      except (ValueError, json.JSONDecodeError) as e:
        self._error(400, str(e))
        return
      content = body.get("content")
      if not isinstance(content, str):
        self._error(400, "content must be a string")
        return

      path = os.path.join(docs_dir, name)
      target = name
      rename_to = body.get("rename_to")
      if rename_to:
        target = unique_name(docs_dir, slugify(rename_to), exclude=name)
      atomic_write(os.path.join(docs_dir, target), content)
      if target != name and os.path.exists(path):
        os.unlink(path)
      self._send_json(200, doc_info(docs_dir, target))

  return WriteOnHandler


def main():
  parser = argparse.ArgumentParser(description="Serve Write_On locally")
  parser.add_argument("--port", type=int, default=8091)
  parser.add_argument(
      "--host",
      default="127.0.0.1",
      help="Address to listen on (default 127.0.0.1, this computer only; use 0.0.0.0 to share on your network)",
  )
  parser.add_argument(
      "--docs-dir",
      default=None,
      help="Folder where documents are saved as .md files (default: ./documents next to server.py)",
  )
  args = parser.parse_args()

  directory = os.path.dirname(os.path.abspath(__file__))
  docs_dir = os.path.abspath(os.path.expanduser(args.docs_dir or os.path.join(directory, "documents")))
  os.makedirs(docs_dir, exist_ok=True)

  handler = make_handler(directory, docs_dir)
  class ReusableThreadingHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
  with ReusableThreadingHTTPServer((args.host, args.port), handler) as httpd:
    print(f"Write_On serving {directory} at http://{args.host}:{args.port}", flush=True)
    print(f"Documents are saved as .md files in {docs_dir}", flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
  main()
