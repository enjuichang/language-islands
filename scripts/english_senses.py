"""Give short Bunpro English glosses context from a local WordNet 3.0 archive."""
from collections import defaultdict
from hashlib import sha256
import re
from zipfile import ZipFile

ARCHIVE_SHA256 = "cbda5ea6eef7f36a97a43d4a75f85e07fccbb4f23657d27b4ccbc93e2646ab59"


class EnglishSenses:
    def __init__(self, path):
        if sha256(path.read_bytes()).hexdigest() != ARCHIVE_SHA256:
            raise ValueError("The local wordnet.zip does not match the documented WordNet archive.")
        self.entries = defaultdict(list)
        self.definitions = {}
        with ZipFile(path) as archive:
            for part in ("noun", "verb", "adj", "adv"):
                with archive.open("wordnet/data." + part) as lines:
                    for line in lines:
                        if not line[:1].isdigit():
                            continue
                        data, gloss = line.decode().split(" | ", 1)
                        fields = data.split()
                        end = 4 + 2 * int(fields[3], 16)
                        forms = {form.replace("_", " ").lower() for form in fields[4:end:2]}
                        # WordNet appends quoted example sentences after its definition.
                        sense = (part, fields[0])
                        self.definitions[sense] = (forms, gloss.partition('; "')[0].strip())
            parts = {1:"noun", 2:"verb", 3:"adj", 4:"adv", 5:"adj"}
            with archive.open("wordnet/index.sense") as lines:
                for line in lines:
                    key, offset, order, uses = line.decode().split()
                    lemma, code = key.rsplit("%", 1)
                    sense = (parts[int(code[0])], offset)
                    self.entries[lemma.replace("_", " ")].append((sense, int(uses), int(order)))

    def expand(self, gloss):
        if len(gloss.split()) > 24:
            return gloss
        plain = gloss.lower()
        while re.search(r"\([^()]*\)", plain):
            plain = re.sub(r"\([^()]*\)", "", plain)
        alternatives = re.split(r"[,;/]", plain)
        alternatives = [term.strip() for term in alternatives if term.strip()]
        terms = {term.removeprefix("to ") for term in alternatives}
        for term in alternatives:
            candidates = self.entries.get(term.removeprefix("to "), ())
            if term.startswith("to "):
                candidates = [entry for entry in candidates if entry[0][0] == "verb"]
            if not candidates:
                continue
            # Prefer a sense supported by another supplied gloss. Break ties
            # with tagged usage counts, then its dictionary sense order.
            context = set(re.findall(r"[a-z]{3,}", gloss.lower())) - set(term.split())
            context -= {"the","for","and","with","etc","esp","someone","something"}
            def stems(tokens):
                return {token[:-1] if len(token)>4 and token.endswith("s") else token for token in tokens}
            context = stems(context)
            def score(entry):
                sense, count, order = entry
                forms, definition = self.definitions[sense]
                hints = set(re.findall(r"[a-z]{3,}", definition.lower()))
                for form in forms:
                    hints.update(form.split())
                return len(context & stems(hints)), count, len(terms & forms), -order
            best = max(candidates, key=score)
            if "(" in gloss and len(candidates)>1 and context and score(best)[0]==0:
                continue
            sense, _, _ = best
            return gloss + ". " + self.definitions[sense][1]
        return gloss
