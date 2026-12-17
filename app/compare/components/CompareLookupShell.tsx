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
  buildCompareDevicePicks,
  compareDevicePickTitle,
  type CompareDevicePick,
} from "@/lib/report/compare-device-picks";
import {
  normalizeRecentAddress,
  parseRecentLookups,
  RECENT_LOOKUPS_STORAGE_KEY,
} from "@/lib/report/recent-lookups";
import {
  parseSavedScreenings,
  SAVED_SCREENINGS_STORAGE_KEY,
} from "@/lib/report/saved-screenings";
import {
  OUTCOME_LABELS,
  type ScreeningOutcome,
} from "@/lib/types/report";
import { ClearDeviceData } from "@/app/components/ClearDeviceData";
import { CompareLoadingStatus } from "./CompareLoadingStatus";

const OUTCOME_CLASS: Record<ScreeningOutcome, string> = {
  continue: "text-ok",
  hold: "text-accent",
  pass: "text-danger",
};

type CompareLookupShellProps = {
  defaultA?: string;
  defaultB?: string;
  children: ReactNode;
};

function readDevicePicks(): CompareDevicePick[] {
  if (typeof window === "undefined") return [];
  try {
    return buildCompareDevicePicks({
      saved: parseSavedScreenings(
        window.localStorage.getItem(SAVED_SCREENINGS_STORAGE_KEY),
      ),
      recent: parseRecentLookups(
        window.localStorage.getItem(RECENT_LOOKUPS_STORAGE_KEY),
      ),
    });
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
  const [picks, setPicks] = useState<CompareDevicePick[]>([]);

  useEffect(() => {
    setAddressA(defaultA);
    setAddressB(defaultB);
  }, [defaultA, defaultB]);

  useEffect(() => {
    setPicks(readDevicePicks());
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

  function fillSide(side: "a" | "b", address: string) {
    if (isPending) return;
    if (side === "a") setAddressA(address);
    else setAddressB(address);
  }

  const showLoading = Boolean(isPending && pendingPair);

  return (
    <>
      <form onSubmit={onSubmit} className="mt-6 space-y-4 print-hide">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-foreground">
              Address A
            </span>
            <input
              type="text"
              value={addressA}
              onChange={(e) => setAddressA(e.target.value)}
              list="compare-device-picks"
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
              list="compare-device-picks"
              placeholder="Second Florida address"
              autoComplete="street-address"
              required
              maxLength={MAX_ADDRESS_LENGTH}
              disabled={isPending}
              className="w-full rounded-md border border-border bg-panel px-3.5 py-2.5 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </label>
        </div>

        <datalist id="compare-device-picks">
          {picks.map((pick) => (
            <option
              key={`opt-${pick.source}-${pick.address}`}
              value={pick.address}
              label={pick.label || undefined}
            />
          ))}
        </datalist>

        {picks.length > 0 ? (
          <section className="border-t border-border pt-4">
            <h2
              className="text-sm font-semibold text-foreground"
              style={{ fontFamily: "var(--font-display), Georgia, serif" }}
            >
              Pick from this device
            </h2>
            <p className="mt-1 text-xs text-muted">
              Saved pins first, then recent lookups. Fill A or B — compare still
              runs two live screenings.
            </p>
            <ul className="mt-3 space-y-2">
              {picks.map((pick) => (
                <li
                  key={`${pick.source}-${pick.address}`}
                  className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">
                      {compareDevicePickTitle(pick)}
                    </p>
                    {pick.label ? (
                      <p className="text-xs text-muted">{pick.address}</p>
                    ) : null}
                    <p className="text-xs text-muted">
                      {pick.source === "saved" ? "Saved" : "Recent"}
                      {" · "}
                      <span className={OUTCOME_CLASS[pick.outcome]}>
                        {OUTCOME_LABELS[pick.outcome]}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => fillSide("a", pick.address)}
                      className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Use as A
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => fillSide("b", pick.address)}
                      className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Use as B
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <button
          type="submit"
          disabled={isPending || !addressA.trim() || !addressB.trim()}
          className="rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Comparing…" : "Compare screenings"}
        </button>

        <ClearDeviceData disabled={isPending} />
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
