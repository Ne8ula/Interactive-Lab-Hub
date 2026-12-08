"""The six sectors and 24 outer labels on the exhibit's emotion wheel."""
import re
from pathlib import Path


# Each example is a short first-person description, including indirect expressions.
WHEEL = {
    "anger": {
        "mad": "I'm furious. I'm so irritated I could yell.",
        "hurt": "Someone I trusted said something painful and it stung.",
        "threatened": "I feel under attack and need to defend myself.",
        "distant": "I feel detached and want space from everyone.",
    },
    "surprise": {
        "confused": "I am lost and none of this makes sense to me.",
        "startled": "Something unexpected made me jump.",
        "amazed": "I can't believe what I saw. It took my breath away.",
        "excited": "I can't wait to get started. I'm buzzing with anticipation.",
    },
    "happy": {
        "joyful": "I can't stop smiling and everything feels wonderful.",
        "proud": "I worked hard and finally did it. I feel accomplished.",
        "optimistic": "I'm hopeful that things will work out.",
        "peaceful": "I feel calm, relaxed, and at ease.",
    },
    "disgust": {
        "avoidance": "I keep putting it off because I want to stay away.",
        "disapproval": "I strongly disagree with what they did. It felt wrong.",
        "awful": "I feel terrible and everything about today feels gross.",
        "disappointed": "I hoped it would go better and feel let down.",
    },
    "sad": {
        "bored": "Nothing interests me. The day is dragging on.",
        "lonely": "I miss having someone around. I feel alone.",
        "despair": "I feel hopeless, like nothing will ever get better.",
        "guilty": "I regret what I did and wish I could make it right.",
    },
    "fear": {
        "insecure": "I keep doubting myself and feel like I'm not good enough.",
        "rejected": "They left me out. I feel unwanted.",
        "anxious": "My mind keeps racing and I'm worried about tomorrow.",
        "scared": "I am frightened and afraid something bad will happen.",
    },
}
ROOMS = {room: example for group in WHEEL.values() for room, example in group.items()}
MODEL = "sentence-transformers/all-MiniLM-L6-v2"


class Classifier:
    def __init__(self, cache, download=False):
        from fastembed import TextEmbedding
        self.model = TextEmbedding(model_name=MODEL, cache_dir=str(Path(cache).expanduser()),
                                   threads=2, local_files_only=not download)
        self.labels = list(ROOMS)
        self.examples = list(self.model.embed(
            [f"I feel {label}. {ROOMS[label]}" for label in self.labels]))

    def select(self, sentence):
        words = " ".join(re.findall(r"[a-z']+", sentence.lower()))
        if not words:
            return None
        # A direct answer such as "I feel proud today" needs no inference.
        direct = re.fullmatch(r"(?:(?:i feel|i am|i'm) )?(?:really |very )?([a-z]+)(?: today)?", words)
        if direct and direct[1] in ROOMS:
            return direct[1]
        vector = next(iter(self.model.embed([sentence])))
        # MiniLM embeddings are normalized. Dot product ranks cosine similarity.
        return max(zip(self.labels, self.examples), key=lambda item: float(vector @ item[1]))[0]
