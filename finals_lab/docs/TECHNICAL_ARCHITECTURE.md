# Exhibit architecture

The Pi 4 runs the visitor encounter from local assets. The authoring PC prepares the 24 room films and their keepsake URLs before the exhibit. The only network request a visitor needs is from their own phone to the scanned page or GIF.

| Component | Role |
| --- | --- |
| VL53L0X on I²C | Three readings below 300 mm trigger one invitation. Range reads pause for the 20-second knock window. An expired invitation clears the previous detection so three fresh near readings can trigger the next greeting. |
| Protected piezo and reed | GPIO22 supplies knock edges. GPIO17 reports door opening and closure. A first knock within 20 seconds starts a pair, with 0.12 to 1 second between taps. |
| Recorded WAV files, ALSA, Vosk | Play the greeting and feeling question, then capture up to eight seconds of 16 kHz mono audio into memory. Retry an empty answer once. |
| MiniLM via FastEmbed | Compare the sentence to the wheel descriptions locally. Keep the selected room label for the current visit. |
| mpv over a private Unix socket | Preload the staged portrait film paused. A decoded frame triggers the spoken invitation to open. The reed opening starts playback. |
| FFmpeg and QR staging | Each MP4 contains its loading animation, finished room, dissolve and QR. Embedded metadata identifies the label, keepsake URL, first revealed frame and close-cue time. |
| DSI display and speaker | Start the dissolve 15 seconds into the finished room, announce the fully visible QR, keep it on screen, and ask the visitor to close ten seconds after the code is fully visible. Timing follows playback. |

The QR points directly to that room’s page or GIF and can be opened after the visit. A phone scan does not send an event to the controller. An early closure cancels the current media and pending cue. The reed alone detects closure. An open door at startup or before permission waits for closure and a fresh approach.

[Signal and power connections](HARDWARE_AND_WIRING.md) · [Deployment and media contract](EXHIBIT_SETUP.md) · [System diagram](../hardware/diagrams/system-architecture.mmd)
