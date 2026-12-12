"""/api/crowd/* and WS /ws/crowd. See section 6 in API.md."""
import asyncio
import io
import os
import socket
from typing import Literal

import numpy as np
import soundfile as sf
from fastapi import APIRouter, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from audio import store
from audio.loading import SR, load_song

from sim.population import COUNTIES, GENRES

from .hub import CrowdError, Hub

CLIP_SECONDS = 15
router = APIRouter()
hub = Hub()
sockets: dict[WebSocket, str | None] = {}  # socket -> the person's token, None for the big screen


class Join(BaseModel):
    nickname: str = Field(max_length=80)
    agent_id: int | None = Field(default=None, ge=0, lt=10000)
    profile: "Profile | None" = None


class Profile(BaseModel):
    """The questionnaire. Only used to choose the bot, then forgotten."""
    age_group: Literal["u16", "16-18", "19-24", "25-34", "35-44", "45+"]
    county: Literal[tuple(COUNTIES)]
    genres: list[Literal[tuple(GENRES)]] = Field(min_length=1, max_length=len(GENRES))
    consent: Literal[True]
    parental_consent: bool = False


Join.model_rebuild()


class Vote(BaseModel):
    token: str = Field(max_length=60)
    fragment: str = Field(pattern=r"^t[1-8]$")
    vote: Literal["skip", "merge", "love"]
    guess: str = Field(max_length=20)


class Show(BaseModel):
    song_id: str = Field(pattern=r"^[0-9a-f]{6,64}$")
    start: float = Field(ge=0, le=600)
    title: str = Field(default="", max_length=120)
    artist: str = Field(default="", max_length=120)
    sim_id: str | None = None


def only_here(request: Request) -> None:
    """The presenter's buttons work only on the laptop that runs the server, not through the public link."""
    host = (request.headers.get("host") or "").rsplit(":", 1)[0]
    address = request.client.host if request.client else ""
    if address not in ("127.0.0.1", "::1", "testclient") or host not in ("localhost", "127.0.0.1") or any(h in request.headers for h in ("cf-connecting-ip", "x-forwarded-for")):
        raise HTTPException(403, {"code": "only_presenter", "message": "Se poate doar de pe laptopul care prezintă."})


async def tell(message: dict, only: str | None = None) -> None:
    """To everyone, or only to the phones of one person. A dead phone never blocks the others."""
    async def one(ws):
        try:
            await asyncio.wait_for(ws.send_json(message), 3)
        except Exception:
            sockets.pop(ws, None)
    await asyncio.gather(*(one(ws) for ws, token in list(sockets.items()) if only is None or token == only))


def cut(song_id: str, start: float) -> bytes:
    path = store.audio_path(song_id)
    if not path:
        raise CrowdError(404, "song_not_found", "Piesa nu mai e pe server. Încarc-o din nou.")
    y = load_song(path.read_bytes())
    y = y[:, int(start * SR):int((start + CLIP_SECONDS) * SR)].T.copy()
    if len(y) < SR:
        raise CrowdError(422, "bad_start", "Clipul ar începe după sfârșitul piesei.")
    fade = int(0.15 * SR)
    y[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)[:, None]
    f = io.BytesIO()
    sf.write(f, np.clip(y, -1, 1), SR, format="MP3")
    return f.getvalue()


@router.post("/api/crowd/join")
async def join(body: Join) -> dict:
    try:
        agent = body.agent_id
        if body.profile:
            if body.profile.age_group == "u16" and not body.profile.parental_consent:
                raise CrowdError(422, "parental_consent", "Sub 16 ani ai nevoie de acordul unui părinte.")
            agent = await run_in_threadpool(hub.similar, body.profile.county, body.profile.age_group, body.profile.genres)
        token, person = hub.join(body.nickname, agent)
    except CrowdError as e:
        raise HTTPException(e.status, {"code": e.code, "message": e.message}) from e
    await tell({"type": "join", "person": person.public()})
    return {"token": token, "id": person.id, "nickname": person.nickname, "agent_id": person.agent}


