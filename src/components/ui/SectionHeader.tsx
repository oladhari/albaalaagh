import Link from "next/link";

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  linkHref?: string;
  linkLabel?: string;
  as?: "h1" | "h2";
}

function SectionTitleLink({ title, href }: { title: string; href: string }) {
  return <Link href={href} className="section-heading-link">
    <span className="section-heading-text">{title}</span>
    <span aria-hidden="true" className="section-heading-arrow">←</span>
  </Link>;
}

export default function SectionHeader({
  title,
  subtitle,
  linkHref,
  linkLabel = "عرض الكل",
  as = "h2",
}: SectionHeaderProps) {
  const Heading = as;
  return (
    <div className="flex items-end justify-between gap-4 mb-8">
      <div className="min-w-0">
        <Heading className="mb-1 text-[1.875rem] sm:text-[2.375rem]">
          {linkHref ? <SectionTitleLink title={title} href={linkHref} /> :
            <span className="section-heading-text">{title}</span>}
        </Heading>
        {subtitle && (
          <p className="text-sm text-text-muted">
            {subtitle}
          </p>
        )}
        <div className="section-heading-rule mt-2 h-0.5 w-16" aria-hidden="true" />
      </div>
      {linkHref && (
        <Link href={linkHref}
          className="section-view-all text-sm font-medium px-4 py-1.5 rounded-full border border-border shrink-0">
          {linkLabel} <span aria-hidden="true">←</span>
        </Link>
      )}
    </div>
  );
}
