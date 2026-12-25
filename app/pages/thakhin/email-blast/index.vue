<script setup lang="ts">
import {
  ADMIN_PAGE_CLASS,
  ADMIN_TABS_UI,
} from '~/features/admin/utils/admin-ui';
import type { EmailBlastAudience } from '~~/shared/contracts/marketing';

definePageMeta({
  layout: 'thakhin',
});

const toast = useToast();
const invalidateAdmin = useInvalidateAdmin();

const tab = ref<'compose' | 'sent'>('compose');
const tabs = [
  { label: 'Compose', value: 'compose' },
  { label: 'History', value: 'sent' },
];

const audience = ref<EmailBlastAudience>('users');
const excludedIds = ref<string[]>([]);
const subject = ref('');
const body = ref('');

const candidateQueries = {
  users: useAdminEmailBlastCandidatesQuery('users'),
  communities: useAdminEmailBlastCandidatesQuery('communities'),
  companies: useAdminEmailBlastCandidatesQuery('companies'),
};
const candidates = computed(
  () => candidateQueries[audience.value].data.value ?? []
);
const candidatesLoading = computed(
  () => candidateQueries[audience.value].isLoading.value
);
const { data: blasts, isLoading: blastsLoading } = useAdminEmailBlastsQuery();

const composer = useTemplateRef('composer');
const isConfirmOpen = ref(false);
const isSending = ref(false);
const isTesting = ref(false);

const draft = () => ({
  audience: audience.value,
  subject: subject.value,
  body: body.value,
});

async function sendTest() {
  isTesting.value = true;
  try {
    const { to } = await adminApi.sendEmailBlastTest(draft());
    toast.add({
      title: 'Test email sent',
      description: `Check ${to}.`,
      color: 'success',
    });
  } catch (error) {
    toast.add({
      title: 'Could not send the test',
      description: apiErrorMessage(error),
      color: 'error',
    });
  } finally {
    isTesting.value = false;
  }
}

async function sendBlast() {
  isSending.value = true;
  try {
    const { recipientCount } = await adminApi.sendEmailBlast({
      ...draft(),
      excludedIds: excludedIds.value,
    });
    toast.add({
      title: 'Email blast on its way',
      description: `Sending to ${recipientCount} ${recipientCount === 1 ? 'person' : 'people'}.`,
      color: 'success',
    });
    isConfirmOpen.value = false;
    excludedIds.value = [];
    subject.value = '';
    body.value = '';
    tab.value = 'sent';
    await invalidateAdmin();
  } catch (error) {
    toast.add({
      title: 'Could not send',
      description: apiErrorMessage(error),
      color: 'error',
    });
  } finally {
    isSending.value = false;
  }
}
</script>

<template>
  <div :class="[ADMIN_PAGE_CLASS, 'pb-18 sm:pb-0']">
    <AdminPageHeader
      class="mx-auto max-w-2xl"
      title="Email Blast"
      description-class="max-w-115"
      description="Email every user, community or company at once. Each email is filled in for the person who gets&nbsp;it."
    >
      <UTabs
        v-model="tab"
        :items="tabs"
        :content="false"
        color="neutral"
        variant="pill"
        :ui="ADMIN_TABS_UI"
      />
    </AdminPageHeader>

    <AdminEmailBlastComposer
      v-show="tab === 'compose'"
      ref="composer"
      class="mx-auto max-w-2xl"
      v-model:audience="audience"
      v-model:excluded-ids="excludedIds"
      v-model:subject="subject"
      v-model:body="body"
      :candidates="candidates"
      :candidates-loading="candidatesLoading"
      :testing="isTesting"
      @send="isConfirmOpen = true"
      @test="sendTest"
    />

    <AdminEmailBlastHistory
      v-if="tab === 'sent'"
      :blasts="blasts ?? []"
      :loading="blastsLoading"
    />

    <AdminEmailBlastConfirmModal
      v-model:open="isConfirmOpen"
      :recipient-summary="composer?.recipientSummary ?? ''"
      :subject="subject"
      :sending="isSending"
      @confirm="sendBlast"
    />
  </div>
</template>
