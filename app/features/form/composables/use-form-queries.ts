import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { Collection, Page } from '~~/shared/contracts/collection';
import type {
  FormDetail,
  FormFileLink,
  FormSource,
  FormStats,
  FormSubmissionRow,
  FormSummary,
  FormTemplate,
  CreateFormTemplateRequest,
  UpdateFormRequest,
  UpdateFormTemplateRequest,
} from '~~/shared/contracts/form';
import { timezoneOffsetQuery } from '~~/shared/utils/datetime';

export const formQueryKeys = {
  all: ['forms'] as const,
  list: (organizationSlug: string, archived: boolean) =>
    [...formQueryKeys.all, 'list', organizationSlug, archived] as const,
  detail: (formId: string) => [...formQueryKeys.all, 'detail', formId] as const,
  sources: (formId: string) =>
    [...formQueryKeys.all, 'sources', formId] as const,
  stats: (formId: string, sourceId: string) =>
    [...formQueryKeys.all, 'stats', formId, sourceId] as const,
  submissions: (formId: string, sourceId: string, page: number) =>
    [...formQueryKeys.all, 'submissions', formId, sourceId, page] as const,
  templates: (organizationSlug: string) =>
    [...formQueryKeys.all, 'templates', organizationSlug] as const,
};

const formUrl = (formId: string, path = ''): string =>
  `/api/forms/${formId}${path ? `/${path}` : ''}`;

export function useOrganizationFormsQuery(
  organizationSlug: MaybeRefOrGetter<string>,
  archived: MaybeRefOrGetter<boolean>
) {
  return useQuery({
    queryKey: computed(() =>
      formQueryKeys.list(toValue(organizationSlug), toValue(archived))
    ),
    queryFn: () =>
      $fetch<Collection<FormSummary>>(
        `/api/organizations/${toValue(organizationSlug)}/forms` as string,
        { query: { archived: String(toValue(archived)) } }
      ),
    select: (collection) => collection.items,
    enabled: () => !!toValue(organizationSlug),
  });
}

export function useFormQuery(formId: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => formQueryKeys.detail(toValue(formId))),
    queryFn: () => $fetch<FormDetail>(formUrl(toValue(formId))),
    enabled: () => !!toValue(formId),
  });
}

export function useFormSourcesQuery(formId: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => formQueryKeys.sources(toValue(formId))),
    queryFn: () =>
      $fetch<Collection<FormSource>>(formUrl(toValue(formId), 'sources')),
    select: (collection) => collection.items,
    enabled: () => !!toValue(formId),
  });
}

/** `sourceId` '' means every QR code. */
export function useFormStatsQuery(
  formId: MaybeRefOrGetter<string>,
  sourceId: MaybeRefOrGetter<string>
) {
  return useQuery({
    queryKey: computed(() =>
      formQueryKeys.stats(toValue(formId), toValue(sourceId))
    ),
    queryFn: () =>
      $fetch<FormStats>(formUrl(toValue(formId), 'stats'), {
        query: {
          ...timezoneOffsetQuery(),
          sourceId: toValue(sourceId) || undefined,
        },
      }),
    enabled: () => !!toValue(formId),
  });
}

export const FORM_SUBMISSIONS_PAGE_SIZE = 25;

export function useFormSubmissionsQuery(
  formId: MaybeRefOrGetter<string>,
  sourceId: MaybeRefOrGetter<string>,
  page: MaybeRefOrGetter<number>
) {
  return useQuery({
    queryKey: computed(() =>
      formQueryKeys.submissions(
        toValue(formId),
        toValue(sourceId),
        toValue(page)
      )
    ),
    queryFn: () =>
      $fetch<Page<FormSubmissionRow>>(formUrl(toValue(formId), 'submissions'), {
        query: {
          sourceId: toValue(sourceId) || undefined,
          limit: FORM_SUBMISSIONS_PAGE_SIZE,
          offset: (toValue(page) - 1) * FORM_SUBMISSIONS_PAGE_SIZE,
        },
      }),
    placeholderData: (previous) => previous,
    enabled: () => !!toValue(formId),
  });
}

export function downloadFormSubmissionsCsv(
  formId: string,
  sourceId: string
): Promise<Blob> {
  return $fetch<Blob>(formUrl(formId, 'submissions'), {
    query: { sourceId: sourceId || undefined },
    headers: { Accept: 'text/csv' },
    responseType: 'blob',
  });
}

export function fetchFormFileLink(
  formId: string,
  submissionId: string,
  fieldId: string
) {
  return $fetch<FormFileLink>(
    formUrl(formId, `submissions/${submissionId}/files/${fieldId}`)
  );
}

function useInvalidateForms() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: formQueryKeys.all });
}

export function useCreateFormMutation(
  organizationSlug: MaybeRefOrGetter<string>
) {
  const invalidateForms = useInvalidateForms();
  return useMutation({
    mutationFn: (title: string) =>
      $fetch<FormDetail>(
        `/api/organizations/${toValue(organizationSlug)}/forms` as string,
        { method: 'POST', body: { title } }
      ),
    onSuccess: invalidateForms,
  });
}

