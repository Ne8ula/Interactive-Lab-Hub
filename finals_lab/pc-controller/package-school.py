"""Pack the finished collection and pre-staged school films for offline playback."""
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
PC = ROOT / "pc-controller"
OUT = ROOT / "output"
KIT = OUT / "atlas-school-pi"
sys.path.insert(0, str(ROOT / "raspberry-pi"))
from prepare_room import probe
from exhibit import voice_recordings


def pack():
    labels = [r["label"] for r in json.loads((PC / "emotion-scenes.json").read_text("utf-8"))]
    for label in labels:
        film = KIT / "rooms" / (label + ".mp4")
        tag = json.loads(probe(film)["format"]["tags"]["comment"])
        if tag["room"] != label or tag["url"] != f"http://vaultpi.local:8091/{label}.gif":
            raise ValueError(f"Stage {label} with its school QR before packing.")
    controller = ROOT / "raspberry-pi"
    models = OUT / "anywhere-door-atlas"
    gallery = json.loads((models / "gallery.json").read_text("utf-8"))
    if len(labels) != 24 or set(gallery) != set(labels):
        raise ValueError("The gallery must contain the 24 exhibit rooms.")
    with TemporaryDirectory(dir=OUT) as temp:
        archive = Path(temp) / "Anywhere-Door-School.zip"
        with ZipFile(archive, "w") as z:
            prefix = "Anywhere Door School/"

            def add(path, name=None):
                target = name or path.relative_to(ROOT)
                method = ZIP_DEFLATED if path.suffix in {".glb", ".js", ".mjs", ".py", ".wav"} else 0
                z.write(path, prefix + Path(target).as_posix(), compress_type=method)

            launcher = "Start Anywhere Door.command"
            info = ZipInfo(prefix + launcher)
            info.create_system = 3
            info.external_attr = 0o100755 << 16
            z.writestr(info, (ROOT / launcher).read_text("utf-8").encode())
            add(ROOT / "docs/SCHOOL.md", "READ ME.md")
            for path in [*PC.glob("*.mjs"), PC / "style.css", PC / "room.html", PC / "emotion-scenes.json",
                         PC / "keepsake/dist/room.js", *(PC / "keepsake/licenses").glob("*.txt")]:
                add(path)
            add(models / "gallery.json")
            for label in labels:
                for suffix in (".glb", ".spz", ".cloud.gz", ".depth.gz"):
                    add(models / (label + suffix))
                add(OUT / "anywhere-door" / (label + ".png"))
                add(KIT / "rooms" / (label + ".mp4"))
                add(KIT / "keepsakes" / (label + ".gif"))
            add(KIT / "run.py")
            for name in ("door_proto", "emotion_rooms", "exhibit", "exhibit_media", "prepare_room", "room_qr"):
                add(controller / (name + ".py"), KIT.relative_to(ROOT) / "controller" / (name + ".py"))
            for path in [*voice_recordings().values(), *(controller / "qr-cards").glob("*.png")]:
                add(path, KIT.relative_to(ROOT) / "controller" / path.relative_to(controller))
        archive.replace(OUT / archive.name)


if __name__ == "__main__":
    pack()
