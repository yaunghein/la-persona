export default defineAppConfig({
  ui: {
    // Nested corners follow: inner radius = outer radius - the gap between them.
    // Menus: 8px panel, 4px padding, so 4px items. Pill tabs: 8px list, 4px
    // padding, so 4px tabs.
    dropdownMenu: {
      slots: {
        content: 'rounded-lg',
        item: 'rounded-sm before:inset-0 before:rounded-sm',
      },
    },
    contextMenu: {
      slots: {
        content: 'rounded-lg',
        item: 'rounded-sm before:inset-0 before:rounded-sm',
      },
    },
    select: {
      slots: {
        content: 'rounded-lg',
        item: 'rounded-sm before:inset-0 before:rounded-sm',
      },
    },
    selectMenu: {
      slots: {
        content: 'rounded-lg',
        item: 'rounded-sm before:inset-0 before:rounded-sm',
      },
    },
    inputMenu: {
      slots: {
        content: 'rounded-lg',
        item: 'rounded-sm before:inset-0 before:rounded-sm',
      },
    },
    tabs: {
      variants: {
        variant: {
          pill: { indicator: 'rounded-sm', trigger: 'rounded-sm' },
        },
      },
    },
    button: {
      compoundVariants: [
        {
          size: 'md',
          square: false,
          class: { leadingIcon: 'size-4', trailingIcon: 'size-4' },
        },
      ],
    },
    // Required fields read "Full name*": the star takes the label's color, no gap.
    formField: {
      variants: {
        required: {
          true: { label: 'after:ms-0 after:text-current' },
        },
      },
    },
    slideover: {
      slots: {
        overlay: 'bg-black/70',
        content: 'bg-surface ring-0 sm:ring-0 shadow-none divide-y-0',
        header: 'border-b-2 border-raised p-6',
        close:
          'absolute top-4 end-4 rounded-md bg-ink/5 text-ink hover:bg-ink/15',
        title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
        body: 'p-6',
        footer:
          'flex-wrap justify-end gap-2 border-t-2 border-raised px-6 py-4',
      },
    },
    // Overlays stack by mount order, so a modal opened from a slideover could
    // land under it. Modals sit above slideovers; menus and tooltips (main.css)
    // sit above modals.
    modal: {
      slots: {
        overlay: 'z-60 bg-black/70',
        content: 'z-60 bg-surface ring-0 shadow-none',
      },
      variants: {
        overlay: {
          true: {
            overlay: 'bg-black/70',
          },
        },
        fullscreen: {
          false: {
            content: 'ring-0 shadow-none',
          },
        },
      },
    },
  },
});
