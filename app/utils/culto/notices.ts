import type { BirthdayNotice, EventNotice, Notice, NoticeKind, PrayerNotice, ScreenItem } from "~~/lib/culto";

import { NOTICE_EVENT_ICONS, PRAYER_REASONS } from "~~/lib/culto";

import type { PageItem } from "./paginate";

import { NOTICE_ICON_BODIES } from "./notice-icons";
import { escapeHtml, textPieces } from "./screens";

/**
 * Announcements made from a template (an event, people to pray for, the
 * week's birthdays) into pieces of a text page: the same paginator as any
 * text splits them across screens when they do not fit, and the HTML
 * travels as it is to the projector, the phones and the TV. Their look is
 * in page-slide.vue (.nt-*), over the church's letter and accent.
 */

const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
const WEEKDAYS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];

/** An icon of notice-icons.ts as inline SVG; none for one it does not have. */
export function noticeIcon(name: string | undefined, className = "nt-ico"): string {
  const body = name && (NOTICE_ICON_BODIES as Record<string, string>)[name];
  return body
    ? `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`
    : "";
}

/** "2026-12-14" → a local date; null for an empty or wrong one. */
function parseDay(value: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!m)
    return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(date.getTime())
    ? null
    : date;
}

/** The calendar leaf of an event: month, day(s) and weekday(s). */
function calendar(notice: EventNotice): string {
  const start = parseDay(notice.date);
  if (!start)
    return `<div class="nt-cal nt-cal--icon">${noticeIcon(notice.icon || "calendar-event")}</div>`;
  const end = parseDay(notice.endDate);
  const range = end && end > start
    ? end
    : null;
  const month = range && range.getMonth() !== start.getMonth()
    ? `${MONTHS[start.getMonth()]}–${MONTHS[range.getMonth()]}`
    : MONTHS[start.getMonth()]!;
  const day = range
    ? `${start.getDate()}–${range.getDate()}`
    : String(start.getDate());
  const week = range
    ? `${WEEKDAYS[start.getDay()]!.slice(0, 3)} a ${WEEKDAYS[range.getDay()]!.slice(0, 3)}`
    : WEEKDAYS[start.getDay()]!;
  return `<div class="nt-cal${range
    ? " nt-cal--range"
    : ""}"><span class="nt-cal-month">${month}</span><span class="nt-cal-day">${day}</span><span class="nt-cal-week">${week}</span></div>`;
}

function whole(id: string, html: string): PageItem {
  return {
    id,
    key: id,
    html,
    keepNext: false,
    keepWhole: true,
    breakBefore: false,
    split: null,
    part: 0,
    render: () => html,
  };
}

function eventPieces(notice: EventNotice, prefix: string): PageItem[] {
  const kind = NOTICE_EVENT_ICONS.find(i => i.icon === notice.icon);
  const lines: string[] = [];
  if (kind && notice.date)
    lines.push(`<p class="nt-kind">${noticeIcon(kind.icon)}<span>${escapeHtml(kind.label)}</span></p>`);
  if (notice.time?.trim())
    lines.push(`<p class="nt-line">${noticeIcon("clock")}<span>${escapeHtml(notice.time.trim())}</span></p>`);
  if (notice.place?.trim())
    lines.push(`<p class="nt-line">${noticeIcon("map-pin")}<span>${escapeHtml(notice.place.trim())}</span></p>`);
  const card = `<div class="nt-event">${calendar(notice)}<div class="nt-info">${lines.join("")}</div></div>`;
  // The details after the card, as text: a long one goes on to the next screen.
  const detail = notice.detail?.trim()
    ? textPieces(notice.detail, `${prefix}d`).map(p => ({
        ...p,
        html: p.html.replace(/^<p/, "<p class=\"nt-detail\""),
        render: (inner: string, continued: boolean) => p.render(inner, continued).replace(/^<p( class="cont")?/, (_m, c) => `<p class="nt-detail${c
          ? " cont"
          : ""}"`),
      }))
    : [];
  return [
    whole(`${prefix}e`, card),
    ...detail,
  ];
}

/** "Ana, Luis\nMarta" → each name. */
export function splitNames(names: string): string[] {
  return names.split(/[\n,;]+/).map(n => n.trim()).filter(Boolean);
}

/** A reason's icon: its own, or the one of a usual reason of the same name. */
function reasonIcon(group: PrayerNotice["groups"][number]): string {
  if (group.icon)
    return group.icon;
  const name = group.reason.trim().toLocaleLowerCase("es");
  return PRAYER_REASONS.find(r => r.label.toLocaleLowerCase("es") === name)?.icon ?? "pray";
}

