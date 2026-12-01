import { mediaUrl } from "~/utils/culto/media";

// The church on this device: its name and logo (the projection theme), what
// the editor shows beside the service and Ajustes keeps in its own place.
// While both are empty the editor invites, once, to fill them in (NN/g:
// good defaults and an optional prompt in context, not a forced wizard);
// «Ahora no» is kept on this device.
export function useChurch() {
  const culto = useCultoStore();
  const { theme } = storeToRefs(culto);

  const name = computed(() => theme.value.churchName.trim());
  const logoUrl = ref<string | null>(null);
  watchEffect(async () => {
    const id = theme.value.logoId;
    logoUrl.value = id
      ? await mediaUrl(id)
      : null;
  });
  /** Neither a name nor a logo yet. */
  const blank = computed(() => !name.value && !theme.value.logoId);

  const inviteDismissed = useLocalStorage("churchInviteDismissed", false);
  const invite = computed(() => blank.value && !inviteDismissed.value);

  return {
    name,
    logoUrl,
    blank,
    invite,
    dismissInvite: () => {
      inviteDismissed.value = true;
    },
  };
}
