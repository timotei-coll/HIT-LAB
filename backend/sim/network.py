from pathlib import Path
import json
import time

import numpy as np

from sim.population import generate_population


DATA_DIR = Path(__file__).resolve().parents[1] / "data"

DEFAULT_PARAMS = {
    "min_friends": 5,
    "max_friends": 50,
    "avg_friends": 25,
    "same_county_weight": 0.60,
    "similar_age_weight": 0.20,
    "similar_genre_weight": 0.15,
    "random_connection_weight": 0.05
}


def load_network_params(data_source="real"):

    path = DATA_DIR / data_source / "network_params.json"

    params = DEFAULT_PARAMS.copy()

    if path.exists():
        with open(path, encoding="utf-8-sig") as file:
            params.update(json.load(file))

    return params


def generate_network(agents, seed=42, data_source="real"):

    start = time.perf_counter()

    rng = np.random.default_rng(seed + 1000)

    params = load_network_params(data_source)

    n = agents["n_agents"]

    county = agents["county"]
    age_group = agents["age_group"]
    genre_mask = agents["genre_mask"]

    minimum = params["min_friends"]
    maximum = params["max_friends"]
    average = params["avg_friends"]

    if not 1 <= minimum <= average <= maximum < n:
        raise ValueError("Invalid network limits")

    weights = np.array([
        params["same_county_weight"],
        params["similar_age_weight"],
        params["similar_genre_weight"],
        params["random_connection_weight"]
    ], dtype=float)

    if (
        not np.isfinite(weights).all()
        or (weights < 0).any()
        or weights.sum() <= 0
    ):
        raise ValueError("Invalid network weights")

    weights /= weights.sum()

    all_ids = np.arange(n, dtype=np.int32)

    county_groups = {
        c: np.flatnonzero(county == c)
        for c in np.unique(county)
    }

    age_groups = {
        g: np.flatnonzero(age_group == g)
        for g in np.unique(age_group)
    }

    # Cache pools for identical genre preferences.
    genre_pools = {}

    degrees = np.clip(
        rng.poisson(average, size=n),
        minimum,
        maximum
    )

    friends = []

    for i in range(n):

        desired = int(degrees[i])

        quotas = rng.multinomial(
            desired, weights
        )

        genre_key = tuple(
            genre_mask[i].tolist()
        )

        if genre_key not in genre_pools:

            liked = np.flatnonzero(
                genre_mask[i]
            )

            if len(liked) > 0:

                shared = np.any(
                    genre_mask[:, liked],
                    axis=1
                )

                genre_pools[genre_key] = (
                    np.flatnonzero(shared)
                )

            else:
                genre_pools[genre_key] = all_ids

        pools = [
            county_groups[county[i]],
            age_groups[age_group[i]],
            genre_pools[genre_key],
            all_ids
        ]

        selected_friends = set()

        for pool, quota in zip(pools, quotas):

            quota = int(quota)

            if quota == 0:
                continue

            size = min(quota, len(pool))

            selected = rng.choice(
                pool,
                size=size,
                replace=False
            )

            selected_friends.update(
                selected.tolist()
            )

        # Remove self-connections.
        selected_friends.discard(i)

        # Replace duplicates with random connections.
        while len(selected_friends) < desired:

            candidate = int(
                rng.integers(0, n)
            )

            if candidate != i:
                selected_friends.add(candidate)

        connections = np.array(
            sorted(selected_friends),
            dtype=np.int32
        )

        friends.append(connections)

    return friends


def network_statistics(agents, friends):

    degrees = np.array([
        len(group)
        for group in friends
    ])

    total = int(degrees.sum())

    same_county = 0
    same_age = 0
    shared_genre = 0

    for i, group in enumerate(friends):

        same_county += int(
            (
                agents["county"][group]
                == agents["county"][i]
            ).sum()
        )

        same_age += int(
            (
                agents["age_group"][group]
                == agents["age_group"][i]
            ).sum()
        )

        shared_genre += int(
            np.any(
                agents["genre_mask"][group]
                & agents["genre_mask"][i],
                axis=1
            ).sum()
        )

    return {
        "n_agents": len(friends),
        "connections": total,
        "avg_friends": float(degrees.mean()),
        "min_friends": int(degrees.min()),
        "max_friends": int(degrees.max()),
        "same_county_rate": same_county / total,
        "same_age_rate": same_age / total,
        "shared_genre_rate": shared_genre / total
    }


if __name__ == "__main__":

    start = time.perf_counter()

    agents = generate_population(seed=42)

    friends = generate_network(
        agents,
        seed=42
    )

    params = load_network_params()

    assert len(friends) == agents["n_agents"]

    for i, group in enumerate(friends):

        assert i not in group

        assert len(group) == len(set(group))

        assert np.all(group >= 0)

        assert np.all(
            group < agents["n_agents"]
        )

        assert (
            params["min_friends"]
            <= len(group)
            <= params["max_friends"]
        )

    stats = network_statistics(
        agents,
        friends
    )

    print("=" * 50)
    print("HIT LAB - SOCIAL NETWORK")
    print("=" * 50)

    print("Agents:", stats["n_agents"])

    print("Connections:", stats["connections"])

    print(
        "Average friends:",
        round(stats["avg_friends"], 2)
    )

    print(
        "Minimum friends:",
        stats["min_friends"]
    )

    print(
        "Maximum friends:",
        stats["max_friends"]
    )

    print(
        "Same county:",
        round(stats["same_county_rate"] * 100, 2),
        "%"
    )

    print(
        "Same age group:",
        round(stats["same_age_rate"] * 100, 2),
        "%"
    )

    print(
        "Shared genre:",
        round(stats["shared_genre_rate"] * 100, 2),
        "%"
    )

    print("\nFIRST 5 AGENTS:")

    for i in range(5):

        print(
            "Agent", i,
            "| County:", agents["county"][i],
            "| Friends:", friends[i].tolist()
        )

    print(
        "\nExecution time:",
        round(time.perf_counter() - start, 3),
        "seconds"
    )

    print("\nALL NETWORK TESTS PASSED")
