#!/usr/bin/env python3
"""Serve moshaver from a secure localhost origin for browser microphone access."""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def create_server() -> ThreadingHTTPServer:
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    for port in range(8765, 8865):
        try:
            return ThreadingHTTPServer(("127.0.0.1", port), handler)
        except OSError:
            continue
    raise OSError("No free localhost port found in the range 8765-8864")


def open_browser(url: str) -> bool:
    if sys.platform == "win32":
        candidates = [
            shutil.which("msedge.exe"),
            shutil.which("msedge"),
            shutil.which("chrome.exe"),
            shutil.which("chrome"),
        ]
        roots = [
            os.environ.get("ProgramFiles(x86)", ""),
            os.environ.get("ProgramFiles", ""),
            os.environ.get("LOCALAPPDATA", ""),
        ]
        candidates.extend(
            str(Path(base) / relative)
            for base in roots if base
            for relative in (
                "Microsoft/Edge/Application/msedge.exe",
                "Google/Chrome/Application/chrome.exe",
            )
        )
        for candidate in candidates:
            if candidate and Path(candidate).is_file():
                try:
                    subprocess.Popen(
                        [candidate, f"--app={url}", "--window-size=1440,900"],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                    )
                    return True
                except OSError:
                    continue
    try:
        return bool(webbrowser.open(url, new=1))
    except OSError:
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-open", action="store_true", help="start the server without opening a browser")
    args = parser.parse_args()

    try:
        server = create_server()
    except OSError as error:
        print(f"Could not start the local moshaver server: {error}", file=sys.stderr)
        return 1

    url = f"http://localhost:{server.server_address[1]}/index.html"
    print(f"Moshaver is available at {url}")
    print("Keep this window open while using the local microphone; press Ctrl+C to stop the server.")
    if not args.no_open and not open_browser(url):
        print("Could not open a browser automatically; open the URL above manually.", file=sys.stderr)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nMoshaver local server stopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
