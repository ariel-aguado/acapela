<script lang="ts" setup>
import type { ScreenMessage } from "~~/lib/culto";

import { MESSAGE_ICONS, messageLabel } from "~/utils/culto/message-look";
import { MESSAGE_KIND_LABELS } from "~~/lib/culto";

// A message in the order of the service: a thin line under the element it
// comes with (or in «Mensajes», without one), with no number nor picture. It
// goes over the slides, so it is not one more to go through.
defineProps<{
  message: ScreenMessage;
  /** When it comes, or how it is: «al empezar», «ya salió», «0:08». */
  note: string;
  /** What pressing it does: «Editar», «Mostrar ahora»… */
  action: string;
  onAir?: boolean;
  /** On a phone: a finger slides it to the left to take it out, as the elements. */
  swipe?: boolean;
}>();
const emit = defineEmits<{
  choose: [];
  remove: [];
}>();
</script>

<template>
  <CultoSwipeRow
    :label="messageLabel(message)"
    action="Eliminar el mensaje"
    thin
    :disabled="!swipe"
    @remove="emit('remove')"
  >
    <div
      class="order-message relative flex items-center rounded-item transition-colors"
      :class="onAir ? 'bg-error/10' : 'hover:bg-elevated'"
      :data-order-message="message.id"
      :data-on-air="onAir ? '' : undefined"
    >
      <button
        type="button"
        class="flex min-h-9 min-w-0 flex-1 items-center gap-2 py-1 ps-5 pe-2 text-start text-xs lg:min-h-8"
        :title="`${action}: ${messageLabel(message)}`"
        :aria-label="`${action}: ${MESSAGE_KIND_LABELS[message.kind]}, ${messageLabel(message)}${note ? `, ${note}` : ''}`"
        @click="emit('choose')"
      >
        <UIcon
          :name="MESSAGE_ICONS[message.kind]"
          class="size-4 shrink-0"
          :class="onAir ? 'text-error' : 'text-primary'"
          aria-hidden="true"
        />
        <span class="min-w-0 truncate font-medium text-highlighted">{{ messageLabel(message) }}</span>
        <span
          v-if="note"
          class="ms-auto shrink-0 tabular-nums"
          :class="onAir ? 'font-bold text-error' : 'text-muted'"
          data-message-note
        >{{ note }}</span>
      </button>
      <UButton
        v-if="!swipe"
        color="neutral"
        variant="outline"
        size="xs"
        square
        icon="i-tabler-trash"
        class="order-message__remove shrink-0"
        :aria-label="`Eliminar el mensaje: ${messageLabel(message)}`"
        title="Eliminar el mensaje"
        data-message-trash
        @click="emit('remove')"
      />
    </div>
  </CultoSwipeRow>
</template>

<style scoped>
/* As the elements' own: with the mouse over its line or the keyboard on it,
   over its end; on touch, always, in a place of its own. */
.order-message__remove {
  margin-inline: 0.25rem 0.375rem;
}
@media (hover: hover) {
  .order-message__remove {
    position: absolute;
    inset-inline-end: 0;
  }
  .order-message:not(:hover) .order-message__remove:not(:focus-visible) {
    opacity: 0;
  }
}
</style>
