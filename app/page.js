"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Player from "@/components/player.js";
import { api, count, num, pct, Problem, replayUrl, useArena } from "@/components/client.js";

export default function Home() {
  const { state, error, refresh } = useArena();
  if (error && !state) return <Problem error={error} />;
  const open = state ? state.queue.pending + state.queue.running : 0;
  return (
    <>
      <section className="intro">
        <div>
          <h1>Wessen Sprachmodell baut den besten Panzer?</h1>
          <p>Lass eine KI deinen Bot programmieren und lade ihn hoch. Er tritt automatisch gegen alle anderen an.</p>
        </div>
        <div className="actions">
          <Link className="btn primary" href="/mitmachen">Bot hochladen</Link>
          <a className="btn" href="/bot-anleitung.md" download="Tankbuster-Bot-Anleitung.md">Anleitung laden</a>
        </div>
      </section>
      <div className="home">
        <div className="stack">
          <Highlights state={state} />
          {state && state.pairs.length > 0 && <Matrix state={state} />}
          {state?.models.length > 0 && <Models models={state.models} />}
        </div>
        <div className="stack">
          <section className="panel pad o2">
            <div className="head">
              <h2>Rangliste</h2>
              {state && <span className={"status" + (open ? " live" : "")}>{open ? `Noch ${count(open, "Spiel", "Spiele")}` : state.pairs.length ? `Runde ${state.rounds} komplett` : "Noch keine Spiele"}</span>}
            </div>
            {state ? <Table bots={state.bots} /> : <p className="hint">Rangliste wird geladen …</p>}
            {state && state.bots.length > 1 && <Round state={state} open={open} refresh={refresh} />}
          </section>
          {state?.recent.length > 0 && <Recent state={state} />}
          {state?.awards.length > 0 && <Awards awards={state.awards} />}
        </div>
      </div>
    </>
  );
}

