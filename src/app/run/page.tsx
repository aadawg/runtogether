"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Metric } from "@/components/Metric";
import { SimpleMap } from "@/components/SimpleMap";
import {
  formatAccuracy,
  formatDistance,
  formatElapsed,
  formatPace,
  formatSpeed,
  metersBetween,
  totalDistanceMeters,
} from "@/lib/geo";
import { hasSupabaseConfig, supabase } from "@/lib/supabase";
import type { Cheer, RoutePoint, Run, Supporter } from "@/lib/types";

const storageKey = "runtogether.currentRun";

type WakeLockSentinelLike = {
  release: () => Promise<void>;
  addEventListener: (type: "release", listener: () => void) => void;
};

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request: (type: "screen") => Promise<WakeLockSentinelLike>;
  };
};

export default function RunnerPage() {
  const [run, setRun] = useState<Run | null>(null);
  const [points, setPoints] = useState<RoutePoint[]>([]);
  const [cheers, setCheers] = useState<Cheer[]>([]);
  const [supporters, setSupporters] = useState<Supporter[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [status, setStatus] = useState("Ready when you are.");
  const [error, setError] = useState("");
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [keepAwake, setKeepAwake] = useState(true);
  const [wakeStatus, setWakeStatus] = useState("Screen wake lock will start with the run.");
  const watchIdRef = useRef<number | null>(null);
  const speechEnabledRef = useRef(speechEnabled);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const lastAcceptedPointRef = useRef<RoutePoint | null>(null);

  const distanceMeters = useMemo(() => totalDistanceMeters(points), [points]);
  const latestPoint = points[points.length - 1];
  const shareLink =
    run && typeof window !== "undefined" ? `${window.location.origin}/support/${run.share_code}` : "";

  useEffect(() => {
    speechEnabledRef.current = speechEnabled;
  }, [speechEnabled]);

  const requestWakeLock = useCallback(async () => {
    const wakeLock = (navigator as NavigatorWithWakeLock).wakeLock;
    if (!wakeLock) {
      setWakeStatus("Keep this screen open; this browser does not support wake lock.");
      return;
    }

    try {
      wakeLockRef.current = await wakeLock.request("screen");
      setWakeStatus("Screen will stay awake while this tab is open.");
      wakeLockRef.current.addEventListener("release", () => {
        wakeLockRef.current = null;
        setWakeStatus("Screen wake lock released.");
      });
    } catch {
      setWakeStatus("Keep this screen open; wake lock was blocked by the browser.");
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (!wakeLockRef.current) return;
    await wakeLockRef.current.release();
    wakeLockRef.current = null;
  }, []);

  useEffect(() => {
    if (!supabase) return;

    const saved = window.localStorage.getItem(storageKey);
    if (!saved) return;

    let parsed: Pick<Run, "id" | "share_code">;
    try {
      parsed = JSON.parse(saved) as Pick<Run, "id" | "share_code">;
    } catch {
      window.localStorage.removeItem(storageKey);
      return;
    }

    supabase
      .from("runs")
      .select("*")
      .eq("id", parsed.id)
      .single()
      .then(({ data }) => {
        if (data) {
          setRun(data as Run);
          setIsRunning(false);
          setStatus(
            data.status === "active"
              ? "Existing run loaded. Press Start to resume GPS tracking."
              : "Existing run loaded.",
          );
        }
      });
  }, []);

  useEffect(() => {
    if (!supabase || !run) return;
    const client = supabase;

    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ id: run.id, share_code: run.share_code }),
    );

    client
      .from("route_points")
      .select("*")
      .eq("run_id", run.id)
      .order("recorded_at", { ascending: true })
      .then(({ data }) => {
        const loadedPoints = (data ?? []) as RoutePoint[];
        setPoints(loadedPoints);
        lastAcceptedPointRef.current = loadedPoints[loadedPoints.length - 1] ?? null;
      });

    client
      .from("cheers")
      .select("*")
      .eq("run_id", run.id)
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data }) => setCheers((data ?? []) as Cheer[]));

    client
      .from("supporters")
      .select("*")
      .eq("run_id", run.id)
      .order("last_seen", { ascending: false })
      .then(({ data }) => setSupporters(activeSupporters((data ?? []) as Supporter[])));

    const cheersChannel = client
      .channel(`runner-cheers-${run.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "cheers", filter: `run_id=eq.${run.id}` },
        (payload) => {
          const cheer = payload.new as Cheer;
          setCheers((current) => [cheer, ...current]);
          if (speechEnabledRef.current && "speechSynthesis" in window) {
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(
              new SpeechSynthesisUtterance(`${cheer.sender_name ?? "Supporter"} says ${cheer.message}`),
            );
          }
        },
      )
      .subscribe();

    const supportersChannel = client
      .channel(`runner-supporters-${run.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "supporters", filter: `run_id=eq.${run.id}` },
        (payload) => {
          const supporter = payload.new as Supporter;
          setSupporters((current) => {
            const next = current.filter((item) => item.id !== supporter.id);
            return activeSupporters([supporter, ...next]);
          });
        },
      )
      .subscribe();

    return () => {
      client.removeChannel(cheersChannel);
      client.removeChannel(supportersChannel);
    };
  }, [run]);

  useEffect(() => {
    if (!run?.started_at) return;

    const started = new Date(run.started_at).getTime();
    const stopped = run.stopped_at ? new Date(run.stopped_at).getTime() : null;

    function updateElapsed() {
      const end = stopped ?? Date.now();
      setElapsed(Math.max(0, Math.floor((end - started) / 1000)));
    }

    updateElapsed();
    if (stopped) return;

    const timer = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(timer);
  }, [run?.started_at, run?.stopped_at]);

  useEffect(() => {
    function restoreWakeLock() {
      if (document.visibilityState === "visible" && isRunning && keepAwake) {
        requestWakeLock();
      }
    }

    document.addEventListener("visibilitychange", restoreWakeLock);
    return () => document.removeEventListener("visibilitychange", restoreWakeLock);
  }, [isRunning, keepAwake, requestWakeLock]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      releaseWakeLock();
    };
  }, [releaseWakeLock]);

  const createRun = useCallback(async () => {
    if (!supabase) throw new Error("Supabase is not configured.");

    const shareCode = makeShareCode();
    const { data, error: createError } = await supabase
      .from("runs")
      .insert({ share_code: shareCode, status: "ready" })
      .select()
      .single();

    if (createError) throw createError;
    setRun(data as Run);
    return data as Run;
  }, []);

  async function startRun() {
    setError("");
    if (!hasSupabaseConfig || !supabase) {
      setError("Add your Supabase URL and anon key to .env.local first.");
      return;
    }

    if (!("geolocation" in navigator)) {
      setError("This browser does not support location tracking.");
      return;
    }

    try {
      const client = supabase;
      setStatus("Requesting location permission...");
      if (keepAwake) {
        await requestWakeLock();
      }

      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }

      const activeRun = run ?? (await createRun());
      const startedAt = activeRun.started_at ?? new Date().toISOString();

      const { data, error: updateError } = await client
        .from("runs")
        .update({ status: "active", started_at: startedAt, stopped_at: null })
        .eq("id", activeRun.id)
        .select()
        .single();

      if (updateError) throw updateError;

      setRun(data as Run);
      setIsRunning(true);
      setStatus("Tracking live. Share the link when you are ready.");

      watchIdRef.current = navigator.geolocation.watchPosition(
        async (position) => {
          const gpsDecision = shouldAcceptPosition(position, lastAcceptedPointRef.current);
          if (!gpsDecision.accept) {
            setStatus(gpsDecision.reason);
            return;
          }

          const point = {
            run_id: activeRun.id,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            recorded_at: new Date(position.timestamp).toISOString(),
            speed_mps: position.coords.speed,
            accuracy_meters: position.coords.accuracy,
            heading_degrees: position.coords.heading,
          };

          const { data: inserted, error: insertError } = await client
            .from("route_points")
            .insert(point)
            .select()
            .single();

          if (insertError) {
            setError(insertError.message);
            return;
          }

          const routePoint = inserted as RoutePoint;
          lastAcceptedPointRef.current = routePoint;
          setPoints((current) => [...current, routePoint]);
          setStatus("Tracking live with trusted GPS.");
        },
        (geoError) => {
          setError(geoError.message);
          setIsRunning(false);
          setStatus("Location tracking paused.");
          if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
          }
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the run.");
      setStatus("Ready when you are.");
    }
  }

  async function stopRun() {
    if (!run || !supabase) return;

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    await releaseWakeLock();

    const stoppedAt = new Date().toISOString();
    const { data, error: stopError } = await supabase
      .from("runs")
      .update({ status: "stopped", stopped_at: stoppedAt })
      .eq("id", run.id)
      .select()
      .single();

    if (stopError) {
      setError(stopError.message);
      return;
    }

    setRun(data as Run);
    setIsRunning(false);
    setStatus("Run stopped. Your share link still shows the route.");
  }

  async function copyShareLink() {
    if (!shareLink) return;
    await navigator.clipboard.writeText(shareLink);
    setStatus("Share link copied.");
  }

  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/" className="brand">
          RunTogether
        </Link>
        <span className={`status-pill ${isRunning ? "live" : ""}`}>{isRunning ? "Live" : run?.status ?? "Ready"}</span>
      </header>

      <section className="stack">
        <div className="panel runner-hero">
          <div>
            <p className="eyebrow">Runner</p>
            <h1>Start a support run.</h1>
            <p className="lede">{status}</p>
          </div>
          <div className="control-row">
            <button className="button primary" onClick={startRun} disabled={isRunning}>
              Start
            </button>
            <button className="button danger" onClick={stopRun} disabled={!isRunning}>
              Stop
            </button>
          </div>
          <label className="toggle runner-toggle">
            <input
              type="checkbox"
              checked={keepAwake}
              onChange={(event) => setKeepAwake(event.target.checked)}
              disabled={isRunning}
            />
            Keep screen awake
          </label>
          <p className="phone-note">{wakeStatus}</p>
          {error ? <p className="alert">{error}</p> : null}
        </div>

        <div className="metric-grid">
          <Metric label="Elapsed" value={formatElapsed(elapsed)} />
          <Metric label="Distance" value={formatDistance(distanceMeters)} />
          <Metric label="Pace" value={formatPace(distanceMeters, elapsed)} />
          <Metric label="Speed" value={formatSpeed(latestPoint?.speed_mps)} />
          <Metric label="GPS" value={formatAccuracy(latestPoint?.accuracy_meters)} />
        </div>

        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Share link</h2>
              <p>Give this to your supporter.</p>
            </div>
            <button className="button secondary" onClick={copyShareLink} disabled={!shareLink}>
              Copy
            </button>
          </div>
          <div className="share-box">{shareLink || "Start a run to create a live link."}</div>
        </div>

        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Live route</h2>
              <p>GPS points are saved as they arrive.</p>
            </div>
          </div>
          <SimpleMap points={points} />
          {latestPoint ? (
            <p className="coordinate-line">
              Latest: {latestPoint.latitude.toFixed(5)}, {latestPoint.longitude.toFixed(5)} at{" "}
              {new Date(latestPoint.recorded_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
              {" · "}
              {formatSpeed(latestPoint.speed_mps)}
              {" · "}
              {formatAccuracy(latestPoint.accuracy_meters)}
            </p>
          ) : null}
        </div>

        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Support crew</h2>
              <p>People who opened your live link recently.</p>
            </div>
            <strong className="crew-count">{supporters.length}</strong>
          </div>
          <div className="supporter-list">
            {supporters.length ? (
              supporters.map((supporter) => (
                <span key={supporter.id} className="supporter-chip">
                  {supporter.display_name}
                </span>
              ))
            ) : (
              <p className="empty">No supporters connected yet.</p>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Live feed</h2>
              <p>Cheers arrive here in real time.</p>
            </div>
            <label className="toggle">
              <input
                type="checkbox"
                checked={speechEnabled}
                onChange={(event) => setSpeechEnabled(event.target.checked)}
              />
              Speak
            </label>
          </div>
          <div className="feed">
            {cheers.length ? (
              cheers.map((cheer) => (
                <article key={cheer.id} className="cheer">
                  <p>{cheer.message}</p>
                  <time>
                    {cheer.sender_name ?? "Supporter"} ·{" "}
                    {new Date(cheer.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </time>
                </article>
              ))
            ) : (
              <p className="empty">No cheers yet.</p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function makeShareCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = new Uint8Array(7);
  crypto.getRandomValues(values);
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}

function activeSupporters(supporters: Supporter[]) {
  const activeAfter = Date.now() - 2 * 60 * 1000;
  return supporters
    .filter((supporter) => new Date(supporter.last_seen).getTime() >= activeAfter)
    .sort((a, b) => new Date(b.last_seen).getTime() - new Date(a.last_seen).getTime())
    .slice(0, 12);
}

function shouldAcceptPosition(position: GeolocationPosition, lastPoint: RoutePoint | null) {
  const accuracy = position.coords.accuracy ?? 999;
  if (accuracy > 85) {
    return { accept: false, reason: `Waiting for better GPS accuracy (${Math.round(accuracy)} m).` };
  }

  if (!lastPoint) return { accept: true, reason: "" };

  const nextPoint = {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  };
  const secondsSinceLast = Math.max(
    1,
    (position.timestamp - new Date(lastPoint.recorded_at).getTime()) / 1000,
  );
  const distanceMeters = metersBetween(lastPoint, nextPoint);
  const maxReasonableMeters = Math.max(45, secondsSinceLast * 9);

  if (distanceMeters > maxReasonableMeters) {
    return { accept: false, reason: "Skipped a GPS jump that looked off-route." };
  }

  if (distanceMeters < 4 && secondsSinceLast < 8) {
    return { accept: false, reason: "Holding steady while GPS settles." };
  }

  return { accept: true, reason: "" };
}
