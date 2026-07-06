"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  const [joinValue, setJoinValue] = useState("");

  function joinRun(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = extractShareCode(joinValue);
    if (code) router.push(`/support/${code}`);
  }

  return (
    <main className="shell home-shell">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">RunTogether</p>
          <h1>Live support for every mile.</h1>
          <p className="lede">
            Start a run, share one link, and let someone follow your route while sending real-time cheers.
          </p>
        </div>
        <div className="home-actions">
          <Link className="button primary" href="/run">
            Start Run
          </Link>
          <form onSubmit={joinRun} className="join-form">
            <label htmlFor="join-code">Join Run</label>
            <div className="input-row">
              <input
                id="join-code"
                value={joinValue}
                onChange={(event) => setJoinValue(event.target.value)}
                placeholder="Paste link or code"
              />
              <button className="button secondary" type="submit">
                Join
              </button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}

function extractShareCode(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";

  try {
    const url = new URL(trimmed);
    return url.pathname.split("/").filter(Boolean).pop() ?? "";
  } catch {
    return trimmed.replace(/^\/?support\//, "");
  }
}
