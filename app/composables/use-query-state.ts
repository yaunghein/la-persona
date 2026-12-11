import type { LocationQuery } from 'vue-router';

/** Writes made in the same tick share one navigation, so none is lost. */
let pendingQuery: LocationQuery | null = null;
let pendingPush = false;

/**
 * A ref mirrored to `?key=` so filters survive a refresh, and following the URL
 * on back/forward. The default value is left out of the URL. `push` adds a
 * history entry (tabs), so the back button returns to the previous value;
 * `values` makes a stale or hand-edited value read as the default.
 */
export function useQueryState<T extends string>(
  key: string,
  defaultValue: T,
  options: { push?: boolean; values?: readonly T[] } = {}
) {
  const route = useRoute();
  const router = useRouter();
  const fromUrl = (): T => {
    const value = route.query[key];
    if (typeof value !== 'string') return defaultValue;
    return !options.values || options.values.includes(value as T)
      ? (value as T)
      : defaultValue;
  };
  const state = ref(fromUrl()) as Ref<T>;

  watch(
    () => route.query[key],
    () => {
      state.value = fromUrl();
    }
  );

  watch(state, (value) => {
    if (value === fromUrl()) return;
    const query = (pendingQuery ??= { ...route.query });
    pendingPush ||= !!options.push;
    if (value === defaultValue) delete query[key];
    else query[key] = value;
    nextTick(() => {
      if (pendingQuery !== query) return;
      const push = pendingPush;
      pendingQuery = null;
      pendingPush = false;
      if (push) router.push({ query });
      else router.replace({ query });
    });
  });

  return state;
}

/** A 1-based page number mirrored to `?key=`; a bad value reads as page 1. */
export function useQueryPage(key = 'page') {
  const state = useQueryState<string>(key, '1');
  return computed({
    get: () => {
      const page = Math.floor(Number(state.value));
      return Number.isFinite(page) && page >= 1 ? page : 1;
    },
    set: (page: number) => {
      state.value = String(page);
    },
  });
}
