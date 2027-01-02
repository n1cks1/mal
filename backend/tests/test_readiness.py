import socket
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

import yaml
from fastapi.testclient import TestClient

from app.healthcheck import SOCKET_TIMEOUT, check
from app.main import app


class ReadinessTests(unittest.TestCase):
    def test_api_responds_without_auth_or_openapi(self):
        with patch("app.main.refresh.run"), TestClient(app) as client:
            with patch.object(app, "openapi", side_effect=AssertionError):
                response = client.get("/healthz", follow_redirects=False)
            self.assertEqual((response.status_code, response.content), (200, b"ok"))
            self.assertEqual(response.headers["cache-control"], "no-store")
            self.assertNotIn("/healthz", client.get("/openapi.json").json()["paths"])

    def test_failed_startup_is_not_ignored(self):
        with patch("app.main.Thread") as worker:
            worker.return_value.start.side_effect = RuntimeError("startup failed")
            with self.assertRaisesRegex(RuntimeError, "startup failed"), TestClient(app):
                self.fail("a failed startup must not enter the serving phase")
            worker.return_value.start.assert_called_once_with()

    def test_probe_rejects_non_200_and_wrong_body(self):
        for status, body in [(204, b""), (302, b"ok"), (503, b"ok"), (200, b"okay")]:
            with self.subTest(status=status), patch("app.healthcheck.HTTPConnection") as factory:
                connection = factory.return_value
                response = connection.getresponse.return_value.__enter__.return_value
                response.status = status
                response.read.return_value = body
                with self.assertRaises(RuntimeError):
                    check()
                connection.request.assert_called_once_with("GET", "/healthz")
                connection.close.assert_called_once()

    def test_probe_fails_when_api_is_unavailable_or_stalled(self):
        with closing(socket.socket()) as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
            with self.assertRaises(ConnectionRefusedError):
                check(port)
            sock.listen()
            with self.assertRaises(TimeoutError):
                check(port, timeout=0.1)

    def test_compose_uses_probe_and_preserves_service_gates(self):
        root = Path(__file__).resolve().parents[2]
        services = yaml.safe_load((root / "compose.yaml").read_text())["services"]
        probe = services["backend"]["healthcheck"]
        self.assertEqual(probe["test"], ["CMD", "python", "-m", "app.healthcheck"])
        self.assertGreater(int(probe["timeout"].removesuffix("s")), SOCKET_TIMEOUT)
        self.assertGreaterEqual(int(probe["start_period"].removesuffix("s")), 120)
        for service in ("db", "redis"):
            self.assertEqual(services["backend"]["depends_on"][service]["condition"], "service_healthy")
        self.assertEqual(services["frontend"]["depends_on"]["backend"]["condition"], "service_healthy")
