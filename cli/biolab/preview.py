"""
Local preview server.

Serves a module directory together with sdk/harness, a small page that plays
the role of the Moodle host: it loads the module in the same kind of sandboxed
frame, sends the init message with an editable configuration and logs every
saveState / submitScore call. Module files are sent with the same
Content-Security-Policy that the Moodle plugin uses, so problems such as
external scripts or network calls show up before deployment.
"""

from __future__ import annotations

import json
import mimetypes
import webbrowser
from functools import partial
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from . import paths
from .package import SHARED_FILES, default_config, validate_package

mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/javascript", ".mjs")


def module_csp(origin: str) -> str:
    """The policy applied to module files (kept identical to mod/biolab/classes/local/package_files.php)."""
    return ("sandbox allow-scripts; default-src 'none'; "
            f"script-src {origin} 'unsafe-inline'; style-src {origin} 'unsafe-inline'; "
            f"img-src {origin} data: blob:; font-src {origin} data:; media-src {origin} data: blob:; "
            "connect-src 'none'; form-action 'none'; base-uri 'none'")


class PreviewHandler(BaseHTTPRequestHandler):
    def __init__(self, *args, module_dir: Path, **kwargs):
        self.module_dir = module_dir
        super().__init__(*args, **kwargs)

    def log_message(self, format, *args):  # quieter console
        pass

    def do_GET(self):
        path = unquote(urlparse(self.path).path)
        harness = paths.sdk_dir() / "harness"
        if path in ("/", "/index.html"):
            return self._send_file(harness / "index.html")
        if path.startswith("/harness/"):
            return self._send_file(harness / path[len("/harness/"):], root=harness)
        if path == "/api/package":
            result = validate_package(self.module_dir)
            payload = {"manifest": result.manifest, "defaults": default_config(result.manifest or {}),
                       "validation": result.to_dict()}
            return self._send_bytes(json.dumps(payload).encode("utf-8"), "application/json")
        if path.startswith("/module/"):
            relative = path[len("/module/"):]
            origin = f"http://{self.headers.get('Host', 'localhost')}"
            extra = {"Content-Security-Policy": module_csp(origin)}
            if relative in SHARED_FILES:  # always serve the current SDK files, as pack does
                return self._send_file(paths.sdk_file(relative), headers=extra)
            return self._send_file(self.module_dir / relative, root=self.module_dir, headers=extra)
        self.send_error(HTTPStatus.NOT_FOUND)

    def _send_file(self, file: Path, root: Path = None, headers: dict = None):
        file = file.resolve()
        if root is not None and root.resolve() not in file.parents:
            return self.send_error(HTTPStatus.FORBIDDEN)
        if not file.is_file():
            return self.send_error(HTTPStatus.NOT_FOUND)
        content_type = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        if content_type.startswith("text/") or content_type in ("application/json", "image/svg+xml"):
            content_type += "; charset=utf-8"
        self._send_bytes(file.read_bytes(), content_type, headers)

    def _send_bytes(self, data: bytes, content_type: str, headers: dict = None):
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)


def serve(module_dir: Path, port: int = 8765, open_browser: bool = True) -> None:
    handler = partial(PreviewHandler, module_dir=module_dir.resolve())
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"BioLab preview of {module_dir} at {url} (Ctrl+C to stop)")
    if open_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
