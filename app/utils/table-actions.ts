/**
 * Keeps a table's row actions in view while wide tables scroll sideways.
 * Shifted 1px right: the sticky offset can land just short of the edge, and
 * text scrolling underneath shows through the gap.
 */
export const STICKY_ACTIONS_CELL =
  'sticky right-0 z-10 w-14 translate-x-px border-l border-raised bg-surface';
