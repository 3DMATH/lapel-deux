// Web Speech API wrapper.
//
// Backend-pluggable contract:
//   recognize({ lang, timeoutMs }) -> Promise<string>  recognized transcript
//   speak(text, { rate, pitch, voice }) -> Promise<void>  resolves when speech ends
//   isSupported() -> boolean
//
// To swap backends (Whisper-WASM, vosk-browser, server-side) implement
// the same surface and re-export. The engine never sees the backend.

const Recognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

const synth = window.speechSynthesis;

export function isSupported() {
  return Boolean(Recognition) && Boolean(synth);
}

export function recognize({ lang = 'en-US', timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!Recognition) {
      reject(new Error('SpeechRecognition not supported in this browser'));
      return;
    }

    const rec = new Recognition();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    let settled = false;
    const settle = (fn) => (...args) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(...args);
    };

    const timer = setTimeout(() => {
      try { rec.stop(); } catch (_) { /* already stopped */ }
      settle(resolve)('');
    }, timeoutMs);

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      settle(resolve)(transcript.trim());
    };
    rec.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') {
        settle(resolve)('');
      } else {
        settle(reject)(new Error('recognize: ' + event.error));
      }
    };
    rec.onend = () => settle(resolve)('');

    rec.start();
  });
}

// Public cancel for callers (engine.stop) so we don't expose `synth`.
export function cancelSpeech() {
  try { synth?.cancel(); } catch (_) { /* ignore */ }
}

export function speak(text, { rate = 1.0, pitch = 1.0, voice = null } = {}) {
  return new Promise((resolve, reject) => {
    if (!synth) {
      reject(new Error('SpeechSynthesis not supported in this browser'));
      return;
    }
    if (!text || !text.trim()) {
      resolve();
      return;
    }

    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = rate;
    utter.pitch = pitch;
    if (voice) utter.voice = voice;

    let settled = false;
    const settle = (fn) => (...args) => {
      if (settled) return;
      settled = true;
      clearTimeout(safety);
      fn(...args);
    };

    utter.onend = settle(resolve);
    utter.onerror = (event) => settle(reject)(new Error('speak: ' + event.error));

    // Safety net: Chrome occasionally drops onend silently after the
    // synth has been idle. Estimate ~350ms/word + 1.5s slack and resolve
    // anyway so the engine doesn't stall in the ASKING state forever.
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const estimateMs = Math.max(2500, wordCount * 350 + 1500);
    const safety = setTimeout(() => {
      try { synth.cancel(); } catch (_) { /* ignore */ }
      settle(resolve)();
    }, estimateMs);

    // Defer to the next tick so the synth has a chance to settle from
    // any prior cancel(). Without this, the very first speak after a
    // cold start can silently no-op on Chrome.
    setTimeout(() => synth.speak(utter), 0);
  });
}

export function listVoices() {
  return synth ? synth.getVoices() : [];
}
