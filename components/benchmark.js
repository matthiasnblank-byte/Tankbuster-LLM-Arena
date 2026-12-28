"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { effortLabel, groupBots } from "@/lib/benchmark.js";
import { num, pct, Problem, useArena } from "./client.js";
import { Awards, Highlights, Matrix, Recent, Round, Status } from "./league.js";

const FIELDS = [["company", "Firma"], ["family", "Modellreihe"], ["model", "Modell"], ["effort", "Reasoning"]];

export default function Benchmark() {
  const { state: all, error, refresh } = useArena(), state = all?.benchmark;
  if (error && !all) return <Problem error={error} />;
  const empty = state && !state.bots.some(b => !b.house);
  return (
    <>
      <section className="intro">
        <div>
          <h1>Sprachmodell-Benchmark</h1>
          <p>Ein Auftrag, ein Versuch: Jedes Sprachmodell bekommt denselben Text und liefert genau einen Bot, ohne Nachbessern.</p>
        </div>
        <div className="actions"><Link className="btn primary" href="/mitmachen?liga=benchmark">Modell antreten lassen</Link></div>
      </section>
      <div className="home">
        <div className="stack">
          <section className="panel pad o1">
            <div className="head"><h2>One-Shot-Rangliste</h2>{state && <Status state={state} />}</div>
            {!state ? <p className="hint">Rangliste wird geladen …</p> : empty ? <p className="hint">Noch kein Sprachmodell dabei. Kopiere den Auftrag und lade das erste Ergebnis hoch.</p> : <Table bots={state.bots} />}
            {state && !empty && <Round state={state} needsCode={all.needsCode} league="oneshot" refresh={refresh} />}
          </section>
          {state?.highlights.length > 0 && <Highlights state={state} order="o3" />}
        </div>
        <div className="stack">
          {state && !empty && <Compare bots={state.bots} />}
          {state?.pairs.length > 0 && <Matrix state={state} />}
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
      <thead><tr><th>#</th><th>Modell</th><th className="hide-s">Firma</th><th className="hide-s">Reihe</th><th className="hide-s">Reasoning</th><th className="r hide-s">ms/Zug</th><th className="r">Elo</th><th className="r">Quote</th></tr></thead>
      <tbody>{bots.map(b => (
        <tr key={b.id} className={b.rank === 1 ? "first" : ""}>
          <td className="rank">{b.duels ? b.rank : "–"}</td>
          <td className="bot"><Link href={`/bot/${b.id}`}>{b.name}</Link>{b.house ? <small>Vergleichsgegner</small> : <small className="only-s">{b.company} · {b.family}</small>}</td>
          <td className="hide-s">{b.company}</td><td className="hide-s">{b.family}</td><td className="hide-s">{effortLabel(b.effort)}</td>
          <td className="r hide-s">{b.duels ? b.stats.ms.toLocaleString("de-DE", { maximumFractionDigits: 1 }) : "–"}</td>
          <td className="r elo">{b.duels ? <>{num(b.elo)}<small>±{b.pm}</small></> : <small>spielt gerade</small>}</td>
          <td className="r">{b.duels ? pct(b.rate) : "–"}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

function Compare({ bots }) {
  const [field, setField] = useState("company");
  const groups = useMemo(() => groupBots(bots, field), [bots, field]);
  return (
    <section className="panel pad o2">
      <div className="head"><h2>Vergleich</h2>
        <div className="seg" role="group" aria-label="Vergleichen nach">{FIELDS.map(([id, label]) => <button key={id} aria-pressed={field === id} onClick={() => setField(id)}>{label}</button>)}</div></div>
      <p className="muted">Durchschnittliches Elo aller One-Shot-Bots je Gruppe.</p>
      {groups.length ? <div className="scroll"><table>
        <thead><tr><th>{FIELDS.find(f => f[0] === field)[1]}</th><th className="r">Bots</th><th className="r">Schnitt</th><th className="r">Bester Bot</th></tr></thead>
        <tbody>{groups.map(g => <tr key={g.key}><td><b>{g.label}</b>{(field === "family" || field === "model") && <><br /><small className="muted">{g.company}</small></>}</td><td className="r">{g.bots}</td><td className="r">{num(g.avg)}</td>
          <td className="r">{num(g.best.elo)}<br /><small className="muted">{g.best.name}</small></td></tr>)}</tbody>
      </table></div> : <p className="hint">Die ersten Spiele laufen. Der Vergleich erscheint gleich.</p>}
    </section>
  );
}