function prayerPieces(notice: PrayerNotice, prefix: string): PageItem[] {
  return notice.groups
    .map((group) => {
      const names = splitNames(group.names).map(n => `<span class="nt-name">${escapeHtml(n)}</span>`);
      if (!names.length && !group.reason.trim())
        return null;
      const head = group.reason.trim()
        ? `<p class="nt-reason">${noticeIcon(reasonIcon(group))}<span>${escapeHtml(group.reason.trim())}</span></p>`
        : "";
      const render = (inner: string, continued: boolean) => `<div class="nt-group${continued
        ? " cont"
        : ""}">${head}<p class="nt-names">${inner}</p></div>`;
      const id = `${prefix}g${group.id}`;
      return {
        id,
        key: id,
        html: render(names.join(" "), false),
        keepNext: false,
        breakBefore: false,
        split: names.length > 1
          ? names
          : null,
        part: 0,
        render,
      } satisfies PageItem;
    })
    .filter(p => p !== null);
}

/** "12-03" → "3 dic". */
function dayMonth(date: string): string {
  const m = /^(\d{2})-(\d{2})$/.exec(date);
  const month = m && MONTHS[Number(m[1]) - 1];
  return month
    ? `${Number(m[2])} ${month}`
    : "";
}

/**
 * The people in the order of their days. When they straddle the new year
 * (late December and early January), January goes after December.
 */
export function birthdayOrder(people: BirthdayNotice["people"]): BirthdayNotice["people"] {
  const month = (p: { date: string }) => Number(p.date.slice(0, 2)) || 0;
  const months = people.map(month).filter(Boolean);
  const wraps = months.length > 0 && Math.max(...months) - Math.min(...months) > 6;
  const sortKey = (p: { date: string }) => {
    const m = month(p);
    if (!m)
      return 99_99;
    return ((wraps && m <= 6)
      ? m + 12
      : m) * 100 + (Number(p.date.slice(3, 5)) || 0);
  };
  return [...people].sort((a, b) => sortKey(a) - sortKey(b));
}

function birthdayPieces(notice: BirthdayNotice, prefix: string): PageItem[] {
  return birthdayOrder(notice.people)
    .filter(p => p.name.trim())
    .map(p => whole(`${prefix}p${p.id}`, `<p class="nt-person">${noticeIcon(p.anniversary
      ? "heart"
      : "cake")}<span class="nt-pdate">${escapeHtml(dayMonth(p.date))}</span><span class="nt-pname">${escapeHtml(p.name.trim())}</span></p>`));
}

/** The pieces of an announcement's body; `prefix` keeps their ids apart. */
export function noticePieces(notice: Notice, prefix: string): PageItem[] {
  switch (notice.kind) {
    case "event":
      return eventPieces(notice, prefix);
    case "prayer":
      return prayerPieces(notice, prefix);
    case "birthdays":
      return birthdayPieces(notice, prefix);
  }
}

/** An announcement with nothing in it yet (nothing to project but its title). */
export function noticeIsEmpty(notice: Notice): boolean {
  switch (notice.kind) {
    case "event":
      return !notice.date && !notice.time?.trim() && !notice.place?.trim() && !notice.detail?.trim();
    case "prayer":
      return !notice.groups.some(g => g.names.trim());
    case "birthdays":
      return !notice.people.some(p => p.name.trim());
  }
}

let counter = 0;
function newId(): string {
  return `${Date.now().toString(36)}${(counter++).toString(36)}`;
}

/** A template's element: its label, name and an example to replace. */
export function noticeTemplate(kind: NoticeKind): Omit<ScreenItem, "id"> {
  const base = {
    kind: "screen" as const,
    moment: "notices" as const,
    layout: "text" as const,
    body: "",
    reference: "",
  };
  switch (kind) {
    case "event":
      return {
        ...base,
        eyebrow: "Anuncios",
        title: "Nombre de la actividad",
        notice: {
          kind: "event",
          icon: "calendar-event",
          date: "",
          time: "",
          place: "",
          detail: "",
        },
      };
    case "prayer":
      return {
        ...base,
        eyebrow: "Oración",
        title: "Oremos por",
        notice: {
          kind: "prayer",
          groups: [
            {
              id: newId(),
              reason: "Salud",
              names: "",
            },
            {
              id: newId(),
              reason: "Familia",
              names: "",
            },
          ],
        },
      };
    case "birthdays":
      return {
        ...base,
        eyebrow: "Anuncios",
        title: "Cumpleaños de la semana",
        notice: {
          kind: "birthdays",
          people: [
            {
              id: newId(),
              name: "",
              date: "",
            },
          ],
        },
      };
  }
}

export { newId as newNoticeRowId };

/** The announcement templates, as offered in «Anuncios». */
export const NOTICE_TEMPLATES: { kind: NoticeKind; label: string; icon: string; description: string }[] = [
  {
    kind: "event",
    label: "Evento o actividad",
    icon: "i-tabler-calendar-event",
    description: "Una reunión, un culto especial, un campamento: su día en una hoja de calendario, la hora y el lugar.",
  },
  {
    kind: "prayer",
    label: "Pedidos de oración",
    icon: "i-tabler-pray",
    description: "Nombres agrupados por motivo: salud, viaje, familia…",
  },
  {
    kind: "birthdays",
    label: "Cumpleaños y aniversarios",
    icon: "i-tabler-cake",
    description: "Los de la semana, ordenados por día.",
  },
];
