import type { CategoryIconName, MenuTheme } from "@/lib/menu-theme";

export function MenuArt({ theme }: { theme: MenuTheme }) {
  return (
    <svg viewBox="0 0 200 180" className="h-full w-full overflow-visible" aria-hidden="true">
      {theme.kind === "hot-coffee" && <HotCoffee theme={theme} />}
      {theme.kind === "iced-coffee" && <IcedCoffee theme={theme} />}
      {theme.kind === "matcha" && <Matcha theme={theme} />}
      {theme.kind === "chocolate" && <Chocolate theme={theme} />}
      {theme.kind === "tea" && <Tea theme={theme} />}
      {theme.kind === "croissant" && <Croissant theme={theme} />}
      {theme.kind === "pain-au-chocolat" && <PainAuChocolat theme={theme} />}
      {theme.kind === "cake" && <BananaCake theme={theme} />}
      {theme.kind === "toast" && <Toast theme={theme} />}
    </svg>
  );
}

function SplashBehind({ theme }: { theme: MenuTheme }) {
  return (
    <>
      <path
        d="M52 139c-10-4-21 2-22 11-1 7 5 12 12 10 3 10 15 15 25 9 8 11 25 13 35 3 10 6 24 2 27-8 10 2 21-4 20-14-1-8-11-12-19-8-2-7-11-11-19-7-8-10-24-9-31 2-8-5-19-4-24 3-1 1-2 3-4 1Z"
        fill={theme.liquid}
        opacity="0.82"
      />
      <circle cx="34" cy="120" r="4" fill={theme.liquid} />
      <circle cx="26" cy="106" r="2.3" fill={theme.liquid} />
      <circle cx="168" cy="112" r="3.6" fill={theme.liquid} />
      <circle cx="177" cy="136" r="2.3" fill={theme.liquid} />
    </>
  );
}

function SplashFront({ theme }: { theme: MenuTheme }) {
  return (
    <>
      <path
        d="M50 148c10-8 22-5 27 3 6-13 22-16 33-8 10-10 27-8 34 2 7-8 21-9 29 0 5 5 5 11 0 15-12 7-29 9-44 7-18 3-40 1-54-3-10-2-19-7-25-16Z"
        fill={theme.liquid}
      />
      <path
        d="M63 147c10-7 20-3 25 3M115 147c10-7 21-3 27 3"
        fill="none"
        stroke={theme.liquidLight}
        strokeOpacity="0.38"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="44" cy="163" r="3" fill={theme.liquid} />
      <circle cx="159" cy="162" r="2.6" fill={theme.liquid} />
    </>
  );
}

function Beans({ theme }: { theme: MenuTheme }) {
  return (
    <g fill={theme.accent}>
      <g transform="rotate(-24 39 158)">
        <ellipse cx="39" cy="158" rx="6.5" ry="4.2" />
        <path d="M34 158c3-1.4 7-1.4 10 0" stroke={theme.liquidLight} strokeOpacity=".5" strokeWidth="1" fill="none" />
      </g>
      <g transform="rotate(18 165 155)">
        <ellipse cx="165" cy="155" rx="6" ry="3.8" />
        <path d="M160 155c3-1.2 6-1.2 9 0" stroke={theme.liquidLight} strokeOpacity=".5" strokeWidth="1" fill="none" />
      </g>
    </g>
  );
}

function HotCoffee({ theme }: { theme: MenuTheme }) {
  return (
    <g>
      <ellipse cx="100" cy="163" rx="58" ry="8" fill={theme.accent} opacity="0.14" />
      <SplashBehind theme={theme} />
      <path d="M69 57h62l-7 78c-.6 7-6.1 12-13 12H89c-6.9 0-12.4-5-13-12l-7-78Z" fill={theme.cup} />
      <path d="M79 66l4.5 66" stroke="#fff" strokeOpacity=".13" strokeWidth="5" strokeLinecap="round" />
      <circle cx="100" cy="97" r="20" fill={theme.liquidLight} />
      <circle cx="100" cy="97" r="16" fill="none" stroke={theme.accent} strokeOpacity=".35" strokeWidth="1.2" />
      <path
        d="M91 95h13v6a4 4 0 0 1-4 4h-5a4 4 0 0 1-4-4v-6Z"
        fill="none"
        stroke={theme.accent}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M104 97h2.2a2.4 2.4 0 0 1 0 4.8H104" fill="none" stroke={theme.accent} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M95 91c1-1.5 2-1.5 3 0M100 90c1-1.5 2-1.5 3 0" fill="none" stroke={theme.accent} strokeWidth="1.4" strokeLinecap="round" />
      <rect x="62" y="47" width="76" height="11" rx="5.5" fill={theme.cup} />
      <rect x="71" y="37" width="58" height="12" rx="6" fill={theme.cup} />
      <path d="M75 47h50" stroke="#fff" strokeOpacity=".15" strokeWidth="1.6" strokeLinecap="round" />
      <SplashFront theme={theme} />
      <Beans theme={theme} />
    </g>
  );
}

