"""Exportă populația virtuală a lui Doby (seed 42) și rețeaua de prieteni, ca JSON compact.
Rulează codul din backend/ fără să-l modifice.
Folosire: python export_pop.py <backend_dir> <out_json>
"""
import sys, json
from pathlib import Path

backend = Path(sys.argv[1]).resolve()
out = Path(sys.argv[2]).resolve()
sys.path.insert(0, str(backend))

import numpy as np
from sim.population import generate_population, GENRES, PLATFORMS
from sim.network import generate_network, network_statistics, load_network_params

SEED = 42
agents = generate_population(SEED)
friends = generate_network(agents, SEED)
stats = network_statistics(agents, friends)

n = agents["n_agents"]
gm = agents["genre_mask"]; pm = agents["platform_mask"]
genre_bits = [int(sum(1 << j for j in range(len(GENRES)) if gm[i, j])) for i in range(n)]
plat_bits = [int(sum(1 << j for j in range(len(PLATFORMS)) if pm[i, j])) for i in range(n)]

def r4(x): return round(float(x), 4)

data = {
    "source": "HIT-LAB backend/sim (population.py + network.py, origin/main), seed 42",
    "seed": SEED,
    "n_agents": int(n),
    "genres": GENRES,
    "platforms": PLATFORMS,
    "network_params": load_network_params(),
    "network_stats": {k: (v if isinstance(v, (int, float, str, list, dict)) or v is None else float(v)) for k, v in stats.items()},
    "age": [int(a) for a in agents["age"]],
    "county": [str(c) for c in agents["county"]],
    "lat": [r4(v) for v in agents["lat"]],
    "lon": [r4(v) for v in agents["lon"]],
    "genre_bits": genre_bits,
    "platform_bits": plat_bits,
    "friends": [[int(f) for f in friends[i]] for i in range(n)],
}
out.write_text(json.dumps(data, separators=(",", ":"), default=float), encoding="utf-8")
print("agents", n, "edges", sum(len(f) for f in data["friends"]), "bytes", out.stat().st_size)
print("stats", json.dumps(data["network_stats"], default=float)[:600])
print("keys", sorted(agents.keys()))
