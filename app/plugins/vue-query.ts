import type {
  DehydratedState,
  VueQueryPluginOptions,
} from '@tanstack/vue-query';
import {
  VueQueryPlugin,
  QueryClient,
  hydrate,
  dehydrate,
} from '@tanstack/vue-query';
import { defineNuxtPlugin, useState } from '#imports';
import { apiErrorStatus } from '~/utils/api-errors';

export default defineNuxtPlugin((nuxt) => {
  const vueQueryState = useState<DehydratedState | null>('vue-query');

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5,
        gcTime: 1000 * 60 * 30,
        // A 4xx (gone, no access) won't fix itself; retrying only delays the empty state.
        retry: (failureCount, error) => {
          const status = apiErrorStatus(error) ?? 0;
          return !(status >= 400 && status < 500) && failureCount < 3;
        },
      },
    },
  });
  const options: VueQueryPluginOptions = { queryClient };

  nuxt.vueApp.use(VueQueryPlugin, options);

  if (import.meta.server) {
    nuxt.hooks.hook('app:rendered', () => {
      vueQueryState.value = dehydrate(queryClient);
    });
  }

  if (import.meta.client) {
    hydrate(queryClient, vueQueryState.value);
  }

  return {
    provide: {
      queryClient,
    },
  };
});
