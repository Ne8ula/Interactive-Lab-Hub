#!/usr/bin/env python3
"""Anywhere Door: door-mechanics prototype. Keyboard-driven component test.

  Pi:      python door_proto.py
  Installed exhibit: python exhibit.py (see the Pi bench guide).
  Laptop:  python door_proto.py --sim     keyboard fakes the sensors
  Check:   python door_proto.py --test    state-machine self-check, no hardware

The operator's keyboard stands in for the PC: `d` = the visitor named a
destination, `w` = WORLD_READY. The exhibit runner uses the same state,
session and door checks for locally staged films.
"""
import argparse
import queue
import sys
import threading
import time

# Pins (BCM), as in docs/HARDWARE_AND_WIRING.md.
PIN_KNOCK, PIN_DOOR, PIN_BOLT = 22, 17, 23
SERVO_CH = 0

# Calibrate on the rig with the `a <deg>` and `s` commands.
SERVO_REST = 90  # calibrated rest position: pull line slack
SERVO_PULL = 30  # calibrated release position: bolt clear of strike
KNOCK_ACTIVE_HIGH = True  # False if your knock module idles high

# Seconds.
KNOCK_DEBOUNCE = 0.12  # one knock rings for about this long
KNOCK_GAP_MAX = 1.0  # the second knock must land within this
IDLE_SETTLE = 1.5  # a slammed door must not count as a knock
SERVO_MOVE = 0.5
LISTEN_TIMEOUT, PREPARE_TIMEOUT, READY_TIMEOUT, VERIFY_TIMEOUT = 20, 60, 30, 5

