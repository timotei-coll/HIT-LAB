from uuid import uuid4
from collections import Counter
import json
from pathlib import Path
import numpy as np

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from sim.population import (
    get_population,
    GENRES,
    PLATFORMS,
    COUNTIES
)

from sim.engine import run_simulation
from audio.router import router as audio_router
from crowd.router import hub as crowd, router as crowd_router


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


@app.get("/")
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