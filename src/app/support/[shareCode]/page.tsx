"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Metric } from "@/components/Metric";
import { SimpleMap } from "@/components/SimpleMap";
import { formatAccuracy, formatDistance, totalDistanceMeters } from "@/lib/geo";
import { hasSupabaseConfig, supabase } from "@/lib/supabase";
import type { RoutePoint, Run } from "@/lib/types";

const quickCheers = ["Keep going", "Proud of you", "Finish strong"];
const supporterIdKey = "runtogether.supporterId";
const supporterNameKey = "runtogether.supporterName";

export default function SupporterPage() {
  const params = useParams<{ shareCode: string }>();
  const shareCode = params.shareCode;
  const [run, setRun] = useState<Run | null>(null);
  const [points, setPoints] = useState<RoutePoint[]>([]);
  const [message, setMessage] = useState("");
  const [supporterId, setSupporterId] = useState("");
  const [supporterName, setSupporterName] = useState("Supporter");
  const [status, setStatus] = useState("Opening live run...");
  const [error, setError] = useState("");
  const distanceMeters = useMemo(() => totalDistanceMeters(points), [points]);
  const current = points[points.length - 1];

  const updateSupporter = useCallback(async (runId: string, id: string, name: string) => {
    if (!supabase) return;

    await supabase.from("supporters").upsert(
      {
        id,
        run_id: runId,
        display_name: cleanName(name),
        last_seen: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
  }, []);

  useEffect(() => {
    const savedId = window.localStorage.getItem(supporterIdKey) ?? crypto.randomUUID();
    const savedName = window.localStorage.getItem(supporterNameKey) ?? `Supporter ${savedId.slice(0, 4).toUpperCase()}`;
    window.localStorage.setItem(supporterIdKey, savedId);
    window.localStorage.setItem(supporterNameKey, savedName);
    setSupporterId(savedId);
    setSupporterName(savedName);
  }, []);

  useEffect(() => {
    if (!supporterId) return;
    if (!hasSupabaseConfig || !supabase) {
      setError("Supabase is not configured for this app yet.");
      return;
    }
    const client = supabase;

    async function loadRun() {
      const { data: runData, error: runError } = await client
        .from("runs")
        .select("*")
        .eq("share_code", shareCode)
        .single();

      if (runError || !runData) {
        setError("Run not found. Check the link and try again.");
        return;
      }

      const foundRun = runData as Run;
      setRun(foundRun);
      setStatus(foundRun.status === "active" ? "Runner is live." : `Run is ${foundRun.status}.`);
      await updateSupporter(foundRun.id, supporterId, supporterName);

      const { data: pointData } = await client
        .from("route_points")
        .select("*")
        .eq("run_id", foundRun.id)
        .order("recorded_at", { ascending: true });

      setPoints((pointData ?? []) as RoutePoint[]);

      const routeChannel = client
        .channel(`support-route-${foundRun.id}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "route_points", filter: `run_id=eq.${foundRun.id}` },
          (payload) => setPoints((currentPoints) => [...currentPoints, payload.new as RoutePoint]),
        )
        .subscribe();

      const runChannel = client
        .channel(`support-run-${foundRun.id}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "runs", filter: `id=eq.${foundRun.id}` },
          (payload) => {
            const nextRun = payload.new as Run;
            setRun(nextRun);
            setStatus(nextRun.status === "active" ? "Runner is live." : `Run is ${nextRun.status}.`);
          },
        )
        .subscribe();

      return () => {
        client.removeChannel(routeChannel);
        client.removeChannel(runChannel);
      };
    }

    const cleanupPromise = loadRun();

    return () => {
      cleanupPromise.then((cleanup) => cleanup?.());
    };
  }, [shareCode, supporterId, supporterName, updateSupporter]);

  useEffect(() => {
    if (!run?.id || !supporterId) return;

    const heartbeat = window.setInterval(() => {
      updateSupporter(run.id, supporterId, supporterName);
    }, 30000);

    return () => window.clearInterval(heartbeat);
  }, [run?.id, supporterId, supporterName, updateSupporter]);

  function changeSupporterName(name: string) {
    setSupporterName(name);
    window.localStorage.setItem(supporterNameKey, name);
    if (run) updateSupporter(run.id, supporterId, name);
  }

  async function sendCheer(text: string) {
    if (!run || !supabase) return;

    const cheer = text.trim();
    if (!cheer) return;

    const { error: cheerError } = await supabase.from("cheers").insert({
      run_id: run.id,
      message: cheer,
      sender_name: cleanName(supporterName),
    });

    if (cheerError) {
      setError(cheerError.message);
      return;
    }

    setMessage("");
    setStatus("Cheer sent.");
  }

  function submitCustomCheer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendCheer(message);
  }

  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/" className="brand">
          RunTogether
        </Link>
        <span className={`status-pill ${run?.status === "active" ? "live" : ""}`}>
          {run?.status ?? "Opening"}
        </span>
      </header>

      <section className="stack">
        <div className="panel supporter-hero">
          <div>
            <p className="eyebrow">Supporter</p>
            <h1>Follow the run live.</h1>
            <p className="lede">{status}</p>
          </div>
          <label className="name-field">
            <span>Your name</span>
            <input
              value={supporterName}
              onChange={(event) => changeSupporterName(event.target.value)}
              maxLength={40}
            />
          </label>
          {error ? <p className="alert">{error}</p> : null}
        </div>

        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Live map</h2>
              <p>{current ? "Latest location is plotted below." : "Waiting for the first GPS point."}</p>
            </div>
          </div>
          <SimpleMap points={points} />
          {current ? (
            <p className="coordinate-line">
              {current.latitude.toFixed(5)}, {current.longitude.toFixed(5)} at{" "}
              {new Date(current.recorded_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
              {" · "}
              {formatAccuracy(current.accuracy_meters)}
            </p>
          ) : null}
        </div>

        <div className="metric-grid two">
          <Metric label="Distance" value={formatDistance(distanceMeters)} />
          <Metric label="GPS" value={formatAccuracy(current?.accuracy_meters)} />
        </div>

        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Send a cheer</h2>
              <p>It appears instantly in the runner feed.</p>
            </div>
          </div>
          <div className="cheer-buttons">
            {quickCheers.map((cheer) => (
              <button key={cheer} className="button secondary" onClick={() => sendCheer(cheer)} disabled={!run}>
                {cheer}
              </button>
            ))}
          </div>
          <form className="custom-cheer" onSubmit={submitCustomCheer}>
            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Write your own message"
              maxLength={240}
            />
            <button className="button primary" type="submit" disabled={!run || !message.trim()}>
              Send
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}

function cleanName(name: string) {
  const trimmed = name.trim();
  return trimmed || "Supporter";
}
