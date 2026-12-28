// Only for Vite+ (`vp run`). The app's Vite configuration is in
// nuxt.config.ts; Nuxt does not read this file and says so when it starts
// (NUXT_B5004), with no consequence.
export default {
  run: {
    tasks: {
      // The songbook index and the Bibles, as before `pnpm dev` and
      // `pnpm build`. The scripts already skip what is up to date.
      data: {
        command: "node scripts/generate-songbook-manifest.mjs && node scripts/build-bibles.mjs",
        cache: false,
      },
      // `nuxt generate` (what is published) with a cache: when nothing it
      // reads changed, .output is restored instead of built.
      site: {
        command: "nuxt generate",
        dependsOn: ["data"],
        cache: {
          env: [
            "CAPACITOR",
            "NODE_ENV",
            "NUXT_*",
            "NITRO_*",
          ],
          // What the build itself writes is not an input.
          input: [
            { auto: true },
            "!.output/**",
            "!.nuxt/**",
            "!.data/**",
            "!node_modules/.cache/**",
          ],
          output: [".output/**"],
        },
      },
    },
  },
};
