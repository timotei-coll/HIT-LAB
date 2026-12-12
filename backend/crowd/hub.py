"""What the room did, kept only in memory. Restarting the server erases everything."""
import math
import random
import re
import secrets
import time
import unicodedata

import numpy as np

from sim.population import GENRES

MAX_PEOPLE = 300
CLIPS = ("dance", "story", "joke")
POINTS = {"share": 3, "repost": 3, "save": 1, "like": 1, "comment": 1, "skip": -2, "dislike": -3}  # our choice
UNDO = {"unlike": "like", "unsave": "save", "unrepost": "repost", "unshare": "share"}
SHARE_TO, REPOST_TO = 3, 12  # a message goes to friends, a repost to people with the same taste, from other counties
FORWARD, MAX_STEPS = 2, 4  # a bot that loves the song sends it to 2 friends, and so on, at most 4 steps
SKIPPED, LISTENED, LOVED = 1, 2, 3
AGES = {"u16": (16, 17), "16-18": (16, 18), "19-24": (19, 24), "25-34": (25, 34), "35-44": (35, 44), "45+": (45, 64)}  # the bots are 16-64

# Word stems, compared without diacritics, digits used as letters, or repeated letters.
BAD = ("pula", "pulo", "puli", "pizd", "muie", "muist", "fut", "cur", "cacat", "curv", "tarf", "labag", "bulang", "poponar",
       "cioara", "jidan", "handicapat", "retardat", "hitler", "nazi", "sugi", "fuck", "bitch", "niger", "niga", "futu", "dick", "cunt", "porn", "rape")
SHORT = {"cur", "fut", "rape", "sugi", "nazi"}  # only as a whole word, they also appear in normal names


class CrowdError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def clean_nickname(raw: str) -> str:
    name = " ".join("".join(c for c in unicodedata.normalize("NFC", raw or "") if c.isalnum() or c in " ._-").split())[:16].strip()
    if len(name) < 2:
        raise CrowdError(422, "bad_nickname", "Porecla are nevoie de cel puțin 2 litere sau cifre.")
    plain = "".join(c for c in unicodedata.normalize("NFKD", name.lower()) if not unicodedata.combining(c))
    for digits in ("oieastb", "oleastb"):  # 1 can stand for i or for l
        words = [re.sub(r"(.)\1+", r"\1", w) for w in re.split(r"[ ._-]+", plain.translate(str.maketrans("0134578", digits)))]
        joined = "".join(words)
        if any(b in joined for b in BAD if b not in SHORT) or any(w in SHORT for w in [*words, joined]):
            raise CrowdError(422, "bad_nickname", "Alege altă poreclă, apare pe ecranul mare.")
    return name


class Person:
    def __init__(self, number: int, nickname: str, agent: int):
        self.id, self.nickname, self.agent = number, nickname, agent
        self.online = 0
        self.done = {}  # (action, clip) -> the friends it was sent to, or the number of times
        self.reached = set()
        self.times = []
        self.votes = {}  # fragment -> (skip | merge | love, the genre they guessed)

    def public(self) -> dict:
        return {"id": self.id, "nickname": self.nickname, "agent_id": self.agent, "online": self.online > 0, "reached": len(self.reached)}


