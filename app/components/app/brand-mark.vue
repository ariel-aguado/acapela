<script setup lang="ts">
// Acapela's mark: an A drawn as two beamed eighth notes. The legs are the
// stems, the crossbar is the beam and the note heads sit at the feet, so the
// letter and ♫ are one figure: two notes sung together. One colour
// (currentColor); public/logo.svg and the install icons are drawn from the
// same paths (scripts/brand-assets.mjs).
// `animated`: as it appears, the notes land, the A is drawn from one to the
// other and the beam joins them. Still with "reduce motion".
defineProps<{ animated?: boolean }>();
</script>

<template>
  <svg
    viewBox="0 0 64 64"
    :class="{ 'mark--animated': animated }"
    aria-hidden="true"
    focusable="false"
  >
    <g fill="currentColor" stroke="currentColor" transform="translate(5 -0.4)">
      <path
        class="mark__stems"
        pathLength="1"
        d="M21 48 32 12 43 48"
        fill="none"
        stroke-width="6.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        class="mark__beam"
        d="M23.6 34.5h16.8"
        fill="none"
        stroke-width="7"
      />
      <g class="mark__note">
        <ellipse
          cx="15.2"
          cy="50.5"
          rx="7.6"
          ry="5.6"
          transform="rotate(-24 15.2 50.5)"
          stroke="none"
        />
      </g>
      <g class="mark__note">
        <ellipse
          cx="37.4"
          cy="50.5"
          rx="7.6"
          ry="5.6"
          transform="rotate(-24 37.4 50.5)"
          stroke="none"
        />
      </g>
    </g>
  </svg>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  /* On a group: the ellipse is tilted about a centre of its own, which
     this origin would move. */
  .mark--animated .mark__note {
    transform-box: fill-box;
    transform-origin: center;
    animation: mark-grow 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .mark--animated .mark__stems {
    stroke-dasharray: 1;
    animation: mark-draw 0.6s 0.25s ease-out both;
  }
  .mark--animated .mark__beam {
    transform-box: fill-box;
    transform-origin: left center;
    animation: mark-join 0.35s 0.75s ease-out both;
  }
}
@keyframes mark-grow {
  from {
    scale: 0;
  }
}
/* Hidden until it starts: a round cap would leave a dot. */
@keyframes mark-draw {
  from {
    stroke-dashoffset: 1;
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
}
@keyframes mark-join {
  from {
    scale: 0 1;
  }
}
</style>
