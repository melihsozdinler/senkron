<script lang="ts">
  import { createPlatform, isTauri } from '$lib/platform';
  import App from '$lib/ui/App.svelte';
  import '../app.css';

  const platform = createPlatform();
  // The browser preview shows the tour only when asked to: `/?tour`.
  const firstTour = isTauri() || new URLSearchParams(window.location.search).has('tour');
</script>

<App {platform} {firstTour} />
