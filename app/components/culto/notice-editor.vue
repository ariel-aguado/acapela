<script setup lang="ts">
import type { BirthdayNotice, EventNotice, Notice, PrayerNotice } from "~~/lib/culto";

import { newNoticeRowId, splitNames } from "~/utils/culto/notices";
import { NOTICE_EVENT_ICONS, PRAYER_REASONS } from "~~/lib/culto";

// The fields of an announcement made from a template: an event (its kind by
// an icon, its days, time and place), people to pray for (grouped by what
// for) or the week's birthdays. Each change goes out whole, as the notice.
const props = defineProps<{
  notice: Notice;
}>();
const emit = defineEmits<{
  (e: "update", notice: Notice): void;
}>();

// ------------------------------------------------------------ event

const event = computed(() => props.notice.kind === "event"
  ? props.notice
  : null);
function setEvent(changes: Partial<EventNotice>) {
  if (event.value) {
    emit("update", {
      ...event.value,
      ...changes,
    });
  }
}
const eventKind = computed(() => NOTICE_EVENT_ICONS.find(i => i.icon === event.value?.icon) ?? NOTICE_EVENT_ICONS[0]!);
const severalDays = ref(!!event.value?.endDate);

// ------------------------------------------------------------ prayer

const prayer = computed(() => props.notice.kind === "prayer"
  ? props.notice
  : null);
function setGroups(groups: PrayerNotice["groups"]) {
  emit("update", { kind: "prayer", groups });
}
function setGroup(id: string, changes: Partial<PrayerNotice["groups"][number]>) {
  setGroups(prayer.value!.groups.map(g => g.id === id
    ? {
        ...g,
        ...changes,
      }
    : g));
}
function addGroup(reason = "") {
  const icon = PRAYER_REASONS.find(r => r.label === reason)?.icon;
  setGroups([
    ...prayer.value!.groups,
    {
      id: newNoticeRowId(),
      reason,
      names: "",
      ...(icon
        ? { icon }
        : {}),
    },
  ]);
}
function removeGroup(id: string) {
  setGroups(prayer.value!.groups.filter(g => g.id !== id));
}
/** Usual reasons not used yet, as chips to add one with a touch. */
const freeReasons = computed(() => PRAYER_REASONS.filter(r => !prayer.value?.groups.some(g => g.reason.trim().toLocaleLowerCase("es") === r.label.toLocaleLowerCase("es"))));

// ------------------------------------------------------------ birthdays

const birthdays = computed(() => props.notice.kind === "birthdays"
  ? props.notice
  : null);
function setPeople(people: BirthdayNotice["people"]) {
  emit("update", { kind: "birthdays", people });
}
function setPerson(id: string, changes: Partial<BirthdayNotice["people"][number]>) {
  setPeople(birthdays.value!.people.map(p => p.id === id
    ? {
        ...p,
        ...changes,
      }
    : p));
}
function addPerson() {
  setPeople([
    ...birthdays.value!.people,
    {
      id: newNoticeRowId(),
      name: "",
      date: "",
    },
  ]);
}
function removePerson(id: string) {
  setPeople(birthdays.value!.people.filter(p => p.id !== id));
}
// The day is kept without its year ("mm-dd"); the picker needs one.
const year = new Date().getFullYear();
function dayValue(date: string) {
  return /^\d{2}-\d{2}$/.test(date)
    ? `${year}-${date}`
    : "";
}
function onDay(id: string, value: string) {
  setPerson(id, {
    date: /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value.slice(5)
      : "",
  });
}
</script>

