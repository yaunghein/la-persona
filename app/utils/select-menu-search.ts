/** The search box at the top of every USelectMenu, whatever the menu's own size. */
export function selectMenuSearch(placeholder: string) {
  return {
    placeholder,
    icon: 'i-lucide-search',
    size: 'md' as const,
    ui: { base: 'h-10 text-sm', leadingIcon: 'size-4 text-subtle' },
  };
}
