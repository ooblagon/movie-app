"use client";

import { Star } from "lucide-react";
import { useState } from "react";

type Props = {
  value: number | null; // the user's rating, 1–5
  onChange: (value: number | null) => void; // null = rating removed
  size?: "sm" | "md";
  label: string; // movie title, for screen readers
};

// The user's own rating. Hover previews, click sets, clicking the current star clears it.
export function StarRating({ value, onChange, size = "sm", label }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  const px = size === "sm" ? 15 : 22;

  return (
    <div
      role="group"
      aria-label={`Your rating for ${label}`}
      className="flex items-center"
      onMouseLeave={() => setHover(null)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={value === n ? `Remove your ${n}-star rating` : `Rate ${n} star${n > 1 ? "s" : ""}`}
          aria-pressed={value === n}
          title={value === n ? "Remove rating" : `${n} star${n > 1 ? "s" : ""}`}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(value === n ? null : n)}
          className="p-0.5"
        >
          <Star
            size={px}
            className={n <= shown ? "fill-star text-star" : "text-white/25"}
            strokeWidth={1.75}
          />
        </button>
      ))}
    </div>
  );
}
