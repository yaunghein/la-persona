import { UiLeaveModal } from '#components';

/**
 * Asks before leaving a page with unsaved edits: our own modal for in-app
 * navigation, the browser's prompt for reloads and closed tabs (browsers
 * don't allow a custom one there).
 */
export function useLeaveGuard(isDirty: MaybeRefOrGetter<boolean>) {
  const leaveModal = useOverlay().create(UiLeaveModal);

  onBeforeRouteLeave(async () => {
    if (!toValue(isDirty)) return true;
    return (await leaveModal.open().result) === true;
  });

  useEventListener('beforeunload', (event) => {
    if (toValue(isDirty)) event.preventDefault();
  });
}
