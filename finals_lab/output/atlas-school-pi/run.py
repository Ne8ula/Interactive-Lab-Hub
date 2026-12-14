"""Run the school film kit from the Pi desktop, using the existing bench models."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import sys
from threading import Thread


def main():
    kit = Path(__file__).resolve().parent
    bench = Path.home() / "door-bench"
    source = kit / "controller/exhibit.py"
    if not source.is_file():
        source = kit.parents[1] / "raspberry-pi/exhibit.py"
    if not source.is_file():
        sys.exit("Missing exhibit.py. Copy the controller as described in docs/SCHOOL.md.")
    controller = [str(Path.home() / "door/bin/python"), str(source),
                  "--rooms", str(kit / "rooms"), "--model-cache", str(bench / "models/emotion"),
                  "--speech-model", str(bench / "models/vosk-model-small-en-us-0.15")]
    subprocess.run([*controller, "--check-rooms"], check=True)
    handler = partial(SimpleHTTPRequestHandler, directory=str(kit / "keepsakes"))
    with ThreadingHTTPServer(("", 8091), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            print("Phone check on the exhibit Wi-Fi: http://vaultpi.local:8091/proud.gif", flush=True)
            subprocess.run(["fusion_hat", "speaker", "enable"], check=True)
            return subprocess.run([*controller, "--reed-pass", "--speaker", "pulse", "--mic", "hat",
                                   *sys.argv[1:]], cwd=bench).returncode
        finally:
            server.shutdown()


if __name__ == "__main__":
    sys.exit(main())
