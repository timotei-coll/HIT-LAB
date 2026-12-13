import base64

import numpy as np

from sim.population import (
    generate_population,
    GENRES,
    PLATFORMS,
    AGE_GROUPS
)

from sim.network import generate_network


N_DAYS = 30

STATE_UNHEARD = 0
STATE_SKIPPED = 1
STATE_LISTENED = 2
STATE_LOVED = 3


def encode_states(states):

    return base64.b64encode(
        states.astype(np.uint8).tobytes()
    ).decode("ascii")


def build_target_mask(agents, target):

    n = agents["n_agents"]

    mask = np.ones(n, dtype=bool)

    mask &= agents["age"] >= target.get(
        "age_min", 16
    )

    mask &= agents["age"] <= target.get(
        "age_max", 64
    )

    counties = target.get("counties", [])

    if counties:
        mask &= np.isin(
            agents["county"], counties
        )

    genres = target.get("genres", [])

    if genres:
        indices = [
            GENRES.index(g)
            for g in genres
        ]

        mask &= np.any(
            agents["genre_mask"][:, indices],
            axis=1
        )

    platforms = target.get("platforms", [])

    if platforms:
        indices = [
            PLATFORMS.index(p)
            for p in platforms
        ]

        mask &= np.any(
            agents["platform_mask"][:, indices],
            axis=1
        )

    return mask


def calculate_affinity(analysis, agents, target):
    n = agents["n_agents"]

    bpm = analysis.get("bpm")

    energy = np.asarray(
        analysis.get("energy", []),
        dtype=float
    )

    average_energy = (
        float(energy.mean())
        if len(energy)
        else 0.5
    )

    energy_match = 1 - np.abs(
        agents["preferred_energy"] - average_energy
    )

    if bpm is None or bpm <= 0:
        bpm_match = np.full(n, 0.5)
    else:
        bpm_match = np.exp(
            -np.abs(
                agents["preferred_bpm"] - bpm
            ) / 60
        )

    genre = analysis.get("genre")

    genre_match = np.full(n, 0.5)

    if genre in GENRES:
        index = GENRES.index(genre)
        genre_match = agents["genre_mask"][:, index].astype(float)

    elif target.get("genres"):
        indices = [
            GENRES.index(g)
            for g in target["genres"]
        ]

        genre_match = np.any(
            agents["genre_mask"][:, indices],
            axis=1
        ).astype(float)

    intro = analysis.get("intro_end") or 0

    intro_match = np.exp(
        -np.maximum(
            intro - agents["intro_patience"],
            0
        ) / 20
    )

    affinity = (
        0.40 * genre_match
        + 0.25 * energy_match
        + 0.20 * bpm_match
        + 0.15 * intro_match
    )

    affinity = np.where(
        agents["general_music_listener"],
        affinity,
        affinity * 0.15
    )

    return np.clip(affinity, 0, 1)


def build_breakdown(agents, states):

    heard = states != STATE_UNHEARD
    loved = states == STATE_LOVED

    def summarize(key, mask):

        size = int(mask.sum())

        heard_count = int(
            (mask & heard).sum()
        )

        loved_count = int(
            (mask & loved).sum()
        )

        return {
            "key": str(key),
            "size": size,
            "heard": heard_count,
            "love_rate": (
                loved_count / heard_count
                if heard_count
                else None
            )
        }

    return {
        "age": [
            summarize(
                group,
                agents["age_group"] == group
            )
            for group in AGE_GROUPS
        ],

        "county": [
            summarize(
                county,
                agents["county"] == county
            )
            for county in np.unique(
                agents["county"]
            )
        ],

        "platform": [
            summarize(
                platform,
                agents["platform_mask"][:, i]
            )
            for i, platform
            in enumerate(PLATFORMS)
        ],

        "genre": [
            summarize(
                genre,
                agents["genre_mask"][:, i]
            )
            for i, genre
            in enumerate(GENRES)
        ]
    }


