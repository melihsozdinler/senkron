import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/svelte';
import { afterEach } from 'vitest';

// Unmount components between tests so they do not leak into each other.
afterEach(() => cleanup());
