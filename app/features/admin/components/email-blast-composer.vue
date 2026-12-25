<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import {
  ADMIN_GHOST_BUTTON_CLASS,
  ADMIN_PRIMARY_BUTTON_CLASS,
} from '~/features/admin/utils/admin-ui';
import {
  CreateEmailBlastRequest,
  EMAIL_BLAST_AUDIENCES,
  EMAIL_BLAST_AUDIENCE_LABELS,
  type EmailBlastAudience,
  type EmailBlastCandidate,
} from '~~/shared/contracts/marketing';
import { EMAIL_BLAST_VARIABLES } from '~~/shared/utils/email-blast';

const props = defineProps<{
  candidates: EmailBlastCandidate[];
  candidatesLoading: boolean;
  testing: boolean;
}>();

const emit = defineEmits<{ send: []; test: [] }>();

const audience = defineModel<EmailBlastAudience>('audience', {
  required: true,
});
const excludedIds = defineModel<string[]>('excludedIds', { required: true });
const subject = defineModel<string>('subject', { required: true });
const body = defineModel<string>('body', { required: true });

const state = reactive({ audience, excludedIds, subject, body });

const form = useTemplateRef('form');
const subjectInput = useTemplateRef('subjectInput');

const formFieldClass =
  '[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';
const inputUi = {
  base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};

const audienceItems = EMAIL_BLAST_AUDIENCES.map((value) => ({
  label: EMAIL_BLAST_AUDIENCE_LABELS[value],
  value,
}));

const isOrganizationAudience = computed(() => audience.value !== 'users');

const variables = computed(() =>
  EMAIL_BLAST_VARIABLES.filter((variable) =>
    (variable.audiences as readonly string[]).includes(audience.value)
  )
);

const recipients = computed(() => {
  const excluded = new Set(excludedIds.value);
  const included = props.candidates.filter(
    (candidate) => !excluded.has(candidate.id)
  );
  return {
    people: included.reduce(
      (total, candidate) => total + candidate.recipientCount,
      0
    ),
    organizations: included.length,
  };
});

const recipientSummary = computed(() => {
  const { people, organizations } = recipients.value;
  if (!isOrganizationAudience.value) {
    return `${people} ${people === 1 ? 'person' : 'people'}`;
  }
  const kind =
    audience.value === 'communities'
      ? organizations === 1
        ? 'community'
        : 'communities'
      : organizations === 1
        ? 'company'
        : 'companies';
  return `${people} ${people === 1 ? 'admin' : 'admins'} in ${organizations} ${kind}`;
});

defineExpose({ recipientSummary });

const excludeLabel = computed(() =>
  isOrganizationAudience.value
    ? `Exclude ${EMAIL_BLAST_AUDIENCE_LABELS[audience.value].toLowerCase()}`
    : 'Exclude people'
);

watch(audience, () => {
  excludedIds.value = [];
});

function insertIntoSubject(key: string) {
  const token = `{{${key}}}`;
  const input = subjectInput.value?.inputRef;
  const start = input?.selectionStart ?? subject.value.length;
  const end = input?.selectionEnd ?? start;
  subject.value =
    subject.value.slice(0, start) + token + subject.value.slice(end);
  nextTick(() => {
    input?.focus();
    input?.setSelectionRange(start + token.length, start + token.length);
  });
}

const subjectVariableItems = computed<DropdownMenuItem[]>(() =>
  variables.value.map((variable) => ({
    label: variable.label,
    suffix: `{{${variable.key}}}`,
    onSelect: () => insertIntoSubject(variable.key),
  }))
);

const excludeOpen = ref(false);
const isPointerOutside = ref(false);
watch(excludeOpen, () => {
  isPointerOutside.value = false;
});
useEventListener('pointermove', (event) => {
  if (!excludeOpen.value) return;
  isPointerOutside.value = !(event.target as Element | null)?.closest(
    '.email-blast-exclude-menu'
  );
});
useEventListener('keydown', () => {
  isPointerOutside.value = false;
});

async function sendTest() {
  try {
    await form.value?.validate({});
  } catch {
    return;
  }
  emit('test');
}
</script>

