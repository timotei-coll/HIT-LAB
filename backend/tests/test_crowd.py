"""The live room: people join, act, and the big screen hears about it."""
import io

import numpy as np
import pytest
import soundfile as sf
from fastapi import FastAPI
from fastapi.testclient import TestClient

from audio import store
from crowd import router as live
from crowd.hub import LOVED, REPOST_TO, SHARE_TO, CrowdError, Hub, clean_nickname


def fake_sim(state=LOVED):
    friends = [np.array([(i + k) % 10000 for k in range(1, 9)]) for i in range(10000)]
    agents = {"genre_mask": np.eye(4, dtype=bool)[np.arange(10000) % 4], "county": np.arange(10000) // 4 % 40}
    return {"_internal": {"agents": agents, "friends": friends, "state": np.full(10000, state)}, "summary": {"skipped": 5, "listened": 3, "loved": 2}}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "STORAGE", tmp_path)
    monkeypatch.setattr(live, "hub", Hub({"s1": fake_sim()}, seed=1))
    live.sockets.clear()
    app = FastAPI()
    app.include_router(live.router)
    with TestClient(app, base_url="http://localhost") as c:  # one event loop for all the sockets, as on the real server
        yield c


def join(client, name, agent=None):
    r = client.post("/api/crowd/join", json={"nickname": name, "agent_id": agent})
    assert r.status_code == 200, r.text
    return r.json()


def until(ws, kind):
    while True:
        m = ws.receive_json()
        if m["type"] == kind:
            return m


@pytest.mark.parametrize("name", ["", " ", "a", "!!", "p u l a", "PuLa", "pulaaa", "pu1a", "Pizdă", "m.u.i.e", "cur"])
def test_bad_nicknames(name):
    with pytest.raises(CrowdError):
        clean_nickname(name)


@pytest.mark.parametrize("name", ["Ana", "Ștefan", "Curtea", "Bianca_22", "Securea", "Raper", "DJ Fane", "Paula"])
def test_good_nicknames(name):
    assert clean_nickname(name) == name


def test_nobody_shares_a_point_or_a_name(client):
    a, b = join(client, "Ana", 10), join(client, "ana", 10)
    assert a["agent_id"] == 10 and b["agent_id"] != 10 and b["nickname"] != "ana"


def test_screen_sees_what_a_phone_does(client):
    me = join(client, "Ana", 10)
    with client.websocket_connect("/ws/crowd") as screen, client.websocket_connect(f"/ws/crowd?token={me['token']}") as phone:
        assert until(screen, "state")["people"][0]["nickname"] == "Ana"
        phone.send_text("nu e json")
        phone.send_json([1])
        phone.send_json({"action": "hack", "clip": "dance"})
        phone.send_json({"action": "repost", "clip": "dance"})
        e = until(screen, "action")
        assert e["action"] == "repost" and e["totals"]["repost"] == 1 and e["trend"] > 0
        assert sum(line[3] == 1 for line in e["lines"]) == REPOST_TO and all(line[0] == 10 for line in e["lines"] if line[3] == 1)
        assert e["reached"] == e["person"]["reached"] == len({line[1] for line in e["lines"]})


def test_the_screen_cannot_act_and_unknown_phones_are_sent_away(client):
    with client.websocket_connect("/ws/crowd") as screen:
        until(screen, "state")
        screen.send_json({"action": "like", "clip": "dance"})
    assert live.hub.totals()["totals"]["like"] == 0
    with client.websocket_connect("/ws/crowd?token=nope") as ws:
        assert ws.receive()["code"] == 4404


def test_counters_cannot_be_inflated():
    hub = Hub({"s1": fake_sim()}, seed=1)
    _, p = hub.join("Ana", 1)
    t = iter(range(0, 100000, 5))
    act = lambda *a: hub.act(p, *a, now=next(t))
    assert act("like", "joke") and not act("like", "joke")
    assert act("unlike", "joke") and not act("unlike", "joke")
    assert act("share", "joke", "mara") and not act("share", "joke", "mara")
    assert act("unshare", "joke", "mara") and hub.totals()["points"] == 0
    assert sum(bool(act("skip", "joke")) for _ in range(20)) == 5
    assert hub.totals()["trend"] < 0


