import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import ComplaintCard from './ComplaintCard';

const baseComplaint = {
  _id: 'abc123',
  title: 'Large pothole on MG Road',
  description: 'Deep pothole near the junction causing traffic.',
  category: 'pothole',
  status: 'pending',
  createdAt: '2026-01-10T00:00:00.000Z'
};

const renderCard = (complaint) =>
  render(
    <MemoryRouter>
      <ComplaintCard complaint={complaint} />
    </MemoryRouter>
  );

describe('ComplaintCard', () => {
  it('shows the title, category label and status badge', () => {
    renderCard(baseComplaint);
    expect(screen.getByText('Large pothole on MG Road')).toBeInTheDocument();
    expect(screen.getByText(/Pothole/)).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  it('links to the complaint detail page', () => {
    renderCard(baseComplaint);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/complaint/abc123');
  });

  it('renders a placeholder when there is no image', () => {
    renderCard(baseComplaint);
    expect(screen.getByText('No image')).toBeInTheDocument();
  });

  it('renders the image with the title as alt text when present', () => {
    renderCard({ ...baseComplaint, imageUrl: 'https://example.com/pic.jpg' });
    expect(screen.getByAltText('Large pothole on MG Road')).toBeInTheDocument();
  });
});
