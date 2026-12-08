# Anywhere Door at school

Copy `output/Anywhere-Door-School.zip` to the Mac and extract it in Finder. The archive contains the repo viewer, all 24 finished Atlas rooms and a separate Pi kit. Git alone omits the generated assets.

## Run the gallery on the Mac

Install Node.js 24 or newer before leaving. Open Terminal in the extracted **Anywhere Door School** folder and run:

```bash
bash "Start Anywhere Door.command"
```

The launcher opens the gallery in your browser. The default address is http://127.0.0.1:4317/rooms. Select a room, let the entrance finish, drag or use the arrow keys to look around, and click **Save room GIF**. Keep Terminal open while presenting. Press Control+C to stop. If port 4317 is occupied, run `DOOR_PREVIEW_PORT=4318 bash "Start Anywhere Door.command"`.

Before leaving, turn Wi-Fi off and try one room and its GIF on the actual Mac. The gallery needs a WebGL 2 browser and uses local files. You can also open any movie in `atlas-school-pi/rooms` in QuickTime for a filmed walkthrough.

## Run the physical door on the Pi

On the Mac, from the extracted folder, copy the school kit once while the Pi is reachable:

```bash
scp -r atlas-school-pi ne8ula@vaultpi.local:door-bench/
```

On the **Pi desktop**, quit the old exhibit with `q` and Enter, close the door, and run:

```bash
python3 ~/door-bench/atlas-school-pi/run.py
```

The launcher uses the tested `--speaker pulse --mic hat` pairing and the existing Python environment and offline models in `~/door-bench/models`. All 34 ElevenLabs voice lines play from `atlas-school-pi/controller/voice`. Once copied, the Pi runs independently of the Mac.

Join the Pi and a phone to the same local network. From the phone, open http://vaultpi.local:8091/proud.gif and scan a room QR. If school Wi-Fi isolates clients or blocks local hostname discovery, use a shared local network that permits peer connections and mDNS. The staged films encode the hostname `vaultpi.local`. Wi-Fi is needed only for the phone transfer.
