import type { Background, CultoItem, Look, ProjectionTheme, TitleCorner } from "~~/lib/culto";

import { galleryUrl, isLightGallery } from "~/utils/culto/backgrounds";
import { PROJECTION_FONTS } from "~~/lib/culto";

/** Relative luminance of a #rrggbb colour (0 black – 1 white). */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m)
    return 0;
  const [r, g, b] = m.slice(1).map((h) => {
    const c = Number.parseInt(h, 16) / 255;
    return c <= 0.03928
      ? c / 12.92
      : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The look of an element's screens: its own background or the theme's. */
export function resolveLook(theme: ProjectionTheme, item?: Pick<CultoItem, "background"> & { titleCorner?: TitleCorner }): Look {
  const background: Background = item?.background ?? theme.background;
  const darkText = (background.kind === "color" && luminance(background.color) > 0.45)
    || (background.kind === "gallery" && isLightGallery(background.id));
  // A light accent on a light background would not be read.
  const accent = darkText && luminance(theme.accent) > 0.6
    ? "#1b1a22"
    : theme.accent;
  const font = PROJECTION_FONTS.find(f => f.id === theme.font)?.css ?? PROJECTION_FONTS[0]!.css;
  return {
    background,
    accent,
    font,
    darkText,
    // A hymn may have its own corner.
    titleCorner: item?.titleCorner ?? theme.titleCorner,
  };
}

/**
 * CSS variables for a look, read by the slide components. `imageUrl` is the
 * background image already resolved (object URLs are per page).
 */
export function lookVars(look: Look | undefined, imageUrl: string | null): Record<string, string> {
  if (!look)
    return {};
  const vars: Record<string, string> = {
    "--proj-font": look.font,
    "--proj-accent": look.accent,
  };
  if (look.background.kind === "color") {
    vars["--proj-bg"] = look.background.color;
  }
  else if (look.background.kind === "gallery") {
    // Already calm in the middle: a lighter veil than a photo needs (a
    // light one on the light pictures, under dark text).
    const veil = isLightGallery(look.background.id)
      ? "rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.2)"
      : "rgba(0, 0, 0, 0.12), rgba(0, 0, 0, 0.22)";
    vars["--proj-bg"] = `linear-gradient(${veil}), url("${galleryUrl(look.background.id)}") center / cover no-repeat`;
  }
  else if (look.background.kind === "image") {
    vars["--proj-bg"] = imageUrl
      ? `linear-gradient(rgba(0, 0, 0, 0.35), rgba(0, 0, 0, 0.45)), url("${imageUrl}") center / cover no-repeat`
      : "#111";
  }
  // Under the cards of a slide: calms the picture without hiding it.
  vars["--proj-panel"] = look.darkText
    ? "rgba(255, 255, 255, 0.66)"
    : "rgba(14, 12, 22, 0.42)";
  if (look.darkText) {
    vars["--proj-fg"] = "#1b1a22";
    vars["--proj-shadow"] = "none";
    // What is read aloud, in colour (gold on the dark ones, see main.css).
    vars["--proj-read"] = "#a8480a";
  }
  return vars;
}
