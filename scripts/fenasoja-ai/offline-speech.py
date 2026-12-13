"""Offline QA only. Both the recognizer and synthesizer run on the machine under test."""
import base64
import io
import json
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel
from kokoro_onnx import Kokoro
from piper_tts import PiperVoice

root = Path(sys.argv[1])
out = root / "live" / "dialogue"
out.mkdir(exist_ok=True, parents=True)
voices = Kokoro(root / "kokoro-v1.0.onnx", root / "voices-v1.0.bin")
person = PiperVoice.load(root / "piper" / "pt_BR-cadu-medium.onnx")
asr = WhisperModel(str(root / "turbo" / "whisper"), device="cpu", compute_type="int8",
                   cpu_threads=4, local_files_only=True)
extra = {
    "pessoa": "É essa pessoa.",
    "data": "É para amanhã, por favor.",
    "nome": "O título é Alinhamento de infraestrutura.",
    "quando": "A minha agenda de amanhã.",
}
# Output labels are never used to transcribe the stream.
print(json.dumps(dict(ready=True)), flush=True)
for idx, request in enumerate(sys.stdin):
    item = json.loads(request)
    if "pcm" in item:
        start = time.perf_counter()
        audio = np.frombuffer(base64.b64decode(item["pcm"]), dtype="<i2").astype("float32") / 32768.
        segments, _ = asr.transcribe(audio, language="pt", temperature=0, beam_size=3,
            initial_prompt="Fenasoja, Casa Fenasoja, Expo Rural, Soja Store, Arvoredo, Arena, Comissão Central, Pavilhão.",
            condition_on_previous_text=False, vad_filter=False)
        text = " ".join(seg.text.strip() for seg in segments).strip()
        print(json.dumps(dict(text=text, ms=round((time.perf_counter()-start)*1000))), flush=True)
        continue
    if "say" in item:
        key = "ai-" + str(idx)
        phrase = item["say"]
        for normal, spoken in [("Fenasoja AI","Fena Soja, êi ái"), ("Fenasoja","Fena Soja"),
                ("2026","dois mil e vinte e seis"), ("14 de","quatorze de"),
                ("Jason", "Jêison"), ("Drey", "Drêi"), ("Soltes","Sôltes")]:
            phrase = phrase.replace(normal, spoken)
        audio, rate = voices.create(phrase, voice="pf_dora", speed=1.08, lang="pt-br")
        audio *= min(4, .83 / np.max(np.abs(audio)))
    else:
        key = item["play"]
        if key in extra:
            audio = np.concatenate([c.audio_float_array for c in person.synthesize(extra[key])])
            rate = person.config.sample_rate
        else:
            assert key in ["dia", "amanha", "marcar", "titulo", "fim", "confirma", "abrir"]
            clip = key + ("-noise" if key == "titulo" else "") + ".wav"
            audio, rate = sf.read(root / "piper" / "clips" / clip)
        key = "you-" + str(idx)
    if rate != 24000:
        audio = np.interp(np.arange(0,len(audio),rate/24000),np.arange(len(audio)),audio)
    wave = io.BytesIO()
    sf.write(wave, audio, 24000, format="WAV", subtype="PCM_16")
    (out / (key+".wav")).write_bytes(wave.getvalue())
    print(json.dumps(dict(key=key,ms=round(len(audio)/24),wav=base64.b64encode(wave.getvalue()).decode())),flush=True)
