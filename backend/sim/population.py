from pathlib import Path
from functools import lru_cache

import numpy as np
import pandas as pd
import json
from sim.music_audience import general_music_flags


N_AGENTS = 10_000

DATA_DIR = Path(__file__).resolve().parents[1] / "data"

GENRES = [
    "pop", "trap", "manele", "dance",
    "rock", "populara", "other"
]

PLATFORMS = [
    "spotify", "youtube", "tiktok", "instagram"
]

AGE_GROUPS = {
    "16-24": (16, 24),
    "25-34": (25, 34),
    "35-44": (35, 44),
    "45-54": (45, 54),
    "55-64": (55, 64)
}

COUNTIES = """
AB AG AR B BC BH BN BR BT BV BZ CJ CL CS CT CV
DB DJ GJ GL GR HD HR IF IL IS MH MM MS NT OT PH
SB SJ SM SV TL TM TR VL VN VS
""".split()


def read_csv(folder, filename, columns):
    path = folder / filename

    df = pd.read_csv(path, encoding="utf-8-sig")

    if list(df.columns) != columns:
        raise ValueError(f"Invalid columns: {filename}")

    return df


def load_demographics(folder):

    population = read_csv(
        folder,
        "population_county.csv",
        ["county", "age_group", "sex", "population"]
    )

    counties = read_csv(
        folder,
        "counties.csv",
        ["county", "county_name", "lat", "lon"]
    )

    if len(population) != 588:
        raise ValueError("Expected 588 demographic rows")

    if population.isna().any().any():
        raise ValueError("Missing demographic values")

    if population.duplicated(
        ["county", "age_group", "sex"]
    ).any():
        raise ValueError("Duplicate demographic rows")

    if set(population["county"]) != set(COUNTIES):
        raise ValueError("Invalid county codes")

    if set(population["sex"]) != {"F", "M"}:
        raise ValueError("Invalid sex codes")

    if (population["population"] < 0).any():
        raise ValueError("Negative population")

    if len(counties) != 42:
        raise ValueError("Expected 42 counties")

    if counties["county"].duplicated().any():
        raise ValueError("Duplicate counties")

    if set(counties["county"]) != set(COUNTIES):
        raise ValueError("Invalid county coordinates")

    if counties.isna().any().any():
        raise ValueError("Missing county coordinates")

    # Exclude age groups 13-15 and 65+.
    population = population[
        population["age_group"].isin(AGE_GROUPS)
    ].copy()

    if len(population) != 420:
        raise ValueError("Expected 420 active demographic groups")

    if population["population"].sum() <= 0:
        raise ValueError("Empty population")

    population = population.sort_values(
        ["county", "age_group", "sex"]
    ).reset_index(drop=True)

    return population, counties


def load_music_listening(folder):

    df = read_csv(
        folder,
        "music_listening_by_age.csv",
        [
            "age_group",
            "share_listening_online",
            "year",
            "source",
            "assumption"
        ]
    )

    if df["age_group"].duplicated().any():
        raise ValueError("Duplicate music listening groups")

    rates = {}

    for row in df.to_dict("records"):

        group = row["age_group"]

        if group not in AGE_GROUPS:
            continue

        value = row["share_listening_online"]

        if pd.isna(value):
            raise ValueError(
                f"Missing music listening rate: {group}"
            )

        value = float(value)

        if not 0 <= value <= 1:
            raise ValueError("Invalid music listening rate")

        rates[group] = value

    if set(rates) != set(AGE_GROUPS):
        raise ValueError("Incomplete music listening data")

    return rates


def load_rates(folder, filename, category, rate, codes):
    if Path(folder).name == "real":
        from sim.behavior_rates import load_rates as load_documented_rates
        return load_documented_rates(folder, filename, category, rate, codes)
    rates = {}
    uses_assumptions = False

    path = folder / filename

    if path.exists():

        df = read_csv(
            folder,
            filename,
            ["age_group", category, rate]
        )

        if df.duplicated(["age_group", category]).any():
            raise ValueError(f"Duplicate rows: {filename}")

        for row in df.to_dict("records"):

            group = row["age_group"]
            code = row[category]
            value = row[rate]

            if group not in AGE_GROUPS:
                continue

            if code not in codes:
                raise ValueError(f"Invalid code: {filename}")

            if pd.isna(value):
                continue

            value = float(value)

            if not 0 <= value <= 1:
                raise ValueError(f"Invalid rate: {filename}")

            rates[(group, code)] = value

    # Temporary synthetic assumptions.
    for group in AGE_GROUPS:
        for code in codes:

            if (group, code) not in rates:
                rates[(group, code)] = 0.5
                uses_assumptions = True

    return rates, uses_assumptions


