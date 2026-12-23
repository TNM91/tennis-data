"use client";

import Image from "next/image";

type TiqLoaderProps = {
  label?: string;
  size?: "sm" | "md" | "lg";
};

const sizeMap: Record<NonNullable<TiqLoaderProps["size"]>, {
  wrap: string;
  icon: number;
}> = {
  sm: { wrap: "h-14 w-14", icon: 54 },
  md: { wrap: "h-24 w-24", icon: 92 },
  lg: { wrap: "h-32 w-32", icon: 124 },
};

export default function TiqLoader({
  label = "Loading TenAceIQ...",
  size = "md",
}: TiqLoaderProps) {
  const config = sizeMap[size];
  // Reserve the same space around the tile in both loading shells.
  const visibleIconSize = Math.round(config.icon * 0.9)

  return (
    <div className="flex flex-col items-center justify-center gap-4 py-10">
      <div
        className={`relative grid place-items-center ${config.wrap}`}
        role="status"
        aria-label={label || "Loading"}
      >
        <Image
          src="/brand/web/header-iq-compact.png?v=20261222-b2-v3"
          alt=""
          width={512}
          height={512}
          priority
          style={{
            width: visibleIconSize,
            height: visibleIconSize,
            objectFit: "contain",
          }}
        />
      </div>

      {label ? (
        <p
          className="text-center text-xs font-semibold uppercase"
          style={{ color: 'var(--shell-copy-muted)', letterSpacing: '0.12em' }}
        >
          {label}
        </p>
      ) : null}
    </div>
  );
}
