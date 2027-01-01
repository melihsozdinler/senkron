<script lang="ts" module>
  const PATHS = {
    sidebar: 'M3 4.5h14v11H3zM7.5 4.5v11',
    folder: 'M2.5 6V15.5h15V7.5H10L8.2 5H2.5z',
    file: 'M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15',
    plus: 'M10 4v12M4 10h12',
    more: 'M5 10h.01M10 10h.01M15 10h.01',
    chevron: 'M7.5 5l5 5-5 5',
    newFile: 'M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15M10 9v5M7.5 11.5h5',
    newFolder: 'M2.5 6V15.5h15V7.5H10L8.2 5H2.5zM10 9.5v4M8 11.5h4',
    search: 'M8.5 14a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11zM12.5 12.5l4.5 4.5',
    close: 'M5 5l10 10M15 5L5 15',
    outline: 'M4 5h12M4 10h8M7 15h9',
    note: 'M3.5 4.5h13v9h-7l-3.5 3v-3h-2.5z',
    assistant: 'M10 3l1.6 4.4L16 9l-4.4 1.6L10 15l-1.6-4.4L4 9l4.4-1.6zM15.5 13.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z',
    edit: 'M4 16l.8-3.4L13.6 3.8l2.6 2.6-8.8 8.8zM12 5.4l2.6 2.6',
    trash: 'M4.5 6h11M8 6V4h4v2M6 6l.7 10h6.6L14 6',
    files: 'M3.5 4.5h5l1.5 2h6.5v9h-13z',
    cloud: 'M6 15.5a3.5 3.5 0 0 1-.6-6.95 5 5 0 0 1 9.7 1.05A3 3 0 0 1 14.5 15.5z',
    compare: 'M3 4.5h5.5v11H3zM11.5 4.5H17v11h-5.5zM5 8h1.5M5 11h1.5M13.5 8H15M13.5 11H15',
    home: 'M3.5 9.5L10 4l6.5 5.5V16h-4.5v-4h-4v4H3.5z',
    menu: 'M3.5 5.5h13M3.5 10h13M3.5 14.5h13',
    image: 'M3 4.5h14v11H3zM3 13l4-4 3.5 3.5 2.5-2.5 4 4M13 7.8h.01',
    video: 'M3 4.5h14v11H3zM8.5 7.5v5l4-2.5z',
    audio: 'M8 14.5V5l7-1.5V13M8 14.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM15 13a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
    fit: 'M4 8V4h4M16 8V4h-4M4 12v4h4M16 12v4h-4',
    eye: 'M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10zM10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z'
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
