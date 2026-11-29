import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/svelte';
import { afterEach } from 'vitest';

// Unmount components between tests so they do not leak into each other.
afterEach(() => cleanup());

// The export pipeline is loaded on demand, which can take a while when every
// worker is busy; waiting longer costs nothing when things are quick.
configure({ asyncUtilTimeout: 5000 });
