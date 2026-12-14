# Anywhere Door at school

Run the gallery from the repository root or from the extracted **Anywhere Door School** folder. Both include all 24 rooms. To make a portable copy, run `python pc-controller/package-school.py` from the repository root with Python 3 and FFprobe available. Copy `output/Anywhere-Door-School.zip` to the Mac and extract it in Finder. The ZIP includes the Pi controller and skips private visits, credentials and source films.

## Run the gallery on the Mac

Install Node.js 24 or newer before leaving. Open Terminal in the project folder and run:

```bash
bash "Start Anywhere Door.command"
```

The launcher opens the gallery in your browser. The default address is http://127.0.0.1:4317/rooms. Select a room, let the entrance finish, drag or use the arrow keys to look around, and click **Save room GIF**. Keep Terminal open while presenting. Press Control+C to stop. If port 4317 is occupied, run `DOOR_PREVIEW_PORT=4318 bash "Start Anywhere Door.command"`.

Before leaving, turn Wi-Fi off and try one room and its GIF on the actual Mac. The gallery needs a WebGL 2 browser and uses local files. You can also open any movie in `output/atlas-school-pi/rooms` in QuickTime for a filmed walkthrough.

## Run the physical door on the Pi

After the Pi software and models are installed, run these commands in the Mac terminal from either folder. The repository stores one copy of the controller in `raspberry-pi`. The portable ZIP already includes it in the kit.

```bash
pi=ne8ula@vaultpi.local
scp -r output/atlas-school-pi "${pi}:door-bench/"
if [ -d raspberry-pi ]; then
  ssh "$pi" 'mkdir -p ~/door-bench/atlas-school-pi/controller'
  scp -r raspberry-pi/*.py raspberry-pi/voice raspberry-pi/qr-cards "${pi}:door-bench/atlas-school-pi/controller/"
fi
```

On the **Pi desktop**, quit the old exhibit with `q` and Enter, close the door, and run:

```bash
python3 ~/door-bench/atlas-school-pi/run.py
```

The launcher uses the tested `--speaker pulse --mic hat` pairing and the existing Python environment and offline models in `~/door-bench/models`. All 34 ElevenLabs voice lines play from `atlas-school-pi/controller/voice`. Once copied, the Pi runs independently of the Mac.

Join the Pi and a phone to the same local network. From the phone, open http://vaultpi.local:8091/proud.gif and scan a room QR. If school Wi-Fi isolates clients or blocks local hostname discovery, use a shared local network that permits peer connections and mDNS. The staged films encode the hostname `vaultpi.local`. Wi-Fi is needed only for the phone transfer.
