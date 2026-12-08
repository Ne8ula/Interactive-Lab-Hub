# Run the emotion-room exhibit

For the Mac gallery and portable Pi film kit, see [Anywhere Door at school](SCHOOL.md).

1. Approach closer than 300 mm. The speaker says “All right, mate? Give the door two quick knocks.” You have 20 seconds to start a double knock, even if you move away from the distance sensor. If the invitation expires, the sensor checks again. Someone still within range can receive the next greeting.
2. Knock twice. The door asks “How are you feeling today, then? Tell me in one sentence.” When it hears the end of the sentence, the door says “All right, give me a tick. Let me think of a place for you.” It then matches the answer to one of the 24 emotions and preloads the room.
3. When the film is ready, the door says “Okay, you can open the door now.” Once the visitor opens it, the voice says “Gimme a moment,” “This way, then,” and “Nearly there, mate” at separate points during the passage. The room introduction starts one second after the Atlas scene is fully visible.
4. After 15 seconds the room dissolves over one second into its keepsake QR. When the code is fully visible the speaker says “Fancy keeping this room? Scan the QR code with your phone.” Ten seconds later it asks the visitor to close the door. The code stays up until the reed senses closure.

## Set up the door before making the rooms

[Full breadboard diagram for the servo-free exhibit](../output/step4-wiring/08-live-door-breadboard.png)

1. Connect the piezo comparator to BCM22, the reed switch to BCM17, and the VL53L0X to the Pi I2C bus. With power off, use physical pins 1 (3.3 V), 9 (ground), 3 (SDA) and 5 (SCL) for the distance sensor. Aim its window at the visitor. The door opens freely by hand. The live controller uses the Fusion HAT+ audio, DSI display and these three sensors. See the [Pi bench guide](PI4_BENCH_GUIDE.md) for their wiring and audio test.
2. In **Windows PowerShell**, from the checkout, copy the controller and one existing animation. This updates the Pi copy of the component-test script. Stop any controller on the Pi before transferring.

   ```powershell
   $piLogin = 'ne8ula@vaultpi.local'
   ssh $piLogin 'mkdir -p ~/door-bench/models ~/door-bench/rooms'
   scp -r .\raspberry-pi\voice .\raspberry-pi\qr-cards "${piLogin}:door-bench/"
   scp .\raspberry-pi\*.py .\docs\entrance-films\observatory.mp4 "${piLogin}:door-bench/"
   ```

