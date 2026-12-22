import type { SVGProps } from "react";

export type IconName =
  | "dashboard"
  | "patient"
  | "homework"
  | "calendar"
  | "messages"
  | "settings"
  | "logout"
  | "help"
  | "plus"
  | "search"
  | "bell"
  | "sparkles"
  | "send"
  | "paperclip"
  | "chevron-right"
  | "chevron-down"
  | "check"
  | "circle"
  | "more"
  | "link"
  | "comment"
  | "sun"
  | "pill"
  | "flask"
  | "activity"
  | "footprints"
  | "dumbbell"
  | "person-standing"
  | "runner"
  | "book"
  | "leaf"
  | "clipboard"
  | "scan"
  | "x"
  | "refresh"
  | "edit"
  | "trash"
  | "minus"
  | "chevron-left"
  | "chevron-up"
  | "return"
  | "ai";

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18, ...rest }: IconProps) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    ...rest,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case "patient":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M4 21c1.4-4 4.4-6 8-6s6.6 2 8 6" />
        </svg>
      );
    case "homework":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="2.5" />
          <path d="M8 9h8M8 13h6M8 17h4" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="15" rx="2" />
          <path d="M8 3v4M16 3v4M3.5 10h17" />
        </svg>
      );
    case "messages":
      return (
        <svg {...common}>
          <path d="M21 11.5a8.5 8.5 0 1 1-3.6-6.95L21 4l-1.05 3.6A8.45 8.45 0 0 1 21 11.5z" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3 1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8 1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      );
    case "logout":
      return (
        <svg {...common}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="M16 17l5-5-5-5M21 12H9" />
        </svg>
      );
    case "help":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 4 2c-1 .5-1.5 1.2-1.5 2.5M12 17.5h.01" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case "bell":
      return (
        <svg {...common}>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9z" />
          <path d="M10 21a2 2 0 0 0 4 0" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...common}>
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
    case "send":
      return (
        <svg {...common}>
          <path d="M22 2 11 13" />
          <path d="M22 2 15 22l-4-9-9-4 20-7z" />
        </svg>
      );
    case "paperclip":
      return (
        <svg {...common}>
          <path d="M21 12.5 12.5 21a5.5 5.5 0 0 1-7.8-7.8L13.5 4.5a3.5 3.5 0 0 1 5 5L9.7 18.3a1.5 1.5 0 0 1-2.1-2.1L15 8.8" />
        </svg>
      );
    case "chevron-right":
      return (
        <svg {...common}>
          <path d="m9 6 6 6-6 6" />
        </svg>
      );
    case "chevron-down":
      return (
        <svg {...common}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="M5 12.5 10 17 19 7" />
        </svg>
      );
    case "circle":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
    case "more":
      return (
        <svg {...common}>
          <circle cx="6" cy="12" r="1.2" />
          <circle cx="12" cy="12" r="1.2" />
          <circle cx="18" cy="12" r="1.2" />
        </svg>
      );
    case "link":
      return (
        <svg {...common}>
          <path d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1L11 6" />
          <path d="M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1L13 18" />
        </svg>
      );
    case "comment":
      return (
        <svg {...common}>
          <path d="M21 12c0 4.5-4 8-9 8a10 10 0 0 1-4-.8L3 21l1.8-4A8 8 0 0 1 3 12c0-4.5 4-8 9-8s9 3.5 9 8z" />
        </svg>
      );
    case "pill":
      return (
        <svg {...common}>
          <rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)" />
          <path d="m8 8 8 8" />
        </svg>
      );
    case "flask":
      return (
        <svg {...common}>
          <path d="M9 3h6M10 3v6L4.5 19A2 2 0 0 0 6.3 22h11.4a2 2 0 0 0 1.8-3L14 9V3" />
          <path d="M7.5 15h9" />
        </svg>
      );
    case "activity":
      return (
        <svg {...common}>
          <path d="M22 12h-4l-3 8-6-16-3 8H2" />
        </svg>
      );
    case "footprints":
      return (
        <svg {...common}>
          <ellipse cx="7.5" cy="17" rx="3" ry="4" transform="rotate(-28 7.5 17)" />
          <ellipse cx="15.5" cy="11.5" rx="3" ry="4" transform="rotate(22 15.5 11.5)" />
        </svg>
      );
    case "dumbbell":
      // Blocky silhouette — reads at small badge sizes and on large screens.
      return (
        <svg {...common}>
          <rect x="2.5" y="8" width="5.5" height="8" rx="1.25" />
          <rect x="16" y="8" width="5.5" height="8" rx="1.25" />
          <path d="M8 12h8" strokeWidth={2.25} />
        </svg>
      );
    case "person-standing":
      return (
        <svg {...common}>
          <circle cx="12" cy="5" r="1.75" />
          <path d="m9 20 3-6 3 6" strokeWidth={2} />
          <path d="m6 8 6 2 6-2" strokeWidth={2} />
          <path d="M12 10v4" strokeWidth={2} />
        </svg>
      );
    case "runner":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
          {...rest}
        >
          <path d="M13.5 5.5a2 2 0 1 0-4 0 2 2 0 0 0 4 0zm-2.1 3.4-2.2 5.9-2.7 2.9 1.3.5 2.7-2.7 2.9-3.1l2.6 3.1 1.5-.6-2.8-3.4c.7-1.8 2.4-2.5 4.1-2.7V8.4c-1.5.12-3.1.8-3.8 2.1z" />
        </svg>
      );
    case "leaf":
      return (
        <svg {...common}>
          <path d="M11 20A8 8 0 0 1 3 12c0-4.5 3.5-8 8-9 2 4 3 7 3 9a8 8 0 0 1-3 8z" />
          <path d="M11 11v9" />
        </svg>
      );
    case "book":
      return (
        <svg {...common}>
          <path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22.5z" />
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        </svg>
      );
    case "clipboard":
      return (
        <svg {...common}>
          <rect x="6" y="4" width="12" height="18" rx="2" />
          <path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" />
        </svg>
      );
    case "scan":
      return (
        <svg {...common}>
          <path d="M4 7V4a1 1 0 0 1 1-1h3M16 3h3a1 1 0 0 1 1 1v3M21 17v3a1 1 0 0 1-1 1h-3M7 21H4a1 1 0 0 1-1-1v-3" />
          <circle cx="12" cy="12" r="3" />
          <path d="M12 9v6M9 12h6" />
        </svg>
      );
    case "sun":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      );
    case "x":
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common}>
          <path d="M21 12a9 9 0 1 1-3.5-7.1" />
          <path d="M21 4v5h-5" />
        </svg>
      );
    case "edit":
      return (
        <svg {...common}>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
        </svg>
      );
    case "trash":
      return (
        <svg {...common}>
          <path d="M3 6h18" />
          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        </svg>
      );
    case "minus":
      return (
        <svg {...common}>
          <path d="M5 12h14" />
        </svg>
      );
    case "chevron-left":
      return (
        <svg {...common}>
          <path d="M15 18l-6-6 6-6" />
        </svg>
      );
    case "chevron-up":
      return (
        <svg {...common}>
          <path d="M18 15l-6-6-6 6" />
        </svg>
      );
    case "return":
      return (
        <svg {...common}>
          <path d="M9 14 4 9l5-5" />
          <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
        </svg>
      );
    case "ai":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M12 2 C 13.2 9.4 14.6 10.8 22 12 C 14.6 13.2 13.2 14.6 12 22 C 10.8 14.6 9.4 13.2 2 12 C 9.4 10.8 10.8 9.4 12 2 Z" />
        </svg>
      );
  }
}
