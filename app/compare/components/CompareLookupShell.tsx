"use client";

import {
  FormEvent,
  type ReactNode,
  useEffect,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { MAX_ADDRESS_LENGTH } from "@/lib/guardrails/address";
import {
  normalizeRecentAddress,
  parseRecentLookups,
  RECENT_LOOKUPS_STORAGE_KEY,
  type RecentLookup,
} from "@/lib/report/recent-lookups";
import { CompareLoadingStatus } from "./CompareLoadingStatus";

type CompareLookupShellProps = {
  defaultA?: string;
  defaultB?: string;
  children: ReactNode;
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

export function CompareLookupShell({
  defaultA = "",
  defaultB = "",
  children,
}: CompareLookupShellProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingPair, setPendingPair] = useState<{
    a: string;
    b: string;
  } | null>(null);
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

  useEffect(() => {
    if (!isPending) setPendingPair(null);
  }, [isPending]);

  function startCompare(nextA: string, nextB: string) {
    const a = nextA.trim();
    const b = nextB.trim();
    if (!a || !b || isPending) return;

    setPendingPair({ a, b });
    setAddressA(a);
    setAddressB(b);
    const url = `/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;
    const samePair =
      normalizeRecentAddress(a) === normalizeRecentAddress(defaultA) &&
      normalizeRecentAddress(b) === normalizeRecentAddress(defaultB);

    startTransition(() => {
      router.push(url);
      if (samePair) router.refresh();
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startCompare(addressA, addressB);
  }

  const showLoading = Boolean(isPending && pendingPair);

  return (
    <>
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
              disabled={isPending}
              className="w-full rounded-md border border-border bg-panel px-3.5 py-2.5 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-60"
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
              disabled={isPending}
              className="w-full rounded-md border border-border bg-panel px-3.5 py-2.5 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-60"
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
          disabled={isPending || !addressA.trim() || !addressB.trim()}
          className="rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Comparing…" : "Compare screenings"}
        </button>
      </form>

      {showLoading && pendingPair ? (
        <CompareLoadingStatus
          addressA={pendingPair.a}
          addressB={pendingPair.b}
        />
      ) : (
        children
      )}
    </>
  );
}