class Door:
    listen_timeout = LISTEN_TIMEOUT

    def __init__(self, hw, now, *, horn_angles=None):
        self.hw = hw
        self.horn_angles = horn_angles
        self.lock_angle, self.clear_angle = horn_angles or (SERVO_REST, SERVO_PULL)
        self.session = 0
        self.last_knock = -99.0
        self.snapped = self.trusted = False
        self.servo_target, self.servo_at, self.limp_at = None, -99.0, None
        self.state, self.entered = None, now
        if self.horn_angles:
            self._go("VERIFY_LOCK" if hw.door_closed() else "WAIT_CLOSE", now, "startup")
        else:
            self._go("IDLE" if self._secure() else "ERROR", now, "startup")

    def _secure(self):
        return self.hw.door_closed() and (not self.hw.has_bolt_switch or self.hw.bolt_engaged())

    def release_prompt_ready(self, now):
        if self.hw.has_bolt_switch:
            return not self.hw.bolt_engaged()
        return now - self.servo_at >= SERVO_MOVE

    def _servo(self, angle, now):
        if angle == self.servo_target:
            return
        self.servo_target, self.servo_at = angle, now
        self.hw.servo(angle)
        self.limp_at = now + SERVO_MOVE if not self.horn_angles and angle == SERVO_REST else None

    def _go(self, state, now, why):
        print(f"{time.strftime('%H:%M:%S')}  {self.state or '-':<11} -> {state:<11} "
              f"after {now - self.entered:5.1f}s  {why}  [session {self.session}]")
        self.state, self.entered = state, now
        if state in ("READY", "WAIT_CLOSE") or (self.horn_angles and state == "OPEN"):
            self._servo(self.clear_angle, now)
        elif state in ("OPEN", "VERIFY_LOCK"):
            self._servo(self.lock_angle, now)
        if state == "OPEN":
            self.snapped = self.trusted = False
        elif state == "IDLE":
            self.trusted = False

    def knock(self, t):
        if self.state != "IDLE" or t - self.entered < IDLE_SETTLE:
            return
        gap = t - self.last_knock
        if gap < KNOCK_DEBOUNCE:
            return
        if gap <= KNOCK_GAP_MAX:
            self.session += 1
            self.last_knock = -99.0
            self._go("LISTENING", t, "double knock")
        else:
            self.last_knock = t
            print("   knock")

    def bolt_edge(self, t):
        # A bolt that pops up without the servo moving is the door riding over it: the snap.
        # shortcut: a finger poking the bolt while the door is open also counts,
        # upgrade to a door-fully-home microswitch if ajar doors slip through test 3.
        if self.state in ("OPEN", "VERIFY_LOCK") and t - self.servo_at > SERVO_MOVE:
            self.snapped = True

    def destination(self, now):
        if self.state == "LISTENING":
            self._go("PREPARING", now, "destination chosen")
        else:
            print(f"   ignored: not listening (state {self.state})")

    def world_ready(self, session, now):
        if self.state == "PREPARING" and session == self.session and self.hw.door_closed():
            self._go("READY", now, "WORLD_READY accepted")
        else:
            print(f"   REJECTED WORLD_READY session={session} in {self.state}, bolt not moved")

    def reset(self, now):
        # Operator has looked at the door, so closed + engaged is enough without a snap.
        self.trusted, self.servo_target = True, None
        state = "WAIT_CLOSE" if self.horn_angles and not self.hw.door_closed() else "VERIFY_LOCK"
        self._go(state, now, "operator reset")

    def tick(self, now):
        hw, s, age = self.hw, self.state, now - self.entered
        if self.limp_at and now >= self.limp_at:
            hw.servo(None)  # the spring holds the bolt, so powered and unpowered behave the same
            self.limp_at = None
        if s == "WAIT_CLOSE" and hw.door_closed():
            self._go("VERIFY_LOCK", now, "reed closed")
        elif s in ("IDLE", "LISTENING", "PREPARING") and not hw.door_closed():
            self._go("WAIT_CLOSE" if self.horn_angles else "ERROR", now, "door opened before release")
        elif s == "LISTENING" and age > self.listen_timeout:
            self._go("IDLE", now, "no destination")
        elif s == "PREPARING" and age > PREPARE_TIMEOUT:
            self._go("ERROR", now, "world never became ready")
        elif s == "READY" and not hw.door_closed():
            self._go("OPEN", now, "door opened")
        elif s == "READY" and age > READY_TIMEOUT:
            self.trusted = True  # the door never left the frame
            self._go("VERIFY_LOCK", now, "nobody opened it")
        elif s == "OPEN" and hw.door_closed():
            self._go("VERIFY_LOCK", now, "door closed")
        elif s == "VERIFY_LOCK":
            if self.horn_angles and not hw.door_closed():
                self._go("WAIT_CLOSE", now, "reopened during lock movement")
            elif not hw.has_bolt_switch and hw.door_closed() and now - self.servo_at >= SERVO_MOVE:
                self._go("IDLE", now, "reed closed; bolt unmonitored")
            elif hw.has_bolt_switch and self._secure() and (self.snapped or self.trusted):
                self._go("IDLE", now, "closed and latched")
            elif not hw.door_closed() and not self.trusted:
                self._go("OPEN", now, "reopened")
            elif age > VERIFY_TIMEOUT:
                self._go("ERROR", now, "not latched" if hw.has_bolt_switch else "door still open")


class ReedInput:
    """Read closure directly, or count full passes through a narrow magnetic zone."""
    # Collect contact chatter into one pass. A held contact cannot retrigger.
    QUIET_SECONDS = .05
    MIN_PASS_SECONDS = .003

    def __init__(self, *, reed_pass=False):
        from gpiozero import Button
        self.button = Button(PIN_DOOR, pull_up=True, bounce_time=None if reed_pass else .02)
        self.reed_pass = reed_pass
        if reed_pass:
            self._lock = threading.Lock()
            self._first = self._released = None
            self._closed = True
            self.button.when_pressed = lambda: self._edge(True)
            self.button.when_released = lambda: self._edge(False)
            if not self.sync_closed():
                self.button.close()
                raise ValueError("Start --reed-pass with the door fully shut and the reed inactive.")

    def _settle(self, now):
        if self._released is not None and now - self._released >= self.QUIET_SECONDS:
            if self._released - self._first >= self.MIN_PASS_SECONDS:
                self._closed = not self._closed
            self._first = self._released = None

    def _edge(self, active):
        with self._lock:
            now = time.monotonic()
            self._settle(now)
            if active:
                if self._first is None:
                    self._first = now
                self._released = None
            elif self._first is not None:
                self._released = now

    def sync_closed(self):
        """Operator has physically shut the door; discard any pending partial pass."""
        with self._lock:
            if self.button.is_pressed:
                return False
            self._first = self._released = None
            self._closed = True
            return True

    def door_closed(self):
        if not self.reed_pass:
            return self.button.is_pressed
        with self._lock:
            self._settle(time.monotonic())
            return self._closed


