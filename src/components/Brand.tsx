import Link from "next/link";

export function Brand({
  href = "/",
  light = false,
  className = "",
}: {
  href?: string | null;
  light?: boolean;
  className?: string;
}) {
  const content = (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path d="M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Z" />
        <path d="M16 9h2a3 3 0 0 1 0 6h-2" />
        <path d="M8 3v2M12 3v2M16 3v2" />
      </svg>
      <span className="tracking-tight">
        <span className="font-normal">ordered</span>
        <span className="font-bold">Coffee</span>
      </span>
    </span>
  );

  if (!href) {
    return <span className={light ? "text-cream" : "text-espresso"}>{content}</span>;
  }

  return (
    <Link href={href} className={light ? "text-cream" : "text-espresso"}>
      {content}
    </Link>
  );
}
