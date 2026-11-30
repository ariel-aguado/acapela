<script setup lang="ts">
// The phone as the console and the TV showing only the projection (home
// and /android): decoration, the words around it say the same.
withDefaults(defineProps<{ verse?: string; reference?: string }>(), {
  verse: "Dios es nuestro amparo y fortaleza, nuestro pronto auxilio en las tribulaciones.",
  reference: "Salmos 46:1",
});
</script>

<template>
  <div class="hero-art" aria-hidden="true">
    <div class="hero-art__box">
      <div class="hero-art__tv">
        <span class="hero-art__ref">{{ reference }}</span>
        <span class="hero-art__verse">{{ verse }}</span>
      </div>
      <span class="hero-art__stand" />
      <svg
        class="hero-art__cast"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        <path d="M3 19a2 2 0 0 1 2 2" /><path d="M3 15a6 6 0 0 1 6 6" /><path d="M3 11a10 10 0 0 1 10 10" />
      </svg>
      <div class="hero-art__phone">
        <span class="hero-art__live">● EN VIVO</span>
        <span class="hero-art__on" />
        <span class="hero-art__next" />
        <span class="hero-art__line w-[70%]" />
        <span class="hero-art__line w-[85%]" />
        <span class="hero-art__line w-[60%]" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Everything in em of the box's font size: the same picture at any width. */
.hero-art {
  container-type: inline-size;
}
.hero-art__box {
  position: relative;
  width: 100%;
  aspect-ratio: 360 / 250;
  font-size: calc(100cqw / 22.5);
}
.hero-art__tv {
  position: absolute;
  left: 17%;
  top: 4%;
  width: 81%;
  height: 68%;
  box-sizing: border-box;
  border-radius: 0.75em;
  background: #0c0a17;
  border: 0.375em solid #2c2750;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0 5% 0 17%;
  text-align: center;
  color: #fff;
}
.hero-art__ref {
  font-size: 0.55em;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #b9aeff;
}
.hero-art__verse {
  margin-top: 0.5em;
  font-family: var(--font-lyric, Literata), Georgia, serif;
  font-size: 0.95em;
  line-height: 1.3;
}
.hero-art__stand {
  position: absolute;
  left: 60%;
  top: 72%;
  width: 11%;
  height: 5%;
  background: #2c2750;
  border-radius: 0 0 0.4em 0.4em;
}
.hero-art__cast {
  position: absolute;
  left: 30%;
  top: 74%;
  width: 11%;
  color: #f4b740;
}
.hero-art__phone {
  position: absolute;
  left: 4%;
  top: 28%;
  width: 26%;
  height: 72%;
  box-sizing: border-box;
  border-radius: 1.25em;
  background: #f5f4fa;
  border: 0.25em solid #3b3566;
  padding: 0.6em 0.45em;
  display: flex;
  flex-direction: column;
  gap: 0.38em;
}
.hero-art__live {
  align-self: flex-end;
  font-size: 0.45em;
  font-weight: 800;
  color: #d22c3b;
  background: #fde2e4;
  border-radius: 0.6em;
  padding: 0.2em 0.5em;
}
.hero-art__on {
  height: 22%;
  border-radius: 0.4em;
  background: #0c0a17;
  border: 0.1em solid #e5484d;
}
.hero-art__next {
  height: 15%;
  border-radius: 0.45em;
  background: #715de3;
}
.hero-art__line {
  height: 0.38em;
  border-radius: 0.2em;
  background: #d8d4ea;
}
</style>