@lru_cache(maxsize=4)
def generate_population(seed=42, data_source="real"):

    rng = np.random.default_rng(seed)

    folder = DATA_DIR / data_source

    population, counties = load_demographics(folder)

    music_rates = load_music_listening(folder)

    weights = population["population"].to_numpy(
        dtype=float
    )

    probabilities = weights / weights.sum()

    # Generate the demographic distribution.
    selected = rng.choice(
        len(population),
        size=N_AGENTS,
        p=probabilities
    )

    sampled = population.iloc[selected].reset_index(
        drop=True
    )

    county = sampled["county"].to_numpy()
    age_group = sampled["age_group"].to_numpy()
    sex = sampled["sex"].to_numpy()

    age = np.zeros(N_AGENTS, dtype=np.int16)

    for group, (minimum, maximum) in AGE_GROUPS.items():

        mask = age_group == group

        age[mask] = rng.integers(
            minimum,
            maximum + 1,
            size=int(mask.sum())
        )

    # Temporary geographic positions:
    # official county seats.
    if data_source == "real":
        from sim.geography import assign_coordinates

        lat, lon = assign_coordinates(
            sampled["county"].to_numpy(),
            folder,
            seed
        )
    else:
        coordinates = counties.set_index("county")

        lat = sampled["county"].map(
            coordinates["lat"]
        ).to_numpy(dtype=float)

        lon = sampled["county"].map(
            coordinates["lon"]
        ).to_numpy(dtype=float)
    # Eurostat online music consumption.
    music_probability = np.array([
        music_rates[group]
        for group in age_group
    ])

    listens_online = (
        rng.random(N_AGENTS) < music_probability
    )
    with open(
        folder / "music_audience_params.json",
        encoding="utf-8-sig"
    ) as file:
        audience_params = json.load(file)

    general_music_listener = np.array(
        general_music_flags(
            listens_online.tolist(),
            rate=audience_params["music_listener_rate"],
            seed=audience_params["seed"]
        ),
        dtype=bool
    )

    # Platform preferences.
    platform_rates, platform_mock = load_rates(
        folder,
        "platform_usage.csv",
        "platform",
        "usage_rate",
        PLATFORMS
    )

    platform_probabilities = np.array([
        [platform_rates[(group, platform)]
         for platform in PLATFORMS]
        for group in age_group
    ])

    platform_mask = (
        rng.random((N_AGENTS, len(PLATFORMS)))
        < platform_probabilities
    )

    # Musical preferences.
    genre_rates, genre_mock = load_rates(
        folder,
        "genre_by_age.csv",
        "genre",
        "preference_rate",
        GENRES
    )

    genre_probabilities = np.array([
        [genre_rates[(group, genre)]
         for genre in GENRES]
        for group in age_group
    ])

    genre_mask = (
        rng.random((N_AGENTS, len(GENRES)))
        < genre_probabilities
    )

    agents = {
        "seed": seed,
        "n_agents": N_AGENTS,

        # Behavioral parameters remain synthetic.
        "mock": True,

        "platform_mock": platform_mock,
        "genre_mock": genre_mock,

        "id": np.arange(N_AGENTS, dtype=np.int32),
        "county": county,
        "age_group": age_group,
        "age": age,
        "sex": sex,

        "lat": lat,
        "lon": lon,

        "music_probability": music_probability,
        "listens_online": listens_online,
        "general_music_listener": general_music_listener,
        "platform_mask": platform_mask,
        "genre_mask": genre_mask,

        # Synthetic individual behavior.
        "preferred_energy": rng.uniform(
            0.1, 0.9, N_AGENTS
        ),

        "preferred_bpm": rng.uniform(
            70, 170, N_AGENTS
        ),

        "intro_patience": rng.uniform(
            5, 40, N_AGENTS
        ),

        "share_probability": rng.beta(
            2, 5, N_AGENTS
        ),

        "social_influence": rng.uniform(
            0, 1, N_AGENTS
        )
    }

    return agents


def get_population(seed=42):

    agents = generate_population(seed)

    # Exact API v1 response format.
    return {
        "seed": seed,
        "n_agents": agents["n_agents"],
        "lon": agents["lon"].tolist(),
        "lat": agents["lat"].tolist(),
        "county": agents["county"].tolist()
    }


if __name__ == "__main__":

    import time
    from collections import Counter

    start = time.perf_counter()

    agents = generate_population(seed=42)

    assert len(agents["id"]) == N_AGENTS
    assert len(set(agents["id"])) == N_AGENTS
    assert agents["age"].min() >= 16
    assert agents["age"].max() <= 64

    print("=" * 50)
    print("HIT LAB - POPULATION GENERATOR")
    print("=" * 50)

    print("Agents:", agents["n_agents"])
    print("Seed:", agents["seed"])
    print("Mock:", agents["mock"])

    print(
        "Age range:",
        agents["age"].min(),
        "-",
        agents["age"].max()
    )

    print(
        "Online music listeners:",
        int(agents["listens_online"].sum())
    )

    print("\nAGE DISTRIBUTION:")
    for group in AGE_GROUPS:
        count = int(
            (agents["age_group"] == group).sum()
        )
        print(group, ":", count)

    print("\nSEX DISTRIBUTION:")
    print(Counter(agents["sex"]))

    print("\nTOP 10 COUNTIES:")
    print(
        Counter(agents["county"]).most_common(10)
    )

    print("\nFIRST 5 AGENTS:")

    for i in range(5):

        print({
            "id": int(agents["id"][i]),
            "county": agents["county"][i],
            "age": int(agents["age"][i]),
            "sex": agents["sex"][i],
            "listens_online": bool(
                agents["listens_online"][i]
            ),
            "genres": [
                genre
                for j, genre in enumerate(GENRES)
                if agents["genre_mask"][i, j]
            ],
            "platforms": [
                platform
                for j, platform in enumerate(PLATFORMS)
                if agents["platform_mask"][i, j]
            ]
        })

    print(
        "\nGeneration time:",
        round(time.perf_counter() - start, 3),
        "seconds"
    )
    general_count = int(
        agents["general_music_listener"].sum()
    )

    online_count = int(
        agents["listens_online"].sum()
    )

    assert general_count == 9600

    assert np.all(
        ~agents["listens_online"]
        | agents["general_music_listener"]
    )

    print("\nMUSIC AUDIENCE:")
    print("General listeners:", general_count)
    print("Online listeners:", online_count)
    print("Additional audience:",
          general_count - online_count)
    print("Non-music audience:",
          N_AGENTS - general_count)

    print("MUSIC AUDIENCE TESTS PASSED")
    print("\nALL BASIC TESTS PASSED")

