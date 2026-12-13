import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import StatusBadge from './StatusBadge';

describe('StatusBadge', () => {
  it('renders a human-readable label for a known status', () => {
    render(<StatusBadge status="in_progress" />);
    expect(screen.getByText('In Progress')).toBeInTheDocument();
  });

  it('falls back to the raw status string when unknown', () => {
    render(<StatusBadge status="mystery_state" />);
    expect(screen.getByText('mystery_state')).toBeInTheDocument();
  });

  it('applies any extra className passed in', () => {
    render(<StatusBadge status="resolved" className="custom-x" />);
    expect(screen.getByText('Resolved')).toHaveClass('custom-x');
  });
});
