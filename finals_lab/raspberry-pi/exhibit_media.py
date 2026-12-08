"""Local speech I/O and portrait playback for the Pi desktop."""
import json
import socket
import subprocess
import tempfile
from threading import Timer
import time
from pathlib import Path


class Voice:
    def __init__(self, model_dir, mic, speaker, recordings):
        self.recordings = recordings
        for path in recordings.values():
            if not path.is_file():
                raise FileNotFoundError(f"Missing voice line: {path}. Copy the matching voice folder beside exhibit.py.")
        from vosk import Model, SetLogLevel
        SetLogLevel(-1)
        self.model = Model(str(model_dir))
        self.mic, self.speaker = mic, speaker

    def say(self, text):
        subprocess.run(["aplay", "-q", "-D", self.speaker, str(self.recordings[text])],
                       check=True, timeout=20)

    def listen(self):
        from vosk import KaldiRecognizer
        recognizer = KaldiRecognizer(self.model, 16000)
        command = ["arecord", "-q", "-D", self.mic, "-t", "raw", "-f", "S16_LE",
                   "-c", "1", "-r", "16000", "-d", "8"]
        with subprocess.Popen(command, stdout=subprocess.PIPE) as recorder:
            watchdog = Timer(12, recorder.kill)
            watchdog.start()
            try:
                while chunk := recorder.stdout.read(4000):
                    if recognizer.AcceptWaveform(chunk):
                        sentence = json.loads(recognizer.Result())["text"].strip()
                        if sentence:
                            return sentence
                if recorder.wait():
                    raise subprocess.CalledProcessError(recorder.returncode, command)
                return json.loads(recognizer.FinalResult())["text"].strip()
            finally:
                watchdog.cancel()
                if recorder.poll() is None:
                    recorder.kill()


class Player:
    """Keep one black fullscreen window on the display between visitors."""
    def __init__(self):
        self.temp = tempfile.TemporaryDirectory()
        self.socket_path = str(Path(self.temp.name) / "mpv.sock")
        self.process = subprocess.Popen([
            "mpv", "--no-config", "--fullscreen", "--idle=yes", "--force-window=immediate",
            "--no-terminal", "--no-osc", "--osd-level=0", "--cursor-autohide=always",
            "--no-audio", "--keep-open=yes", "--image-display-duration=inf",
            "--input-ipc-server=" + self.socket_path])
        self.path = None
        for _ in range(100):
            if self.process.poll() is not None:
                break
            if Path(self.socket_path).exists():
                return
            time.sleep(.05)
        self.close()
        raise RuntimeError("mpv could not open a window. Start from the Pi desktop.")

    def request(self, *command):
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
            client.settimeout(.5)
            client.connect(self.socket_path)
            client.sendall(json.dumps({"command": command, "request_id": 1}).encode() + b"\n")
            with client.makefile("rb") as stream:
                for line in stream:
                    reply = json.loads(line)
                    if reply.get("request_id") == 1:
                        if reply["error"] == "property unavailable":
                            return None
                        if reply["error"] != "success":
                            raise RuntimeError(f"mpv {command[0]}: {reply['error']}")
                        return reply.get("data")
        raise RuntimeError("Lost the local mpv player")

    def prepare(self, path):
        self.path = str(path.resolve())
        self.request("set_property", "pause", True)
        self.request("loadfile", self.path, "replace")

    def ready(self):
        return (self.path is not None and self.request("get_property", "path") == self.path
                and self.request("get_property", "time-pos") is not None
                and bool(self.request("get_property", "video-params")))

    def play(self):
        self.request("set_property", "pause", False)

    def position(self):
        return self.request("get_property", "time-pos") or 0

    def stop(self):
        self.request("stop")
        self.path = None

    def close(self):
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()
        self.temp.cleanup()
