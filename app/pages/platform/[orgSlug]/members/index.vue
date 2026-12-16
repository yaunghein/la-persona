<script setup lang="ts">
definePageMeta({
  layout: 'platform',
});

const { organizationSlug } = useOrganizationSlug();
const { data: userOrgs } = useUserOrganizations();
const organizationType = computed(
  () => userOrgs.value?.find((org) => org.slug === organizationSlug.value)?.type
);
// Communities list everyone (members and participants) on People.
watch(
  organizationType,
  (type) => {
    if (type && type !== 'company') {
      navigateTo(`/platform/${organizationSlug.value}/people`, {
        replace: true,
      });
    }
  },
  { immediate: true }
);
</script>

<template>
  <OrganizationCompanyMembers
    v-if="organizationType === 'company'"
    :organization-slug="organizationSlug"
  />
</template>
