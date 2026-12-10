export function formatRuntime(min: number) {
  const h = Math.floor(min / 60);
  return h ? `${h}h ${min % 60}m` : `${min}m`;
}

// "2024", or "" when the release date isn't known.
export const releaseYear = (iso: string | null) => iso?.slice(0, 4) ?? "";

export function formatDate(iso: string | null) {
  if (!iso) return "date to be announced";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
