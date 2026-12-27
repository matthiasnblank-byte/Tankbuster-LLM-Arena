"use client";
import { useEffect, useRef, useState } from "react";
import { createPainter, HZ } from "./art.js";

const SPEEDS = [1, 2, 4, 8];

let audio = null;
function beep(kind) {
  if (!audio) return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  const [type, from, to, len, vol] = kind === 2 ? ["square", 320, 90, 0.09, 0.05] : kind === 1 ? ["sawtooth", 150, 40, 0.28, 0.12] : ["triangle", 900, 600, 0.04, 0.03];
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
}

function Hp({ hp, side }) {
  return <span className={"hp " + side} aria-label={`${hp} von 3 Trefferpunkten`}>{[0, 1, 2].map(i => <b key={i} className={i < hp ? "" : "empty"} />)}</span>;
}

// Spielt eine Aufzeichnung ab. onEnd feuert einmal je Durchlauf.
export default function Player({ replay, autoPlay = true, onEnd, message, loading, children }) {
  const canvas = useRef(null), box = useRef(null), pos = useRef(0), ended = useRef(false), endCb = useRef(onEnd);
  const [playing, setPlaying] = useState(autoPlay), [speed, setSpeed] = useState(1), [tick, setTick] = useState(0), [sound, setSound] = useState(false);
  endCb.current = onEnd;
  const last = replay ? replay.frames.length - 1 : 0;

  useEffect(() => { pos.current = 0; ended.current = false; setTick(0); setPlaying(autoPlay); }, [replay, autoPlay]);

  useEffect(() => {
    if (!replay || !canvas.current) return;
    const draw = createPainter(canvas.current);
    let raf, before = performance.now(), heard = Math.floor(pos.current);
    const frame = now => {
      const dt = Math.max(0, Math.min(0.1, (now - before) / 1000)); before = now; // Der erste Zeitstempel kann vor dem Start liegen.
      if (playing && !ended.current) {
        pos.current = Math.min(last, pos.current + dt * HZ * speed);
        const t = Math.floor(pos.current);
        if (sound && t > heard) for (const e of replay.events) if (e[0] >= heard && e[0] < t) beep(e[1]);
        heard = t; setTick(t);
        if (pos.current >= last) { ended.current = true; setPlaying(false); endCb.current?.(replay); }
      }
      draw(replay, pos.current);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [replay, playing, speed, sound, last]);

  const toggle = () => {
    if (!replay) return;
    if (ended.current) { pos.current = 0; ended.current = false; setTick(0); setPlaying(true); } else setPlaying(p => !p);
  };
  const f = replay?.frames[Math.min(tick, last)], left = Math.max(0, Math.ceil(45 - tick / HZ));
  const atEnd = replay && tick >= last;

  return (
    <section className="player panel" ref={box} aria-label="Spielfeld">
      <div className="hud">
        <div className="hud-side"><strong className="blue">{replay?.bots[0].name ?? "–"}</strong><Hp hp={f ? f[4] : 3} side="a" /></div>
        <div className="hud-mid"><span>{replay?.map ?? "Karte"}</span><b>0:{String(left).padStart(2, "0")}</b></div>
        <div className="hud-side right"><strong className="red">{replay?.bots[1].name ?? "–"}</strong><Hp hp={f ? f[9] : 3} side="b" /></div>
      </div>
      <div className="field">
        <canvas ref={canvas} width="1000" height="600" onClick={toggle} aria-label="Draufsicht der Arena mit zwei Panzern" />
        {(message || (atEnd && replay)) && <div className="toast" aria-live="polite">{message || resultText(replay)}</div>}
        {loading && <div className="toast">Duell wird berechnet …</div>}
      </div>
      <div className="controls">
        <button type="button" className="btn primary" onClick={toggle} disabled={!replay}>{playing && replay ? "Pause" : atEnd ? "Nochmal" : "Abspielen"}</button>
        <input type="range" min="0" max={last || 1} value={Math.min(tick, last)} aria-label="Position im Duell" disabled={!replay}
          onChange={e => { pos.current = Number(e.target.value); ended.current = pos.current >= last; setTick(pos.current); }} />
        <div className="seg" role="group" aria-label="Tempo">
          {SPEEDS.map(s => <button type="button" key={s} aria-pressed={s === speed} onClick={() => setSpeed(s)}>{s}×</button>)}
        </div>
        <button type="button" className="btn" aria-pressed={sound} onClick={() => {
          if (!sound) { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); }
          setSound(!sound);
        }}>{sound ? "Ton aus" : "Ton an"}</button>
        <button type="button" className="btn wide-only" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen?.())?.catch?.(() => {})}>Vollbild</button>
      </div>
      {children}
    </section>
  );
}

export function resultText({ duel, bots }) {
  const who = duel.w === null ? "Remis" : `${bots[duel.w].name} gewinnt`;
  return `${who} · ${duel.reason} nach ${Math.round(duel.t)} s`;
}
