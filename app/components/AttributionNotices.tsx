type AttributionNoticesProps = {
  notices: readonly string[];
  className?: string;
};

/** Renders exact source notices. Text only — no agency logos or seals. */
export function AttributionNotices({
  notices,
  className,
}: AttributionNoticesProps) {
  if (notices.length === 0) return null;
  return (
    <div className={className ?? "space-y-1 text-xs leading-relaxed text-muted"}>
      {notices.map((notice) => (
        <p key={notice}>{notice}</p>
      ))}
    </div>
  );
}