@router.post("/api/crowd/vote")
async def vote(body: Vote) -> dict:
    person = hub.people.get(body.token)
    if not person:
        raise HTTPException(404, {"code": "person_not_found", "message": "Intră din nou cu porecla ta."})
    hub.vote(person, body.fragment, body.vote, body.guess)
    return {"ok": True}


@router.get("/api/crowd/votes")
async def votes() -> dict:
    return hub.fragments()


@router.get("/api/crowd/link")
async def link(request: Request) -> dict:
    """The address behind the QR code. PUBLIC_URL is the tunnel; without it, phones need the same Wi-Fi."""
    base = os.environ.get("PUBLIC_URL", "").rstrip("/")
    if not base:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            try:
                s.connect(("10.255.255.255", 1))  # sends nothing, only finds which network card is used
                ip = s.getsockname()[0]
            except OSError:
                ip = "localhost"
        base = f"http://{ip}:{request.url.port or 80}"
    return {"url": f"{base}/jurat.html", "public": bool(os.environ.get("PUBLIC_URL"))}


@router.post("/api/crowd/show")
async def set_show(body: Show, request: Request) -> dict:
    """The presenter chooses the song. The phones receive only its 15 seconds."""
    only_here(request)
    analysis = store.get_analysis(body.song_id)
    try:
        if not analysis:
            raise CrowdError(404, "song_not_found", "Piesa nu a fost analizată.")
        audio = await run_in_threadpool(cut, body.song_id, body.start)
    except CrowdError as e:
        raise HTTPException(e.status, {"code": e.code, "message": e.message}) from e
    if body.sim_id:
        hub.sim_id = body.sim_id
    same = hub.show and hub.show["analysis"]["song_id"] == body.song_id
    if not same:
        hub.new_song()
    hub.show = {"title": body.title or analysis["title"], "artist": body.artist, "analysis": analysis, "audio": audio}
    if not same:  # opening the map again must not restart the clips
        await tell(hub.state())
        await tell({"type": "show"})
    return {"ok": True}


@router.get("/api/crowd/show")
async def get_show() -> dict:
    if not hub.show:
        raise HTTPException(404, {"code": "no_show", "message": "Prezentarea nu a început încă."})
    return {k: v for k, v in hub.show.items() if k != "audio"}


@router.get("/api/crowd/clip.mp3")
async def get_clip() -> Response:
    if not hub.show:
        raise HTTPException(404, {"code": "no_show", "message": "Prezentarea nu a început încă."})
    return Response(hub.show["audio"], media_type="audio/mpeg", headers={"Cache-Control": "no-store"})


@router.post("/api/crowd/reset")
async def reset(request: Request) -> dict:
    """Deletes every nickname and action, for example after the demo."""
    only_here(request)
    hub.reset()
    await tell({"type": "reset"})
    return {"ok": True}


@router.websocket("/ws/crowd")
async def live(ws: WebSocket, token: str | None = None):
    """With a token: a phone, which also sends actions. Without: the big screen, which only listens."""
    await ws.accept()
    person = hub.people.get(token) if token else None
    if token and not person:
        await ws.close(4404)  # the server forgot this person, the phone joins again
        return
    sockets[ws] = token
    try:
        if person:
            person.online += 1
            await ws.send_json({"type": "you", "person": person.public()})
            await tell({"type": "join", "person": person.public()})
        await ws.send_json(hub.state())
        while True:
            try:
                m = await ws.receive_json()
            except (ValueError, KeyError, TypeError):
                continue
            if not isinstance(m, dict) or hub.people.get(token) is not person or not person:
                continue
            event = hub.act(person, str(m.get("action", "")), str(m.get("clip", "")), str(m.get("to") or ""))
            if event:
                await tell(event)
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        sockets.pop(ws, None)
        if person:
            person.online -= 1
            if hub.people.get(token) is person:
                await tell({"type": "join", "person": person.public()})
