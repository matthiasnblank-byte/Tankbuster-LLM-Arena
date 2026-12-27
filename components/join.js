"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, CopyButton, keys, num, Problem, useArena } from "./client.js";
import { fullPrompt, task } from "@/lib/prompt.js";

const MODELS = ["ChatGPT", "Claude", "Gemini", "DeepSeek", "Grok", "Mistral", "Llama", "Qwen", "Kimi", "Copilot"];
const load = path => fetch(path).then(r => { if (!r.ok) throw new Error(path); return r.text(); });

export default function Join() {
  const { state, error: down, refresh } = useArena();
  const [botName, setBotName] = useState(""), [docs, setDocs] = useState(null), [docsError, setDocsError] = useState(false);
  const [source, setSource] = useState(""), [file, setFile] = useState(""), [check, setCheck] = useState(null), [busy, setBusy] = useState(""), [error, setError] = useState(null);
  const [form, setForm] = useState({ name: "", author: "", model: "", key: "", code: "" }), [saved, setSaved] = useState(null), [over, setOver] = useState(false);
  const field = k => ({ value: form[k], onChange: e => setForm({ ...form, [k]: e.target.value }) });

  // Vorab laden: Safari erlaubt das Kopieren nur direkt beim Klick, nicht erst nach einem Download.
  const loadDocs = () => { setDocsError(false); Promise.all([load("/bot-anleitung.md"), load("/offline-arena.html")]).then(setDocs, () => setDocsError(true)); };
  useEffect(() => {
    loadDocs();
    try { const p = JSON.parse(localStorage.getItem("tankbuster-me")) || {}; setForm(f => ({ ...f, author: p.author || "", code: p.code || "" })); } catch {}
  }, []);

  const test = async text => {
    setSource(text); setCheck(null); setError(null); setSaved(null); setBusy("check");
    try {
      const r = await api("/api/check", { json: { source: text } });
      setCheck(r); setForm(f => ({ ...f, name: r.meta.name.slice(0, 32), key: keys.byName(r.meta.name) }));
    } catch (e) { setError(e); }
    setBusy("");
  };
  const take = f => {
    if (!f) return;
    if (f.size > 512 * 1024) { setError(new Error("Die Datei ist größer als 512 KiB.")); return; }
    setFile(f.name); f.text().then(test);
  };
  const submit = async e => {
    e.preventDefault(); setBusy("save"); setError(null);
    try {
      const r = await api("/api/bots", { json: { ...form, key: form.key || keys.byName(form.name), source } });
      if (r.key) keys.set(r.id, r.name, r.key);
      try { localStorage.setItem("tankbuster-me", JSON.stringify({ author: form.author, code: form.code })); } catch {}
      setSaved(r); setCheck(null); refresh();
    } catch (err) { setError(err); }
    setBusy("");
  };

  const fault = check?.fault || (error && !check && source ? error.message : null);
  const report = `Dein Bot für die Tankbuster LLM Arena hat die Probefahrt nicht bestanden.\n\nFehlermeldung: ${fault}\n\nBitte behebe den Fehler und gib mir die vollständige, korrigierte JS-Datei zurück. Der aktuelle Code:\n\n${source}`;
  const taken = check && state?.bots.find(b => b.name.toLowerCase() === form.name.trim().toLowerCase());

  if (down?.setup) return <Problem error={down} />;
  return (
    <>
      <section className="intro"><div><h1>In drei Schritten zum eigenen Panzer</h1><p>Programmieren musst du nicht. Das übernimmt das Sprachmodell deiner Wahl.</p></div></section>
      <div className="steps">
        <section className="panel pad step"><b>1</b><div>
          <h2>Auftrag kopieren</h2>
          <p className="muted">Ein Klick kopiert alles, was das Sprachmodell braucht: den Auftrag, die Anleitung und den HTML-Code der Arena.</p>
          <label className="full">Name deines Bots<input value={botName} maxLength={32} onChange={e => setBotName(e.target.value)} placeholder="zum Beispiel Mein Panzer" /></label>
          <div className="prompt">{task(botName)}</div>
          {docsError
            ? <div className="notice full" role="alert"><p>Anleitung und Arena konnten nicht geladen werden.</p><button type="button" className="btn" style={{ marginTop: 10 }} onClick={loadDocs}>Erneut versuchen</button></div>
            : <CopyButton className="btn primary" disabled={!docs} text={docs ? fullPrompt(botName, ...docs) : ""}>{docs ? "Auftrag, Anleitung und Arena kopieren" : "Wird geladen …"}</CopyButton>}
        </div></section>

        <section className="panel pad step"><b>2</b><div>
          <h2>Ins Sprachmodell einfügen</h2>
          <p className="muted">Füge alles in ChatGPT, Claude, Gemini oder ein anderes Modell ein und schick es ab. Kopiere danach den Code aus der Antwort oder speichere ihn als JS-Datei.</p>
        </div></section>

        <section className="panel pad step"><b>3</b><div>
          <h2>Hochladen und antreten</h2>
          {saved ? <Saved saved={saved} again={() => { setSaved(null); setSource(""); setFile(""); }} /> : <>
            <label className={"drop" + (over ? " over" : "")} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
              <input type="file" accept=".js,.cjs,.mjs,.txt,text/javascript" onChange={e => { take(e.target.files[0]); e.target.value = ""; }} />
              <b>{file || "JS-Datei hierher ziehen oder auswählen"}</b><span className="muted">Die Probefahrt startet sofort. Gespeichert wird noch nichts.</span>
            </label>
            <details><summary>Code stattdessen einfügen</summary><div className="fields">
              <label>Code<textarea spellCheck={false} value={source} onChange={e => { setSource(e.target.value); setFile(""); setCheck(null); setError(null); }} placeholder="TankArena.register({ … })" /></label>
              <div><button className="btn" onClick={() => test(source)} disabled={!source.trim() || !!busy}>Probefahrt starten</button></div>
            </div></details>
            {busy === "check" && <p className="notice good full" aria-live="polite">Probefahrt läuft …</p>}
            {fault && !busy && <div className="notice full" role="alert"><p><b>Probefahrt nicht bestanden.</b> {fault}</p><div style={{ marginTop: 10 }}><CopyButton text={report}>Fehlerbericht für dein Sprachmodell kopieren</CopyButton></div></div>}
            {check && !check.fault && <>
              <p className="notice good full"><b>Probefahrt bestanden.</b> {check.meta.name} holt gegen den {check.opponent} {check.wins} von 4 Duellen{check.draws ? ` und ${check.draws} Remis` : ""} und braucht {check.ms.toLocaleString("de-DE")} ms pro Zug.{check.ms > 8 && " Das ist knapp: Ab etwa 11 ms verliert er lange Duelle wegen Zeitüberschreitung."}</p>
              <form className="fields full" onSubmit={submit}>
                <div className="pair"><label>Name in der Rangliste<input required maxLength={32} {...field("name")} /></label><label>Dein Name<input maxLength={32} {...field("author")} /></label></div>
                <label>Gebaut von <small>(für den KI-Vergleich)</small><input list="models" maxLength={40} {...field("model")} placeholder="Sprachmodell" /><datalist id="models">{MODELS.map(m => <option key={m} value={m} />)}</datalist></label>
                {taken && !taken.house && <label>Besitzer-Schlüssel <small>„{taken.name}“ gibt es schon. Mit dem Schlüssel ersetzt du ihn durch diese Version.</small><input {...field("key")} autoComplete="off" /></label>}
                {state?.needsCode && <label>Arena-Code <small>(bekommst du vom Betreiber)</small><input required {...field("code")} autoComplete="off" /></label>}
                {error && <p className="notice" role="alert">{error.message}</p>}
                <div><button className="btn primary" disabled={!!busy}>{busy === "save" ? "Wird angemeldet …" : taken && !taken.house ? "Neue Version antreten lassen" : "In die Liga schicken"}</button></div>
              </form>
            </>}
          </>}
        </div></section>
      </div>
    </>
  );
}

function Saved({ saved, again }) {
  return <>
    <p className="notice good full"><b>{saved.name} ist dabei{saved.number > 1 ? ` (Version ${num(saved.number)})` : ""}.</b> Die Spiele gegen alle anderen Bots laufen schon.</p>
    {saved.key && <>
      <p>Das ist dein Besitzer-Schlüssel. Du brauchst ihn für neue Versionen und zum Löschen. Dieser Browser merkt ihn sich, notiere ihn trotzdem: Er wird nur einmal angezeigt.</p>
      <div className="actions"><span className="key">{saved.key}</span><CopyButton text={saved.key}>Kopieren</CopyButton></div>
    </>}
    <div className="actions"><Link className="btn primary" href={`/bot/${saved.id}`}>Zum Bot</Link><Link className="btn" href="/">Zur Rangliste</Link><button className="btn" onClick={again}>Weiteren Bot hochladen</button></div>
  </>;
}