<template>
  <UForm
    ref="form"
    :schema="CreateEmailBlastRequest"
    :state="state"
    class="flex w-full flex-col gap-5 rounded-lg bg-surface p-5 sm:p-6"
    @submit="emit('send')"
  >
    <div class="grid gap-5 sm:grid-cols-2">
      <UFormField
        label="Send to"
        name="audience"
        required
        :class="formFieldClass"
      >
        <USelect
          v-model="audience"
          :items="audienceItems"
          class="w-full"
          size="xl"
          :ui="{
            base: 'h-[47px] w-full rounded-[4px] border-line bg-raised px-3 text-sm text-ink',
            content: 'border border-line bg-raised',
          }"
        />
      </UFormField>

      <UFormField
        :label="excludeLabel"
        name="excludedIds"
        :class="formFieldClass"
      >
        <USelectMenu
          v-model="excludedIds"
          v-model:open="excludeOpen"
          multiple
          :items="candidates"
          value-key="id"
          label-key="label"
          :filter-fields="['label', 'description']"
          :loading="candidatesLoading"
          placeholder="Nobody excluded"
          class="w-full"
          size="xl"
          :search-input="selectMenuSearch('Search by name, email, or slug')"
          :ui="{
            base: 'min-h-[47px] w-full rounded-[4px] border-line bg-raised px-3 text-sm text-ink',
            placeholder: 'text-ink/50',
            itemDescription: 'hidden',
            item: 'items-center gap-2 px-2.5 py-2 text-sm',
            itemLabel: 'text-ink',
            content: [
              'email-blast-exclude-menu border border-line bg-raised',
              isPointerOutside &&
                '[&_[data-highlighted]]:before:bg-transparent! [&_[data-highlighted]]:text-default!',
            ]
              .filter(Boolean)
              .join(' '),
          }"
        >
          <template #default>
            <span v-if="excludedIds.length" class="truncate text-ink">
              {{ excludedIds.length }} excluded
            </span>
          </template>
          <template #item-leading="{ item }">
            <UiAvatar
              :name="item.label"
              :src="resolveObjectStorageUrl(item.avatar?.src)"
              :shape="isOrganizationAudience ? 'team' : 'person'"
              :size="24"
            />
          </template>
          <template #empty>
            <span class="text-sm text-subtle">Nobody to email yet.</span>
          </template>
        </USelectMenu>
      </UFormField>
    </div>

    <p class="-mt-1 flex items-center gap-2 text-sm text-subtle">
      <UIcon name="i-lucide-users" class="size-4 shrink-0" />
      <span v-if="candidatesLoading">Counting recipients…</span>
      <span v-else>
        Sending to
        <strong class="font-medium text-ink">{{ recipientSummary }}</strong>
        <template v-if="excludedIds.length">
          · {{ excludedIds.length }}&nbsp;excluded
        </template>
      </span>
    </p>

    <UFormField label="Subject" name="subject" required :class="formFieldClass">
      <UInput
        ref="subjectInput"
        v-model="subject"
        placeholder="A short update from LA PERSONA"
        class="w-full"
        size="xl"
        :ui="{ ...inputUi, trailing: 'pe-1.5' }"
      >
        <template #trailing>
          <UDropdownMenu
            :items="subjectVariableItems"
            :content="{ align: 'end' }"
          >
            <UButton
              icon="i-lucide-braces"
              color="neutral"
              variant="ghost"
              size="sm"
              aria-label="Insert variable"
            />
          </UDropdownMenu>
        </template>
      </UInput>
    </UFormField>

    <UFormField label="Message" name="body" required :class="formFieldClass">
      <UiRichTextEditor
        v-model="body"
        :variables="variables"
        placeholder="Hi {{firstName}},"
        class="[&_.tiptap]:min-h-80"
      />
    </UFormField>

    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <UButton
        label="Send test to me"
        leading-icon="i-lucide-flask-conical"
        color="neutral"
        variant="ghost"
        :loading="testing"
        :class="[ADMIN_GHOST_BUTTON_CLASS, 'justify-center']"
        @click="sendTest"
      />
      <UButton
        type="submit"
        label="Send"
        leading-icon="i-lucide-send"
        color="neutral"
        :disabled="candidatesLoading || recipients.people === 0"
        :class="ADMIN_PRIMARY_BUTTON_CLASS"
      />
    </div>
  </UForm>
</template>
