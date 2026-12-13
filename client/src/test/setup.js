// Vitest + React Testing Library global setup.
// Adds jest-dom matchers (toBeInTheDocument, etc.) and unmounts the React tree
// after every test so cases stay isolated.
import '@testing-library/jest-dom';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});
