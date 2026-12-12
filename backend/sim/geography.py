
import json
from pathlib import Path
from functools import lru_cache

import numpy as np
import pandas as pd

from shapely.geometry import shape, Point
from shapely.prepared import prep


@lru_cache(maxsize=4)
def load_geography(folder):
    folder = Path(folder)

    with open(
        folder / "romania_counties.geojson",
        encoding="utf-8"
    ) as f:
        geojson = json.load(f)

    polygons = {}

    for feature in geojson["features"]:
        code = feature["properties"]["county"]
        polygon = shape(feature["geometry"])

        if code in polygons:
            raise ValueError(f"Duplicate county: {code}")

        if not polygon.is_valid or polygon.is_empty:
            raise ValueError(f"Invalid geometry: {code}")

        polygons[code] = polygon

    if len(polygons) != 42:
        raise ValueError("Expected 42 county polygons")

    localities = pd.read_csv(
        folder / "localities.csv",
        encoding="utf-8"
    )

    coverage = pd.read_csv(
        folder / "coverage_by_county.csv"
    ).set_index("county")

    return polygons, localities, coverage


def random_point(polygon, prepared, rng):
    min_lon, min_lat, max_lon, max_lat = polygon.bounds

    for _ in range(10000):
        lon = rng.uniform(min_lon, max_lon)
        lat = rng.uniform(min_lat, max_lat)

        if prepared.contains(Point(lon, lat)):
            return lat, lon

    point = polygon.representative_point()

    return point.y, point.x


def locality_point(lat, lon, prepared, rng):
    # Synthetic dispersion of approximately 800 metres.
    for _ in range(50):
        new_lat = lat + rng.normal(0, 0.007)
        new_lon = lon + rng.normal(
            0, 0.007 / np.cos(np.radians(lat))
        )

        if prepared.contains(Point(new_lon, new_lat)):
            return new_lat, new_lon

    return lat, lon


def assign_coordinates(counties, folder, seed=42):

    polygons, localities, coverage = load_geography(
        str(folder)
    )

    # Independent random generator.
    rng = np.random.default_rng(seed + 3000)

    counties = np.asarray(counties)

    lat = np.zeros(len(counties), dtype=float)
    lon = np.zeros(len(counties), dtype=float)

    for code in np.unique(counties):

        indices = np.flatnonzero(counties == code)

        polygon = polygons[code]
        prepared = prep(polygon)

        places = localities[
            localities["county"] == code
        ]

        if not places.empty:

            weights = places["population"].to_numpy(
                dtype=float
            )

            total = float(
                coverage.loc[code, "known_population"]
            )

            if total <= 0 or weights.sum() > total:
                raise ValueError(
                    f"Invalid population coverage: {code}"
                )

            covered = weights.sum() / total

            if weights.sum() > 0:
                probabilities = weights / weights.sum()

                coordinates = places[
                    ["lat", "lon"]
                ].to_numpy(dtype=float)
            else:
                covered = 0.0

        else:
            covered = 0.0

        for i in indices:

            if rng.random() < covered:

                selected = rng.choice(
                    len(places),
                    p=probabilities
                )

                place_lat, place_lon = coordinates[selected]

                if not prepared.covers(
                    Point(place_lon, place_lat)
                ):
                    raise ValueError(
                        f"Locality outside county: {code}"
                    )

                lat[i], lon[i] = locality_point(
                    place_lat,
                    place_lon,
                    prepared,
                    rng
                )

            else:

                lat[i], lon[i] = random_point(
                    polygon,
                    prepared,
                    rng
                )

    return lat, lon
