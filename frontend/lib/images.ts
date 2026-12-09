// TMDb image URLs are built from three parts: base URL + size + file path.
// e.g. https://image.tmdb.org/t/p/w342/1E5baAaEse26fej7uHcjOgEE2t2.jpg
//
// Posters are 2:3 portrait. Backdrops are 16:9 landscape.
// Sizes come from TMDb's /configuration endpoint:
//   poster_sizes:   w92 w154 w185 w342 w500 w780 original
//   backdrop_sizes: w300 w780 w1280 original
//   logo_sizes:     w45 w92 w154 w185 w300 w500 original (logos are transparent PNGs, any shape)

const BASE = "https://image.tmdb.org/t/p/";

export type PosterSize = "w185" | "w342" | "w500" | "w780";
export type BackdropSize = "w300" | "w780" | "w1280" | "original"; // original: full size, for big screens
export type LogoSize = "w92" | "w154" | "w300" | "w500"; // w92/w154: streaming-service logos (square)

export function tmdbImage(path: string | null, size: PosterSize | BackdropSize | LogoSize): string | null {
  return path ? `${BASE}${size}${path}` : null;
}
