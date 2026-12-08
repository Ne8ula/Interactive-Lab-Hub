"""Run without hardware: python -m unittest discover -s raspberry-pi."""
from pathlib import Path
from queue import Queue
import json
import tempfile
import unittest
from unittest.mock import MagicMock, Mock, call, patch
from exhibit_media import Voice
from exhibit import hear_answer, THINK_PROMPT, PASSAGE_PROMPTS

from door_proto import Door, DoorInputs, PiHW, ReedInput, SimHW, calibrate_servo
from emotion_rooms import WHEEL, ROOMS
from exhibit import Exhibit, Presence, OPEN_PROMPT, ROOM_INTROS, SCAN_PROMPT, CLOSE_PROMPT, INVITE, QUESTION, check_films, room_files


class VoiceTurnTest(unittest.TestCase):
    def test_thinking_line_finishes_before_selection(self):
        turn = Mock()
        turn.voice.listen.return_value = "I'm proud today"
        turn.classifier.select.return_value = "proud"
        self.assertEqual(hear_answer(turn.voice, turn.classifier, lambda: True), "proud")
        self.assertEqual(turn.mock_calls, [call.voice.listen(), call.voice.say(THINK_PROMPT),
                                           call.classifier.select("I'm proud today")])

    def test_silence_and_cancelled_turn_skip_thinking(self):
        for transcript, active in [("", True), ("I feel happy", False)]:
            voice, classifier = Mock(), Mock()
            voice.listen.return_value = transcript
            self.assertIsNone(hear_answer(voice, classifier, lambda: active))
            voice.say.assert_not_called()
            classifier.select.assert_not_called()

    def test_endpoint_releases_mic_before_reading_rest_of_window(self):
        recorder = MagicMock()
        recorder.__enter__.return_value = recorder
        recorder.stdout.read.side_effect = [b"silence", b"finished utterance"]
        recorder.poll.return_value = None
        vosk = Mock()
        recognizer = vosk.KaldiRecognizer.return_value
        recognizer.AcceptWaveform.return_value = True
        recognizer.Result.side_effect = ['{"text": ""}', '{"text": "I feel happy"}']
        voice = Voice.__new__(Voice)
        voice.mic, voice.model = "hat", Mock()
        with patch.dict("sys.modules", {"vosk": vosk}), patch("exhibit_media.subprocess.Popen", return_value=recorder):
            self.assertEqual(voice.listen(), "I feel happy")
        recorder.kill.assert_called_once()
        recognizer.FinalResult.assert_not_called()


class ReedPassTest(unittest.TestCase):
    def setUp(self):
        gpio = Mock()
        self.button = gpio.Button.return_value
        self.button.is_pressed = False
        with patch.dict("sys.modules", {"gpiozero": gpio}):
            self.reed = ReedInput(reed_pass=True)
        self.clock = self.enterContext(patch("door_proto.time.monotonic"))
        self.clock.return_value = 0

    def edge(self, at, pressed):
        self.clock.return_value = at
        self.button.is_pressed = pressed
        (self.button.when_pressed if pressed else self.button.when_released)()

    def test_full_open_close_with_bounce_and_held_contact(self):
        self.assertTrue(self.reed.door_closed())
        self.edge(1, True)
        self.edge(1.002, False)
        self.edge(1.008, True)
        self.clock.return_value = 3
        self.assertTrue(self.reed.door_closed())
        self.edge(3.1, False)
        self.edge(3.103, True)
        self.edge(3.106, False)
        self.clock.return_value = 3.2
        self.assertFalse(self.reed.door_closed())
        self.edge(6, True)
        self.edge(6.02, False)
        self.clock.return_value = 8
        self.assertTrue(self.reed.door_closed())

    def test_resync_discards_pending_pass_and_short_spike(self):
        self.edge(1, True)
        self.assertFalse(self.reed.sync_closed())
        self.edge(1.1, False)
        self.assertTrue(self.reed.sync_closed())
        self.edge(2, True)
        self.edge(2.001, False)
        self.clock.return_value = 3
        self.assertTrue(self.reed.door_closed())


