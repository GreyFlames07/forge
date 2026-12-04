"""Run the example's isolated readiness demonstration, not the planned Forge Workspace API."""

import argparse
import json
from http.server import BaseHTTPRequestHandler, HTTPServer


class ReadinessHandler(BaseHTTPRequestHandler):
    """Serve a precise JSON readiness contract; unknown routes return 404."""

    def do_GET(self) -> None:
        """Report readiness for this demonstration process only."""
        if self.path != "/readyz":
            self.send_error(404)
            return
        body = json.dumps(
            {"status": "ready", "service": "forge-workspace-health-demo"}
        ).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main() -> None:
    """Start the loopback-only example listener."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4186)
    args = parser.parse_args()
    with HTTPServer(("127.0.0.1", args.port), ReadinessHandler) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