def test_bots_that_do_not_love_it_stop_the_clip():
    for state, steps in ((1, {1}), (2, {1}), (3, {1, 2, 3, 4})):
        assert {line[3] for line in Hub({"s": fake_sim(state)}, seed=1).spread(5, 5)} == steps
    assert Hub().spread(5, 1)  # without a simulation it still reaches someone


def test_repost_goes_to_the_same_taste_in_other_counties():
    sim = fake_sim(2)
    agents = sim["_internal"]["agents"]
    hub = Hub({"s": sim}, seed=1)
    far = [line[1] for line in hub.spread(5, REPOST_TO, repost=True)]
    assert len(far) == REPOST_TO and all(agents["genre_mask"][a][1] for a in far)
    counties = [agents["county"][a] for a in far]
    assert len(set(counties)) == REPOST_TO and agents["county"][5] not in counties
    near = [line[1] for line in hub.spread(5, SHARE_TO)]
    assert len(near) == SHARE_TO and set(near) <= set(sim["_internal"]["friends"][5].tolist())


def test_show_gives_the_phones_only_the_clip(client):
    f = io.BytesIO()
    sf.write(f, np.sin(np.arange(44100 * 40) / 20) * 0.5, 44100, format="WAV")
    store.save("a" * 12, f.getvalue(), {"title": "Piesa"})
    body = {"song_id": "a" * 12, "start": 12}
    assert client.get("/api/crowd/show").status_code == 404
    assert client.post("/api/crowd/show", json=body, headers={"host": "hitlab.trycloudflare.com"}).status_code == 403
    assert client.post("/api/crowd/show", json=body, headers={"cf-connecting-ip": "1.2.3.4"}).status_code == 403
    with client.websocket_connect("/ws/crowd") as screen:
        assert client.post("/api/crowd/show", json=body).status_code == 200
        until(screen, "show")
        assert client.get("/api/crowd/show").json()["title"] == "Piesa"
        y, sr = sf.read(io.BytesIO(client.get("/api/crowd/clip.mp3").content))
        assert abs(len(y) / sr - 15) < 0.2
        assert client.post("/api/crowd/reset").status_code == 200
        until(screen, "reset")
    assert client.get("/api/crowd/show").status_code == 404
    assert client.post("/api/crowd/show", json={**body, "song_id": "b" * 12}).status_code == 404


def test_questionnaire_chooses_a_similar_bot(client):
    n = 10000
    live.hub.population = lambda: {"county": np.array(["IS", "CJ"])[np.arange(n) % 2], "age": 16 + np.arange(n) % 49,
                                   "genre_mask": np.eye(7, dtype=bool)[np.arange(n) % 7]}
    profile = {"age_group": "19-24", "county": "CJ", "genres": ["rock"], "consent": True}
    ask = lambda name, **change: client.post("/api/crowd/join", json={"nickname": name, "profile": profile | change})
    agents = [ask(f"Om {i}").json()["agent_id"] for i in range(5)]
    everyone = live.hub.population()
    assert len(set(agents)) == 5
    for a in agents:
        assert everyone["county"][a] == "CJ" and 19 <= everyone["age"][a] <= 24 and everyone["genre_mask"][a][live.GENRES.index("rock")]
    assert ask("Mic", age_group="u16").status_code == 422
    assert ask("Mic", age_group="u16", parental_consent=True).status_code == 200
    assert ask("Fara acord", consent=False).status_code == 422


def test_votes_and_a_new_song(client):
    me = join(client, "Ana", 10)
    vote = {"token": me["token"], "fragment": "t1", "vote": "love", "guess": "Pop"}
    assert client.post("/api/crowd/vote", json=vote).status_code == 200
    assert client.post("/api/crowd/vote", json=vote).status_code == 200  # the same answer twice counts once
    assert client.post("/api/crowd/vote", json=vote | {"token": "x"}).status_code == 404
    assert client.get("/api/crowd/votes").json() == {"t1": {"skip": 0, "merge": 0, "love": 1, "guesses": {"Pop": 1}}}
    person = live.hub.people[me["token"]]
    assert live.hub.act(person, "like", "dance") and not live.hub.act(person, "like", "dance")
    live.hub.new_song()
    assert live.hub.totals()["points"] == 0 and live.hub.act(person, "like", "dance")
