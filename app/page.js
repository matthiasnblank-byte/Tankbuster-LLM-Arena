"use client";
import Link from "next/link";
import { num, pct, Problem, useArena } from "@/components/client.js";
import { Awards, Highlights, Matrix, Recent, Round, Status } from "@/components/league.js";

export default function Home() {
  const { state, error, refresh } = useArena();
  if (error && !state) return <Problem error={error} />;
  return (
    <>
      <section className="intro">
        <div>
          <h1>Wessen Sprachmodell baut den besten Panzer?</h1>
          <p>Lass eine KI deinen Bot programmieren und lade ihn hoch. Er tritt automatisch gegen alle anderen an.</p>
        </div>
        <div className="actions">
          <Link className="btn primary" href="/mitmachen">Bot hochladen</Link>
        </div>
      </section>
      <a className="panel analysis" href="/tankbuster-analyse.pdf">
        <img src="/tankbuster-analyse.jpg" alt="" width="320" height="180" />
        <span><b>Der Wettbewerb hat mitprogrammiert</b><small>Die Projektanalyse auf elf Folien: wie aus Faustregeln lernende Panzer wurden, was der Wettbewerb bewirkte und was wir daraus lernen.</small><em>PDF öffnen</em></span>
      </a>
      <div className="home">
        <div className="stack">
          <Highlights state={state} />
          {state && state.pairs.length > 0 && <Matrix state={state} />}
          {state?.models.length > 0 && <Models models={state.models} />}
        </div>
        <div className="stack">
          <section className="panel pad o2">
            <div className="head">
              <h2>Trainierte Bots</h2>
              {state && <Status state={state} />}
            </div>
            <p className="muted">Beliebig oft verbessert und optimiert. Bots aus einem einzigen Auftrag stehen im <Link className="link" href="/benchmark">Benchmark</Link>.</p>
            {state ? <Table bots={state.bots} /> : <p className="hint">Rangliste wird geladen …</p>}
            <p className="muted" style={{ fontSize: 14, marginTop: 12 }}>Nur die besten zehn bleiben in der Liga. Ein neuer Bot spielt gegen alle zehn, danach scheidet der schwächste aus.</p>
            {state && state.bots.length > 1 && <Round state={state} needsCode={state.needsCode} league="free" refresh={refresh} />}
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
