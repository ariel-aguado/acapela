/**
 * "Abrir el himnario": the hymn they were on. With no songbook chosen yet,
 * the reader itself asks which one (AppSongbookSelector).
 */
export function useOpenHymnal() {
  const songStore = useSongStore();
  const { songId, currentSong } = storeToRefs(songStore);
  const { currentId } = storeToRefs(useSongbookStore());

  function openHymnal() {
    if (currentId.value && currentSong.value)
      songStore.navigateToSong(Number(songId.value) || 1);
    else
      navigateTo("/cantar");
  }
  return { openHymnal };
}
