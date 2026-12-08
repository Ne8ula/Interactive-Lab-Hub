"""Stage an existing portrait film and its phone keepsake. No generation services."""
import argparse
import ipaddress
import json
import math
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlsplit

from emotion_rooms import ROOMS

ROOM_SECONDS = 15
DISSOLVE_SECONDS = 1
SCAN_SECONDS = 10


def phone_url(value):
    url = urlsplit(value)
    host = (url.hostname or "").lower().rstrip(".")
    if url.scheme not in ("http", "https") or not host or url.username or url.password:
        raise ValueError("Supply the phone-accessible HTTP(S) URL for this room's page or GIF.")
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        address = None
    if host == "localhost" or host.endswith(".localhost") or (address and (address.is_loopback or address.is_unspecified)):
        raise ValueError("Use an address the visitor's phone can reach.")
    return value


def probe(path):
    result = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                             "-show_entries", "stream=width,height,duration:format=duration:format_tags=comment",
                             "-of", "json", str(path)], check=True, capture_output=True, text=True)
    data = json.loads(result.stdout)
    if not data.get("streams"):
        raise ValueError(f"No video stream in {path}")
    return data


def prepare(source, label, url, directory, room_at=None, *, card_image=None):
    import qrcode
    from PIL import Image
    phone_url(url)
    data = probe(source)
    video = data["streams"][0]
    duration = float(video.get("duration", data["format"]["duration"]))
    if video["width"] >= video["height"]:
        raise ValueError("Export the portrait display area before staging a room.")
    if room_at is None:
        room_at = duration
        comment = data["format"].get("tags", {}).get("comment", "")
        try:
            authored = json.loads(comment)
        except (ValueError, TypeError):
            authored = None
        if isinstance(authored, dict) and authored.get("kind") == "anywhere-door-source":
            if authored.get("room") != label:
                raise ValueError("The source film belongs to a different emotion.")
            if type(authored.get("room_at")) not in (int, float):
                raise ValueError("The source film is missing its reveal time.")
            room_at = authored["room_at"]
    if not math.isfinite(room_at) or not 0 <= room_at <= duration:
        raise ValueError("room-at must be the first fully revealed frame, in seconds within the film.")
    fade_at = room_at + ROOM_SECONDS
    close_at = fade_at + DISSOLVE_SECONDS + SCAN_SECONDS
    metadata = dict(version=1, room=label, url=url, room_at=room_at, close_at=close_at)
    directory.mkdir(parents=True, exist_ok=True)
    output = directory / (label + ".mp4")
    if source.resolve() == output.resolve():
        raise ValueError("Keep the source film in a separate authoring directory.")
    width, height = 480, 800
    if card_image is not None:
        card = card_image
    elif label in ROOMS:
        from room_qr import room_card
        card = room_card(label, url)
    else:
        code = qrcode.QRCode(border=4, box_size=1)
        code.add_data(url)
        code.make(fit=True)
        grid = code.make_image().convert("RGB")
        scale = int(width * .80) // grid.width
        if scale < 3:
            raise ValueError("Use a shorter keepsake URL for scanning on the 7-inch display.")
        size = grid.width * scale
        card = Image.new("RGB", (width, height), "white")
        card.paste(grid.resize((size, size), Image.Resampling.NEAREST),
                   ((width - size) // 2, (height - size) // 2))
    with tempfile.TemporaryDirectory(dir=directory) as temp:
        qr, film = Path(temp) / "qr.png", Path(temp) / "film.mp4"
        card.save(qr)
        filters = (
            f"[0:v]fps=25,scale={width}:{height}:force_original_aspect_ratio=decrease,"
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,"
            f"setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration={fade_at + 2}[room];"
            f"[1:v]fps=25,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[qr];"
            f"[room][qr]xfade=transition=fade:duration={DISSOLVE_SECONDS}:offset={fade_at:.4f}[out]"
        )
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
                        "-i", str(source), "-loop", "1", "-i", str(qr), "-filter_complex", filters,
                        "-map", "[out]", "-an", "-t", f"{close_at + 2:.4f}", "-c:v", "libx264",
                        "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                        "-metadata", "comment=" + json.dumps(metadata), str(film)], check=True)
        film.replace(output)
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("label", choices=[*ROOMS, "rehearsal"])
    parser.add_argument("source", type=Path)
    parser.add_argument("url", help="Phone-reachable URL of this room's keepsake page or GIF")
    parser.add_argument("--room-at", type=float, help="First fully revealed frame in seconds (default: embedded reveal time, otherwise end of source)")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parent / "rooms")
    options = parser.parse_args()
    print(prepare(options.source, options.label, options.url, options.out, options.room_at))
