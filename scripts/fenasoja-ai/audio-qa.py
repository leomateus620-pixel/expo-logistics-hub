"""Offline synthetic Portuguese test corpus. No app or production credentials required."""
import argparse
from pathlib import Path
import time
import json
import numpy as np
import soundfile as sf


def names(engine):
    return ("cadu", "faber") if engine == "piper" else ("pf_dora", "pm_alex")


def synthesize(root, rows, backend):
    if backend == "piper":
        from piper_tts import PiperVoice
        import onnxruntime as ort
        ort.set_seed(1312)
        engines = {name: PiperVoice.load(root/f"pt_BR-{name}-medium.onnx") for name in names(backend)}
    else:
        from kokoro_onnx import Kokoro
        engine = Kokoro(root/"kokoro-v1.0.onnx", root/"voices-v1.0.bin")
    clips = root/"clips"
    clips.mkdir(exist_ok=True)
    for idx, (key, text, *_) in enumerate(rows):
        voice = names(backend)[idx % 2]
        spoken = text.replace("2028", "dois mil e vinte e oito").replace("Soja Store", "Soja Istóri")
        rate = engines[voice].config.sample_rate if backend == "piper" else 24000
        parts = spoken.split("…")
        audio = []
        for part in parts:
            if audio:
                audio.append(np.zeros(rate, dtype=np.float32))
            if backend == "piper":
                for chunk in engines[voice].synthesize(part.strip()):
                    assert chunk.sample_rate == rate
                    audio.append(chunk.audio_float_array)
                    audio.append(np.zeros(rate // 6, dtype=np.float32))
            else:
                samples, actual_rate = engine.create(part.strip(), voice=voice, speed=1.02, lang="pt-br")
                assert actual_rate == rate
                audio.append(samples)
        sf.write(clips/(key+".wav"), np.concatenate(audio), rate)
    # Deterministic babble made solely from the same licensed synthetic voices.
    for idx, (key, *_) in enumerate(rows):
        if idx % 4 != 3:
            continue
        signal, rate = sf.read(clips/(key+".wav"))
        rng = np.random.default_rng(idx+1312)
        babble = np.zeros_like(signal)
        for n in [1, 5, 8, 10, 13, 14]:
            src = sf.read(clips/(rows[(idx+n) % len(rows)][0]+".wav"))[0]
            babble += np.roll(np.resize(src, len(signal)), rng.integers(0,len(signal)))
        babble *= np.linalg.norm(signal) / (np.linalg.norm(babble) * (10**(13/20)))
        sf.write(clips/(key+"-noise.wav"), np.clip(signal+babble, -.98, .98), rate)


def transcript(root, rows, backend):
    from faster_whisper import WhisperModel
    engine = WhisperModel(str(root/"whisper"), device="cpu", compute_type="int8", cpu_threads=4,
                          local_files_only=True)
    observations = {}
    for i, (key, *_) in enumerate(rows):
        file = key + ("-noise" if i % 4 == 3 else "") + ".wav"
        path = root/"clips"/file
        pcm,rate=sf.read(path,dtype='float32')
        frames=np.interp(np.arange(0,len(pcm),rate/16000),np.arange(len(pcm)),pcm).astype('float32')
        start = time.perf_counter()
        segments, _ = engine.transcribe(frames, language="pt", beam_size=3, temperature=0,
            initial_prompt="Fenasoja, Casa Fenasoja, Expo Rural, Soja Store, Arvoredo, Arena, Comissão Central, Pavilhão.",
            condition_on_previous_text=False, vad_filter=False)
        text = " ".join(s.text.strip() for s in segments).strip()
        observations[key] = dict(voice=names(backend)[i%2], noisy=i%4==3, transcript=text,
                                 milliseconds=round((time.perf_counter()-start)*1000), seconds=sf.info(path).duration)
        (root/"observations.json").write_text(json.dumps(observations, ensure_ascii=False, indent=2))
        print(i+1,key,observations[key]["milliseconds"],flush=True)


if __name__ == "__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("task",choices=["synth","transcribe"])
    cli.add_argument("workdir",type=Path)
    cli.add_argument("--engine",choices=["piper","kokoro"],default="kokoro")
    args=cli.parse_args()
    data=json.loads(Path(__file__).with_name("falas.json").read_text())
    assert len(set(row[0] for row in data))==len(data)>=40
    (synthesize if args.task=="synth" else transcript)(args.workdir.resolve(),data,args.engine)
