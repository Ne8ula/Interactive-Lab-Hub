"""Pack the finished collection and pre-staged school films for offline playback."""
import json
import shutil
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo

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
    (KIT / "keepsakes").mkdir(exist_ok=True)
    (KIT / "controller").mkdir(exist_ok=True)
    voice_dir = KIT / "controller/voice"
    voice_dir.mkdir(exist_ok=True)
    takes = [Path(shutil.copyfile(source, voice_dir / source.name))
             for source in voice_recordings().values()]
    for label in labels:
        shutil.copyfile(OUT / "anywhere-door-keepsakes" / (label + ".gif"), KIT / "keepsakes" / (label + ".gif"))
    card_dir = KIT / "controller/qr-cards"
    card_dir.mkdir(exist_ok=True)
    cards = [Path(shutil.copyfile(ROOT / "raspberry-pi/qr-cards" / (label + ".png"),
                                  card_dir / (label + ".png"))) for label in labels]
    for name in ("door_proto.py", "emotion_rooms.py", "exhibit.py", "exhibit_media.py", "prepare_room.py", "room_qr.py"):
        shutil.copyfile(ROOT / "raspberry-pi" / name, KIT / "controller" / name)
    shutil.copyfile(ROOT / "raspberry-pi/run_school_kit.py", KIT / "run.py")

    visits = PC / ".visits"
    with TemporaryDirectory(dir=OUT) as temp, closing(sqlite3.connect((visits / "visits.sqlite").as_uri() + "?mode=ro", uri=True)) as source:
        stage = Path(temp)
        with closing(sqlite3.connect(stage / "visits.sqlite")) as db:
            for table in ("visits", "rooms", "emotion_scenes"):
                db.execute(source.execute("SELECT sql FROM sqlite_master WHERE name=?", (table,)).fetchone()[0])
            rows = source.execute("""SELECT e.label,e.visit,e.source_hash,v.started,r.credits,r.view_count,r.depth_credits
                FROM emotion_scenes e JOIN visits v ON v.id=e.visit JOIN rooms r ON r.id=v.id
                WHERE r.stage='ready' AND v.status='ready'""").fetchall()
            if {r[0] for r in rows} != set(labels):
                raise ValueError("The authoring checkout needs all 24 completed rooms.")
            for label, visit, digest, started, credits, count, depth in rows:
                db.execute("INSERT INTO visits VALUES(?,?,'live',?,'ready','')", (visit, label, started))
                db.execute("INSERT INTO rooms(id,credits,stage,view_count,depth_credits) VALUES(?,?,'ready',?,?)",
                           (visit, credits, count, depth))
                db.execute("INSERT INTO emotion_scenes VALUES(?,?,?)", (label, visit, digest))
            db.commit()
        archive = stage / "Anywhere-Door-School.zip"
        with ZipFile(archive, "w") as z:
            prefix = "Anywhere Door School/"
            def add(path, name):
                z.write(path, prefix + str(name).replace("\\", "/"))
            launcher = "Start Anywhere Door.command"
            info = ZipInfo(prefix + launcher)
            info.create_system = 3
            info.external_attr = 0o100755 << 16
            z.writestr(info, (ROOT / launcher).read_text("utf-8").encode())
            add(ROOT / "docs/SCHOOL.md", "READ ME.md")
            for path in [*PC.glob("*.mjs"), PC / "style.css", PC / "room.html", PC / "emotion-scenes.json",
                         PC / "keepsake/dist/room.js", *(PC / "keepsake/licenses").glob("*.txt")]:
                add(path, path.relative_to(ROOT))
            saved = Path("pc-controller/school-rooms")
            add(stage / "visits.sqlite", saved / "visits.sqlite")
            for label, visit, *_ in rows:
                folder = visits / visit
                anchor = json.loads((folder / "room-anchor.json").read_text("utf-8"))
                clean = {k: anchor[k] for k in ("version", "distance", "overscan", "travelScale") if k in anchor}
                clean["frame"] = {"camera": anchor["frame"]["camera"]}
                clean["focus"] = {"pivot": anchor["focus"]["pivot"]} if anchor.get("focus") else None
                z.writestr(prefix + (saved / visit / "room-anchor.json").as_posix(), json.dumps(clean))
                for name in ("rough-cloud.bin", "depth.bin", "room.spz", "room-surfaces.glb", "room-surfaces-parallax.gif"):
                    add(folder / name, saved / visit / name)
                art = OUT / "anywhere-door" / (label + ".png")
                add(art, art.relative_to(ROOT))
                for sub, ext in (("rooms", ".mp4"), ("keepsakes", ".gif")):
                    path = KIT / sub / (label + ext)
                    add(path, path.relative_to(OUT))
            for path in [KIT / "run.py", *(KIT / "controller").glob("*.py"), *takes, *cards]:
                add(path, path.relative_to(OUT))
        archive.replace(OUT / archive.name)


if __name__ == "__main__":
    pack()
