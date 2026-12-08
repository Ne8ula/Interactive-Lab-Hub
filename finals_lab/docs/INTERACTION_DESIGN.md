# The visitor encounter

1. Approach closer than 300 mm. The speaker says “Hey! Knock on the door!” You have 20 seconds to start a double knock, even if you move away from the distance sensor. If the invitation expires, the sensor checks again. Someone still within range can receive the next greeting.
2. Knock twice. The door asks “How are you feeling today? Tell me in one sentence.” The Pi matches the answer to one of the 24 emotions and preloads its room.
3. When the film is ready, the door says “Okay, you can open the door now.” Opening it starts the loading passage, point-cloud reveal and finished room.
4. After 15 seconds the room dissolves over one second into its keepsake QR. When the code is fully visible the speaker says “Scan the QR code to take your room with you.” Ten seconds later it asks the visitor to close the door. The code stays up until the reed senses closure.

## Timing and turn-taking

The screen and voice carry the timing. Test how visitors recognize the end of the question, the moment they can open, and how long they need to scan. The Pi makes one interpretive choice for a mixed sentence. Ask visitors whether their room felt appropriate and use their feedback to adjust the descriptions.

[Emotion wheel](emotion-wheel.png) · [State diagram](../hardware/diagrams/visitor-state-machine.mmd) · [Rehearsal steps](EXHIBIT_SETUP.md)
