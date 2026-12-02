"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { clsx } from "@/lib/cn";

export function Avatar({
  src,
  name,
  size = 40,
  className,
  ring = false,
}: {
  src?: string | null;
  name: string;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // A photo can fail before React is listening for onError; catch that too.
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setBroken(true);
  }, [src]);
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <span
      className={clsx(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-container text-on-primary font-bold",
        ring && "ring-2 ring-secondary ring-offset-2 ring-offset-background",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      role="img"
      aria-label={name}
    >
      {/* Initials sit underneath, so a photo that fails to load shows them instead of clipped alt text. */}
      <span aria-hidden="true">{initials}</span>
      {src && !broken && (
        <img
          src={src}
          alt=""
          ref={img}
          onError={() => setBroken(true)}
          width={size}
          height={size}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  );
}
