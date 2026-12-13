import { useEffect, useRef, useState } from 'react';

/**
 * Thin wrapper over the Web Speech API (SpeechRecognition). Feature-detected —
 * `supported` is false on browsers without it (e.g. Firefox), so callers can
 * hide the mic button. `start(onResult)` fires onResult with the transcript.
 */
export const useSpeechRecognition = (lang = 'en-IN') => {
  const Recognition =
    typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const supported = !!Recognition;

  const [listening, setListening] = useState(false);
  const recRef = useRef(null);

  const stop = () => {
    try {
      if (recRef.current) recRef.current.stop();
    } catch {
      /* ignore */
    }
    setListening(false);
  };

  const start = (onResult) => {
    if (!supported) return;
    const rec = new Recognition();
    rec.lang = lang;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const text = Array.from(e.results)
        .map((r) => r[0].transcript)
        .join(' ')
        .trim();
      if (text && onResult) onResult(text);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  useEffect(() => () => stop(), []);

  return { supported, listening, start, stop };
};
