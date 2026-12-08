"""Installed Anywhere Door. All visitor-time sensing, speech and playback are local."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
import queue
from pathlib import Path
import shutil
import subprocess
import sys
import threading
import time

from door_proto import DoorInputs, ReedInput, SimHW, KNOCK_DEBOUNCE, KNOCK_GAP_MAX
from emotion_rooms import Classifier, ROOMS
from exhibit_media import Player, Voice
from prepare_room import DISSOLVE_SECONDS, ROOM_SECONDS, SCAN_SECONDS, phone_url, probe

INVITE = "All right, mate? Give the door two quick knocks."
QUESTION = "How are you feeling today, then? Tell me in one sentence."
RETRY_QUESTION = "Come again, mate? Tell me how you're feeling in one sentence."
THINK_PROMPT = "All right, give me a tick. Let me think of a place for you."
OPEN_PROMPT = "Okay, you can open the door now."
PASSAGE_PROMPTS = ("Gimme a moment.", "This way, then.", "Nearly there, mate.")
ROOM_INTROS = {
    "mad": "Got the hump? Give that lump of clay on the potter's wheel a good wallop.",
    "hurt": "That stings, doesn't it? This bookbinder knows how to mend something precious.",
    "threatened": "Come in out of that storm, mate. These pump house walls are good and thick.",
    "distant": "Fancy a bit of space? I've kept you the window seat overlooking the harbour.",
    "confused": "All at sixes and sevens? Let's follow one railway track and see where it goes.",
    "startled": "Blimey, did you jump? So did the spoon when that kitchen window flew open.",
    "amazed": "Cor, have a butcher's at that cloud. It's taller than the observatory!",
    "excited": "Raring to go, are you? Your bike's by the workshop door. Peaches in the basket.",
    "joyful": "You're full of the joys today. Look at that washing dancing in the sunshine.",
    "proud": "You sound proper chuffed. See that fine boat? It started with that wonky little model.",
    "optimistic": "Got a good feeling, have you? Look what's poking through the soil in the seed library.",
    "peaceful": "Lovely and peaceful in this bathhouse. You could sit here and listen to the lake.",
    "avoidance": "Not quite ready, eh? Take the long way down this sunny hall. No rush.",
    "disapproval": "Bit out of order, that. Who puts a railing across the reading room's best seat?",
    "awful": "What a rotten day. This breakfast room's had one too. Even the lemon's afloat.",
    "disappointed": "Bit of a washout, that. Come into the cinema booth. The popcorn's still dry.",
    "bored": "Time dragging? Bet that patch of sun reaches the scuff before anyone calls your name.",
    "lonely": "Fancy a chinwag? Pull up the spare chair at this little kitchen table.",
    "despair": "Sounds like it's been heavy going. Come in, love. Let's sit out the rain together.",
    "guilty": "Wish you could put it right? Pull up a chair. This tailor's still practising that stitch.",
    "insecure": "Got the wobbles? The dance studio's yours. Have a little practice while it's quiet.",
    "rejected": "Being left out hurts. I'll keep you company on this porch for a bit.",
    "anxious": "Mind going nineteen to the dozen? There's a cuppa waiting in the signal box.",
    "scared": "Bit scary in the dark, isn't it? Here, the cabin lantern's still going.",
}
SCAN_PROMPT = "Fancy keeping this room? Scan the QR code with your phone."
INVITE_SECONDS = 20
CLOSE_PROMPT = "All done? Pull the door closed when you're ready. Cheers."
BASE = Path(__file__).resolve().parent
VOICE_ID = "EQx6HGDYjkDpcli6vorJ"


def voice_recordings():
    prompts = {"invite": INVITE, "question": QUESTION, "retry": RETRY_QUESTION, "think": THINK_PROMPT,
               "open": OPEN_PROMPT, **{f"passage-{i}": line for i, line in enumerate(PASSAGE_PROMPTS, 1)},
               "scan": SCAN_PROMPT, "close": CLOSE_PROMPT, **ROOM_INTROS}
    # A changed line or voice gets a new filename so an old take cannot silently play.
    recordings = {}
    for name, text in prompts.items():
        digest = hashlib.sha256((VOICE_ID + "\n" + text).encode()).hexdigest()[:12]
        recordings[text] = BASE / "voice" / f"{name}-{digest}.wav"
    return recordings


class Presence:
    """Debounce both arrival and departure with three consecutive readings."""
    def __init__(self, near, far):
        self.near, self.far = near, far
        self.rearm()

    def rearm(self):
        self.present = False
        self.count = 0

    def update(self, mm):
        crossing = mm >= self.far if self.present else 0 < mm < self.near
        self.count = self.count + 1 if crossing else 0
        if self.count == 3:
            self.present = not self.present
            self.count = 0
            return self.present
        return None


def room_files(directory, demo_clip):
    return {room: demo_clip or directory / (room + ".mp4") for room in ROOMS}


def check_films(files, rehearsal=False):
    cues = {}
    urls = set()
    for path in dict.fromkeys(files.values()):
        if not path.is_file():
            raise ValueError(f"Missing room film: {path}. Use --demo-clip for a bench rehearsal.")
        info = probe(path)["format"]
        try:
            card = json.loads(info["tags"]["comment"])
            url = phone_url(card["url"])
            start, cue = float(card["room_at"]), float(card["close_at"])
            valid = (card["version"] == 1 and (rehearsal or card["room"] == path.stem)
                     and start >= 0 and math.isclose(cue, start + ROOM_SECONDS + DISSOLVE_SECONDS + SCAN_SECONDS)
                     and cue < float(info["duration"]) and url not in urls)
        except (ValueError, KeyError, TypeError):
            valid = False
        if not valid:
            raise ValueError(f"Stage {path.name} with prepare_room.py and its own keepsake URL.")
        urls.add(url)
        cues[path] = (start, cue)
    return cues


class Exhibit:
    def __init__(self, hw, films, cues, player, speak, capture, near=300, far=300):
        self.hw, self.films, self.cues = hw, films, cues
        self.player, self.speak, self.capture = player, speak, capture
        self.state = "IDLE" if hw.door_closed() else "WAIT_CLOSE"
        self.session = 0
        self.proximity = Presence(near, far)
        self.range_resume_at = 0
        self.entered = 0
        self.room = self.first_knock = None
        self.intro_due = self.scan_due = self.close_due = None
        self.passage_cues = []
        self.retry = 0
        self.last_probe = 0

    def enter(self, state, now):
        print(f"{self.state} -> {state}  [session {self.session}]", flush=True)
        self.state, self.entered = state, now

    def reset(self, now):
        if self.state == "INVITED":
            self.proximity.rearm()
        if self.room is not None:
            self.player.stop()
        self.room = self.first_knock = None
        self.intro_due = self.scan_due = self.close_due = None
        self.passage_cues.clear()
        self.retry = 0
        self.enter("IDLE" if self.hw.door_closed() else "WAIT_CLOSE", now)

    def poll_range(self, read_mm, now):
        if now >= self.range_resume_at and self.state != "INVITED":
            if self.proximity.update(read_mm()):
                self.presence(True, now)

    def presence(self, near, now):
        if near and self.state == "IDLE" and now >= self.range_resume_at and self.hw.door_closed():
            self.session += 1
            self.range_resume_at = now + INVITE_SECONDS
            self.enter("INVITED", now)
            self.speak(INVITE)

    def knock(self, now):
        if self.state != "INVITED" or now < self.entered or not self.hw.door_closed():
            return
        if self.first_knock is not None:
            gap = now - self.first_knock
            if gap < KNOCK_DEBOUNCE:
                return
            if gap <= KNOCK_GAP_MAX:
                self.first_knock = None
                print(f"Knock 2/2 ({gap:.2f} s apart)", flush=True)
                self.enter("LISTENING", now)
                self.capture(self.session, QUESTION)
                return
        if now < self.range_resume_at:
            self.first_knock = now
            print("Knock 1/2", flush=True)

    def answer(self, session, label, now):
        if session != self.session or self.state != "LISTENING" or not self.hw.door_closed():
            return
        if label is None:
            if self.retry == 0:
                self.retry = 1
                self.entered = now
                self.capture(session, RETRY_QUESTION)
            else:
                self.reset(now)
            return
        self.room = label
        print(f"Room selected: {label}", flush=True)
        self.enter("PREPARING", now)
        self.player.prepare(self.films[label])

    def tick(self, now):
        closed = self.hw.door_closed()
        if self.state == "WAIT_CLOSE":
            if closed:
                self.reset(now)
            return
        if self.state == "READY" and not closed:
            self.enter("OPEN", now)
            self.player.play()
            reveal, self.close_due = self.cues[self.films[self.room]]
            self.intro_due = reveal + 1.0
            # Leave room for the opening permission, silence between phrases, and the reveal.
            for fraction, line in zip((.16, .50, .81), PASSAGE_PROMPTS):
                at = reveal * fraction
                if 2 <= at <= reveal - 3 and (not self.passage_cues or at - self.passage_cues[-1][0] >= 6):
                    self.passage_cues.append((at, line))
            self.scan_due = self.close_due - SCAN_SECONDS
            return
        if (self.state == "OPEN" and closed) or (self.state != "OPEN" and not closed):
            self.reset(now)
            return
        age = now - self.entered
        if self.state == "INVITED" and now >= self.range_resume_at:
            # A first knock just before the deadline gets the normal double-knock interval.
            if self.first_knock is None or now - self.first_knock > KNOCK_GAP_MAX:
                self.reset(now)
        elif ((self.state == "LISTENING" and age > 40)
              or (self.state == "PREPARING" and age > 60)
              or (self.state == "READY" and age > 30)):
            self.reset(now)
        elif self.state == "PREPARING" and now - self.last_probe >= .15:
            self.last_probe = now
            if self.player.ready():
                self.enter("READY", now)
                self.speak(OPEN_PROMPT)
        elif self.state == "OPEN" and self.close_due is not None and now - self.last_probe >= .20:
            self.last_probe = now
            position = self.player.position()
            while self.passage_cues and position >= self.passage_cues[0][0]:
                at, line = self.passage_cues.pop(0)
                if position - at < 1.25:
                    self.speak(line)
            if self.intro_due is not None and position >= self.intro_due:
                if position < self.scan_due - DISSOLVE_SECONDS:
                    self.speak(ROOM_INTROS[self.room])
                self.intro_due = None
            if self.scan_due is not None and position >= self.scan_due:
                self.scan_due = None
                self.speak(SCAN_PROMPT)
            if position >= self.close_due:
                self.close_due = None
                self.speak(CLOSE_PROMPT)


class RehearsalPlayer:
    def prepare(self, path):
        print("Preload", path)

    def ready(self):
        return True

    def play(self):
        self.started = time.monotonic()
        print("Play from frame one")

    def position(self):
        return time.monotonic() - self.started

    def stop(self):
        pass

    def close(self):
        pass


def test_reed(reed_pass):
    reed = ReedInput(reed_pass=reed_pass)
    print("GPIO17 reed test. Open fully, pause, close fully. Ctrl+C to quit.", flush=True)
    previous = None
    try:
        while True:
            closed = reed.door_closed()
            if closed != previous:
                print("Door CLOSED" if closed else "Door OPEN", flush=True)
                previous = closed
            time.sleep(.01)
    finally:
        reed.button.close()


def play_prompt(voice, text):
    try:
        voice.say(text)
    except (OSError, subprocess.SubprocessError) as error:
        print(f"Speaker prompt failed: {error}", file=sys.stderr, flush=True)


def hear_answer(voice, classifier, listening):
    sentence = voice.listen()
    if not sentence.strip() or not listening():
        return None
    print(THINK_PROMPT, flush=True)
    play_prompt(voice, THINK_PROMPT)
    return classifier.select(sentence) if listening() else None


def run(args, films, cues):
    events = queue.Queue()
    if args.simulate:
        hw, player = SimHW(events, has_bolt_switch=False), RehearsalPlayer()
        voice = classifier = sensor = None
    else:
        import board
        from adafruit_vl53l0x import VL53L0X
        for program in ("mpv", "aplay", "arecord"):
            if not shutil.which(program):
                raise RuntimeError(f"Install {program} before starting the exhibit.")
        classifier = Classifier(args.model_cache)
        voice = Voice(args.speech_model, args.mic, args.speaker, voice_recordings())
        sensor = VL53L0X(board.I2C())
        hw, player = DoorInputs(events, reed_pass=args.reed_pass), Player()
    simulated_mm = args.far
    def read_mm():
        return simulated_mm if args.simulate else sensor.range

    audio = ThreadPoolExecutor(max_workers=1)
    closing = threading.Event()

    def speak(text):
        print(text, flush=True)
        if voice:
            session, state = exhibit.session, exhibit.state
            deadline = time.monotonic() + 1.25 if text in PASSAGE_PROMPTS else math.inf
            def say():
                states = ("READY", "OPEN") if state == "READY" else (state,)
                if (not closing.is_set() and exhibit.session == session and exhibit.state in states
                        and time.monotonic() <= deadline):
                    play_prompt(voice, text)
            audio.submit(say)

    def capture(session, prompt):
        print(prompt, flush=True)
        if not voice:
            return
        def listening():
            return not closing.is_set() and (exhibit.state, exhibit.session) == ("LISTENING", session)
        def record():
            try:
                if not listening():
                    return
                play_prompt(voice, prompt)
                if not listening():
                    return
                print("Listening for your sentence (up to 8 seconds).", flush=True)
                events.put(("answer", (session, hear_answer(voice, classifier, listening))))
            except Exception as error:
                events.put(("voice_error", (session, str(error))))
        audio.submit(record)

    exhibit = Exhibit(hw, films, cues, player, speak, capture, args.near, args.far)
    def keyboard():
        for line in sys.stdin:
            events.put(("key", line.strip()))
    threading.Thread(target=keyboard, daemon=True).start()
    print("Operator: s = status, r = reset, q = quit", flush=True)
    if args.reed_pass and not args.simulate:
        print("Reed pass counting starts CLOSED. If out of sync, fully shut the door and type sync-closed.", flush=True)
    if args.simulate:
        print("Simulation: near, far, k (two knocks), say <wheel label>, open, close")
    next_range = 0
    try:
        while True:
            now = time.monotonic()
            if now >= next_range:
                next_range = now + .15
                exhibit.poll_range(read_mm, now)
            try:
                kind, value = events.get(timeout=.025)
            except queue.Empty:
                kind, value = None, None
            now = time.monotonic()
            if kind == "knock":
                exhibit.knock(value)
            elif kind == "answer":
                exhibit.answer(*value, now)
            elif kind == "voice_error":
                session, message = value
                if exhibit.state == "LISTENING" and session == exhibit.session:
                    print("Voice input:", message, file=sys.stderr)
                    exhibit.answer(session, None, now)
            elif kind == "key":
                if value == "q":
                    break
                if value == "s":
                    print(exhibit.state, "session", exhibit.session, "room", exhibit.room,
                          "door_closed", hw.door_closed())
                elif value == "r":
                    exhibit.reset(now)
                elif value == "sync-closed" and args.reed_pass and not args.simulate:
                    if hw.reed.sync_closed():
                        exhibit.reset(now)
                        print("Door synchronized to CLOSED", flush=True)
                    else:
                        print("Reed is still active. Fully shut the door and retry.", flush=True)
                elif args.simulate:
                    if value in ("near", "far"):
                        simulated_mm = args.near / 2 if value == "near" else args.far
                        for _ in range(3):
                            exhibit.poll_range(read_mm, now)
                    elif value == "k":
                        exhibit.knock(now)
                        threading.Timer(.3, lambda: events.put(("knock", time.monotonic()))).start()
                    elif value.startswith("say "):
                        label = value[4:].strip().lower()
                        if label in ROOMS and exhibit.state == "LISTENING":
                            speak(THINK_PROMPT)
                        exhibit.answer(exhibit.session, label if label in ROOMS else None, now)
                    elif value == "open":
                        hw.closed = False
                    elif value == "close":
                        hw.closed = True
            exhibit.tick(now)
    finally:
        closing.set()
        player.close()
        audio.shutdown(wait=True, cancel_futures=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rooms", type=Path, default=BASE / "rooms")
    parser.add_argument("--demo-clip", type=Path, help="Use one existing film for all labels during setup")
    parser.add_argument("--simulate", action="store_true", help="Keyboard sensors, label input and simulated display")
    parser.add_argument("--reed-pass", action="store_true",
                        help="Start fully shut and infer position from one reed pulse per door movement")
    parser.add_argument("--test-reed", action="store_true", help="Test only the GPIO17 door sensor")
    parser.add_argument("--no-microswitch", action="store_true",
                        help=argparse.SUPPRESS)  # Accepted by older rehearsal commands.
    parser.add_argument("--check-rooms", action="store_true")
    parser.add_argument("--prepare-classifier", action="store_true")
    parser.add_argument("--classify", help="Test one sentence with the installed local model")
    parser.add_argument("--model-cache", type=Path, default=BASE / "models" / "emotion")
    parser.add_argument("--speech-model", type=Path, default=BASE / "models" / "vosk-model-small-en-us-0.15")
    parser.add_argument("--near", type=int, default=300, help="Arrival distance in mm")
    parser.add_argument("--far", type=int, default=None, help="Departure distance in mm")
    parser.add_argument("--mic", default="default", help="ALSA capture device")
    parser.add_argument("--speaker", default="default", help="ALSA playback device")
    args = parser.parse_args()
    if args.test_reed:
        test_reed(args.reed_pass)
        return
    if args.far is None:
        args.far = args.near
    if not 0 < args.near <= args.far:
        parser.error("Choose 0 < near <= far (millimeters).")
    if args.prepare_classifier or args.classify is not None:
        classifier = Classifier(args.model_cache, download=args.prepare_classifier)
        print(classifier.select(args.classify) if args.classify is not None else "Classifier ready")
        return
    films = room_files(args.rooms, args.demo_clip)
    if args.demo_clip:
        print("REHEARSAL: all 24 labels use", args.demo_clip)
    cues = (check_films(films, rehearsal=bool(args.demo_clip)) if args.check_rooms or not args.simulate
            else {path: (24, 24 + ROOM_SECONDS + DISSOLVE_SECONDS + SCAN_SECONDS) for path in films.values()})
    if args.check_rooms:
        print("Rehearsal film ready" if args.demo_clip else "24 room films ready")
        return
    run(args, films, cues)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
        raise SystemExit(str(error))
