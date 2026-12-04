import os
import unittest
from pathlib import Path
from unittest import mock

import serve_local


class LocalServerTests(unittest.TestCase):
    def test_server_binds_only_to_loopback(self):
        server = serve_local.create_server()
        try:
            self.assertEqual(server.server_address[0], "127.0.0.1")
        finally:
            server.server_close()

    def test_browser_launch_oserror_is_nonfatal(self):
        with mock.patch.object(serve_local.sys, "platform", "linux"), mock.patch.object(
            serve_local.webbrowser, "open", side_effect=OSError("no desktop browser")
        ):
            self.assertFalse(serve_local.open_browser("http://localhost:8765/index.html"))

    def test_windows_browser_oserror_falls_back_to_webbrowser(self):
        url = "http://localhost:8765/index.html"
        with mock.patch.object(serve_local.sys, "platform", "win32"), \
                mock.patch.object(serve_local.shutil, "which", return_value=None), \
                mock.patch.dict(os.environ, {}, clear=True), \
                mock.patch.object(Path, "is_file", return_value=True), \
                mock.patch.object(serve_local.subprocess, "Popen", side_effect=OSError("blocked browser")), \
                mock.patch.object(serve_local.webbrowser, "open", return_value=True) as browser_open:
            self.assertTrue(serve_local.open_browser(url))
            browser_open.assert_called_once_with(url, new=1)


if __name__ == "__main__":
    unittest.main()
