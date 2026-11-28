<script lang="ts">
  import { createPlatform } from '$lib/platform';
  import App from '$lib/ui/App.svelte';
  import '../app.css';

  const platform = createPlatform();
</script>

<App {platform} />