class VisitTest(unittest.TestCase):
    def setUp(self):
        self.hw = SimHW(Queue())
        self.hw.servo = Mock(side_effect=AssertionError("Live exhibit drove a servo"))
        self.films = room_files(Path("rooms"), None)
        self.player = Mock()
        self.player.ready.return_value = False
        self.player.position.return_value = 0
        self.spoken, self.turns = [], []
        self.visit = Exhibit(self.hw, self.films, {f: (20, 46) for f in self.films.values()},
                             self.player, self.spoken.append,
                             lambda session, prompt: self.turns.append((session, prompt)))

    def select_room(self):
        self.visit.presence(True, 2)
        self.visit.knock(3)
        self.visit.knock(3.3)
        self.assertEqual(self.turns, [(1, QUESTION)])
        self.visit.answer(0, "mad", 4)
        self.player.prepare.assert_not_called()
        self.visit.answer(1, "proud", 5)
        self.player.prepare.assert_called_once_with(self.films["proud"])
        self.visit.tick(6)
        self.assertEqual(self.visit.state, "PREPARING")
        self.assertNotIn(OPEN_PROMPT, self.spoken)
        self.player.ready.return_value = True
        self.visit.tick(7)
        self.assertEqual(self.visit.state, "READY")
        self.assertEqual(self.spoken.count(OPEN_PROMPT), 1)
        self.assertEqual(self.spoken, [INVITE, OPEN_PROMPT])
        self.player.play.assert_not_called()
        self.hw.closed = False
        self.visit.tick(8)
        self.player.play.assert_called_once()
        self.assertEqual(self.spoken, [INVITE, OPEN_PROMPT])

    def test_introduction_follows_visible_room_once(self):
        self.select_room()
        for index, position in enumerate((3.3, 10, 16.3)):
            self.player.position.return_value = position
            self.visit.tick(9 + position)
            self.assertEqual(self.spoken, [INVITE, OPEN_PROMPT, *PASSAGE_PROMPTS[:index + 1]])
        self.player.position.return_value = 20.99
        self.visit.tick(101)
        self.assertNotIn(ROOM_INTROS["proud"], self.spoken)
        self.player.position.return_value = 21
        self.visit.tick(102)
        self.visit.tick(103)
        self.assertEqual(self.spoken, [INVITE, OPEN_PROMPT, *PASSAGE_PROMPTS, ROOM_INTROS["proud"]])

    def test_jump_to_reveal_skips_missed_passage_lines(self):
        self.select_room()
        self.player.position.return_value = 22
        self.visit.tick(100)
        self.assertEqual(self.spoken, [INVITE, OPEN_PROMPT, ROOM_INTROS["proud"]])

    def test_close_after_code(self):
        self.visit.knock(2)
        self.visit.knock(2.3)
        self.assertEqual(self.visit.session, 0)
        self.select_room()
        self.player.position.return_value = 35.9
        self.visit.tick(100)
        self.assertNotIn(SCAN_PROMPT, self.spoken)
        self.player.position.return_value = 36
        self.visit.tick(101)
        self.assertEqual(self.spoken[-1], SCAN_PROMPT)
        self.player.position.return_value = 45.9
        self.visit.tick(200)
        self.assertNotIn(CLOSE_PROMPT, self.spoken)
        self.player.position.return_value = 46
        self.visit.tick(201)
        self.visit.tick(220)
        self.assertEqual(self.spoken.count(SCAN_PROMPT), 1)
        self.assertEqual(self.spoken.count(CLOSE_PROMPT), 1)
        self.assertEqual(self.visit.state, "OPEN")
        self.hw.closed = True
        self.visit.tick(222)
        self.visit.tick(223)
        self.assertEqual(self.visit.state, "IDLE")
        self.player.stop.assert_called()
        self.assertIsNone(self.visit.room)

    def test_early_closure_cancels_reminder(self):
        self.select_room()
        self.hw.closed = True
        self.visit.tick(11)
        self.visit.tick(12)
        self.player.position.return_value = 100
        self.visit.tick(100)
        self.assertNotIn(CLOSE_PROMPT, self.spoken)
        self.visit.answer(1, "mad", 110)
        self.assertNotIn(ROOM_INTROS["proud"], self.spoken)
        self.assertIsNone(self.visit.room)

    def test_departure_and_empty_turn(self):
        sensor = Presence(300, 300)
        changes = [sensor.update(n) for n in (300, 300, 300, 0, 299, 250, 200, 300, 280, 300, 300, 300)]
        self.assertEqual([v for v in changes if v is not None], [True, False])
        self.visit.presence(True, 2)
        self.visit.presence(True, 2.1)
        self.assertEqual(self.spoken, [INVITE])
        self.visit.knock(3)
        self.visit.knock(3.3)
        self.visit.answer(1, None, 5)
        self.assertEqual(len(self.turns), 2)
        self.visit.answer(1, None, 6)
        self.assertEqual(self.visit.state, "IDLE")
        self.player.prepare.assert_not_called()

    def test_wheel(self):
        self.assertEqual(len(WHEEL), 6)
        self.assertTrue(all(len(group) == 4 for group in WHEEL.values()))
        self.assertEqual(len(ROOMS), 24)
        self.assertEqual(ROOM_INTROS.keys(), ROOMS.keys())
        self.assertEqual(len(set(self.films.values())), 24)

    def test_timeout_resamples_even_if_visitor_stays_near(self):
        read = Mock(return_value=240)
        for t in (0, .15, .30, 5, 10, 20):
            self.visit.poll_range(read, t)
            self.visit.tick(t)
        self.assertEqual(read.call_count, 3)
        self.assertEqual(self.spoken, [INVITE])
        self.visit.tick(20.30)
        self.assertEqual(self.visit.state, "IDLE")
        for t in (20.4, 20.6):
            self.visit.poll_range(read, t)
        self.assertEqual(self.spoken, [INVITE])
        self.visit.poll_range(read, 20.8)
        self.assertEqual(self.spoken, [INVITE, INVITE])
        self.visit.tick(40.8)
        read.return_value = 350
        for t in (41, 42, 43):
            self.visit.poll_range(read, t)
        self.assertEqual(self.visit.state, "IDLE")

    def test_hand_can_leave_and_knocks_still_count_at_deadline(self):
        self.visit.presence(True, 0)
        far = Mock(return_value=700)
        for t in (1, 2, 3, 19.8):
            self.visit.poll_range(far, t)
            self.visit.tick(t)
        far.assert_not_called()
        self.visit.knock(19.9)
        self.visit.tick(20)
        self.visit.knock(20.2)
        self.assertEqual(self.turns, [(1, QUESTION)])
        self.assertEqual(self.visit.state, "LISTENING")

    def test_single_knock_and_ringing_cannot_start_visit(self):
        self.visit.presence(True, 0)
        self.visit.knock(9.9)
        self.visit.knock(9.95)
        self.visit.tick(20)
        self.assertEqual(self.visit.state, "IDLE")
        self.assertFalse(self.turns)

    def test_open_before_permission_and_next_visit(self):
        self.visit.presence(True, 0)
        self.hw.closed = False
        self.visit.tick(1)
        self.assertEqual(self.visit.state, "WAIT_CLOSE")
        self.hw.closed = True
        self.visit.tick(2)
        self.visit.presence(False, 3)
        self.visit.presence(True, 4)
        self.assertEqual(self.spoken, [INVITE])
        self.visit.presence(True, 21)
        self.assertEqual(self.spoken, [INVITE, INVITE])

    def test_live_inputs_require_only_reed_and_piezo(self):
        gpio = Mock()
        with patch.dict("sys.modules", {"gpiozero": gpio, "adafruit_servokit": None}):
            DoorInputs(Queue())
        gpio.Button.assert_called_once_with(17, pull_up=True, bounce_time=0.02)
        gpio.DigitalInputDevice.assert_called_once_with(22, pull_up=None, active_state=True)

    def test_reed_only_open_start_and_reset(self):
        hw = SimHW(Queue(), has_bolt_switch=False)
        hw.closed = False
        door = Door(hw, 0)
        self.assertEqual(door.state, "ERROR")
        door.reset(1)
        door.tick(7)
        self.assertEqual(door.state, "ERROR")
        hw.closed = True
        door.reset(8)
        door.tick(9)
        self.assertEqual(door.state, "IDLE")
        hw.closed = False
        door.tick(10)
        self.assertEqual(door.state, "ERROR")

    def test_reed_only_gpio_allocation(self):
        gpio, servo = Mock(), Mock()
        servo.ServoKit.return_value.servo = [Mock()]
        with patch.dict("sys.modules", {"gpiozero": gpio, "adafruit_servokit": servo}):
            hw = PiHW(Queue(), has_bolt_switch=False)
        gpio.Button.assert_called_once_with(17, pull_up=True, bounce_time=0.02)
        self.assertIsNone(hw.bolt_engaged())

    def test_horn_holds_closed_and_stays_clear_until_reclosed(self):
        hw = SimHW(Queue(), has_bolt_switch=False)
        hw.servo = Mock()
        door = Door(hw, 0, horn_angles=(75, 115))
        self.assertEqual(door.state, "VERIFY_LOCK")
        hw.servo.assert_called_once_with(75)
        door.tick(.51)
        self.assertEqual(door.state, "IDLE")
        door.knock(3)
        door.knock(3.3)
        door.destination(4)
        door.world_ready(door.session, 5)
        hw.closed = False
        door.tick(6)
        door.tick(7)
        self.assertEqual(door.state, "OPEN")
        self.assertEqual(hw.servo.call_args_list, [call(75), call(115)])
        hw.closed = True
        door.tick(8)
        door.tick(9)
        self.assertEqual(door.state, "IDLE")
        self.assertEqual(hw.servo.call_args_list, [call(75), call(115), call(75)])

    def test_open_start_reset_and_reopen_during_horn_lock(self):
        hw = SimHW(Queue(), has_bolt_switch=False)
        hw.servo = Mock()
        hw.closed = False
        door = Door(hw, 0, horn_angles=(120, 85))
        door.reset(1)
        door.tick(2)
        self.assertEqual(door.state, "WAIT_CLOSE")
        self.assertNotIn(call(120), hw.servo.call_args_list)
        hw.closed = True
        door.tick(3)
        hw.closed = False
        door.tick(3.1)
        self.assertEqual(door.state, "WAIT_CLOSE")
        hw.servo.assert_called_with(85)

    def test_calibration_only_moves_for_valid_input_and_releases_on_quit(self):
        kit = Mock()
        channel = Mock()
        kit.ServoKit.return_value.servo = [channel]
        def commands():
            self.assertNotIn("angle", vars(channel))
            yield "95"
            self.assertEqual(channel.angle, 95)
            yield "190"
            self.assertEqual(channel.angle, 95)
            yield "off"
            self.assertIsNone(channel.angle)
            yield "85"
            yield "q"
        with patch.dict("sys.modules", {"adafruit_servokit": kit}), patch("sys.stdin", commands()):
            calibrate_servo()
        self.assertIsNone(channel.angle)

    def test_production_keepsakes(self):
        def metadata(path):
            card = dict(version=1, room=path.stem, url=f"https://example.org/{path.stem}.gif",
                        room_at=20, close_at=46)
            return {"format": {"duration": "48", "tags": {"comment": json.dumps(card)}}}

        with tempfile.TemporaryDirectory() as root:
            files = room_files(Path(root), None)
            with self.assertRaisesRegex(ValueError, "Missing room"):
                check_films(files)
            for path in files.values():
                path.touch()
            with patch("exhibit.probe", side_effect=metadata):
                self.assertEqual(len(check_films(files)), 24)
            with patch("exhibit.probe", return_value=metadata(files["mad"])):
                with self.assertRaisesRegex(ValueError, "Stage"):
                    check_films(files)
