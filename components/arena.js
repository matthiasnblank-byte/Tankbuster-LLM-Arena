"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Player from "./player.js";
import { api, CopyButton, Problem, replayUrl, useArena } from "./client.js";

const LENGTHS = [2, 10, 20, 50, 100];
const randomSeed = () => String(crypto.getRandomValues(new Uint32Array(1))[0]);

export default function Arena() {
  const params = useSearchParams(), { state, error } = useArena();
  const [a, setA] = useState(""), [b, setB] = useState(""), [seed, setSeed] = useState(""), [n, setN] = useState(10);
  const [mode, setMode] = useState(null); // live | fast | single
  const [results, setResults] = useState([]), [at, setAt] = useState(-1), [replay, setReplay] = useState(null);
  const [loading, setLoading] = useState(false), [problem, setProblem] = useState(null), [names, setNames] = useState(["Bot A", "Bot B"]);
  const run = useRef(0), cache = useRef(new Map()), setup = useRef(null), next = useRef(null);

  useEffect(() => () => { run.current++; clearTimeout(next.current); }, []);

  const load = useCallback((s, i) => {
    const url = `/api/replay?a=${s.a}&b=${s.b}&seed=${s.seed}&duel=${i}`;
    if (!cache.current.has(url)) {
      if (cache.current.size > 12) cache.current.clear();
      cache.current.set(url, api(url).catch(e => { cache.current.delete(url); throw e; }));
    }
    return cache.current.get(url);
  }, []);

  const watch = useCallback(async (i, live) => {
    const token = ++run.current, s = setup.current;
    clearTimeout(next.current); setAt(i); setLoading(true); setProblem(null); setMode(live ? "live" : "single");
    try {
      const r = await load(s, i);
      if (token !== run.current) return;
      setNames(r.bots.map(x => x.name)); setReplay({ ...r }); 
      if (live && i + 1 < s.n) load(s, i + 1).catch(() => {});
    } catch (e) { if (token === run.current) setProblem(e); }
    if (token === run.current) setLoading(false);
  }, [load]);

  // Zeigt die Startaufstellung des ersten Duells, ohne es abzuspielen.
  const preview = useCallback(async () => {
    const token = run.current;
    try { const r = await load(setup.current, 0); if (token === run.current) setReplay({ ...r }); } catch {}
  }, [load]);

  // Vorauswahl: Link-Parameter, sonst die beiden Erstplatzierten.
  const ready = useRef(false);
  useEffect(() => {
    if (ready.current || !state) return;
    ready.current = true;
    const pa = params.get("a"), pb = params.get("b"), top = state.bots.map(x => String(x.vid));
    const first = pa || top[0] || "", second = pb || top.find(x => x !== first) || first;
    const s = params.get("seed") || randomSeed();
    setA(first); setB(second); setSeed(s);
    if (pa && pb && params.get("duel")) {
      setup.current = { a: first, b: second, seed: s, n: 10 };
      watch(Math.max(0, Number(params.get("duel")) - 1 || 0), false);
    } else if (first && second) {
      setup.current = { a: first, b: second, seed: s, n: 10 };
      preview();
    }
  }, [state, params, watch, preview]);

  const begin = kind => {
    setup.current = { a, b, seed, n };
    setResults([]); setProblem(null); setReplay(null); clearTimeout(next.current);
    setNames([nameOf(a), nameOf(b)]);
    window.history.replaceState(null, "", "/arena");
    if (kind === "live") watch(0, true); else simulate();
  };

  const simulate = async () => {
    const token = ++run.current, s = setup.current;
    setMode("fast"); setAt(-1); setLoading(true);
    try {
      for (let from = 0; from < s.n; from += 10) {
        const { duels } = await api(`/api/series?a=${s.a}&b=${s.b}&seed=${s.seed}&from=${from}&count=${Math.min(10, s.n - from)}`);
        if (token !== run.current) return;
        setResults(r => { const c = [...r]; for (const d of duels) c[d.i] = d; return c; });
      }
      preview();
    } catch (e) { if (token === run.current) setProblem(e); }
    if (token === run.current) setLoading(false);
  };

  const ended = r => {
    if (mode !== "live") return;
    const i = r.duel.i, s = setup.current;
    setResults(x => { const c = [...x]; c[i] = r.duel; return c; });
    if (i + 1 < s.n) next.current = setTimeout(() => watch(i + 1, true), 2200);
  };

  if (error && !state) return <Problem error={error} />;
  const done = results.filter(Boolean), score = w => done.filter(d => d.w === w).length;
  const total = setup.current?.n ?? n, active = mode === "live" || (mode === "fast" && loading);
  const seedOk = /^\d{1,10}$/.test(seed) && Number(seed) <= 4294967295;
  const finished = done.length === total && done.length > 0, wa = score(0), wb = score(1);
  const leagues = state ? [["Trainierte Bots", state.bots], ["One-Shot-Benchmark", state.benchmark.bots.filter(x => !x.house)]] : [];
  const known = leagues.flatMap(l => l[1]), nameOf = v => [...known, ...(state?.hidden ?? []), ...(state?.benched ?? [])].find(x => String(x.vid) === v)?.name ?? "Frühere Version";
  const select = (value, set, label, cls) => (
    <label className={cls}>{label}
      <select value={value} onChange={e => set(e.target.value)} disabled={!state}>
        {value && !known.some(x => String(x.vid) === value) && <option value={value}>{nameOf(value)}</option>}
        {leagues.map(([title, bots]) => bots.length > 0 && <optgroup key={title} label={title}>{bots.map(x => <option key={x.vid} value={x.vid}>{x.duels ? `${x.rank}. ` : ""}{x.name}</option>)}</optgroup>)}
      </select>
    </label>
  );

  return (
    <>
      <section className="intro"><div><h1>Arena</h1><p>Freundschaftsspiele ohne Einfluss auf die Rangliste. Zuschauen in Echtzeit oder ganze Serien im Schnelldurchlauf.</p></div></section>
      <div className="arena">
        <div className="stack">
          <Player replay={replay} autoPlay={mode === "live" || mode === "single"} onEnd={ended} loading={loading && mode !== "fast"}
            message={mode === "live" && finished && replay?.duel.i === total - 1 && results[total - 1] ? `Endstand ${wa} : ${wb}${score(null) ? `, ${score(null)} Remis` : ""}` : null}>
            <div className="caption">
              <span>{replay ? `Duell ${replay.duel.i + 1}` + (mode === "live" ? ` von ${total}` : "") : mode ? "" : "Wähle zwei Bots und starte."}</span>
              {replay && <CopyButton className="link" text={() => location.origin + replayUrl(replay.bots[0].vid, replay.bots[1].vid, setup.current.seed, replay.duel.i)}>Link zu diesem Duell kopieren</CopyButton>}
            </div>
          </Player>
          {problem && <p className="notice" role="alert">{problem.message}</p>}
          {done.length > 0 && <Log duels={done} names={names} onWatch={i => watch(i, false)} />}
        </div>
        <div className="stack">
          <section className="panel pad fields">
            <h2>Aufstellung</h2>
            {select(a, setA, "Bot A, blau", "pick-a")}
            {select(b, setB, "Bot B, rot", "pick-b")}
            <div className="pair">
              <label>Duelle<select value={n} onChange={e => setN(Number(e.target.value))}>{LENGTHS.map(x => <option key={x}>{x}</option>)}</select></label>
              <label>Seed <small>(Zufallsstart)</small><input inputMode="numeric" value={seed} onChange={e => setSeed(e.target.value.trim())} aria-invalid={!seedOk} /></label>
            </div>
            <div className="actions"><button className="btn" onClick={() => setSeed(randomSeed())}>Neuer Seed</button><button className="btn" onClick={() => { setA(b); setB(a); }}>Seiten tauschen</button></div>
            {!seedOk && seed !== "" && <p className="notice">Der Seed muss eine ganze Zahl von 0 bis 4294967295 sein.</p>}
            <button className="btn primary" onClick={() => begin("live")} disabled={!a || !b || !seedOk}>Live anschauen</button>
            <button className="btn" onClick={() => begin("fast")} disabled={!a || !b || !seedOk || (mode === "fast" && loading)}>{mode === "fast" && loading ? `Simuliert … ${done.length} von ${total}` : "Schnell simulieren"}</button>
          </section>
          {(active || done.length > 0) && (
            <section className="panel pad" aria-label="Serienstand">
              <div className="head"><h2>{finished ? (wa === wb ? "Unentschieden" : `${names[wa > wb ? 0 : 1]} gewinnt`) : "Serienstand"}</h2></div>
              <div className="score">
                <div><b className="blue">{wa}</b>{names[0]}</div><div><b>{score(null)}</b>Remis</div><div><b className="red">{wb}</b>{names[1]}</div>
              </div>
              <div className="markers">{Array.from({ length: total }, (_, i) => {
                const d = results[i], cls = d ? (d.w === null ? "draw" : d.w ? "b" : "a") : "";
                return <button key={i} disabled={!d} className={cls + (i === at ? " active" : "")} onClick={() => watch(i, false)} aria-label={`Duell ${i + 1}` + (d ? ": " + (d.w === null ? "Remis" : names[d.w]) : "")} title={`Duell ${i + 1}`} />;
              })}</div>
              {mode !== "live" && done.length > 0 && <p className="muted" style={{ fontSize: 14, marginTop: 12 }}>Klicke auf ein Duell, um es anzusehen.</p>}
              {mode === "single" && done.length > 0 && !finished && <button className="btn" style={{ marginTop: 12 }} onClick={() => watch(done.length, true)}>Serie fortsetzen</button>}
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Log({ duels, names, onWatch }) {
  return (
    <section className="panel pad"><details open={duels.length <= 20}><summary>Duellprotokoll</summary>
      <div className="scroll"><table>
        <thead><tr><th>#</th><th>Karte</th><th>Sieger</th><th>Ende</th><th className="r">TP</th><th className="r hide-s">Treffer</th><th className="r">Dauer</th><th /></tr></thead>
        <tbody>{duels.map(d => (
          <tr key={d.i}><td className="num">{d.i + 1}</td><td>{d.map}</td>
            <td className={d.w === null ? "" : d.w ? "red" : "blue"}>{d.w === null ? "Remis" : names[d.w]}</td>
            <td title={d.faults?.filter(Boolean).join(" | ")}>{d.reason}{d.faults && <small className="muted"><br />{d.faults.filter(Boolean).join(" | ")}</small>}</td>
            <td className="r">{d.hp.join(" : ")}</td><td className="r hide-s">{d.hits.join(" : ")}</td><td className="r">{Math.round(d.t)} s</td>
            <td className="r"><button className="link" onClick={() => onWatch(d.i)} aria-label={`Duell ${d.i + 1} ansehen`}>Ansehen</button></td></tr>
        ))}</tbody>
      </table></div>
    </details></section>
  );
}
