from uuid import uuid4
from collections import Counter
from functools import lru_cache
import csv
import json
import os
from pathlib import Path
import numpy as np

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from typing import Literal

from pydantic import BaseModel, Field

from sim.population import (
    generate_population,
    get_population,
    GENRES,
    PLATFORMS,
    COUNTIES
)

from sim.engine import build_target_mask, encode_states, run_simulation
from audio.router import router as audio_router
from crowd.router import hub as crowd, router as crowd_router
from sim.names import agent_name


def load_local_env():
    """Read backend/.env (KEY=value lines) into the environment.

    Variables already set in the terminal win. The .env file is
    ignored by git, so API keys never reach GitHub.
    """

    path = Path(__file__).resolve().parent / ".env"

    if not path.exists():
        return

    for line in path.read_text(encoding="utf-8-sig").splitlines():

        line = line.strip()

        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")

        if key and key not in os.environ:
            os.environ[key] = value


load_local_env()


app = FastAPI(
    title="HIT LAB API",
    description="Music Audience Simulation Engine",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


@app.middleware("http")
async def front_door(request: Request, call_next):
    """The public link opens the site. Cloudflare adds cf-connecting-ip to everything that comes through the tunnel."""
    if "cf-connecting-ip" in request.headers and request.scope["path"] == "/":
        return RedirectResponse("/scena.html")
    return await call_next(request)


app.include_router(audio_router)
app.include_router(crowd_router)


# Simulation storage.
SIMULATIONS = {}
crowd.simulations = SIMULATIONS
# People from the room get the virtual listener most similar to them.
crowd.population = lru_cache(1)(lambda: generate_population(42))

# The built site (npm run build). One address for the site, the phones and the API.
WEB = Path(__file__).resolve().parent.parent / "web" / "dist"

# Temporary local audio analysis for testing.
TEST_ANALYSES = {
    "test_song_001": {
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
}


class Target(BaseModel):

    age_min: int = Field(default=16, ge=13, le=120)
    age_max: int = Field(default=64, ge=13, le=120)

    counties: list[str] = Field(default_factory=list)
    genres: list[str] = Field(default_factory=list)
    platforms: list[str] = Field(default_factory=list)

    # How hard the song is promoted on day 1 (1 = small, 3 = three times more people).
    promotion: float = Field(default=1, ge=1, le=3)


class SimulationRequest(BaseModel):

    song_id: str
    target: Target = Field(default_factory=Target)
    seed: int = Field(default=42, ge=0)


def api_error(status, code, message):

    raise HTTPException(
        status_code=status,
        detail={
            "code": code,
            "message": message
        }
    )


def find_analysis(song_id):

    # Synthetic test song.
    if song_id in TEST_ANALYSES:
        return TEST_ANALYSES[song_id]

    # Analyses saved by Timotei's audio module.
    from audio.store import get_analysis

    analysis = get_analysis(song_id)

    if analysis is not None:
        return analysis

    # Ready-made song analyses for development.
    examples_folder = (
        Path(__file__).resolve().parent.parent
        / "data"
        / "examples"
    )

    for path in examples_folder.glob("analysis-*.json"):

        analysis = json.loads(
            path.read_text(encoding="utf-8")
        )

        if analysis.get("song_id") == song_id:
            return analysis

    return None


def validate_target(target):

    if target.age_min > target.age_max:
        api_error(
            422,
            "invalid_target",
            "age_min must not exceed age_max"
        )

    for values, allowed, name in [
        (target.counties, COUNTIES, "counties"),
        (target.genres, GENRES, "genres"),
        (target.platforms, PLATFORMS, "platforms")
    ]:

        invalid = set(values) - set(allowed)

        if invalid:
            api_error(
                422,
                "invalid_target",
                f"Invalid {name}: {sorted(invalid)}"
            )


def root():

    return {
        "project": "HIT LAB",
        "status": "online",
        "version": "1.0.0"
    }


@app.get("/api/health")
def health():

    return {
        "status": "ok"
    }


@app.get("/api/population")
def population(seed: int = Query(default=42, ge=0)):

    return get_population(seed)


@app.post("/api/audience")
def audience(target: Target):
    """Who fits the chosen audience: one byte per listener, with the same rule as the simulation."""

    validate_target(target)

    mask = build_target_mask(crowd.population(), target.model_dump())

    return {
        "count": int(mask.sum()),
        "members": encode_states(mask)
    }


@app.post("/api/simulate")
def simulate(request: SimulationRequest):

    validate_target(request.target)

    analysis = find_analysis(request.song_id)

    if analysis is None:
        api_error(
            404,
            "song_not_found",
            "Song analysis was not found"
        )

    result = run_simulation(
        analysis,
        request.target.model_dump(),
        request.seed
    )

    scores = [result["summary"]["hit_score"]]

    for extra_seed in [request.seed + 1, request.seed + 2]:
        extra_result = run_simulation(
            analysis,
            request.target.model_dump(),
            extra_seed
        )

        scores.append(
            extra_result["summary"]["hit_score"]
        )

    result["summary"]["hit_score_range"] = [
        min(scores),
        max(scores)
    ]

    # How many agents skipped, for each API reason code.
    result["summary"]["reasons"] = dict(Counter(
        str(reason)
        for reason in result["_internal"]["reason"]
        if reason is not None
    ).most_common())

    sim_id = "sim_" + uuid4().hex[:12]

    result["sim_id"] = sim_id
    result["target"] = request.target.model_dump()

    SIMULATIONS[sim_id] = result

    return {
        "sim_id": sim_id
    }





@app.get("/api/sim/{sim_id}")
def simulation(sim_id: str):

    if sim_id not in SIMULATIONS:
        api_error(
            404,
            "sim_not_found",
            "Simulation was not found"
        )

    result = SIMULATIONS[sim_id]

    # Internal NumPy arrays must not be sent
    # directly to the frontend.
    return {
        key: value
        for key, value in result.items()
        if key != "_internal"
    }


@app.get("/api/agent/{agent_id}")
def agent_details(agent_id: int, sim_id: str):

    if sim_id not in SIMULATIONS:
        api_error(
            404,
            "sim_not_found",
            "Simulation was not found"
        )

    result = SIMULATIONS[sim_id]

    if not 0 <= agent_id < result["n_agents"]:
        api_error(
            404,
            "agent_not_found",
            "Agent was not found"
        )

    internal = result["_internal"]

    agents = internal["agents"]

    i = agent_id

    def optional_int(value):

        value = int(value)

        return value if value >= 0 else None

    second = internal["skip_second"][i]

    return {
        "id": i,

        # Synthetic display name (does not affect the simulation).
        "name": agent_name(
            i,
            str(agents["sex"][i]),
            int(agents["age"][i]),
            result.get("seed", 42)
        ),

        "age": int(agents["age"][i]),

        "sex": str(agents["sex"][i]),

        "county": str(agents["county"][i]),

        "genres": [
            genre
            for j, genre in enumerate(GENRES)
            if agents["genre_mask"][i, j]
        ],

        "platforms": [
            platform
            for j, platform in enumerate(PLATFORMS)
            if agents["platform_mask"][i, j]
        ],

        "friends": internal["friends"][i].tolist(),

        "state": int(internal["state"][i]),

        "day_heard": optional_int(
            internal["day_heard"][i]
        ),

        "heard_from": optional_int(
            internal["heard_from"][i]
        ),

        "skip_second": (
            float(second)
            if np.isfinite(second)
            else None
        ),

        "reason": internal["reason"][i],

        "tired_day": optional_int(
            internal["tired_day"][i]
        )
    }


@app.get("/api/geography")
def get_geography():
    path = (
        Path(__file__).resolve().parent
        / "data"
        / "real"
        / "romania_counties.geojson"
    )

    if not path.exists():
        api_error(
            404,
            "geography_not_found",
            "County boundaries not found"
        )

    with path.open(encoding="utf-8") as file:
        return json.load(file)


# ---------------------------------------------------------------------
# AI Listener Chat (read-only: never changes the simulation)
# ---------------------------------------------------------------------

class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=4000)


class AgentChatRequest(BaseModel):
    sim_id: str
    question: str = Field(
        min_length=1,
        max_length=1000
    )
    # Optional: older clients send only sim_id and question.
    history: list[ChatTurn] = Field(
        default_factory=list,
        max_length=50
    )


def agent_chat_profile(agent_id, sim_id):
    """Extra synthetic traits stored inside the simulation result."""

    result = SIMULATIONS[sim_id]
    agents = result["_internal"]["agents"]

    shares = result.get("shares") or []

    return {
        "preferred_energy": float(agents["preferred_energy"][agent_id]),
        "preferred_bpm": float(agents["preferred_bpm"][agent_id]),
        "intro_patience": float(agents["intro_patience"][agent_id]),
        "share_probability": float(
            agents["share_probability"][agent_id]
        ),
        "listens_online": bool(agents["listens_online"][agent_id]),
        "shares_sent": sum(
            1 for share in shares if share[1] == agent_id
        ),
        # The engine stores at most 2000 shares.
        "shares_complete": len(shares) < 2000,
    }


@app.post("/api/agent/{agent_id}/chat")
def chat_with_agent(
    agent_id: int,
    body: AgentChatRequest
):
    from sim.agent_chat import answer_question

    agent = agent_details(
        agent_id, body.sim_id
    )

    agent["profile"] = agent_chat_profile(
        agent_id, body.sim_id
    )

    simulation = SIMULATIONS[body.sim_id]

    analysis = find_analysis(
        simulation["song_id"]
    )

    if analysis is None:
        analysis = {}

    reply = answer_question(
        body.question,
        agent,
        analysis,
        [turn.model_dump() for turn in body.history]
    )

    return {
        "agent_id": agent_id,
        "sim_id": body.sim_id,
        "answer": reply["answer"],
        "mode": reply["mode"],
        "model": reply.get("model"),
        "synthetic": True
    }


# ---------------------------------------------------------------
# What-if: move the intro end / chorus start and re-run the
# same audience. The engine is not changed; only a copy of the
# analysis markers is edited.
# ---------------------------------------------------------------

class WhatIfRequest(BaseModel):

    sim_id: str
    # Leave both empty to get the original markers.
    intro_end: float | None = Field(default=None, ge=0)
    chorus_start: float | None = Field(default=None, ge=0)


# Real-world reference from Matei's data (Deezer Ex2Vec, CC BY 4.0):
# share of listening events that passed 80% of the song length.
RETENTION_FILE = (
    Path(__file__).resolve().parent.parent
    / "data" / "raw" / "retention_v1" / "retention_by_song.csv"
)


def retention_benchmark():

    if not RETENTION_FILE.exists():
        return None

    rates = sorted(
        float(row["over_80_rate"])
        for row in csv.DictReader(
            RETENTION_FILE.open(encoding="utf-8-sig", newline="")
        )
    )

    if not rates:
        return None

    def at(share):
        return round(100 * rates[int(share * (len(rates) - 1))], 1)

    return {
        "median": at(0.5),
        "p10": at(0.1),
        "p90": at(0.9),
        "songs": len(rates),
        "source": "Deezer Ex2Vec (RecSys 2023), CC BY 4.0",
    }


def whatif_metrics(analysis, target, seed):

    chorus = analysis.get("chorus") or {}
    chorus_start = chorus.get("start")

    scores = []
    reach = []
    skipped = []
    completion = []
    duration = float(analysis.get("duration") or 0)
    reasons = Counter()

    for run_seed in [seed, seed + 1, seed + 2]:

        result = run_simulation(analysis, target, run_seed)
        summary = result["summary"]
        internal = result["_internal"]

        scores.append(summary["hit_score"])
        skipped.append(summary["skipped"] / max(summary["heard"], 1))

        heard = internal["state"] > 0
        skip_second = np.asarray(internal["skip_second"], dtype=float)

        if chorus_start is not None:
            early = heard & np.isfinite(skip_second) & (
                skip_second < chorus_start
            )
            reach.append(1 - early.sum() / max(heard.sum(), 1))

        # Passed 80% of the song: never skipped, or skipped late.
        if duration > 0:
            passed = heard & (
                ~np.isfinite(skip_second)
                | (skip_second >= 0.8 * duration)
            )
            completion.append(passed.sum() / max(heard.sum(), 1))

        for reason in internal["reason"][heard]:
            if reason:
                reasons[str(reason)] += 1

    return {
        "hit_score": round(float(np.mean(scores)), 1),
        "hit_score_range": [min(scores), max(scores)],
        "reach_chorus": (
            round(100 * float(np.mean(reach)), 1) if reach else None
        ),
        "skip_rate": round(100 * float(np.mean(skipped)), 1),
        "completion_80": (
            round(100 * float(np.mean(completion)), 1)
            if completion else None
        ),
        "reasons": dict(reasons.most_common()),
    }


def energy_outline(energy, points=160):

    # Short energy curve (0-1) used to draw the song on the timeline.
    values = np.asarray(energy or [], dtype=float)

    if values.size == 0:
        return []

    edges = np.linspace(0, values.size, min(points, values.size) + 1)

    return [
        round(float(values[int(a):max(int(b), int(a) + 1)].mean()), 3)
        for a, b in zip(edges[:-1], edges[1:])
    ]


@app.post("/api/simulate/whatif")
def simulate_whatif(body: WhatIfRequest):

    if body.sim_id not in SIMULATIONS:
        api_error(404, "simulation_not_found", "Simulation was not found")

    simulation = SIMULATIONS[body.sim_id]
    analysis = find_analysis(simulation.get("song_id"))

    if analysis is None:
        api_error(404, "song_not_found", "Song analysis was not found")

    duration = float(analysis.get("duration") or 0)
    chorus = analysis.get("chorus") or {}

    if chorus.get("start") is None:
        api_error(422, "no_chorus", "This song has no detected chorus")

    intro_end = body.intro_end
    chorus_start = body.chorus_start

    if intro_end is None:
        intro_end = float(analysis.get("intro_end") or 0)

    if chorus_start is None:
        chorus_start = float(chorus["start"])

    if chorus_start >= duration or intro_end >= duration:
        api_error(422, "invalid_markers", "Markers must be inside the song")

    target = simulation.get("target") or {}
    seed = simulation.get("seed", 42)

    internal = simulation["_internal"]

    if "whatif_baseline" not in internal:
        internal["whatif_baseline"] = whatif_metrics(
            analysis, target, seed
        )

    length = float(chorus["end"]) - float(chorus["start"])
    chorus_start = round(chorus_start, 2)
    intro_end = round(min(intro_end, chorus_start), 2)

    changed = dict(analysis)
    changed["intro_end"] = intro_end
    changed["chorus"] = {
        "start": chorus_start,
        "end": round(min(chorus_start + length, duration), 2),
    }

    return {
        "sim_id": body.sim_id,
        "duration": duration,
        "chorus_length": round(length, 2),
        "energy": energy_outline(analysis.get("energy")),
        "original": {
            "intro_end": analysis.get("intro_end"),
            "chorus_start": chorus["start"],
            **internal["whatif_baseline"],
        },
        "whatif": {
            "intro_end": intro_end,
            "chorus_start": chorus_start,
            # Nothing moved: the same runs would give the same numbers.
            **(
                internal["whatif_baseline"]
                if chorus_start == round(float(chorus["start"]), 2)
                and intro_end == round(float(analysis.get("intro_end") or 0), 2)
                else whatif_metrics(changed, target, seed)
            ),
        },
        "benchmark": retention_benchmark(),
        "note": (
            "Only the structure markers are moved; the audio and "
            "energy curve stay the same. Synthetic audience."
        ),
    }


# Last, so that it never hides an API route.
if WEB.exists():
    app.mount("/", StaticFiles(directory=WEB, html=True), name="site")
else:
    app.get("/")(root)