def choose_skip_second(
    analysis,
    agents,
    agent_id,
    duration,
    rng
):
    n_seconds = max(1, int(duration) - 1)

    seconds = np.arange(
        1, n_seconds + 1, dtype=float
    )

    patience = max(
        float(agents["intro_patience"][agent_id]),
        1.0
    )

    preferred_energy = float(
        agents["preferred_energy"][agent_id]
    )

    intro_risk = np.zeros(n_seconds)
    chorus_risk = np.zeros(n_seconds)
    energy_risk = np.zeros(n_seconds)
    genre_risk = np.zeros(n_seconds)

    # Intro duration and individual patience.
    intro = analysis.get("intro_end")

    if intro is not None and intro > 0:
        during_intro = seconds <= intro

        intro_risk = during_intro * (
            0.4 * seconds / patience
            + 2.0 * np.maximum(
                seconds - patience, 0
            ) / patience
        )

    # Local energy mismatch.
    raw_energy = analysis.get("energy")

    if raw_energy is not None and len(raw_energy):
        energy = np.asarray(raw_energy, dtype=float)

        indices = np.minimum(
            seconds.astype(int),
            len(energy) - 1
        )

        local_energy = energy[indices]

        valid = np.isfinite(local_energy)

        energy_risk[valid] = 2.5 * np.maximum(
            preferred_energy - local_energy[valid],
            0
        )

    # Waiting for the first chorus.
    chorus = analysis.get("chorus")
    chorus_multiplier = np.ones(n_seconds)

    if chorus is not None:
        start = chorus.get("start")
        end = chorus.get("end")

        if start is not None and 0 < start < duration:
            chorus_risk = (
                (seconds < start)
                * 0.8
                * np.maximum(seconds - 10, 0)
                / 30
            )

            if end is None:
                end = start + 10

            during_chorus = (
                (seconds >= start)
                & (seconds <= end)
            )

            chorus_multiplier[during_chorus] = 0.35

    # Genre mismatch.
    genre = analysis.get("genre")

    if genre in GENRES:
        genre_index = GENRES.index(genre)

        if not agents["genre_mask"][agent_id, genre_index]:
            genre_risk[:] = 0.35

    # Repetition becomes more important later.
    repetition = float(
        analysis.get("repetition") or 0
    )

    repetition = np.clip(repetition, 0, 1)

    repetition_risk = (
        2.0
        * repetition
        * (seconds / duration) ** 3
    )

    # Keep the existing API reason codes.
    factors = np.stack([
        intro_risk + chorus_risk,
        energy_risk,
        genre_risk,
        repetition_risk
    ])

    labels = [
        "intro_too_long",
        "low_energy",
        "not_my_genre",
        "too_repetitive"
    ]

    # Conditional distribution of skip timing.
        # Early abandonment baseline.
    early_risk = (
        0.15
        + 6.0 * np.exp(-seconds / 3.0)
        + 1.5 * np.exp(-seconds / 15.0)
    )

    # Combine temporal baseline and musical factors.
    weights = (
        early_risk
        * (1.0 + factors.sum(axis=0))
        * chorus_multiplier
    )

    cumulative = np.cumsum(weights)

    # Consume exactly one random value.
    draw = rng.random() * cumulative[-1]

    index = min(
        int(np.searchsorted(cumulative, draw)),
        n_seconds - 1
    )

    second = min(
        float(seconds[index]),
        duration
    )

    dominant = int(
        np.argmax(factors[:, index])
    )

    return second, labels[dominant]

