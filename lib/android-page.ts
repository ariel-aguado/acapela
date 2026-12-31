/**
 * What shared links and search engines say of acapela.app/android. The page
 * sets it in the browser (pages/android.vue), and nuxt.config.ts writes it in
 * the generated HTML: WhatsApp and the like do not run the page's code.
 */
export const ANDROID_PAGE = {
  title: "Acapela para Android",
  description: "Proyecta en el televisor de la iglesia y dirige el culto desde el teléfono, sin computadora. Gratis, sin cuentas y sin anuncios.",
  image: "https://acapela.app/img/android-og.jpg?v=2",
  imageAlt: "Acapela para Android: un teléfono con el mando del culto y, al fondo del templo, la pantalla grande con el mismo versículo.",
  url: "https://acapela.app/android",
} as const;

/** The head's tags, by the attribute that names each one. */
export const ANDROID_META: Record<string, string> = {
  "description": ANDROID_PAGE.description,
  "og:title": ANDROID_PAGE.title,
  "og:description": ANDROID_PAGE.description,
  "og:image": ANDROID_PAGE.image,
  "og:image:alt": ANDROID_PAGE.imageAlt,
  "og:url": ANDROID_PAGE.url,
  "twitter:description": ANDROID_PAGE.description,
};

/** The generated HTML with this page's tags in place of the site's. */
export function withAndroidMeta(html: string) {
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${ANDROID_PAGE.title}</title>`);
  for (const [name, content] of Object.entries(ANDROID_META)) {
    const tag = new RegExp(`(<meta (?:name|property)="${name}" content=")[^"]*(")`);
    if (!tag.test(out) && name !== "twitter:description")
      throw new Error(`/android: falta la etiqueta ${name} en el HTML generado`);
    out = out.replace(tag, (_, start: string, end: string) => start + content + end);
  }
  return out;
}
