<script setup lang="ts">
import {
  ADMIN_GHOST_BUTTON_CLASS,
  ADMIN_SLIDEOVER_BUTTON_CLASS,
  ADMIN_SLIDEOVER_UI,
} from '~/features/admin/utils/admin-ui';
import {
  CreateFaqRequest,
  type FaqItem,
  type FaqSection,
} from '~~/shared/contracts/marketing';

/** Adds a question to `sectionId`, or edits `faq` (and can move it to another section). */
const props = defineProps<{
  faq: FaqItem | null;
  sectionId: string;
  sections: FaqSection[];
}>();

const open = defineModel<boolean>('open', { required: true });

const toast = useToast();
const invalidateAdmin = useInvalidateAdmin();

function close() {
  open.value = false;
}

const state = reactive({ sectionId: '', question: '', answer: '' });

const sectionItems = computed(() =>
  props.sections.map((section) => ({ label: section.title, value: section.id }))
);

watch(open, (isOpen) => {
  if (!isOpen) return;
  state.sectionId = props.sectionId;
  state.question = props.faq?.question ?? '';
  state.answer = props.faq?.answer ?? '';
});

const formFieldClass =
  '[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';

async function saveFaq(event: { data: CreateFaqRequest }) {
  try {
    if (props.faq) {
      await adminApi.updateFaq(props.faq.id, {
        question: event.data.question,
        answer: event.data.answer,
        sectionId:
          state.sectionId === props.sectionId ? undefined : state.sectionId,
      });
    } else {
      await adminApi.createFaq(state.sectionId, event.data);
    }
    await invalidateAdmin();
    toast.add({
      title: props.faq ? 'Question saved' : 'Question added',
      color: 'success',
    });
    close();
  } catch (error) {
    toast.add({
      title: 'Could not save question',
      description: apiErrorMessage(error),
      color: 'error',
    });
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    :title="faq ? 'EDIT QUESTION' : 'ADD QUESTION'"
    :ui="ADMIN_SLIDEOVER_UI"
  >
    <template #body>
      <UForm
        id="faq-form"
        :schema="CreateFaqRequest"
        :state="state"
        class="flex flex-col gap-4 py-2"
        @submit="saveFaq"
      >
        <UFormField
          v-if="faq"
          label="Section"
          name="sectionId"
          :class="formFieldClass"
        >
          <USelect
            v-model="state.sectionId"
            :items="sectionItems"
            class="w-full"
            size="xl"
            :ui="{
              base: 'h-[47px] w-full rounded-[4px] border-line bg-raised px-3 text-sm text-ink',
              content: 'border border-line bg-raised',
            }"
          />
        </UFormField>
        <UFormField
          label="Question"
          name="question"
          required
          :class="formFieldClass"
        >
          <UInput
            v-model="state.question"
            placeholder="What is a Persona Card?"
            class="w-full"
            size="xl"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
        <UFormField
          label="Answer"
          name="answer"
          required
          :class="formFieldClass"
        >
          <UiRichTextEditor v-model="state.answer" placeholder="The answer" />
        </UFormField>
      </UForm>
    </template>

    <template #footer>
      <UButton
        label="Cancel"
        color="neutral"
        variant="ghost"
        :class="ADMIN_GHOST_BUTTON_CLASS"
        @click="close"
      />
      <UButton
        label="Save"
        color="neutral"
        type="submit"
        form="faq-form"
        :class="ADMIN_SLIDEOVER_BUTTON_CLASS"
      />
    </template>
  </USlideover>
</template>
