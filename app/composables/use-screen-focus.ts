/**
 * A screen of an element that the editor asks the preview to show (the
 * first one of the Markdown slide where the cursor is).
 */
export function useScreenFocus() {
  return useState<{ itemId: string; key: string } | null>("culto-screen-focus", () => null);
}
