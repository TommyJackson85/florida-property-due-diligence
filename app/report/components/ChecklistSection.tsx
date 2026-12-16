import type { ChecklistItem } from "@/lib/types/report";

type ChecklistSectionProps = {
  checklist: ChecklistItem[];
};

export function ChecklistSection({ checklist }: ChecklistSectionProps) {
  return (
    <section className="mt-5 border-t border-border pt-4">
      <h3
        className="text-sm font-semibold text-foreground"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Document-request checklist
      </h3>
      {checklist.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Run a screening lookup to generate document requests from findings.
          Items are derived only from evidence gaps — never shown as cleared.
        </p>
      ) : (
        <>
          <p className="mt-2 text-xs text-muted">
            {checklist.length} request{checklist.length === 1 ? "" : "s"} derived
            from findings — not a clearance list.
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-foreground">
            {checklist.map((item) => (
              <li key={item.id}>
                {item.label}
                {item.reason ? (
                  <span className="text-muted"> — {item.reason}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
