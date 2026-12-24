import {
  visibleFormFields,
  type FormField,
  type FormSection,
} from '~~/shared/contracts/form';

export type FormSectionPage = FormSection & { fields: FormField[] };

/**
 * Splits questions into the pages a visitor steps through. Section 1 is the
 * form's own header, so a section on the first question starts nothing.
 */
export function useFormSections(
  fields: MaybeRefOrGetter<FormField[]>,
  options: { topId: string }
) {
  const sections = computed(() =>
    visibleFormFields(toValue(fields)).reduce<FormSectionPage[]>(
      (pages, field, index) => {
        if (index > 0 && field.section) {
          pages.push({ ...field.section, fields: [field] });
        } else {
          pages.at(-1)!.fields.push(field);
        }
        return pages;
      },
      [{ title: '', description: '', fields: [] }]
    )
  );
  const index = ref(0);
  const current = computed(
    () => sections.value[Math.min(index.value, sections.value.length - 1)]!
  );
  const isFirst = computed(() => index.value === 0);
  const isLast = computed(() => index.value >= sections.value.length - 1);
  // Starts part-full and reaches 100% on the last section, so the final step
  // already feels done (endowed progress).
  const progress = computed(() =>
    sections.value.length > 1
      ? 20 + (80 * index.value) / (sections.value.length - 1)
      : 100
  );

  function goTo(next: number) {
    index.value = Math.max(0, Math.min(next, sections.value.length - 1));
    nextTick(() =>
      document
        .getElementById(options.topId)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    );
  }

  /**
   * Moves on when the current section has no errors; otherwise returns them.
   * Errors for things outside every section (event name and email) belong to
   * the first one.
   */
  function next(errors: Record<string, string>) {
    const ownIds = new Set(current.value.fields.map((field) => field.id));
    const sectionedIds = new Set(
      sections.value.flatMap((section) => section.fields.map((f) => f.id))
    );
    const own = Object.fromEntries(
      Object.entries(errors).filter(
        ([id]) => ownIds.has(id) || (isFirst.value && !sectionedIds.has(id))
      )
    );
    if (Object.keys(own).length) return own;
    goTo(index.value + 1);
    return null;
  }

  function showField(fieldId: string) {
    const target = sections.value.findIndex((section) =>
      section.fields.some((field) => field.id === fieldId)
    );
    index.value = target >= 0 ? target : 0;
  }

  return {
    sections,
    index,
    current,
    isFirst,
    isLast,
    progress,
    goTo,
    next,
    showField,
  };
}