export function useUpdateFormMutation(formId: MaybeRefOrGetter<string>) {
  const queryClient = useQueryClient();
  const invalidateForms = useInvalidateForms();
  return useMutation({
    mutationFn: (request: UpdateFormRequest) =>
      $fetch<FormDetail>(formUrl(toValue(formId)), {
        method: 'PATCH',
        body: request,
      }),
    onSuccess: (form) => {
      queryClient.setQueryData(formQueryKeys.detail(form.id), form);
      return invalidateForms();
    },
  });
}

export function useDuplicateFormMutation() {
  const invalidateForms = useInvalidateForms();
  return useMutation({
    mutationFn: (formId: string) =>
      $fetch<FormDetail>(formUrl(formId, 'duplicates'), { method: 'POST' }),
    onSuccess: invalidateForms,
  });
}

export function useDeleteFormMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (formId: string) =>
      $fetch<null>(formUrl(formId), { method: 'DELETE' }),
    onSuccess: (_, formId) => {
      queryClient.removeQueries({ queryKey: formQueryKeys.detail(formId) });
      // Only lists: the deleted form's own queries would refetch into a 404.
      return queryClient.invalidateQueries({
        queryKey: [...formQueryKeys.all, 'list'],
      });
    },
  });
}

export function useDeleteFormSubmissionMutation(
  formId: MaybeRefOrGetter<string>
) {
  const invalidateForms = useInvalidateForms();
  return useMutation({
    mutationFn: (submissionId: string) =>
      $fetch<null>(formUrl(toValue(formId), `submissions/${submissionId}`), {
        method: 'DELETE',
      }),
    onSuccess: invalidateForms,
  });
}

export function useCreateFormSourceMutation(formId: MaybeRefOrGetter<string>) {
  const invalidateForms = useInvalidateForms();
  return useMutation({
    mutationFn: (name: string) =>
      $fetch<FormSource>(formUrl(toValue(formId), 'sources'), {
        method: 'POST',
        body: { name },
      }),
    onSuccess: invalidateForms,
  });
}

export function useDeleteFormSourceMutation() {
  const invalidateForms = useInvalidateForms();
  return useMutation({
    mutationFn: (sourceId: string) =>
      $fetch<null>(`/api/form-sources/${sourceId}` as string, {
        method: 'DELETE',
      }),
    onSuccess: invalidateForms,
  });
}

export function useUpdateFormSourceMutation() {
  const invalidateForms = useInvalidateForms();
  return useMutation({
    mutationFn: ({
      sourceId,
      ...changes
    }: {
      sourceId: string;
      name?: string;
      archived?: boolean;
    }) =>
      $fetch<FormSource>(`/api/form-sources/${sourceId}` as string, {
        method: 'PATCH',
        body: changes,
      }),
    onSuccess: invalidateForms,
  });
}

export function useFormTemplatesQuery(
  organizationSlug: MaybeRefOrGetter<string>
) {
  return useQuery({
    queryKey: computed(() =>
      formQueryKeys.templates(toValue(organizationSlug))
    ),
    queryFn: () =>
      $fetch<Collection<FormTemplate>>(
        `/api/organizations/${toValue(organizationSlug)}/form-templates` as string
      ),
    select: (collection) => collection.items,
    enabled: () => !!toValue(organizationSlug),
  });
}

function useInvalidateTemplates(organizationSlug: MaybeRefOrGetter<string>) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: formQueryKeys.templates(toValue(organizationSlug)),
    });
}

export function useCreateFormTemplateMutation(
  organizationSlug: MaybeRefOrGetter<string>
) {
  const invalidateTemplates = useInvalidateTemplates(organizationSlug);
  return useMutation({
    mutationFn: (request: CreateFormTemplateRequest) =>
      $fetch<FormTemplate>(
        `/api/organizations/${toValue(organizationSlug)}/form-templates` as string,
        { method: 'POST', body: request }
      ),
    onSuccess: invalidateTemplates,
  });
}

export function useUpdateFormTemplateMutation(
  organizationSlug: MaybeRefOrGetter<string>
) {
  const invalidateTemplates = useInvalidateTemplates(organizationSlug);
  return useMutation({
    mutationFn: ({
      templateId,
      ...changes
    }: UpdateFormTemplateRequest & { templateId: string }) =>
      $fetch<FormTemplate>(`/api/form-templates/${templateId}` as string, {
        method: 'PATCH',
        body: changes,
      }),
    onSuccess: invalidateTemplates,
  });
}

export function useDeleteFormTemplateMutation(
  organizationSlug: MaybeRefOrGetter<string>
) {
  const invalidateTemplates = useInvalidateTemplates(organizationSlug);
  return useMutation({
    mutationFn: (templateId: string) =>
      $fetch<null>(`/api/form-templates/${templateId}` as string, {
        method: 'DELETE',
      }),
    onSuccess: invalidateTemplates,
  });
}
