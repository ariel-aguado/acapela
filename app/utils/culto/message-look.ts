import type { MessageKind, ScreenMessage } from "~~/lib/culto";

import { MESSAGE_KIND_LABELS } from "~~/lib/culto";

// How each kind of message is recognised, the same wherever it is offered,
// listed or written: its icon, and its colour among what can be added.
export const MESSAGE_ICONS: Record<MessageKind, string> = {
  alert: "i-tabler-alert-triangle",
  notice: "i-tabler-speakerphone",
  notification: "i-tabler-bell",
  congrats: "i-tabler-confetti",
  welcome: "i-tabler-heart-handshake",
  prayer: "i-tabler-pray",
  countdown: "i-tabler-clock",
  ticker: "i-tabler-news",
};
export const MESSAGE_TINTS: Record<MessageKind, string> = {
  alert: "wine",
  notice: "blue",
  notification: "amber",
  congrats: "pink",
  welcome: "lime",
  prayer: "sky",
  countdown: "indigo",
  ticker: "orange",
};
export const MESSAGE_KINDS = Object.keys(MESSAGE_KIND_LABELS) as MessageKind[];

export function messageLabel(m: ScreenMessage) {
  return m.kind === "countdown"
    ? `${m.title || MESSAGE_KIND_LABELS.countdown} · ${Math.round(m.duration / 60)} min`
    : [m.title, m.text].filter(Boolean).join(" · ") || MESSAGE_KIND_LABELS[m.kind];
}

/** When it comes, in the order: under its element, so without naming it. */
export function messageWhen({ trigger }: ScreenMessage) {
  if (!trigger)
    return "";
  const at = trigger.delay
    ? `a los ${trigger.delay} s`
    : "al empezar";
  return trigger.repeat
    ? `cada vez, ${at}`
    : at;
}

/** The messages by the element that brings them; loose: without one (or it is gone). */
export function messagesInOrder(messages: ScreenMessage[], itemIds: string[]) {
  const byItem: Record<string, ScreenMessage[]> = {};
  const loose: ScreenMessage[] = [];
  for (const m of messages) {
    if (m.trigger && itemIds.includes(m.trigger.itemId))
      (byItem[m.trigger.itemId] ??= []).push(m);
    else
      loose.push(m);
  }
  return { byItem, loose };
}
