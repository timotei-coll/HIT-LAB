"""Opt-in HIT LAB behavioral rate loader. No data writes or implicit real-data fallback."""
import csv
import itertools
import json
import math
from pathlib import Path

AGES = ('13-15', '16-24', '25-34', '35-44', '45-54', '55-64', '65+')
ACTIVE_AGES = AGES[1:-1]
SPECS = {
    'platform_usage.csv': ('platform', 'usage_rate', ('spotify','youtube','tiktok','instagram')),
    'genre_by_age.csv': ('genre', 'preference_rate', ('pop','trap','manele','dance','rock','populara','other')),
}


def probability(value):
    if isinstance(value, bool):
        raise ValueError('Boolean is not a probability')
    x = float(value)
    if not math.isfinite(x) or not 0 <= x <= 1:
        raise ValueError(f'Invalid probability: {value}')
    return x


def load_config(folder):
    with (Path(folder) / 'behavior_fallbacks.json').open(encoding='utf-8-sig') as f:
        config = json.load(f)
    if config.get('schema_version') != 1 or config.get('assumption') is not True or config.get('csv_rates_are_proxies') is not True:
        raise ValueError('Invalid behavior fallback configuration')
    if set(config['fallbacks']) != set(SPECS):
        raise ValueError('Invalid fallback file keys')
    for name, groups in config['fallbacks'].items():
        for age, items in groups.items():
            if age not in ACTIVE_AGES or not isinstance(items, dict):
                raise ValueError('Invalid fallback age')
            for code, value in items.items():
                if code not in SPECS[name][2]:
                    raise ValueError('Invalid fallback category')
                probability(value)
    return config


def read_rates(folder, filename):
    category, rate, codes = SPECS[filename]
    result = {}
    with (Path(folder) / filename).open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != ['age_group', category, rate]:
            raise ValueError(f'Invalid columns: {filename}')
        for row in reader:
            if None in row or any(v is None for v in row.values()):
                raise ValueError(f'Malformed row: {filename}')
            key = row['age_group'], row[category]
            if key in result:
                raise ValueError(f'Duplicate row: {filename} {key}')
            val = row[rate].strip()
            result[key] = probability(val) if val else None
    if set(result) != set(itertools.product(AGES, codes)):
        raise ValueError(f'Invalid age/category combinations: {filename}')
    return result


def resolve_rates(folder, filename):
    """Return active rates plus per-cell provenance; never impute inactive groups."""
    config = load_config(folder)
    original = read_rates(folder, filename)
    fallbacks = config['fallbacks'][filename]
    rates, provenance = {}, {}
    for key, value in original.items():
        age, code = key
        if age not in ACTIVE_AGES:
            continue
        if value is not None:
            rates[key] = value
            provenance[key] = 'survey_proxy'
        else:
            if code not in fallbacks.get(age, {}):
                raise ValueError(f'Undocumented missing rate: {filename} {key}')
            rates[key] = probability(fallbacks[age][code])
            provenance[key] = 'synthetic_fallback'
    return rates, provenance


def load_rates(folder, filename, category, rate, codes):
    """Same call signature and return shape as Doby's population.load_rates."""
    if (category, rate, tuple(codes)) != SPECS[filename]:
        raise ValueError(f'Incompatible simulator schema: {filename}')
    rates, provenance = resolve_rates(folder, filename)
    return rates, bool(provenance)  # all supplied cells are proxies or fallbacks