<template>
  <!-- An event -->
  <div v-if="event" class="flex flex-col gap-4">
    <UFormField label="Qué es" help="Su icono en la pantalla y en el orden del culto.">
      <div class="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5" role="radiogroup" aria-label="Qué es">
        <button
          v-for="k in NOTICE_EVENT_ICONS"
          :key="k.icon"
          type="button"
          role="radio"
          :aria-checked="event.icon === k.icon"
          class="flex flex-col items-center gap-1 rounded-item px-1 py-2 text-xs ring-1 transition-colors"
          :class="event.icon === k.icon ? 'bg-primary/10 font-semibold text-highlighted ring-primary' : 'text-toned ring-default hover:bg-elevated'"
          @click="setEvent({ icon: k.icon })"
        >
          <UIcon :name="`i-tabler-${k.icon}`" class="size-5" :class="event.icon === k.icon ? 'text-primary' : ''" />
          {{ k.label }}
        </button>
      </div>
    </UFormField>
    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField :label="severalDays ? 'Desde' : 'Fecha'">
        <UInput
          type="date"
          size="lg"
          class="w-full"
          :model-value="event.date"
          @update:model-value="v => setEvent({ date: String(v ?? '') })"
        />
      </UFormField>
      <UFormField v-if="severalDays" label="Hasta">
        <UInput
          type="date"
          size="lg"
          class="w-full"
          :min="event.date || undefined"
          :model-value="event.endDate ?? ''"
          @update:model-value="v => setEvent({ endDate: String(v ?? '') })"
        />
      </UFormField>
    </div>
    <UCheckbox
      :model-value="severalDays"
      label="Dura varios días (un campamento, un retiro)"
      @update:model-value="v => { severalDays = !!v; if (!v) setEvent({ endDate: '' }) }"
    />
    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField label="Hora" help="18:00, o «Después del culto».">
        <UInput
          size="lg"
          class="w-full"
          icon="i-tabler-clock"
          :model-value="event.time ?? ''"
          @update:model-value="v => setEvent({ time: String(v ?? '') })"
        />
      </UFormField>
      <UFormField label="Lugar">
        <UInput
          size="lg"
          class="w-full"
          icon="i-tabler-map-pin"
          :model-value="event.place ?? ''"
          @update:model-value="v => setEvent({ place: String(v ?? '') })"
        />
      </UFormField>
    </div>
    <UFormField label="Detalles" help="Qué traer, a quién está dirigido… Si no cabe, sigue en otra diapositiva.">
      <UTextarea
        size="lg"
        class="w-full"
        :rows="3"
        autoresize
        :model-value="event.detail ?? ''"
        @update:model-value="v => setEvent({ detail: String(v ?? '') })"
      />
    </UFormField>
    <p class="sr-only" aria-live="polite">
      {{ eventKind.label }}
    </p>
  </div>

  <!-- People to pray for -->
  <div v-else-if="prayer" class="flex flex-col gap-3">
    <p class="text-sm text-muted">
      Un motivo por grupo y sus nombres, uno por línea o separados por comas. Si no caben, siguen en otra diapositiva.
    </p>
    <div
      v-for="g in prayer.groups"
      :key="g.id"
      class="flex flex-col gap-2 rounded-item bg-default p-3 ring-1 ring-default"
    >
      <div class="flex items-center gap-2">
        <UInput
          size="lg"
          class="min-w-0 flex-1"
          placeholder="Motivo (Salud, Viaje…)"
          icon="i-tabler-pray"
          :aria-label="`Motivo ${g.reason}`"
          :model-value="g.reason"
          @update:model-value="v => setGroup(g.id, { reason: String(v ?? ''), icon: PRAYER_REASONS.find(r => r.label === String(v ?? '').trim())?.icon })"
        />
        <UButton
          color="neutral"
          variant="ghost"
          square
          icon="i-tabler-trash"
          :aria-label="`Quitar el motivo ${g.reason}`"
          @click="removeGroup(g.id)"
        />
      </div>
      <UTextarea
        size="lg"
        class="w-full"
        :rows="2"
        autoresize
        placeholder="Nombres"
        :aria-label="`Nombres por ${g.reason}`"
        :model-value="g.names"
        @update:model-value="v => setGroup(g.id, { names: String(v ?? '') })"
      />
      <p v-if="g.names.trim()" class="text-xs text-muted">
        {{ splitNames(g.names).length === 1 ? '1 nombre' : `${splitNames(g.names).length} nombres` }}
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-sm text-muted">Añadir:</span>
      <UButton
        v-for="r in freeReasons"
        :key="r.label"
        size="sm"
        color="neutral"
        variant="outline"
        :icon="`i-tabler-${r.icon}`"
        :label="r.label"
        @click="addGroup(r.label)"
      />
      <UButton
        size="sm"
        color="neutral"
        variant="soft"
        icon="i-tabler-plus"
        label="Otro motivo"
        @click="addGroup()"
      />
    </div>
  </div>

  <!-- Birthdays and anniversaries -->
  <div v-else-if="birthdays" class="flex flex-col gap-2">
    <p class="text-sm text-muted">
      Se ordenan por día. Toca el pastel para marcar un aniversario de bodas.
    </p>
    <div
      v-for="p in birthdays.people"
      :key="p.id"
      class="flex items-center gap-2"
    >
      <UButton
        color="neutral"
        variant="soft"
        square
        size="lg"
        :icon="p.anniversary ? 'i-tabler-heart' : 'i-tabler-cake'"
        :aria-label="p.anniversary ? 'Aniversario de bodas (cambiar a cumpleaños)' : 'Cumpleaños (cambiar a aniversario)'"
        :title="p.anniversary ? 'Aniversario de bodas' : 'Cumpleaños'"
        @click="setPerson(p.id, { anniversary: !p.anniversary })"
      />
      <UInput
        size="lg"
        class="min-w-0 flex-1"
        placeholder="Nombre"
        aria-label="Nombre"
        :model-value="p.name"
        @update:model-value="v => setPerson(p.id, { name: String(v ?? '') })"
      />
      <UInput
        type="date"
        size="lg"
        class="w-40 shrink-0"
        aria-label="Día"
        :model-value="dayValue(p.date)"
        @update:model-value="v => onDay(p.id, String(v ?? ''))"
      />
      <UButton
        color="neutral"
        variant="ghost"
        square
        icon="i-tabler-trash"
        :aria-label="`Quitar a ${p.name || 'esta persona'}`"
        @click="removePerson(p.id)"
      />
    </div>
    <UButton
      class="self-start"
      size="sm"
      color="neutral"
      variant="soft"
      icon="i-tabler-plus"
      label="Añadir persona"
      @click="addPerson"
    />
  </div>
</template>