class Hub:
    def __init__(self, simulations: dict | None = None, seed: int | None = None):
        self.simulations = {} if simulations is None else simulations
        self.random = random.Random(seed)
        self.population = None  # () -> the bots, used before any simulation
        self.sim_id = None
        self.reset()

    def reset(self) -> None:
        self.people, self.show = {}, None
        self.sim_id = None
        self._next = 1

    def new_song(self) -> None:
        """People stay on the map, but likes and counters belong to one song."""
        for p in self.people.values():
            p.done, p.reached = {}, set()

    # ---------------------------------------------------------------- people

    def similar(self, county: str, age_group: str, genres: list[str]) -> int | None:
        """The bot most like this person: same county and age, then the most genres in common (Matei's rule)."""
        if not self.population:
            return None
        agents = self.population()
        low, high = AGES[age_group]
        here, age = agents["county"] == county, (agents["age"] >= low) & (agents["age"] <= high)
        free = np.ones(len(age), dtype=bool)
        free[[p.agent for p in self.people.values()]] = False
        common = np.asarray(agents["genre_mask"])[:, [GENRES.index(g) for g in genres]].sum(axis=1)
        for group in (here & age, here, age, free):
            found = np.flatnonzero(group & free)
            if len(found):
                best = found[common[found] == common[found].max()]
                return int(self.random.choice(best.tolist()))
        return None

    def join(self, nickname: str, agent: int | None) -> tuple[str, Person]:
        name = clean_nickname(nickname)
        if len(self.people) >= MAX_PEOPLE:
            raise CrowdError(429, "room_full", "Sala virtuală e plină.")
        taken = {p.agent for p in self.people.values()}
        if agent is None or agent in taken:  # two people never share a point on the map
            near = [a for a in self._friends(agent) if a not in taken] if agent is not None else []
            agent = self.random.choice(near) if near else next(a for a in iter(lambda: self.random.randrange(10000), None) if a not in taken)
        names = {p.nickname.lower() for p in self.people.values()}
        base, n = name, 2
        while name.lower() in names:
            name, n = f"{base[:13]} {n}", n + 1
        token = secrets.token_urlsafe(18)
        person = self.people[token] = Person(self._next, name, int(agent))
        self._next += 1
        return token, person

    # ---------------------------------------------------------------- the simulation behind the bots

    def _sim(self) -> dict | None:
        if self.sim_id in self.simulations:
            return self.simulations[self.sim_id]
        return next(reversed(self.simulations.values()), None) if self.simulations else None

    def _friends(self, agent: int) -> list[int]:
        sim = self._sim()
        return [int(a) for a in sim["_internal"]["friends"][agent]] if sim else []

    def _reaction(self, agent: int) -> int:
        """What the simulation says about this bot. If it never heard the song there, the odds are those of the others."""
        sim = self._sim()
        if not sim:
            return LISTENED
        state = int(sim["_internal"]["state"][agent])
        if state:
            return state
        s = sim["summary"]
        counts = [s["skipped"], s["listened"], s["loved"]]
        return random.Random(agent).choices([SKIPPED, LISTENED, LOVED], counts)[0] if sum(counts) else LISTENED

    def _same_taste(self, agent: int, how_many: int) -> list[int]:
        """People who like a genre this bot likes, each from another county while there are any left."""
        sim = self._sim()
        if not sim:
            return []
        agents = sim["_internal"]["agents"]
        genres, county = np.asarray(agents["genre_mask"], dtype=bool), agents["county"]
        alike = np.flatnonzero((genres & genres[agent]).any(axis=1)).tolist()
        self.random.shuffle(alike)
        counties, first, rest = {str(county[agent])}, [], []
        for a in alike:
            new = str(county[a]) not in counties
            (first if new else rest).append(a)
            counties.add(str(county[a]))
            if len(first) >= how_many * 2:  # spare ones, some may already have it
                break
        return first + rest[:how_many * 2]

    def spread(self, agent: int, how_many: int, repost: bool = False) -> list[list[int]]:
        """[from, to, reaction of the second, step]: the clip travels on only through bots that love the song."""
        lines, seen, wave = [], {agent} | {p.agent for p in self.people.values()}, [(agent, how_many)]
        for step in range(1, MAX_STEPS + 1):
            following = []
            for source, count in wave:
                wide = repost and step == 1
                options = [a for a in (self._same_taste(source, count) if wide else self._friends(source)) if a not in seen]
                if not options and step == 1:
                    options = [a for a in self.random.sample(range(10000), 20) if a not in seen]
                for target in options[:count] if wide else self.random.sample(options, min(count, len(options))):
                    seen.add(target)
                    reaction = self._reaction(target)
                    lines.append([source, target, reaction, step])
                    if reaction == LOVED:
                        following.append((target, FORWARD))
            wave = following
        return lines

    # ---------------------------------------------------------------- actions

    def act(self, person: Person, action: str, clip: str, to: str = "", now: float | None = None) -> dict | None:
        """Counts an action. Returns the event for the big screen, or None if it changes nothing."""
        now = time.monotonic() if now is None else now
        kind = UNDO.get(action, action)
        if kind not in POINTS or clip not in CLIPS:
            return None
        person.times = [t for t in person.times if now - t < 10] + [now]
        if len(person.times) > 30:  # 30 actions in 10 seconds is not a person
            return None
        key, lines = (kind, clip), []
        before = person.done.get(key)
        if action in UNDO:
            if not before or (kind == "share" and to not in before):
                return None
            if kind == "share":
                before.discard(to)
            else:
                del person.done[key]
        elif kind == "share":
            to = to[:40] or "prieten"
            if before and (to in before or len(before) >= 12):
                return None
            person.done.setdefault(key, set()).add(to)
            lines = self.spread(person.agent, SHARE_TO)
        elif kind in ("skip", "comment"):
            if (before or 0) >= 5:
                return None
            person.done[key] = (before or 0) + 1
        elif before:
            return None
        else:
            person.done[key] = 1
            if kind == "repost":
                lines = self.spread(person.agent, REPOST_TO, repost=True)
        person.reached.update(line[1] for line in lines)
        return {"type": "action", "person": person.public(), "action": action, "clip": clip, "lines": lines, **self.totals()}

    def vote(self, person: Person, fragment: str, vote: str, guess: str) -> None:
        person.votes[fragment] = (vote, guess)

    def fragments(self) -> dict:
        """What the room thinks about each fragment from the questionnaire."""
        result = {}
        for p in self.people.values():
            for fragment, (vote, guess) in p.votes.items():
                f = result.setdefault(fragment, {"skip": 0, "merge": 0, "love": 0, "guesses": {}})
                f[vote] += 1
                f["guesses"][guess] = f["guesses"].get(guess, 0) + 1
        return result

    def totals(self) -> dict:
        """Counters for the corner of the screen. They do not touch the Hit Score."""
        clips = {c: dict.fromkeys(POINTS, 0) for c in CLIPS}
        for p in self.people.values():
            for (kind, clip), value in p.done.items():
                clips[clip][kind] += len(value) if isinstance(value, set) else value
        total = {k: sum(c[k] for c in clips.values()) for k in POINTS}
        points = sum(POINTS[k] * n for k, n in total.items())
        people = max(1, sum(bool(p.done) for p in self.people.values()))
        reached = set().union(*(p.reached for p in self.people.values())) if self.people else set()
        return {"totals": total, "clips": clips, "points": points, "reached": len(reached),
                "trend": round(math.tanh(points / people / 6), 3)}  # -1..1, whatever the size of the room

    def state(self) -> dict:
        return {"type": "state", "people": [p.public() for p in self.people.values()], "show": bool(self.show), **self.totals()}
