"""The pretrained models: beats (Beat This!), separate instruments (Demucs), song
parts (All-In-One), sung words (Whisper), genre and mood (CLAP).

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
WHISPER_MODEL = "Systran/faster-whisper-small"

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


def sung_words(vocals: np.ndarray, seconds: float = 60) -> list[tuple[float, float]]:
    """(start, certainty) of each word in the first minute. The text itself is not kept."""
    from faster_whisper import WhisperModel

    voice = soxr.resample(vocals[:int(seconds * SR)], SR, 16000)

    def transcribe(device, precision):
        try:
            model = WhisperModel(WHISPER_MODEL, device=device, compute_type=precision, local_files_only=True)
        except (OSError, ValueError):
            model = WhisperModel(WHISPER_MODEL, device=device, compute_type=precision)
        # Only temperature 0: retries at higher ones take 40 s on unclear singing and invent words.
        segments, _ = model.transcribe(voice, word_timestamps=True, temperature=0.0,
                                       condition_on_previous_text=False)
        return [(float(w.start), float(w.probability)) for s in segments for w in s.words or []]

    try:
        if torch.cuda.is_available():
            try:
                return transcribe("cuda", "int8_float16")
            except (RuntimeError, ValueError) as e:
                log.warning("Whisper on the GPU failed (%s), using the CPU", e)
        return transcribe("cpu", "int8")
    finally:
        _release()


def _class_scores(audio: torch.Tensor, text: torch.Tensor, prompts: dict, scale: float) -> dict:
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


def genre_and_mood(mono: np.ndarray) -> tuple[dict, dict]:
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
            audio = torch.nn.functional.normalize(torch.cat(heard).mean(0), dim=0)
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
