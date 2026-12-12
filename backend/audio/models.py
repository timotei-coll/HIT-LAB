"""The pretrained models: beats (Beat This!), separate instruments (Demucs), song
parts (All-In-One), sung words (Whisper), genre and mood (CLAP, plus what we trained
on 50 Romanian songs labelled by ear, see genre_mood.npz).

Each model is loaded, used and released in turn, because together they do not
fit in the memory of a 4 GB GPU / 8 GB RAM laptop.
"""
import gc
import logging
from pathlib import Path

import numpy as np
import soxr
import torch

from .loading import SR

log = logging.getLogger("hitlab.audio")
# Not "larger_clap_music": its published weights give the same answer for every sound.
CLAP_MODEL = "laion/larger_clap_music_and_speech"
CLAP_SR = 48000
WHISPER_MODEL = "deepdml/faster-whisper-large-v3-turbo-ct2"
LYRICS_MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
TRAINED = Path(__file__).with_name("genre_mood.npz")

# Short, plain descriptions: longer ones made the model hear manele in every Romanian song.
GENRE_PROMPTS = {
    "pop": ["This audio is a pop song.", "pop music"],
    "trap": ["This audio is a trap song.", "hip hop music", "rap"],
    "manele": ["This audio is a manele song.", "oriental Balkan folk pop", "Turkish arabesque pop"],
    "dance": ["This audio is a dance song.", "electronic dance music", "house music"],
    "rock": ["This audio is a rock song.", "rock music"],
    "populara": ["traditional Romanian folk music", "folk dance with accordion and violin"],
    "other": ["classical music", "jazz", "ambient music"],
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


def separate_stems(stereo: np.ndarray) -> dict[str, np.ndarray]:
    """Drums, bass, vocals and "other", each on its own, mono, at 44.1 kHz."""
    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    mix = torch.from_numpy(stereo)
    mean, std = mix.mean(), mix.std() + 1e-8

    def run(device):
        model = get_model("htdemucs").eval()
        with torch.inference_mode():
            stems = apply_model(model, ((mix - mean) / std)[None], device=device, split=True,
                                overlap=0.1, shifts=0, progress=False)[0]
        stems = (stems.mean(1) * std).cpu().numpy()
        return {name: stems[i] for i, name in enumerate(model.sources)}

    return _on_best_device(run)


def song_parts(stems: dict[str, np.ndarray]) -> list[tuple[float, float, str]]:
    """(start, end, name) of each part: intro, verse, chorus, bridge, inst, solo, break, outro..."""
    from allin1_infer.models import loaders
    from allin1_infer.postprocessing import postprocess_functional_structure
    from allin1_infer.spectrogram import compute_spectrogram_from_stem_arrays
    from allin1_infer.stems import quantize_stem_to_madmom_mono_int16
    from huggingface_hub import hf_hub_download

    mono = {k: quantize_stem_to_madmom_mono_int16(torch.from_numpy(v)[None]) for k, v in stems.items()}
    spec = torch.from_numpy(compute_spectrogram_from_stem_arrays(mono, SR))[None]
    files = [loaders.NAME_TO_FILE[f] for f in loaders.ENSEMBLE_MODELS["harmonix-all"]]
    try:
        paths = [hf_hub_download("taejunkim/allinone", f, local_files_only=True) for f in files]
    except OSError:
        log.warning("Downloading All-In-One, only the first time")
        paths = [hf_hub_download("taejunkim/allinone", f) for f in files]

    def run(device):
        model = loaders.Ensemble([loaders._build_model_from_checkpoint(p, device) for p in paths]).eval()
        with torch.inference_mode():
            parts = postprocess_functional_structure(model(spec.to(device)), model.cfg)
        return [(float(p.start), float(p.end), p.label) for p in parts]

    return _on_best_device(run)


def sung_words(vocals: np.ndarray, start: float = 0) -> list[tuple[float, float, str]]:
    """(start, certainty, text) of each word. The text is only used during the analysis, never saved.

    `start` skips the silence before the first voice, where Whisper tends to invent words.
    """
    from faster_whisper import WhisperModel

    voice = soxr.resample(vocals[int(start * SR):], SR, 16000)

    def transcribe(device, precision):
        try:
            model = WhisperModel(WHISPER_MODEL, device=device, compute_type=precision, local_files_only=True)
        except (OSError, ValueError):
            model = WhisperModel(WHISPER_MODEL, device=device, compute_type=precision)
        # Only temperature 0: retries at higher ones take 40 s on unclear singing and invent words.
        segments, _ = model.transcribe(voice, word_timestamps=True, temperature=0.0,
                                       condition_on_previous_text=False)
        return [(float(w.start) + start, float(w.probability), w.word.strip())
                for s in segments for w in s.words or []]

    try:
        if torch.cuda.is_available():
            try:
                return transcribe("cuda", "int8")
            except (RuntimeError, ValueError) as e:
                log.warning("Whisper on the GPU failed (%s), using the CPU", e)
        return transcribe("cpu", "int8")
    finally:
        _release()


def _described_as(audio: torch.Tensor, text: torch.Tensor, prompts: dict, scale: float) -> dict:
    """What CLAP alone believes, from our descriptions in words."""
    sims, i = [], 0
    for group in prompts.values():
        described = torch.nn.functional.normalize(text[i:i + len(group)].mean(0), dim=0)
        sims.append(audio @ described)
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


def lyrics_meaning(words: list[tuple[float, float, str]] | None) -> np.ndarray | None:
    """The meaning of the lyrics as a vector, or None if too few words are clear."""
    from transformers import AutoModel, AutoTokenizer

    clear = [text for _, p, text in words or [] if p > 0.3]
    if len(clear) < 20:
        return None
    chunks = [" ".join(clear[i:i + 30]) for i in range(0, len(clear), 30)]
    try:
        tokenizer = AutoTokenizer.from_pretrained(LYRICS_MODEL, local_files_only=True)
        model = AutoModel.from_pretrained(LYRICS_MODEL, local_files_only=True).eval()
    except OSError:
        log.warning("Downloading %s, only the first time", LYRICS_MODEL)
        tokenizer, model = AutoTokenizer.from_pretrained(LYRICS_MODEL), AutoModel.from_pretrained(LYRICS_MODEL).eval()
    try:
        with torch.inference_mode():
            tokens = tokenizer(chunks, padding=True, truncation=True, return_tensors="pt")
            mask = tokens["attention_mask"][..., None]
            meaning = (model(**tokens).last_hidden_state * mask).sum(1) / mask.sum(1)
        return torch.nn.functional.normalize(meaning, dim=-1).mean(0).numpy()
    finally:
        del model
        _release()


def combine(described: dict, trained: list[dict], temperature: float) -> dict:
    """Averages the opinions, as logarithms. "other" was not in our songs, so only CLAP can say it."""
    known = list(trained[0])
    opinions = [described] + trained
    logs = np.array([np.mean([np.log(o[k] + 1e-6) for o in opinions]) for k in known]) / temperature
    p = np.exp(logs - logs.max())
    p = p / p.sum() * (1 - described.get("other", 0))
    return {**dict(zip(known, p.tolist())), **({"other": described["other"]} if "other" in described else {})}


def _trained_scores(weights, name: str, features: np.ndarray) -> dict:
    x = weights[f"{name}/w"] @ features + weights[f"{name}/b"]
    p = np.exp(x - x.max())
    return dict(zip(weights[f"{name}/classes"].tolist(), (p / p.sum()).tolist()))


def leading(scores: dict, closeness: float) -> list[str]:
    """The best answer, or the best two when the second is almost as likely as the first."""
    first, second = sorted(scores, key=scores.get, reverse=True)[:2]
    return [first, second] if scores[second] >= closeness * scores[first] else [first]


def genre_and_mood(mono: np.ndarray, words=None) -> tuple[dict, dict]:
    """Probabilities per genre and per mood, averaged over the whole song in 10 s excerpts."""
    starts = np.arange(0, max(len(mono) / SR - 10, 0) + 0.01, 10)
    clips = [soxr.resample(mono[int(s * SR):int((s + 10) * SR)], SR, CLAP_SR) for s in starts]

    def run(device):
        processor, model = _load_clap()
        model = model.eval().to(device)

        def embed(get, **inputs):
            out = get(**{k: v.to(device) for k, v in inputs.items()})
            out = getattr(out, "pooler_output", out)
            return torch.nn.functional.normalize(out, dim=-1)

        with torch.inference_mode():
            heard = [embed(model.get_audio_features, **processor.feature_extractor(
                clips[i:i + 6], sampling_rate=CLAP_SR, return_tensors="pt")) for i in range(0, len(clips), 6)]
            average = torch.cat(heard).mean(0)
            audio = torch.nn.functional.normalize(average, dim=0)
            # The model learned two scales. The smaller one keeps mixed songs mixed, not 99% one genre.
            scale = min(model.logit_scale_a.exp().item(), model.logit_scale_t.exp().item())
            result = []
            for prompts in (GENRE_PROMPTS, MOOD_PROMPTS):
                tokens = processor.tokenizer([p for g in prompts.values() for p in g],
                                             padding=True, return_tensors="pt")
                text = embed(model.get_text_features, **tokens)
                if (text @ text.T).min() > 0.95:
                    raise RuntimeError(f"{CLAP_MODEL} cannot tell descriptions apart, its weights are broken")
                result.append(_described_as(audio, text, prompts, scale))
        return *result, average.cpu().numpy()

    genre, mood, sound = _on_best_device(run)
    meaning = lyrics_meaning(words)
    with np.load(TRAINED) as weights:
        genre = combine(genre, [_trained_scores(weights, "genre", sound)], float(weights["genre/temperature"]))
        moods = [_trained_scores(weights, "mood", sound)]
        if meaning is not None:
            moods.append(_trained_scores(weights, "mood_lyrics", meaning))
        mood = combine(mood, moods, float(weights["mood/temperature"]))
    return genre, mood
