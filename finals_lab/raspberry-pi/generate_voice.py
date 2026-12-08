"""Record missing exhibit prompts on the authoring computer using ELEVENLABS_API_KEY."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import Request, urlopen
import wave

from exhibit import VOICE_ID, voice_recordings


def generate():
    key = os.environ.get("ELEVENLABS_API_KEY")
    ffmpeg = shutil.which("ffmpeg")
    if not key or not ffmpeg:
        raise SystemExit("Set ELEVENLABS_API_KEY and install ffmpeg on the authoring computer.")
    for text, path in voice_recordings().items():
        if path.is_file():
            with wave.open(str(path)) as audio:
                if audio.getnframes() > 0:
                    continue
        path.parent.mkdir(exist_ok=True)
        body = json.dumps({"text": text, "model_id": "eleven_multilingual_v2"}).encode()
        request = Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}?output_format=mp3_44100_128",
                          data=body, headers={"xi-api-key": key, "Content-Type": "application/json"})
        try:
            with urlopen(request, timeout=90) as response:
                mp3 = response.read()
        except HTTPError as error:
            raw = error.read().decode(errors="replace").replace(key, "[redacted]")
            raise SystemExit(f"{path.stem}: ElevenLabs HTTP {error.code}: {raw[:500]}") from None
        with TemporaryDirectory(dir=path.parent) as temp:
            take = Path(temp) / "take.wav"
            subprocess.run([ffmpeg, "-loglevel", "error", "-f", "mp3", "-i", "pipe:0",
                            "-ac", "1", "-ar", "24000", "-c:a", "pcm_s16le", str(take)],
                           input=mp3, check=True)
            with wave.open(str(take)) as audio:
                if audio.getnframes() < 2400:
                    raise ValueError(f"Empty or short take for {path.stem}")
            take.replace(path)
        print(f"Recorded {path.name}", flush=True)


if __name__ == "__main__":
    generate()
