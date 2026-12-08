"""Run the connected door and serve the matching keepsakes on the lab Wi-Fi."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import sys
from threading import Thread


def main():
    kit = Path(__file__).resolve().parent
    bench = Path.home() / "door-bench"
    python = Path.home() / "door/bin/python"
    controller = [str(python), str(bench / "exhibit.py"), "--rooms", str(kit / "rooms")]
    subprocess.run([*controller, "--check-rooms"], check=True, cwd=bench)
    host, port = "192.168.1.174", 8091
    handler = partial(SimpleHTTPRequestHandler, directory=str(kit / "keepsakes"))
    try:
        server = ThreadingHTTPServer((host, port), handler)
    except OSError as error:
        raise SystemExit(f"Cannot serve keepsakes on {host}:{port}: {error}. Check hostname -I and whether another test is running.")
    with server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            print(f"Phone check on the same Wi-Fi: http://{host}:{port}/proud.gif", flush=True)
            subprocess.run(["fusion_hat", "speaker", "enable"], check=True)
            return subprocess.run([*controller, "--reed-pass", "--speaker", "pulse", "--mic", "hat", *sys.argv[1:]], cwd=bench).returncode
        finally:
            server.shutdown()


if __name__ == "__main__":
    sys.exit(main())