class DoorInputs:
    """Read the exhibit's two wired inputs independently of the latch prototype."""
    def __init__(self, q, *, reed_pass=False):
        from gpiozero import DigitalInputDevice
        self.reed = ReedInput(reed_pass=reed_pass)
        self._knock = DigitalInputDevice(PIN_KNOCK, pull_up=None, active_state=KNOCK_ACTIVE_HIGH)
        self._knock.when_activated = lambda: q.put(("knock", time.monotonic()))

    def door_closed(self):
        return self.reed.door_closed()


class PiHW(DoorInputs):
    def __init__(self, q, *, has_bolt_switch=True):
        from adafruit_servokit import ServoKit
        from gpiozero import Button
        super().__init__(q)
        self.has_bolt_switch = has_bolt_switch
        if has_bolt_switch:
            self._bolt = Button(PIN_BOLT, pull_up=True)
            self._bolt.when_pressed = lambda: q.put(("bolt", time.monotonic()))
        self._servo = ServoKit(channels=16).servo[SERVO_CH]  # no pulse is sent until an angle is set

    def bolt_engaged(self):
        return self._bolt.is_pressed if self.has_bolt_switch else None

    def servo(self, angle):
        self._servo.angle = angle  # None stops the pulses

class SimHW:
    def __init__(self, q, *, has_bolt_switch=True):
        self.q, self.closed, self.bolt = q, True, True
        self.has_bolt_switch = has_bolt_switch

    def door_closed(self):
        return self.closed

    def bolt_engaged(self):
        return self.bolt if self.has_bolt_switch else None

    def servo(self, angle):
        if angle is None:
            return
        self.bolt = angle == SERVO_REST
        if self.has_bolt_switch and self.bolt:
            self.q.put(("bolt", time.monotonic()))

HELP = """keys, then Enter:
  d             visitor named a destination        w [session]  WORLD_READY (default: current session)
  r             operator reset                     s            sensor status
  a <deg>       jog the servo to an angle          q            quit"""
SIM_HELP = """
  k / k1        double / single knock              o            open the door
  c             close the door (it snaps)          ajar         close it without latching"""


def command(door, hw, words, now, sim, q):
    """Returns False to quit."""
    cmd, arg = words[0], words[1:]
    if cmd == "q":
        return False
    if cmd == "d":
        door.destination(now)
    elif cmd == "w":
        door.world_ready(int(arg[0]) if arg else door.session, now)
    elif cmd == "r":
        door.reset(now)
    elif cmd == "s":
        print(f"   state={door.state} session={door.session} "
              f"door_closed={hw.door_closed()} bolt_engaged={hw.bolt_engaged() if hw.has_bolt_switch else 'unmonitored'}")
    elif cmd == "a":
        if door.horn_angles:
            print("Quit and use --calibrate-servo to jog the direct horn latch.")
            return True
        hw.servo(servo_angle(arg[0]))
        door.servo_target = None  # the state machine no longer knows where the servo is
        door.limp_at = None
    elif sim and cmd in ("k", "k1"):
        q.put(("knock", now))
        if cmd == "k":
            q.put(("knock", now + 0.3))
    elif sim and cmd == "o":
        hw.closed = False
    elif sim and cmd in ("c", "ajar"):
        hw.closed = True
        if hw.has_bolt_switch and cmd == "c" and hw.bolt:
            q.put(("bolt", now))
    else:
        print(HELP + (SIM_HELP if sim else ""))
    return True


def servo_angle(value):
    angle = float(value)
    if not 0 <= angle <= 180:
        raise ValueError("servo angle must be between 0 and 180 degrees")
    return angle


def add_horn_angles(parser):
    parser.add_argument("--horn-angles", type=servo_angle, nargs=2, metavar=("LOCK", "CLEAR"),
                        help="Use the servo horn as a reed-controlled latch at these measured angles")