3. On the **Pi**, use **64-bit Raspberry Pi OS** for the local model runtime (`uname -m` should print `aarch64`). Use the existing working Python environment. Install the following once while online, with enough free storage for the models and final films.

   ```bash
   cd ~/door-bench
   sudo apt update
   sudo apt install -y mpv ffmpeg alsa-utils unzip curl
   ~/door/bin/python -m pip install adafruit-circuitpython-vl53l0x vosk fastembed 'qrcode[pil]'
   curl -fL https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip -o /tmp/door-vosk.zip
   unzip -oq /tmp/door-vosk.zip -d models
   ~/door/bin/python exhibit.py --prepare-classifier
   ~/door/bin/python exhibit.py --classify "I finally finished something I worked really hard on."
   ```

   The final command exercises the cached sentence model. The classifier compares the answer with 24 short emotion descriptions and picks the closest. Mixed feelings can give different interpretations. Collect a few visitor-approved example sentences to tune the descriptions. Audio and transcripts stay in memory. [Vosk English model](https://alphacephei.com/vosk/models) · [FastEmbed supported models](https://qdrant.github.io/fastembed/examples/Supported_Models/)

4. **Prepare a scannable bench keepsake.** The following example makes a GIF from the existing observatory film, hosts only the keepsakes folder on the lab network, and stages the rehearsal MP4. Run the server line in a second Pi terminal and leave it running during the phone test. Use a trusted lab network that allows the phone to reach the Pi. A hosted HTTPS GIF URL also works.

   ```bash
   cd ~/door-bench
   mkdir -p keepsakes
   ffmpeg -n -ss 14 -i observatory.mp4 -t 4 -vf 'fps=8,scale=240:-1' keepsakes/observatory.gif
   # In the second Pi terminal:
   python3 -m http.server 8090 --directory ~/door-bench/keepsakes
   ```

   In the first Pi terminal, check the Pi’s Wi-Fi IP using `hostname -I`. Set the URL to that address. Confirm it opens on the phone before staging the film.

   ```bash
   PI_IP=$(hostname -I | awk '{print $1}')
   ~/door/bin/python prepare_room.py rehearsal observatory.mp4 "http://${PI_IP}:8090/observatory.gif" --out rehearsal
   ~/door/bin/python exhibit.py --demo-clip rehearsal/rehearsal.mp4 --check-rooms
   ```

5. **At the Pi desktop**, close other controllers and fully shut the door. On the glued build the magnet passes the reed just before the door seats. Test one complete opening and closing first (see below). Leave the retired servo and its motor supply disconnected. Run:

   ```bash
   cd ~/door-bench
   ~/door/bin/python exhibit.py --reed-pass --demo-clip rehearsal/rehearsal.mp4
   ```

   This uses the real distance sensor, microphone, classifier, piezo, reed and screen. Every label plays the observatory animation during setup. For the Fusion HAT+ with SunFounder audio setup, test the prompt on the Pi with `fusion_hat speaker enable && aplay -D hat ~/door-bench/voice/invite-fb17ec12208a.wav`. Once you hear it, add `--speaker hat --mic hat` to the launch command. If playback fails during a visit, the controller still attempts microphone capture after the double knock. Say your sentence when the terminal prints `Listening for your sentence (up to 8 seconds).`

   If the standalone speaker test works but the exhibit reports `Device or resource busy` on `hat`, type `q` to quit. Test the greeting through the desktop audio server from the same Pi terminal:

   ```bash
   fusion_hat speaker enable
   aplay -D pulse ~/door-bench/voice/invite-fb17ec12208a.wav
   ```

   If you hear the greeting from the door speaker, relaunch with `--speaker pulse --mic hat`. This pairing completed two consecutive visits on vaultpi. If you get silence or another playback error, run `pactl info`, `pactl list short sinks`, and `sudo fuser -v /dev/snd/pcm*` to check the selected output and which process has the audio device open.

6. **Rehearse a visit.** Move a book or hand just inside 300 mm. Keep it there without knocking. After 20 seconds, three new near readings should start session 2. Now move it away and knock on the closed door twice roughly 0.3 seconds apart. Look for `Knock 1/2`, then `Knock 2/2`, and answer the feeling question. On another run leave the sensor area empty at timeout and check that the door waits quietly. Open when invited. Check the loading animation, room, QR prompt and close reminder in order. Close early on a second run to check that the pending reminder is cancelled. Three consecutive readings confirm each range crossing. Type `s` for status, `r` for reset or `q` to quit.

## Test the glued reed switch by itself

Fully shut the door before starting. From any Pi terminal run `~/door/bin/python ~/door-bench/exhibit.py --reed-pass --test-reed`. Open fully, pause, then close fully. Look for `Door CLOSED`, `Door OPEN`, `Door CLOSED` in that order, once per movement. Repeat slowly and at normal visitor speed. Use Ctrl+C to stop.

With `--reed-pass`, both resting positions can give the same electrical reading. The controller starts from your known closed position and changes its estimate each time the magnet enters and leaves the sensing zone. Pausing in the zone waits for the pass to finish. Reversing inside the zone or missing a pulse can put the estimate out of sync. To recover during a visit, close the door fully and type `sync-closed` followed by Enter in the exhibit terminal. For a build whose reed stays active when fully shut, omit `--reed-pass` to read position directly.

## First full test with the 24 Atlas films on the lab network

If the Pi already reports `24 room films ready` for `~/door/bin/python ~/door-bench/exhibit.py --check-rooms`, launch its staged exhibit from the Pi desktop with the door fully closed. For a first run from the PC exports, the following procedure gives each room its own phone-scannable GIF on the same Wi-Fi. It uses a separate directory for the lab-test films.

**Windows PowerShell**, in the repository root, with any Pi controller stopped:

```powershell
$piLogin = 'ne8ula@vaultpi.local'
ssh $piLogin 'mkdir -p ~/door-bench'
$scripts = (Get-ChildItem .\raspberry-pi\*.py).FullName
scp -r .\raspberry-pi\voice .\raspberry-pi\qr-cards "${piLogin}:door-bench/"
scp $scripts "${piLogin}:door-bench/"
scp -r .\output\anywhere-door-films .\output\anywhere-door-keepsakes "${piLogin}:door-bench/"
```

**Pi desktop, terminal 1**. Leave this running while testing the QR codes:

```bash
cd ~/door-bench
python3 -m http.server 8090 --directory anywhere-door-keepsakes
```

**Pi desktop, terminal 2**. These commands assume the audio, classifier and speech model from setup steps 3–5 are installed. Use the Pi's phone-reachable Wi-Fi address. If `hostname -I` lists multiple addresses, set `PI_IP` to the one you can open on the phone. Open the printed link before staging.

```bash
cd ~/door-bench
PI_IP=$(hostname -I | awk '{print $1}')
echo "http://${PI_IP}:8090/proud.gif"
```

Stage the films once per Wi-Fi address or artwork revision. The folder name includes the address because each QR embeds it. The preparation step reads each film's measured reveal time.

```bash
test_rooms="rooms-lan-${PI_IP}"
(
  set -e
  for film in anywhere-door-films/*.mp4; do
    label=$(basename "$film" .mp4)
    test -s "anywhere-door-keepsakes/$label.gif"
    ~/door/bin/python prepare_room.py "$label" "$film" "http://${PI_IP}:8090/$label.gif" --out "$test_rooms"
  done
  ~/door/bin/python exhibit.py --rooms "$test_rooms" --check-rooms
)
```

When that prints `24 room films ready`, fully close the door and run the following in terminal 2. On vaultpi use the tested pairing `--speaker pulse --mic hat`. For later tests on the same Wi-Fi, start the file server, set `PI_IP` as above, and run this launch block directly.

```bash
fusion_hat speaker enable
~/door/bin/python exhibit.py --rooms "rooms-lan-${PI_IP}" --reed-pass --speaker pulse --mic hat
```

## Stock the 24 rooms

On the authoring PC, open the [24-room Atlas collection](http://127.0.0.1:4317/rooms) to explore each reconstruction and record its keepsake. The [PC authoring guide](../pc-controller/README.md) describes the batch build and the named GLB and SPZ files.

Use the outer labels exactly as printed on the [supplied emotion wheel](emotion-wheel.png). Each lowercase label is its filename stem.

| Wheel sector | Room names |
| --- | --- |
| Anger | mad, hurt, threatened, distant |
| Surprise | confused, startled, amazed, excited |
| Happy | joyful, proud, optimistic, peaceful |
| Disgust | avoidance, disapproval, awful, disappointed |
| Sad | bored, lonely, despair, guilty |
| Fear | insecure, rejected, anxious, scared |

The [portrait H.264 source films](../output/anywhere-door-films) capture each room’s 17-second entrance, point cloud, reconstructed surfaces and 15 seconds of movement. Each file embeds the moment of full reveal for staging. To record the portrait canvas again, use the [PC authoring tools](../pc-controller/README.md).

For each room, supply a stable, phone-reachable URL for **that room’s** keepsake page or GIF. Publish the keepsakes before opening day and scan-test the actual URLs on the exhibit network. A public HTTPS URL lets visitors revisit the keepsake after leaving. The Pi never needs to detect a scan.

Stage each authored film once, replacing the source path and example URL below. Staging reads the embedded reveal time. For a manually edited film, pass `--room-at` with the new reveal time in seconds. Untagged films default to the final frame. Playback retains motion for the next 15 seconds and holds the final frame for any remainder. Staging appends the dissolve and the illustrated room-specific QR. Keep the supplied qr-cards folder next to prepare_room.py when staging on the Pi. For example, on the Pi:

```bash
cd ~/door-bench
~/door/bin/python prepare_room.py proud source/proud.mp4 https://YOUR-HOST/keepsakes/proud.gif
~/door/bin/python exhibit.py --check-rooms
~/door/bin/python exhibit.py --reed-pass
```

The last two commands require all 24 staged films in `rooms/`. Staging also works on the authoring PC with Python, FFmpeg, FFprobe and `qrcode[pil]`; copy the finished MP4s to the Pi. The embedded timing and URL travel with each file. Production checks the 24 labels, timings and distinct keepsake URLs. Verify that the phone can still open a scanned link after the next visitor arrives.

## Rehearse the sequence without hardware

Run `python exhibit.py --simulate` from the controller folder. Type `near`, wait two seconds, then type `k`. At the feeling prompt type `say proud`, wait for `READY`, type `open`, wait one second, then type `close`. Use `far` then `near` to repeat. This keyboard run supplies a known room label and simulates the player. Use `--classify` for free-form sentences and the Pi rehearsal for spoken input and real media playback.
