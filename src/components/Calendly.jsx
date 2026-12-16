import React, { useEffect, useState } from "react";
import { Field, Notice } from "./Common.jsx";

const messages = {
  pending: "Waiting for the first sync.",
  active: "Sync is active.",
  retrying: "Sync failed and will retry. Check Calendly for stale openings.",
  disconnecting: "Closing availability and removing the connection…",
};

export default function Calendly({ retail }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function run(action, body = {}) {
    setWorking(true);
    setError("");
    try {
      if (action) {
        const result = await retail("calendly/" + action, "POST", body);
        if (action === "start") {
          const url = new URL(result.url);
          if (url.origin !== "https://auth.calendly.com" || url.pathname !== "/oauth/authorize") {
            throw Error("Calendly authorization is unavailable.");
          }
          window.location.assign(url.href);
          return;
        }
      }
      setData(await retail("calendly"));
      setConfirm(false);
    } catch (cause) { setError(cause.message); }
    finally { setWorking(false); }
  }

  useEffect(() => { run(); }, []);
  return <section className="panel" aria-label="Calendly">
    <div className="row">
      <h2>Calendly</h2>
      <button type="button" disabled={working} onClick={() => run()}>Refresh status</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {working && <p role="status">Updating connection…</p>}
    {data && <>
      <p>{data.calendar} · {data.duration} minutes · {data.source === "matters" ? "FeraMatters role availability" : "FeraCalendar booking page"}</p>
      {data.preview && <>
        <p>{data.preview.role || "Assigned role"} · <a href={data.preview.link} target="_blank" rel="noreferrer">View meeting in Calendly</a></p>
        {data.preview.unavailable ? <Notice>Cannot verify the calendar. Refresh before applying hours.</Notice> :
          <details>
            <summary>{data.preview.starts.length} proposed starts in the next 14 days</summary>
            <p>Times are shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}. Tentative events count as busy.</p>
            <ul>{data.preview.starts.map(start => <li key={start}>{new Date(start).toLocaleString(undefined,
              { dateStyle: "medium", timeStyle: "short" })}</li>)}</ul>
          </details>}
        {data.preview.offered != null && <p>Calendly currently offers {data.preview.offered} starts.
          {" "}{data.preview.common} match this preview. Other Calendly restrictions may reduce availability.</p>}
      </>}
      {!data.connected ? <>
        <Notice>{data.preview ? "Connect the account that owns this meeting to compare hours. Connecting leaves your hours unchanged." :
          "Connect your account, then choose which event type to sync. Only open times are shared."}</Notice>
        <button className="primary" disabled={working} onClick={() => run("start")}>Connect Calendly</button>
      </> : <>
        {messages[data.status] && <p role="status">{messages[data.status]}</p>}
        {data.lastSync && <p>Last synced {new Date(data.lastSync).toLocaleString()}</p>}
        {data.review > 0 && <Notice>Bookings to review for conflicts in Calendly · {data.review}</Notice>}
        {!data.selected && data.status !== "disconnecting" && (data.types.length ?
          <form onSubmit={event => {
            event.preventDefault();
            run("enable", { eventType: new FormData(event.currentTarget).get("type") });
          }}>
            <Field label="Calendly event type"><select name="type" required defaultValue="">
              <option value="" disabled>Choose an event type</option>
              {data.types.map(item => <option value={item.uri} key={item.uri}>{item.name}</option>)}
            </select></Field>
            <Notice>This replaces the selected event type’s hours with a dedicated schedule and imports new bookings and cancellations. Existing appointments stay in place.</Notice>
            <button className="primary" disabled={working || !!(data.preview && !data.preview.starts.length)}>Apply schedule and sync</button>
          </form> : <Notice>No matching individual event types. Check the meeting duration in Calendly.</Notice>)}
        {data.status !== "disconnecting" && (confirm ? <>
          <Notice>Disconnecting closes the managed schedule. Imported appointments stay on your calendar.
            {data.canRestore && " Restoring the original schedule may reopen times outside your current availability."}</Notice>
          <div className="row">
            {data.canRestore && <button disabled={working} onClick={() => run("disconnect", { restoreOriginal: true })}>Restore original hours and disconnect</button>}
            <button disabled={working} onClick={() => run("disconnect")}>Confirm disconnect</button>
            <button disabled={working} onClick={() => setConfirm(false)}>Keep connected</button>
          </div>
        </> : <button disabled={working} onClick={() => setConfirm(true)}>Disconnect Calendly</button>)}
      </>}
    </>}
  </section>;
}