def calibrate_servo():
    from adafruit_servokit import ServoKit
    servo = ServoKit(channels=16).servo[SERVO_CH]
    print("CH0 calibration. Enter an angle (0–180), off to stop pulses, or q to quit.", flush=True)
    try:
        for line in sys.stdin:
            value = line.strip().lower()
            if value == "q":
                break
            try:
                servo.angle = None if value == "off" else servo_angle(value)
                print("Pulses off" if value == "off" else f"Commanded {value} degrees", flush=True)
            except ValueError as error:
                print(error, flush=True)
    finally:
        servo.angle = None


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--sim", action="store_true")
    parser.add_argument("--no-status-led", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--no-microswitch", action="store_true")
    parser.add_argument("--calibrate-servo", action="store_true", help="Jog CH0 only, with no automatic movement")
    add_horn_angles(parser)
    args = parser.parse_args()
    if args.horn_angles and args.horn_angles[0] == args.horn_angles[1]:
        parser.error("LOCK and CLEAR must be different angles")
    if args.calibrate_servo:
        if args.sim or args.horn_angles:
            parser.error("use --calibrate-servo by itself on the Pi")
        calibrate_servo()
        return
    sim = args.sim
    q = queue.Queue()
    hw = (SimHW if sim else PiHW)(q, has_bolt_switch=not (args.no_microswitch or args.horn_angles))
    door = Door(hw, time.monotonic(), horn_angles=args.horn_angles)
    threading.Thread(target=lambda: [q.put(("key", line.split())) for line in sys.stdin],
                     daemon=True).start()
    print(HELP + (SIM_HELP if sim else ""))
    try:
        while True:
            try:
                kind, val = q.get(timeout=0.02)
            except queue.Empty:
                kind = None
            now = time.monotonic()
            if kind == "knock":
                door.knock(val)
            elif kind == "bolt":
                door.bolt_edge(val)
            elif kind == "key" and val:
                try:
                    if not command(door, hw, val, now, sim, q):
                        break
                except (ValueError, IndexError) as e:
                    print(f"   bad command: {e}")
            door.tick(now)
    except KeyboardInterrupt:
        pass
    finally:
        hw.servo(None)


def selftest():
    hw = SimHW(queue.Queue())
    d = Door(hw, 0.0)

    def at(t):
        d.tick(t)
        return d.state

    assert d.state == "IDLE"
    d.world_ready(0, 1.0)
    assert hw.bolt, "a ready message in IDLE must not move the bolt"
    d.knock(2.0), d.knock(2.05)  # one knock and its ringing
    assert at(2.1) == "IDLE"
    d.knock(2.4)
    assert d.state == "LISTENING"
    d.world_ready(d.session, 3.0)
    assert d.state == "LISTENING" and hw.bolt, "ready before a destination must not unlock"
    d.destination(4.0)
    d.world_ready(d.session - 1, 5.0)
    assert d.state == "PREPARING" and hw.bolt, "ready from an old session must not unlock"
    d.world_ready(d.session, 6.0)
    assert d.state == "READY" and not hw.bolt

    hw.closed = False
    assert at(7.0) == "OPEN" and hw.bolt
    d.bolt_edge(7.1)  # caused by our own servo move: not a snap
    hw.closed = True  # pushed to, but never rode over the bolt
    assert at(9.0) == "VERIFY_LOCK" and at(15.0) == "ERROR", "an ajar door must not read as locked"
    d.reset(16.0)
    assert at(16.0) == "IDLE"

    d.knock(20.0), d.knock(20.4), d.destination(21.0), d.world_ready(d.session, 22.0)
    hw.closed = False
    at(23.0)
    hw.closed = True
    d.bolt_edge(30.0)  # the slam
    assert at(30.0) == "VERIFY_LOCK" and at(30.1) == "IDLE"
    d.knock(30.2), d.knock(30.6)  # the slam ringing
    assert d.state == "IDLE"

    d.knock(40.0), d.knock(40.4), d.destination(41.0), d.world_ready(d.session, 42.0)
    assert at(42.0 + READY_TIMEOUT + 1) == "VERIFY_LOCK" and hw.bolt  # nobody opened it
    assert at(74.0) == "IDLE"

    hw.closed = False  # forced, or the manual release was used
    assert at(80.0) == "ERROR"
    print("self-test passed")


if __name__ == "__main__":
    selftest() if "--test" in sys.argv else main()
