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
import { normalizeRecentAddress } from "@/lib/report/recent-lookups";
import type { ScreeningOutcome } from "@/lib/types/report";
import { ClearDeviceData } from "@/app/components/ClearDeviceData";
import { RecentLookups } from "./RecentLookups";
import { SavedScreenings } from "./SavedScreenings";
import { ScreeningLoadingStatus } from "./ScreeningLoadingStatus";

type ScreeningLookupShellProps = {
  defaultAddress: string;
  /** Successful lookup to record in device-local recent history. */
  recentRecord: { address: string; outcome: ScreeningOutcome } | null;
  children: ReactNode;
};

export function ScreeningLookupShell({
  defaultAddress,
  recentRecord,
  children,
}: ScreeningLookupShellProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingAddress, setPendingAddress] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState(defaultAddress);

  useEffect(() => {
    setInputValue(defaultAddress);
  }, [defaultAddress]);

  useEffect(() => {
    if (!isPending) setPendingAddress(null);
  }, [isPending]);

  function startLookup(address: string) {
    const trimmed = address.trim();
    if (!trimmed || isPending) return;

    setPendingAddress(trimmed);
    setInputValue(trimmed);
    const url = `/report?address=${encodeURIComponent(trimmed)}`;
    const sameAddress =
      normalizeRecentAddress(trimmed) ===
      normalizeRecentAddress(defaultAddress);

    startTransition(() => {
      router.push(url);
      if (sameAddress) router.refresh();
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startLookup(inputValue);
  }

  const showLoading = Boolean(isPending && pendingAddress);

  return (
    <>
      <form onSubmit={onSubmit} className="mt-6 space-y-3 print-hide">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-foreground">
            Florida address
          </span>
          <input
            type="text"
            name="address"
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            placeholder="e.g. 100 SE 2nd St, Miami, FL"
            autoComplete="street-address"
            required
            maxLength={MAX_ADDRESS_LENGTH}
            disabled={isPending}
            className="w-full rounded-md border border-border bg-panel px-3.5 py-2.5 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </label>
        <button
          type="submit"
          disabled={isPending || !inputValue.trim()}
          className="rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Running lookup…" : "Run screening lookup"}
        </button>
      </form>

      <div className="print-hide">
        <RecentLookups
          record={showLoading ? null : recentRecord}
          onSelectAddress={startLookup}
          disabled={isPending}
        />

        <SavedScreenings
          current={showLoading ? null : recentRecord}
          onSelectAddress={startLookup}
          disabled={isPending}
        />

        <ClearDeviceData disabled={isPending} />
      </div>

      {showLoading && pendingAddress ? (
        <ScreeningLoadingStatus address={pendingAddress} />
      ) : (
        children
      )}
    </>
  );
}
