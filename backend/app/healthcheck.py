"""Probe the local API without importing the application or following redirects."""

import sys
from http.client import HTTPConnection, HTTPException

SOCKET_TIMEOUT = 8


def check(port=8000, timeout=SOCKET_TIMEOUT):
    connection = HTTPConnection("127.0.0.1", port, timeout=timeout)
    try:
        connection.request("GET", "/healthz")
        with connection.getresponse() as response:
            if response.status != 200:
                raise RuntimeError(f"HTTP {response.status}")
            if response.read(3) != b"ok":
                raise RuntimeError("unexpected response body")
    finally:
        connection.close()


if __name__ == "__main__":
    try:
        check()
    except (OSError, HTTPException, RuntimeError) as error:
        sys.exit(f"backend /healthz: {error}")
