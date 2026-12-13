import pytest
from fastapi.testclient import TestClient

import crowd.router as live
from main import app

OUTSIDE = {"cf-connecting-ip": "1.2.3.4"}
ANA = {"nickname": "Ana", "agent_id": 5}


def test_public_link_opens_the_site():
    client = TestClient(app)
    assert client.get("/", headers=OUTSIDE, follow_redirects=False).headers["location"] == "/scena.html"
    assert client.get("/api/health", headers=OUTSIDE).status_code == 200


@pytest.mark.parametrize("path", ["/assets/%2e%2e/%2e%2e/%2e%2e/backend/.env", "/..%2f..%2fbackend/.env", "/assets/..%5c..%5c..%5cbackend%5c.env"])
def test_nothing_outside_the_site(path):
    assert TestClient(app).get(path, headers=OUTSIDE).status_code == 404


def test_visitors_do_not_touch_the_presentation():
    client = TestClient(app)
    assert client.post("/api/crowd/reset", headers=OUTSIDE).status_code == 403
    assert client.post("/api/crowd/reset?sala=ABCD2345", headers=OUTSIDE).status_code == 200
    assert client.get("/api/crowd/votes?sala=../x").status_code == 422


def test_each_room_has_its_own_people():
    client = TestClient(app)
    token = client.post("/api/crowd/join?sala=ROOMAAAA", json=ANA).json()["token"]
    with client.websocket_connect("/ws/crowd?sala=ROOMAAAA") as a, client.websocket_connect("/ws/crowd?sala=ROOMBBBB") as b:
        assert len(a.receive_json()["people"]) == 1 and b.receive_json()["people"] == []
        with client.websocket_connect(f"/ws/crowd?token={token}&sala=ROOMAAAA") as phone:
            phone.send_json({"action": "like", "clip": "dance"})
            while (m := a.receive_json())["type"] != "action":
                pass
            assert m["totals"]["like"] == 1
    assert live.rooms["ROOMBBBB"].people == {}


def test_old_empty_rooms_are_forgotten(monkeypatch):
    monkeypatch.setattr(live, "MAX_ROOMS", 3)
    for i in range(6):
        live.room_of(f"ROOMOLD{i}")
    assert "ROOMOLD0" not in live.rooms and "ROOMOLD5" in live.rooms


def test_link_follows_the_launcher(tmp_path, monkeypatch):
    client, file = TestClient(app), tmp_path / "link.txt"
    monkeypatch.setenv("PUBLIC_URL_FILE", str(file))
    assert not client.get("/api/crowd/link").json()["public"]
    file.write_text("https://a-b.trycloudflare.com")
    assert client.get("/api/crowd/link").json() == {"url": "https://a-b.trycloudflare.com/jurat.html", "public": True}
    assert client.get("/api/crowd/link?sala=ABCD2345").json()["url"].endswith("/jurat.html?sala=ABCD2345")
