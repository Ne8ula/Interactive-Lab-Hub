"""Historical midpoint replay. For the installed exhibit run raspberry-pi/exhibit.py."""
from pathlib import Path
from queue import Queue
from unittest.mock import MagicMock, patch
from urllib.request import urlopen
from threading import Thread
from http.server import BaseHTTPRequestHandler, HTTPServer
import hashlib
import json
import sqlite3
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'raspberry-pi'))
from door_proto import Door, PiHW, SimHW, SERVO_PULL, SERVO_REST

def check_adapter():
    """Exercise the production pin adapter against GPIO and ServoKit stand-ins."""
    gpio, servo_module = MagicMock(), MagicMock()
    reed, bolt, piezo, servo = [MagicMock() for _ in range(4)]
    gpio.Button.side_effect = [reed, bolt]
    gpio.DigitalInputDevice.return_value = piezo
    servo_module.ServoKit.return_value.servo.__getitem__.return_value = servo
    reed.is_pressed = bolt.is_pressed = True
    queue = Queue()
    with patch.dict(sys.modules, gpiozero=gpio, adafruit_servokit=servo_module):
        hw = PiHW(queue)
        door = Door(hw, 0)
        gpio.DigitalInputDevice.assert_called_once_with(22, pull_up=None, active_state=True)
        assert [call.args[0] for call in gpio.Button.call_args_list] == [17, 23]
        gpio.PWMLED.assert_not_called()
        servo_module.ServoKit.return_value.servo.__getitem__.assert_called_once_with(0)
        assert 'angle' not in servo.__dict__
        for t in [2, 2.4]:
            piezo.when_activated()
            kind, _ = queue.get_nowait()
            assert kind == 'knock'
            door.knock(t)
        assert door.state == 'LISTENING'
        door.destination(3)
        door.world_ready(0, 4)
        assert 'angle' not in servo.__dict__
        door.world_ready(1, 5)
        assert servo.angle == SERVO_PULL
        reed.is_pressed = False
        door.tick(6)
        assert door.state == 'OPEN' and servo.angle == SERVO_REST
        door.tick(7)
        assert servo.angle is None
        bolt.when_pressed()
        kind, _ = queue.get_nowait()
        assert kind == 'bolt'
        door.bolt_edge(8)
        reed.is_pressed = True
        door.tick(9)
        door.tick(9.1)
        assert door.state == 'IDLE'
    print('PASS  Mock GPIO / piezo, reed, bolt switch, servo driver and channel 0')

def replay_visit():
    """Script the proposed distance/voice/tap encounter around one saved generation."""
    visits = ROOT / 'pc-controller/.visits'
    with sqlite3.connect((visits/'visits.sqlite').as_uri()+'?mode=ro', uri=True) as db:
        row=db.execute('SELECT v.id,place,view_count FROM visits v JOIN rooms r ON v.id=r.id WHERE mode=? AND stage=? AND place=? ORDER BY started DESC',('live','ready','Ancient egypt submerged under water')).fetchone()
    assert row, 'The saved Egyptian temple visit is required.'
    visit_id, phrase, count = row
    folder = visits / visit_id
    brief=json.loads((folder/'scene-brief.json').read_text(encoding='utf8'))
    assert brief['original']==phrase
    print('SCRIPTED VISITOR WALKTHROUGH / inputs and physical outputs are simulated')
    door = Door(SimHW(Queue()), 0)
    print('INPUT  Distance sensor: visitor approached')
    print('AUDIO  Speaker prompt: Please knock on the door.')
    door.knock(2)
    assert door.state == 'IDLE'
    door.knock(2.4)
    assert door.state == 'LISTENING'
    print('INPUT  Knock pickup: two knocks accepted')
    print('AUDIO  Speaker prompt: What would you like to explore?')
    print('INPUT  Microphone transcript: '+phrase)
    door.destination(3)
    door.world_ready(door.session, 4)
    assert door.state == 'READY' and not door.hw.bolt
    door.hw.closed = False
    door.tick(5)
    assert door.state == 'OPEN'
    print('DOOR   Process request; release latch; open reed switch; show loading animation')
    assert (folder/'openai.png').read_bytes().startswith(b'\x89PNG')
    cloud=(folder/'rough-cloud.bin').stat().st_size
    assert cloud>0 and cloud%24==0
    print(f'DATA   First image and depth / {cloud//24:,} colored points')
    views=folder/'geometry-views'
    assert count==12 and all((views/f'{i}-{kind}').stat().st_size>0 for i in range(count) for kind in ['color','depth'])
    assert (folder/'room.spz').stat().st_size>0 and (folder/'room-surfaces.glb').read_bytes()[:4]==b'glTF'
    print(f'DATA   Atlas / {count} color-depth pairs, room.spz and refined mesh present')
    gif=(folder/'room-surfaces.gif').read_bytes()
    assert gif.startswith(b'GIF8')
    print('AUDIO  Speaker cue: Tap your phone at the top of the door frame.')
    class Keepsake(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path!='/visit/'+visit_id:
                return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type','image/gif')
            self.end_headers()
            self.wfile.write(gif)
        def log_message(self,*args): pass
    with HTTPServer(('127.0.0.1',0), Keepsake) as server:
        thread=Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            tag=f'http://127.0.0.1:{server.server_port}/visit/{visit_id}'
            with urlopen(tag,timeout=5) as phone:
                assert phone.headers.get_content_type()=='image/gif'
                assert hashlib.sha256(phone.read()).digest()==hashlib.sha256(gif).digest()
        finally:
            server.shutdown()
            thread.join()
    print('PASS  Simulated frame tap retrieved the same GIF over loopback')
    print('Scope  Presence, speech, frame NFC and DSI playback still need hardware tests.')

if __name__ == '__main__':
    check_adapter()
    replay_visit()