function Table({ bots }) {
  return (
    <div className="scroll"><table>
      <thead><tr><th>#</th><th>Bot</th><th className="r">Elo</th><th className="r hide-s">S / R / N</th><th className="r">Quote</th></tr></thead>
      <tbody>{bots.map(b => (
        <tr key={b.id} className={b.rank === 1 ? "first" : ""}>
          <td className="rank">{b.duels ? b.rank : "–"}</td>
          <td className="bot"><Link href={`/bot/${b.id}`}>{b.name}</Link><small>{b.house ? "Vergleichsgegner" : [b.author, b.model].filter(Boolean).join(" · ") || "Ohne Angabe"}</small></td>
          <td className="r elo">{b.duels ? <>{num(b.elo)}<small>±{b.pm}</small></> : <small>{bots.length > 1 ? "spielt gerade" : "–"}</small>}</td>
          <td className="r hide-s">{b.w} / {b.d} / {b.l}</td>
          <td className="r">{b.duels ? pct(b.rate) : "–"}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

function Round({ state, open, refresh }) {
  const [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  const full = state.rounds >= state.maxRounds;
  const start = async () => {
    const code = state.needsCode ? window.prompt("Arena-Code") : "";
    if (code === null) return;
    setBusy(true); setMsg(null);
    try { await api("/api/rounds", { json: { code } }); await refresh(); } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  return (
    <div style={{ marginTop: 16 }}>
      <div className="actions">
        <button className="btn" onClick={start} disabled={busy || open > 0 || full}>Nochmal alle gegen alle</button>
        <span className="muted" style={{ fontSize: 14 }}>Runde {state.rounds} von {state.maxRounds}. {full ? "Mehr Runden gibt es nicht." : "Jede Runde macht die Wertung genauer."}</span>
      </div>
      {msg && <p className="notice" role="alert">{msg}</p>}
      <details style={{ marginTop: 14 }}><summary>So entsteht die Wertung</summary>
        <p className="muted" style={{ fontSize: 14 }}>Jeder Bot spielt pro Runde {state.duelsPerMatch} Duelle gegen jeden anderen, auf fünf Karten und von beiden Seiten. Aus allen Duellen zusammen wird die Elo-Zahl berechnet, die die Ergebnisse am besten erklärt. Es zählt also nicht, wer wann gespielt hat. Der Wert hinter ± zeigt, wie sicher die Zahl ist. Freundschaftsspiele in der Arena zählen nicht mit.</p>
      </details>
    </div>
  );
}

function Highlights({ state }) {
  const [i, setI] = useState(0), [replay, setReplay] = useState(null), [error, setError] = useState(null);
  // Liste beim ersten Laden festhalten, damit ein Update nicht mitten ins Duell springt.
  const [list, setList] = useState([]);
  useEffect(() => { if (!list.length && state?.highlights.length) setList(state.highlights); }, [state, list]);
  // Solange es keine Liga-Spiele gibt, läuft ein Beispielduell des Standardbots gegen sich selbst.
  const only = state && !state.highlights.length && !list.length ? state.bots[0]?.vid : null;
  const h = useMemo(() => list.length ? list[i % list.length] : only ? { a: only, b: only, seed: 42, i: 0, demo: true } : null, [list, i, only]);
  useEffect(() => {
    if (!h) return;
    const c = new AbortController(); setError(null);
    api(`/api/replay?a=${h.a}&b=${h.b}&seed=${h.seed}&duel=${h.i}`, { signal: c.signal }).then(setReplay).catch(e => { if (e.name !== "AbortError") setError(e); });
    return () => c.abort();
  }, [h]);
  return (
    <div className="o1">
      <Player replay={replay} loading={!replay && !error} onEnd={() => { if (list.length > 1) setTimeout(() => setI(x => x + 1), 3000); }}>
        <div className="caption">
          <span>{h?.demo ? "Beispielduell" : h && <>Highlight: <b style={{ color: "var(--text)" }}>{h.label}</b></>}</span>
          {h && <span className="actions">{list.length > 1 && <button className="link" onClick={() => setI(x => x + 1)}>Nächstes</button>}<Link className="link" href={replayUrl(h.a, h.b, h.seed, h.i)}>In der Arena öffnen</Link></span>}
        </div>
      </Player>
      {error && <p className="notice">{error.message}</p>}
    </div>
  );
}

function Recent({ state }) {
  const names = useMemo(() => new Map(state.bots.map(b => [b.vid, b.name])), [state.bots]);
  return (
    <section className="panel pad o3"><div className="head"><h2>Letzte Liga-Spiele</h2></div>
      <ul className="list">{state.recent.slice(0, 5).map(m => (
        <li key={m.a + "-" + m.b + "-" + m.seed}><Link href={replayUrl(m.a, m.b, m.seed, 0)}>{names.get(m.a)} gegen {names.get(m.b)}</Link>
          <span className="num">{m.wins_a} : {m.wins_b}{m.draws ? `, ${m.draws} Remis` : ""}</span></li>
      ))}</ul>
    </section>
  );
}

function Matrix({ state }) {
  const bots = state.bots.filter(b => b.duels).slice(0, 16);
  const cells = useMemo(() => {
    const m = new Map();
    for (const p of state.pairs) {
      const n = p.w + p.d + p.l;
      m.set(p.a + "-" + p.b, { r: (p.w + p.d / 2) / n, p }); m.set(p.b + "-" + p.a, { r: (p.l + p.d / 2) / n, p });
    }
    return m;
  }, [state.pairs]);
  return (
    <section className="panel pad"><div className="head"><h2>Direkter Vergleich</h2></div>
      <p className="muted">Punktequote der Zeile gegen die Spalte in Prozent. Ein Klick zeigt das erste Duell.</p>
      <div className="scroll"><table className="matrix">
          <thead><tr><th />{bots.map(b => <th key={b.vid} scope="col"><span>{b.name}</span></th>)}</tr></thead>
          <tbody>{bots.map(x => <tr key={x.vid}><th scope="row">{x.name}</th>{bots.map(y => {
            const c = cells.get(x.vid + "-" + y.vid);
            if (!c) return <td key={y.vid}><span>{x === y ? "" : "·"}</span></td>;
            // Lime für klar gewonnen, Rot für klar verloren, dazwischen neutral.
            const d = c.r - 0.5, bg = `color-mix(in srgb, ${d >= 0 ? "#7f9a35" : "#99523c"} ${Math.round(Math.abs(d) * 200)}%, #2b3a35)`;
            return <td key={y.vid}><Link href={replayUrl(c.p.a, c.p.b, c.p.seed, 0)} style={{ background: bg }} title={`${x.name} holt ${pct(c.r)} gegen ${y.name}`}>{Math.round(c.r * 100)}</Link></td>;
          })}</tr>)}</tbody>
        </table></div>
    </section>
  );
}

function Awards({ awards }) {
  return (
    <section className="panel pad o4"><div className="head"><h2>Bestwerte</h2></div>
      <ul className="list">{awards.map(a => <li key={a.title}><div>{a.title}</div><div className="num"><Link href={`/bot/${a.bot}`}>{a.name}</Link><small>{a.value}</small></div></li>)}</ul>
    </section>
  );
}

function Models({ models }) {
  return (
    <section className="panel pad"><div className="head"><h2>Welche KI baut am besten?</h2></div>
      <div className="scroll"><table>
        <thead><tr><th>Sprachmodell</th><th className="r">Bots</th><th className="r">Schnitt</th><th className="r">Bester Bot</th></tr></thead>
        <tbody>{models.map(m => <tr key={m.model}><td><b>{m.model}</b></td><td className="r">{m.bots}</td><td className="r">{num(m.avg)}</td><td className="r">{num(m.best)}<br /><small className="muted">{m.bestBot}</small></td></tr>)}</tbody>
      </table></div>
    </section>
  );
}
