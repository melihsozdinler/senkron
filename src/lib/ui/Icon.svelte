<script lang="ts" module>
  const PATHS = {
    sidebar: 'M3 4.5h14v11H3zM7.5 4.5v11',
    folder: 'M2.5 6V15.5h15V7.5H10L8.2 5H2.5z',
    file: 'M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15',
    plus: 'M10 4v12M4 10h12',
    search: 'M8.5 14a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11zM12.5 12.5l4.5 4.5',
    close: 'M5 5l10 10M15 5L5 15'
  } as const;

  export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
  let { name, size = 18 }: { name: IconName; size?: number } = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 20 20"
  fill="none"
  stroke="currentColor"
  stroke-width="1.5"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d={PATHS[name]} />
</svg>