function GlassOutline({ theme }: { theme: MenuTheme }) {
  return (
    <>
      <path
        d="M64 54h72l-8 96c-.5 6-5.5 10-11.5 10H83.5c-6 0-11-4-11.5-10l-8-96Z"
        fill="#fff"
        fillOpacity=".24"
        stroke="#fff"
        strokeOpacity=".6"
        strokeWidth="2"
      />
      <ellipse cx="100" cy="54" rx="36" ry="7" fill="#fff" fillOpacity=".22" stroke="#fff" strokeOpacity=".68" strokeWidth="2" />
      <path d="M77 67l5 68" stroke="#fff" strokeOpacity=".4" strokeWidth="4" strokeLinecap="round" />
      <path d="M60 62l-3 24" stroke={`${theme.accent}55`} strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

function IceCubes() {
  return (
    <g fill="#fff" fillOpacity=".28" stroke="#fff" strokeOpacity=".26" strokeWidth="1.2">
      <rect x="76" y="86" width="15" height="15" rx="4" transform="rotate(-14 76 86)" />
      <rect x="111" y="92" width="14" height="14" rx="4" transform="rotate(12 111 92)" />
      <rect x="92" y="108" width="13" height="13" rx="4" transform="rotate(-8 92 108)" />
    </g>
  );
}

function IcedCoffee({ theme }: { theme: MenuTheme }) {
  return (
    <g>
      <ellipse cx="100" cy="164" rx="48" ry="7" fill={theme.accent} opacity="0.14" />
      <SplashBehind theme={theme} />
      <path d="M127 34l-13 52" stroke={theme.accent} strokeWidth="7" strokeLinecap="round" />
      <path d="M125 35l-12 48" stroke="#fff" strokeOpacity=".28" strokeWidth="1.6" strokeLinecap="round" />
      <GlassOutline theme={theme} />
      <path d="M72 78h56l-7 70c-.3 4-3.5 7-7.5 7H86.5c-4 0-7.2-3-7.5-7l-7-70Z" fill={theme.liquid} />
      <path d="M76 124h48l-3.5 25c-.2 4-3.5 6-7.5 6H87c-4 0-7.3-2-7.5-6l-3.5-25Z" fill={theme.liquidLight} opacity="0.78" />
      <ellipse cx="100" cy="78" rx="28" ry="6.5" fill={theme.liquidLight} />
      <path d="M78 88c8 8 15-4 23 2s15-5 22 1" fill="none" stroke={theme.liquidLight} strokeWidth="3.5" strokeLinecap="round" opacity="0.65" />
      <IceCubes />
      <SplashFront theme={theme} />
    </g>
  );
}

function Matcha({ theme }: { theme: MenuTheme }) {
  return (
    <g>
      <ellipse cx="100" cy="164" rx="48" ry="7" fill={theme.accent} opacity="0.14" />
      <SplashBehind theme={theme} />
      <path d="M126 33l-12 50" stroke={theme.accent} strokeWidth="7" strokeLinecap="round" />
      <GlassOutline theme={theme} />
      <path d="M72 78h56l-7 70c-.3 4-3.5 7-7.5 7H86.5c-4 0-7.2-3-7.5-7l-7-70Z" fill={theme.liquid} />
      <ellipse cx="100" cy="78" rx="28" ry="6.5" fill={theme.liquidLight} />
      <path d="M78 90c8 8 15-4 23 2s15-5 22 1" fill="none" stroke={theme.liquidLight} strokeWidth="3.5" strokeLinecap="round" opacity="0.72" />
      <IceCubes />
      <path d="M77 63c0-10 10-18 23-18s23 8 23 18c0 9-10 14-23 14S77 72 77 63Z" fill={theme.liquidLight} />
      <path d="M86 57c6-7 20-7 28 0" fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth="2.4" strokeLinecap="round" />
      <g fill={theme.accent}>
        <circle cx="91" cy="52" r="1.7" />
        <circle cx="103" cy="48" r="1.5" />
        <circle cx="113" cy="54" r="1.8" />
        <circle cx="99" cy="57" r="1.2" />
      </g>
      <path d="M109 44c7-8 16-10 24-8-4 8-12 13-22 12" fill={theme.accent} opacity="0.92" />
      <path d="M110 47c6-5 12-7 18-8" fill="none" stroke={theme.liquidLight} strokeOpacity=".65" strokeWidth="1.5" strokeLinecap="round" />
      <SplashFront theme={theme} />
    </g>
  );
}

function Chocolate({ theme }: { theme: MenuTheme }) {
  return (
    <g>
      <ellipse cx="100" cy="164" rx="48" ry="7" fill={theme.accent} opacity="0.14" />
      <SplashBehind theme={theme} />
      <GlassOutline theme={theme} />
      <path d="M72 78h56l-7 70c-.3 4-3.5 7-7.5 7H86.5c-4 0-7.2-3-7.5-7l-7-70Z" fill={theme.liquid} />
      <ellipse cx="100" cy="78" rx="28" ry="6.5" fill={theme.liquidLight} />
      <IceCubes />
      <path d="M77 63c0-10 10-18 23-18s23 8 23 18c0 9-10 14-23 14S77 72 77 63Z" fill={theme.liquidLight} />
      <path d="M84 58c7-8 23-8 30 0M90 50c6-5 14-5 20 0" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="2" strokeLinecap="round" />
      <path d="M86 60c8 5 19 5 27 0" fill="none" stroke={theme.accent} strokeWidth="3" strokeLinecap="round" opacity="0.85" />
      <g transform="rotate(14 118 44)">
        <rect x="107" y="33" width="21" height="23" rx="4" fill={theme.accent} />
        <path d="M112 36v17M118 36v17M124 36v17" stroke={theme.liquidLight} strokeOpacity=".35" strokeWidth="1.3" />
      </g>
      <SplashFront theme={theme} />
    </g>
  );
}

function Tea({ theme }: { theme: MenuTheme }) {
  const isLemon = theme.variant === "lemon";
  const isLychee = theme.variant === "lychee";
  return (
    <g>
      <ellipse cx="100" cy="164" rx="48" ry="7" fill={theme.accent} opacity="0.14" />
      <SplashBehind theme={theme} />
      <path d="M127 34l-13 52" stroke={theme.accent} strokeWidth="7" strokeLinecap="round" />
      <GlassOutline theme={theme} />
      <path d="M72 78h56l-7 70c-.3 4-3.5 7-7.5 7H86.5c-4 0-7.2-3-7.5-7l-7-70Z" fill={theme.liquid} fillOpacity="0.9" />
      <ellipse cx="100" cy="78" rx="28" ry="6.5" fill={theme.liquidLight} />
      <path d="M78 91c8 8 15-4 23 2s15-5 22 1" fill="none" stroke={theme.liquidLight} strokeWidth="3.5" strokeLinecap="round" opacity="0.7" />
      <IceCubes />
      {isLemon && (
        <g transform="rotate(18 139 59)">
          <circle cx="139" cy="59" r="20" fill={theme.liquidLight} stroke={theme.accent} strokeWidth="3" />
          <circle cx="139" cy="59" r="14" fill="none" stroke={theme.accent} strokeOpacity=".45" strokeWidth="1.5" />
          <path d="M139 41v36M121 59h36M126 46l26 26M152 46l-26 26" stroke={theme.accent} strokeOpacity=".4" strokeWidth="1.4" />
        </g>
      )}
      {isLychee && (
        <g>
          <path d="M126 32c3 11 2 20-2 27" fill="none" stroke={theme.accent} strokeWidth="2" strokeLinecap="round" />
          <circle cx="120" cy="62" r="11" fill={theme.liquidLight} stroke={theme.accent} strokeOpacity=".45" strokeWidth="2" />
          <circle cx="137" cy="55" r="9" fill={theme.liquidLight} stroke={theme.accent} strokeOpacity=".45" strokeWidth="2" />
          <circle cx="130" cy="42" r="8" fill={theme.liquidLight} stroke={theme.accent} strokeOpacity=".45" strokeWidth="2" />
          <path d="M115 58c3-2 7-2 10 0M133 51c2.5-1.6 5.5-1.6 8 0" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
      {!isLemon && !isLychee && (
        <path d="M116 43c7-6 15-7 21-5-4 7-10 11-19 10" fill={theme.accent} />
      )}
      <SplashFront theme={theme} />
    </g>
  );
}

function Croissant({ theme }: { theme: MenuTheme }) {
  return (
    <g>
      <ellipse cx="100" cy="157" rx="58" ry="8" fill={theme.accent} opacity="0.13" />
      <g transform="rotate(-7 100 110)">
        <path
          d="M32 128c-3-24 8-47 29-58 7 13 7 30 1 44-4 10-13 17-21 18-5 1-8-1-9-4Z"
          fill={theme.liquid}
        />
        <path
          d="M168 128c3-24-8-47-29-58-7 13-7 30-1 44 4 10 13 17 21 18 5 1 8-1 9-4Z"
          fill={theme.liquid}
        />
        <ellipse cx="100" cy="108" rx="49" ry="38" fill={theme.liquid} />
        <g fill="none" stroke={theme.accent} strokeOpacity=".4" strokeWidth="3" strokeLinecap="round">
          <path d="M72 77c6 15 5 37-3 54" />
          <path d="M88 70c5 17 4 40-4 60" />
          <path d="M108 70c4 18 3 41-4 60" />
          <path d="M124 76c3 15 1 34-5 47" />
        </g>
        <path d="M61 100c4-18 19-31 39-35" fill="none" stroke={theme.liquidLight} strokeWidth="8" strokeLinecap="round" opacity="0.86" />
        <path d="M131 86c7 8 10 18 10 28" fill="none" stroke={theme.liquidLight} strokeWidth="5" strokeLinecap="round" opacity="0.42" />
      </g>
      <g fill={theme.accent} opacity="0.85">
        <circle cx="47" cy="143" r="1.8" />
        <circle cx="152" cy="146" r="1.5" />
        <circle cx="134" cy="150" r="1.2" />
      </g>
    </g>
  );
}

function PainAuChocolat({ theme }: { theme: MenuTheme }) {
  return (
    <g>
      <ellipse cx="100" cy="157" rx="56" ry="8" fill={theme.accent} opacity="0.13" />
      <g transform="rotate(-6 100 110)">
        <rect x="48" y="77" width="104" height="71" rx="20" fill={theme.liquid} />
        <rect x="57" y="85" width="86" height="55" rx="14" fill="none" stroke={theme.liquidLight} strokeOpacity=".55" strokeWidth="2.5" />
        <g fill="none" stroke={theme.accent} strokeOpacity=".4" strokeWidth="2.6" strokeLinecap="round">
          <path d="M70 86c7 15 7 38 0 53" />
          <path d="M130 86c-7 15-7 38 0 53" />
        </g>
        <rect x="86" y="95" width="28" height="35" rx="7" fill={theme.accent} />
        <path d="M92 100v25M100 99v27M108 100v25" stroke={theme.liquidLight} strokeOpacity=".3" strokeWidth="1.6" />
        <path d="M63 94c11-7 24-7 35 0" fill="none" stroke={theme.liquidLight} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
        <path d="M112 137c10-3 21-6 28-12" fill="none" stroke={theme.liquidLight} strokeWidth="4" strokeLinecap="round" opacity="0.38" />
      </g>
    </g>
  );
}

function BananaCake({ theme }: { theme: MenuTheme }) {
  return (
    <g>
      <ellipse cx="100" cy="159" rx="58" ry="8" fill={theme.accent} opacity="0.13" />
      <ellipse cx="100" cy="144" rx="52" ry="10" fill="#fff" fillOpacity=".38" />
      <path d="M56 136V98c0-15 16-25 44-25s44 10 44 25v38c0 10-19 17-44 17s-44-7-44-17Z" fill={theme.liquid} />
      <ellipse cx="100" cy="97" rx="44" ry="18" fill={theme.liquidLight} />
      <path d="M57 108c8 9 20 14 43 14s35-5 43-14" fill="none" stroke={theme.liquidLight} strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" />
      <g>
        <circle cx="82" cy="96" r="10" fill="#f8e7b2" stroke={theme.accent} strokeOpacity=".55" strokeWidth="2" />
        <circle cx="82" cy="96" r="4.5" fill={theme.accent} opacity="0.35" />
        <circle cx="108" cy="92" r="10" fill="#f8e7b2" stroke={theme.accent} strokeOpacity=".55" strokeWidth="2" />
        <circle cx="108" cy="92" r="4.5" fill={theme.accent} opacity="0.35" />
        <circle cx="123" cy="102" r="8" fill="#f8e7b2" stroke={theme.accent} strokeOpacity=".55" strokeWidth="2" />
      </g>
      <path d="M59 124c10 8 23 12 41 12s31-4 41-12" fill="none" stroke={theme.accent} strokeOpacity=".24" strokeWidth="3" strokeLinecap="round" />
      <g fill={theme.accent}>
        <circle cx="50" cy="140" r="1.6" />
        <circle cx="150" cy="137" r="1.3" />
        <circle cx="124" cy="148" r="1.1" />
      </g>
    </g>
  );
}

function Toast({ theme }: { theme: MenuTheme }) {
  return (
    <g>
      <ellipse cx="100" cy="160" rx="58" ry="8" fill={theme.accent} opacity="0.13" />
      <g transform="rotate(-5 100 110)">
        <path
          d="M51 86c0-11 8-19 19-19h60c11 0 19 8 19 19v52c0 12-8 20-19 20H70c-11 0-19-8-19-20V86Z"
          fill={theme.accent}
        />
        <path
          d="M60 89c0-7 5-12 12-12h56c7 0 12 5 12 12v48c0 8-5 14-12 14H72c-7 0-12-6-12-14V89Z"
          fill={theme.liquid}
        />
        <path d="M72 94c10-3 18 5 28 1s18 3 28-1" fill="none" stroke={theme.liquidLight} strokeWidth="6" strokeLinecap="round" opacity="0.8" />
        <path d="M70 112c10 8 22-6 32 1s20-7 29 0 10 0 15-2" fill="none" stroke={theme.accent} strokeWidth="5" strokeLinecap="round" />
        <path d="M72 127c9-2 17 4 27 0s20 4 30 0" fill="none" stroke={theme.liquidLight} strokeWidth="4" strokeLinecap="round" opacity="0.58" />
        <g fill={theme.liquidLight} opacity="0.9">
          <rect x="80" y="100" width="7" height="7" rx="2" />
          <rect x="104" y="119" width="6" height="6" rx="2" />
          <rect x="119" y="95" width="5" height="5" rx="1.5" />
        </g>
      </g>
    </g>
  );
}

export function CategoryGlyph({
  icon,
  className = "h-5 w-5",
}: {
  icon: CategoryIconName;
  className?: string;
}) {
  if (icon === "coffee") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z" />
        <path d="M16 10h2a3 3 0 0 1 0 6h-2" />
        <path d="M8 3v2M12 3v2M16 3v2" />
      </svg>
    );
  }

  if (icon === "iced") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M6 8h12l-1.4 11a2 2 0 0 1-2 1.7h-5.2a2 2 0 0 1-2-1.7L6 8Z" />
        <path d="M7.5 13h9M13.5 3l-2 7" />
        <path d="M10 16.5h4" opacity=".55" />
      </svg>
    );
  }

  if (icon === "pastry") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M3.5 14.5C4 8.8 8 5 12.5 5c4.2 0 7.3 2.8 8 7.2-1.7-.8-3.2-.4-4.2.9-1.4-.7-2.9-.5-3.9.6-1.5-.8-3.1-.6-4.2.5-1.5-.6-3-.3-4.7 1.1Z" />
        <path d="M9 7.2c.4 2.2.2 4.5-.6 6.7M13 6.6c.5 2.4.3 4.8-.6 7M16.6 7.8c.6 1.7.6 3.5 0 5.2" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="2" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" />
    </svg>
  );
}