def run_simulation(analysis, target, seed=42):

    rng = np.random.default_rng(seed + 2000)

    agents = generate_population(seed)

    friends = generate_network(
        agents, seed
    )

    n = agents["n_agents"]

    duration = max(
        float(analysis.get("duration") or 1),
        1
    )

    energy = np.asarray(
        analysis.get("energy", []),
        dtype=float
    )

    intro = analysis.get("intro_end") or 0

    repetition = float(
        analysis.get("repetition") or 0
    )

    target_mask = build_target_mask(
        agents, target
    )

    affinity = calculate_affinity(
        analysis, agents, target
    )

    states = np.zeros(n, dtype=np.uint8)

    heard_day = np.full(n, -1, dtype=int)
    heard_from = np.full(n, -1, dtype=int)

    skip_second = np.full(n, np.nan)

    tired_day = np.full(n, -1, dtype=int)

    reasons = np.full(
        n, None, dtype=object
    )

    history = [encode_states(states)]

    shares = []

    # Initial promotional exposure.
    initial_probability = np.where(
        agents["listens_online"],
        0.08,
        0.015
    ) * target.get("promotion", 1)

    initial_mask = (
        target_mask
        & agents["general_music_listener"]
        & (
            rng.random(n)
            < initial_probability
        )
    )

    pending = {
        int(i): -1
        for i in np.flatnonzero(initial_mask)
    }

    for day in range(1, N_DAYS + 1):

        # Evaluate newly exposed agents.
        for agent_id, source in pending.items():

            if states[agent_id] != STATE_UNHEARD:
                continue

            heard_day[agent_id] = day
            heard_from[agent_id] = source

            score = affinity[agent_id]

            skip_probability = np.clip(
                0.75 - 0.65 * score,
                0.05, 0.95
            )

            love_probability = np.clip(
                0.05 + 0.70 * score,
                0.05, 0.75
            )

            if rng.random() < skip_probability:

                states[agent_id] = STATE_SKIPPED

                second, reason = choose_skip_second(
                    analysis,
                    agents,
                    agent_id,
                    duration,
                    rng
                )

                skip_second[agent_id] = second
                reasons[agent_id] = reason

            elif rng.random() < love_probability:

                states[agent_id] = STATE_LOVED

            else:

                states[agent_id] = STATE_LISTENED

        # Listeners may become tired over time.
        active = (
            (states >= STATE_LISTENED)
            & (tired_day == -1)
            & (heard_day >= 0)
        )

        fatigue_probability = np.clip(
            0.01 + 0.04 * repetition,
            0, 0.10
        )

        newly_tired = (
            active
            & ((day - heard_day) >= 5)
            & (
                rng.random(n)
                < fatigue_probability
            )
        )

        tired_day[newly_tired] = day

        history.append(
            encode_states(states)
        )

        if day == N_DAYS:
            break

        next_pending = {}

        # Social propagation.
        active_sharers = np.flatnonzero(
            (states >= STATE_LISTENED)
            & (tired_day == -1)
        )

        for source in active_sharers:

            multiplier = (
                0.30
                if states[source] == STATE_LOVED
                else 0.06
            )

            probability = (
                agents["share_probability"][source]
                * multiplier
            )

            if rng.random() >= probability:
                continue

            contacts = friends[source]

            destination = int(
                rng.choice(contacts)
            )

            if states[destination] != STATE_UNHEARD:
                continue

            if destination in next_pending:
                continue

            if not agents[
                "general_music_listener"
            ][destination]:
                continue

            receive_probability = (
                0.70
                if agents["listens_online"][destination]
                else 0.20
            )

            if rng.random() >= receive_probability:
                continue

            next_pending[destination] = int(source)

            if len(shares) < 2000:
                shares.append([
                    day + 1,
                    int(source),
                    destination
                ])

        pending = next_pending

    # Final statistics.
    heard = int(
        (states != STATE_UNHEARD).sum()
    )

    skipped = int(
        (states == STATE_SKIPPED).sum()
    )

    listened = int(
        (states == STATE_LISTENED).sum()
    )

    loved = int(
        (states == STATE_LOVED).sum()
    )

    tired = int(
        (tired_day >= 0).sum()
    )

    # First-listen survival curve.
    skip_curve = []

    for second in range(len(energy)):

        exits = int(
            (
                np.isfinite(skip_second)
                & (skip_second <= second)
            ).sum()
        )

        survival = (
            1 - exits / heard
            if heard
            else 1.0
        )

        skip_curve.append(float(survival))

    breakdown = build_breakdown(
        agents, states
    )

    segments = []

    for group in AGE_GROUPS:

        group_mask = (
            agents["age_group"] == group
        )

        for in_target in [True, False]:

            mask = group_mask & (
                target_mask
                if in_target
                else ~target_mask
            )

            segment_heard = int(
                (
                    mask
                    & (states != STATE_UNHEARD)
                ).sum()
            )

            if segment_heard < 50:
                continue

            segment_loved = int(
                (
                    mask
                    & (states == STATE_LOVED)
                ).sum()
            )

            segments.append({
                "label": group,
                "size": int(mask.sum()),
                "heard": segment_heard,
                "love_rate": (
                    segment_loved / segment_heard
                ),
                "in_target": in_target
            })

    segments.sort(
        key=lambda s: s["love_rate"],
        reverse=True
    )

    surprise = next(
        (
            s for s in segments
            if not s["in_target"]
        ),
        None
    )

    reach_rate = heard / n

    love_rate = loved / max(heard, 1)

    retention_rate = (
        (listened + loved)
        / max(heard, 1)
    )

    hit_score = int(round(100 * (
        0.40 * love_rate
        + 0.35 * retention_rate
        + 0.25 * reach_rate
    )))

    hit_score = int(
        np.clip(hit_score, 0, 100)
    )

    return {
        "song_id": analysis.get("song_id"),
        "seed": seed,
        "mock": True,
        "n_agents": n,
        "n_days": N_DAYS,

        "summary": {
            "hit_score": hit_score,
            "hit_score_range": None,
            "heard": heard,
            "skipped": skipped,
            "listened": listened,
            "loved": loved,
            "tired": tired,
            "skip_curve": skip_curve,
            "segments": segments,
            "surprise": surprise,
            "breakdown": breakdown
        },

        "states": history,
        "shares": shares,

        # Internal data for the future agent endpoint.
        "_internal": {
            "agents": agents,
            "friends": friends,
            "state": states,
            "day_heard": heard_day,
            "heard_from": heard_from,
            "skip_second": skip_second,
            "reason": reasons,
            "tired_day": tired_day
        }
    }


