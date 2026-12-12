"""Synthetic Romanian names for the virtual agents.

Names are display-only: they never change the simulation. Each name is
a random combination of common Romanian first names and surnames, so
it does not describe a real person.

The same (population seed, agent id) always gets the same name, and
first names follow the agent's sex and generation.
"""

import random


# First names popular for each generation, by sex.
FIRST_NAMES = {
    # About 48-64 years old.
    "older": {
        "M": [
            "Ion", "Gheorghe", "Vasile", "Constantin", "Nicolae",
            "Mihai", "Dumitru", "Petru", "Aurel", "Viorel",
            "Marian", "Costel", "Doru", "Florin", "Daniel",
            "Gabriel", "Ilie", "Valentin", "Liviu", "Emil",
        ],
        "F": [
            "Maria", "Elena", "Ioana", "Mariana", "Gabriela",
            "Daniela", "Rodica", "Doina", "Luminița", "Carmen",
            "Mihaela", "Viorica", "Georgeta", "Liliana", "Cristina",
            "Florentina", "Aurelia", "Silvia", "Lucia", "Camelia",
        ],
    },
    # About 32-47 years old.
    "middle": {
        "M": [
            "Andrei", "Alexandru", "Bogdan", "Cristian", "Adrian",
            "Ionuț", "Răzvan", "Mihai", "Cătălin", "Marius",
            "Sorin", "Dragoș", "Lucian", "Ovidiu", "Claudiu",
            "Radu", "Cosmin", "Alin", "George", "Vlad",
        ],
        "F": [
            "Andreea", "Alina", "Simona", "Ramona", "Raluca",
            "Roxana", "Diana", "Oana", "Elena", "Loredana",
            "Adina", "Cristina", "Monica", "Corina", "Anca",
            "Irina", "Laura", "Alexandra", "Mădălina", "Ioana",
        ],
    },
    # About 16-31 years old.
    "younger": {
        "M": [
            "David", "Ștefan", "Luca", "Matei", "Andrei",
            "Alexandru", "Rareș", "Darius", "Gabriel", "Vlad",
            "Tudor", "Sebastian", "Robert", "Denis", "Antonio",
            "Mario", "Eric", "Patrick", "Raul", "Fabian",
        ],
        "F": [
            "Maria", "Ioana", "Elena", "Andreea", "Bianca",
            "Alexandra", "Sara", "Ana", "Daria", "Antonia",
            "Miruna", "Larisa", "Denisa", "Iulia", "Teodora",
            "Delia", "Ilinca", "Karina", "Rebeca", "Evelina",
        ],
    },
}

SURNAMES = [
    "Popescu", "Ionescu", "Popa", "Pop", "Radu",
    "Dumitru", "Stan", "Stoica", "Gheorghe", "Matei",
    "Ciobanu", "Rusu", "Munteanu", "Constantin", "Marin",
    "Mihai", "Lazăr", "Florea", "Dinu", "Tudor",
    "Moldovan", "Barbu", "Ene", "Șerban", "Toma",
    "Nistor", "Dobre", "Cristea", "Neagu", "Ilie",
    "Diaconu", "Moraru", "Iordache", "Lungu", "Sârbu",
    "Oprea", "Mocanu", "Petrescu", "Vasile", "Bălan",
]


def generation(age):

    if age >= 48:
        return "older"

    if age >= 32:
        return "middle"

    return "younger"


def agent_name(agent_id, sex, age, seed=42):
    """Return a stable synthetic name, e.g. "Ioana Munteanu"."""

    rng = random.Random(int(seed) * 1_000_003 + int(agent_id))

    names = FIRST_NAMES[generation(int(age))]
    first = rng.choice(names.get(sex, names["F"] + names["M"]))

    return f"{first} {rng.choice(SURNAMES)}"
