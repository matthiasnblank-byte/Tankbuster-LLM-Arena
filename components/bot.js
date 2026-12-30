"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { effortLabel } from "@/lib/benchmark.js";
import { api, count, keys, num, pct, Problem, replayUrl, useArena } from "./client.js";

export default function Bot({ id }) {
  const { state } = useArena();
  const [data, setData] = useState(null), [error, setError] = useState(null);
  const list = [state && [...state.bots, ...state.hidden], state?.benchmark.bots].find(l => l?.some(b => String(b.id) === id)), me = list?.find(b => String(b.id) === id), played = me?.duels;
  const load = useCallback(() => api("/api/bots/" + id).then(setData).catch(setError), [id]);
  useEffect(() => { load(); }, [load, played]);
  if (error) return <Problem error={error} />;
  if (!data) return <p className="hint" style={{ paddingTop: 40 }}>Bot wird geladen …</p>;

  const { bot, versions, matches } = data, one = bot.league === "oneshot", s = me?.stats ?? {};
  const groups = Object.values(Object.groupBy ? Object.groupBy(matches, m => "k" + m.opponent_id) : matches.reduce((g, m) => ((g["k" + m.opponent_id] ??= []).push(m), g), {}));
  const de = (v, d = 1) => v.toLocaleString("de-DE", { maximumFractionDigits: d });
  return (
    <>
      <section className="intro"><div><h1>{bot.name}</h1><p>{(one ? ["One-Shot-Benchmark", bot.company, bot.family, bot.model, "Reasoning: " + effortLabel(bot.effort), bot.author && "eingereicht von " + bot.author] : [bot.house ? "Vergleichsgegner" : bot.author && "von " + bot.author, bot.model && "gebaut von " + bot.model, `Version ${versions[0].number}`]).filter(Boolean).join(" · ")}</p></div>
        {me && list.length > 1 && <Link className="btn primary" href={`/arena?a=${me.vid}&b=${list.find(b => b.vid !== me.vid).vid}`}>Zum Freundschaftsspiel</Link>}</section>
      {me && played > 0 ? <section className="panel pad"><dl className="facts">
        {[["Platz", me.rank + " von " + list.length], ["Elo", num(me.elo) + " ±" + me.pm], ["Bilanz", `${me.w}/${me.d}/${me.l}`], ["Punktequote", pct(me.rate)],
          ["Trefferquote", s.shots ? pct(s.hits / s.shots) : "–"], ["Bandentreffer", num(s.bank)], ["Eigentreffer", num(s.self)], ["Rechenzeit", de(s.ms, 2) + " ms"]]
          .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>{s.faults > 0 && <p className="notice">{count(s.faults, "Duell", "Duelle")} durch einen Bot-Fehler verloren. Fahre über die roten Felder unten, um den Grund zu sehen.</p>}</section>
        : bot.benched && !me ? <p className="notice">Dieser Bot gehört nicht mehr zu den besten zehn und spielt nicht mehr in der Liga. Er bleibt gespeichert und kann mit einer verbesserten Version zurückkommen.</p>
        : <p className="notice good">{list?.length === 1 ? "Noch keine Spiele. Sobald ein weiterer Bot antritt, geht es los." : "Die ersten Spiele laufen. Die Werte erscheinen gleich."}</p>}

      <section className="panel pad" style={{ marginTop: 16 }}><div className="head"><h2>Alle Duelle</h2><span className="muted" style={{ fontSize: 14 }}>Grün gewonnen, dunkel verloren, sandfarben Remis. Ein Klick spielt das Duell ab.</span></div>
        {groups.length ? groups.map(list => {
          const w = list.reduce((n, m) => n + (m.is_a ? m.wins_a : m.wins_b), 0), l = list.reduce((n, m) => n + (m.is_a ? m.wins_b : m.wins_a), 0);
          return <div className="versus" key={list[0].opponent_id}><Link href={"/bot/" + list[0].opponent_id}>{list[0].opponent}</Link><span className="num">{w} : {l}</span>
            <div className="markers">{list.flatMap(m => m.duels.map(d => {
              const mine = m.is_a ? 0 : 1, res = d.w === null ? "draw" : d.w === mine ? "win" : "loss";
              const label = `Duell ${d.i + 1}, ${d.map}: ${{ draw: "Remis", win: "gewonnen", loss: "verloren" }[res]}, ${d.reason}` + (d.faults?.[mine] ? ` (${d.faults[mine]})` : "");
              return <Link key={m.id + "-" + d.i} className={res} href={replayUrl(m.a, m.b, m.seed, d.i)} title={label} aria-label={label} />;
            }))}</div></div>;
        }) : <p className="hint">Noch keine gespielten Duelle.</p>}
      </section>

      <div className="two">
        <section className="panel pad"><div className="head"><h2>Versionen</h2></div>
          <ul className="list">{versions.map(v => <li key={v.id}><div>Version {v.number}{v.active ? " (aktiv)" : ""}<small>{new Date(v.created_at).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })} · {de(v.size / 1024)} KB</small></div>
            <span className="num">{v.w} / {v.d} / {v.l}</span></li>)}</ul>
        </section>
        {!bot.house && <Owner bot={bot} />}
      </div>
    </>
  );
}

function Owner({ bot }) {
  const [key, setKey] = useState(""), [msg, setMsg] = useState(null), [sure, setSure] = useState(false), router = useRouter();
  useEffect(() => { setKey(keys.get(bot.id)); }, [bot.id]);
  const act = async fn => { setMsg(null); try { await fn(); } catch (e) { setMsg(e.message); } };
  return (
    <section className="panel pad fields"><h2>Dein Bot?</h2>
      <label>Besitzer-Schlüssel<input value={key} onChange={e => setKey(e.target.value.trim())} autoComplete="off" /></label>
      <div className="actions">
        {bot.league !== "oneshot" && <Link className="btn" href="/mitmachen">Neue Version hochladen</Link>}
        <button className="btn" disabled={!key} onClick={() => act(async () => {
          const r = await api(`/api/bots/${bot.id}/source`, { headers: { "x-bot-key": key } });
          const a = document.createElement("a"), u = URL.createObjectURL(new Blob([r.source], { type: "text/javascript" }));
          a.href = u; a.download = r.name.replace(/[^\p{L}\p{N}_-]+/gu, "-") + ".js"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
        })}>Code laden</button>
        {sure ? <button className="btn danger" onClick={() => act(async () => { await api("/api/bots/" + bot.id, { method: "DELETE", headers: { "x-bot-key": key } }); keys.remove(bot.id); router.push(bot.league === "oneshot" ? "/benchmark" : "/"); })}>Wirklich endgültig löschen</button>
          : <button className="btn danger" disabled={!key} onClick={() => setSure(true)}>Bot löschen</button>}
      </div>
      {msg && <p className="notice" role="alert">{msg}</p>}
    </section>
  );
}