if __name__ == "__main__":

    import time

    start = time.perf_counter()

    analysis = {
        "song_id": "test_song_001",
        "title": "Synthetic test song",
        "duration": 180,
        "bpm": 120,
        "energy": [0.7] * 180,
        "intro_end": 8,
        "genre": "pop",
        "mood": "party",
        "repetition": 0.3
    }

    target = {
        "age_min": 16,
        "age_max": 34,
        "counties": [],
        "genres": ["pop"],
        "platforms": []
    }

    result = run_simulation(
        analysis, target, seed=42
    )

    summary = result["summary"]

    assert result["n_agents"] == 10000
    assert len(result["states"]) == 31

    assert summary["heard"] == (
        summary["skipped"]
        + summary["listened"]
        + summary["loved"]
    )

    assert summary["heard"] <= 10000

    assert summary["tired"] <= (
        summary["listened"]
        + summary["loved"]
    )

    assert 0 <= summary["hit_score"] <= 100

    assert len(summary["skip_curve"]) == 180

    assert len(result["shares"]) <= 2000

    assert all(
        len(base64.b64decode(frame)) == 10000
        for frame in result["states"]
    )

    print("=" * 50)
    print("HIT LAB - SIMULATION ENGINE")
    print("=" * 50)

    for key in [
        "hit_score",
        "heard",
        "skipped",
        "listened",
        "loved",
        "tired"
    ]:
        print(key, ":", summary[key])

    print("Days:", result["n_days"])
    print("Frames:", len(result["states"]))
    print("Shares:", len(result["shares"]))

    print(
        "Execution time:",
        round(time.perf_counter() - start, 3),
        "seconds"
    )

    print("\nALL SIMULATION TESTS PASSED")

