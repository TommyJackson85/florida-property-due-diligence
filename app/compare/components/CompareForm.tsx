"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_ADDRESS_LENGTH } from "@/lib/guardrails/address";
import {
  parseRecentLookups,
  RECENT_LOOKUPS_STORAGE_KEY,
  type RecentLookup,
} from "@/lib/report/recent-lookups";

type CompareFormProps = {
  defaultA?: string;
  defaultB?: string;
};

function readRecent(): RecentLookup[] {
  if (typeof window === "undefined") return [];
  try {
    return parseRecentLookups(
      window.localStorage.getItem(RECENT_LOOKUPS_STORAGE_KEY),
    );
  } catch {
    return [];
  }
}

export function CompareForm({ defaultA = "", defaultB = "" }: CompareFormProps) {
  const router = useRouter();
  const [addressA, setAddressA] = useState(defaultA);
  const [addressB, setAddressB] = useState(defaultB);
  const [recent, setRecent] = useState<RecentLookup[]>([]);

  useEffect(() => {
    setAddressA(defaultA);
    setAddressB(defaultB);
  }, [defaultA, defaultB]);

  useEffect(() => {
    setRecent(readRecent());
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const a = addressA.trim();
    const b = addressB.trim();
    if (!a || !b) return;
    router.push(
      `/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`,
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-foreground">
            Address A
          </span>
          <input
            type="text"
            value={addressA}
            onChange={(e) => setAddressA(e.target.value)}
            list="compare-recent-a"
            placeholder="First Florida address"
            autoComplete="street-address"
            required
            maxLength={MAX_ADDRESS_LENGTH}
            className="w-full rounded-md border border-border bg-panel px-3.5 py-2.5 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-foreground">
            Address B
          </span>
          <input
            type="text"
            value={addressB}
            onChange={(e) => setAddressB(e.target.value)}
            list="compare-recent-b"
            placeholder="Second Florida address"
            autoComplete="street-address"
            required
            maxLength={MAX_ADDRESS_LENGTH}
            className="w-full rounded-md border border-border bg-panel px-3.5 py-2.5 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
        </label>
      </div>

      <datalist id="compare-recent-a">
        {recent.map((entry) => (
          <option key={`a-${entry.address}`} value={entry.address} />
        ))}
      </datalist>
      <datalist id="compare-recent-b">
        {recent.map((entry) => (
          <option key={`b-${entry.address}`} value={entry.address} />
        ))}
      </datalist>

      {recent.length >= 2 ? (
        <p className="text-xs text-muted">
          Suggestions include recent lookups on this device.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={!addressA.trim() || !addressB.trim()}
        className="rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        Compare screenings
      </button>
    </form>
  );
}
