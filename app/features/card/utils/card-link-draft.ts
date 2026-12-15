import type { FormError } from '@nuxt/ui';
import {
  CUSTOM_SOCIAL_LABEL,
  type SocialFormLink,
} from '~~/shared/utils/social-links';

/** The link's display name: its custom label for Custom links. */
export function socialLinkLabel(link: SocialFormLink) {
  return link.label === CUSTOM_SOCIAL_LABEL
    ? link.customLabel || CUSTOM_SOCIAL_LABEL
    : link.label;
}

/** Errors for the link editor slideover, named after its `socialDraft.*` fields. */
export function validateCardLinkDraft(draft: SocialFormLink): FormError[] {
  const { isValidCardLinkValue } = useUrlNormalization();
  const errors: FormError[] = [];

  if (!String(draft.label || '').trim()) {
    errors.push({
      name: 'socialDraft.label',
      message: 'Please choose a link type.',
    });
  }

  if (
    draft.label === CUSTOM_SOCIAL_LABEL &&
    !String(draft.customLabel || '').trim()
  ) {
    errors.push({
      name: 'socialDraft.customLabel',
      message: 'Custom label is required.',
    });
  }

  if (!String(draft.value || '').trim()) {
    errors.push({ name: 'socialDraft.value', message: 'Please enter a link.' });
  } else if (!isValidCardLinkValue(draft.value, draft.label)) {
    errors.push({
      name: 'socialDraft.value',
      message: 'Please enter a valid link.',
    });
  }

  return errors;
}
