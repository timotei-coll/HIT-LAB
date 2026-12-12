"""The three pretrained models: beats (Beat This!), vocals (Demucs), genre and mood (CLAP).

Each model is loaded, used and released in turn, because together they do not
fit in the memory of a 4 GB GPU / 8 GB RAM laptop.
"""
import gc
import logging

import numpy as np
import soxr
import torch

from .loading import SR

log = logging.getLogger("hitlab.audio")
# Not "larger_clap_music": its published weights give the same answer for every sound.
CLAP_MODEL = "laion/larger_clap_music_and_speech"
CLAP_SR = 48000

GENRE_PROMPTS = {
    "pop": ["a pop song with catchy vocals", "mainstream radio pop music"],
    "trap": ["trap music with 808 bass and fast hi-hats", "hip hop music with rapping"],
    "manele": ["manele, Romanian oriental pop with ornamented vocals",
               "Balkan turbo-folk pop with oriental synthesizer melodies"],
    "dance": ["electronic dance music with a four on the floor beat", "house music for the club"],
    "rock": ["rock music with electric guitars and drums", "alternative rock band"],
    "populara": ["traditional Romanian folk music with violin and accordion",
                 "Eastern European village folk dance music"],
    "other": ["classical orchestral music", "jazz music", "ambient soundscape"],
}
MOOD_PROMPTS = {
    "happy": ["happy, cheerful music", "uplifting feel-good music"],
    "sad": ["sad, melancholic music", "a heartbroken sad song"],
    "party": ["energetic party music", "music for dancing in a club"],
    "romantic": ["romantic love song", "tender, sensual music"],
    "aggressive": ["aggressive, angry music", "dark and menacing music"],
    "calm": ["calm, relaxing music", "soft and peaceful music"],
}


def _release():
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()


def _on_best_device(run):
    """Runs on the GPU, and again on the CPU if the GPU runs out of memory."""
    if torch.cuda.is_available():
        try:
            return run("cuda")
        except torch.cuda.OutOfMemoryError:
            log.warning("GPU out of memory, retrying on the CPU")
        finally:
            _release()
    try:
        return run("cpu")
    finally:
        _release()


def track_beats(mono: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Times in seconds of the beats and of the downbeats (first beat of each bar)."""
    from beat_this.inference import Audio2Beats

    def run(device):
        beats, downbeats = Audio2Beats(checkpoint_path="final0", device=device, dbn=False)(mono, SR)
        return np.asarray(beats, float), np.asarray(downbeats, float)

    return _on_best_device(run)


def separate_vocals(stereo: np.ndarray) -> np.ndarray:
    """The voice on its own, mono, at 44.1 kHz."""
    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    mix = torch.from_numpy(stereo)
    mean, std = mix.mean(), mix.std() + 1e-8

    def run(device):
        model = get_model("htdemucs").eval()
        with torch.inference_mode():
            stems = apply_model(model, ((mix - mean) / std)[None], device=device, split=True,
                                overlap=0.1, shifts=0, progress=False)[0]
        return (stems[model.sources.index("vocals")].mean(0) * std).cpu().numpy()

    return _on_best_device(run)


def _class_scores(audio: torch.Tensor, text: torch.Tensor, prompts: dict, scale: float) -> dict:
    sims, i = [], 0
    for group in prompts.values():
        sims.append((audio @ text[i:i + len(group)].T).mean())
        i += len(group)
    p = torch.softmax(torch.stack(sims) * scale, 0).tolist()
    return dict(zip(prompts, p))


def _load_clap():
    """From the disk if it was downloaded before, so the analysis works without internet."""
    from transformers import ClapModel, ClapProcessor

    try:
        return (ClapProcessor.from_pretrained(CLAP_MODEL, local_files_only=True),
                ClapModel.from_pretrained(CLAP_MODEL, local_files_only=True))
    except OSError:
        log.warning("Downloading %s, only the first time", CLAP_MODEL)
        return ClapProcessor.from_pretrained(CLAP_MODEL), ClapModel.from_pretrained(CLAP_MODEL)


def genre_and_mood(mono: np.ndarray, starts: list[float]) -> tuple[dict, dict]:
    """Probabilities per genre and per mood, from 10 s excerpts at the given times."""
    clips = [soxr.resample(mono[int(s * SR):int((s + 10) * SR)], SR, CLAP_SR) for s in starts]

    def run(device):
        processor, model = _load_clap()
        model = model.eval().to(device)

        def embed(get, **inputs):
            out = get(**{k: v.to(device) for k, v in inputs.items()})
            out = getattr(out, "pooler_output", out)
            return torch.nn.functional.normalize(out, dim=-1)

        with torch.inference_mode():
            feats = processor.feature_extractor(clips, sampling_rate=CLAP_SR, return_tensors="pt")
            audio = torch.nn.functional.normalize(embed(model.get_audio_features, **feats).mean(0), dim=0)
            # The model learned two scales. The smaller one keeps mixed songs mixed, not 99% one genre.
            scale = min(model.logit_scale_a.exp().item(), model.logit_scale_t.exp().item())
            result = []
            for prompts in (GENRE_PROMPTS, MOOD_PROMPTS):
                tokens = processor.tokenizer([p for g in prompts.values() for p in g],
                                             padding=True, return_tensors="pt")
                text = embed(model.get_text_features, **tokens)
                if (text @ text.T).min() > 0.95:
                    raise RuntimeError(f"{CLAP_MODEL} cannot tell descriptions apart, its weights are broken")
                result.append(_class_scores(audio, text, prompts, scale))
        return tuple(result)

    return _on_best_device(run)
