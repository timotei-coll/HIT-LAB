from uuid import uuid4
from collections import Counter
from functools import lru_cache
import json
import os
from pathlib import Path
import numpy as np

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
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

from sim.engine import run_simulation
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


# Last, so that it never hides an API route.
if WEB.exists():
    app.mount("/", StaticFiles(directory=WEB, html=True), name="site")
else:
    app.get("/")(root)
