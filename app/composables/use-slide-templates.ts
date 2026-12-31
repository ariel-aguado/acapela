import { nanoid } from "nanoid";

import type { SlideModel, SlideTemplate } from "~/utils/culto/slide-templates";

import { SLIDE_TEMPLATES } from "~/utils/culto/slide-catalog";
import { slideAsModel, templateFromDeck } from "~/utils/culto/slide-templates";

// The slide templates and models a church saves (on this device, like its
// services): «Guardar como plantilla de diapositivas» keeps a whole
// presentation; «Guardar como modelo», one slide, offered then in «Nueva
// diapositiva» of any presentation.
export function useSlideTemplates() {
  const own = useLocalStorage<SlideTemplate[]>("slideTemplates", []);
  const models = useLocalStorage<SlideModel[]>("slideModels", []);
  const all = computed(() => [
    ...SLIDE_TEMPLATES,
    ...own.value,
  ]);

  function saveTemplate(markdown: string, background: string | undefined, label: string): SlideTemplate {
    const t = templateFromDeck(markdown, background, label.trim() || "Mi plantilla", `mia-${nanoid(6)}`);
    own.value = [...own.value, t];
    return t;
  }
  function removeTemplate(id: string) {
    own.value = own.value.filter(t => t.id !== id);
  }
  function saveModel(markdown: string, index: number, label: string): SlideModel | null {
    const model = slideAsModel(markdown, index, label.trim() || "Mi modelo", `modelo-${nanoid(6)}`);
    if (model)
      models.value = [...models.value, model];
    return model;
  }
  function removeModel(id: string) {
    models.value = models.value.filter(x => x.id !== id);
  }

  return {
    all,
    own,
    models,
    saveTemplate,
    removeTemplate,
    saveModel,
    removeModel,
  };
}
