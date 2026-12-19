import Link from "next/link";
import {
  TERMS_DRAFT_HEADING,
  TERMS_SECTIONS,
  TERMS_VERSION,
} from "@/lib/terms/document";

export const metadata = {
  title: "Draft terms — Florida Property Due Diligence",
  description:
    "Draft terms pending counsel review. Not legal advice.",
};

export default function TermsPage() {
  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm">
        <Link
          href="/"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          ← Condo screening
        </Link>
      </p>
      <p className="text-sm font-semibold uppercase tracking-wide text-accent">
        {TERMS_DRAFT_HEADING}
      </p>
      <h1
        className="mt-2 text-3xl font-semibold tracking-tight text-foreground"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Terms and conditions
      </h1>
      <p className="mt-3 text-sm text-muted">
        Version {TERMS_VERSION}. This page is a draft for attorney review. It is
        not legal advice and it is not in force.
      </p>
      {TERMS_SECTIONS.map((section) => (
        <section key={section.id} className="mt-8">
          <h2 className="text-lg font-semibold text-foreground">
            {section.title}
          </h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-2 text-sm leading-relaxed text-muted">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
