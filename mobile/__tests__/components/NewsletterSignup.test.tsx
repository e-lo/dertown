import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { NewsletterSignup } from '../../components/NewsletterSignup';
import { subscribeToNewsletter } from '../../lib/api';

jest.mock('../../lib/api', () => ({
  subscribeToNewsletter: jest.fn(),
}));

describe('NewsletterSignup', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sends the trimmed email with how long the form was open, then shows the reply', async () => {
    (subscribeToNewsletter as jest.Mock).mockResolvedValue(
      'Check your inbox for a confirmation link.'
    );
    const { getByLabelText, getByText } = render(<NewsletterSignup />);

    fireEvent.changeText(getByLabelText('Email address'), '  me@example.com ');
    fireEvent.press(getByText('Subscribe'));

    await waitFor(() =>
      expect(getByText('Check your inbox for a confirmation link.')).toBeTruthy()
    );
    const [email, elapsedMs] = (subscribeToNewsletter as jest.Mock).mock.calls[0];
    expect(email).toBe('me@example.com');
    expect(elapsedMs).toBeGreaterThanOrEqual(0);
    expect(getByLabelText('Email address').props.value).toBe('');
  });

  it('shows the server error and keeps the email to retry', async () => {
    (subscribeToNewsletter as jest.Mock).mockRejectedValue(
      new Error('Please enter a valid email address.')
    );
    const { getByLabelText, getByText } = render(<NewsletterSignup />);

    fireEvent.changeText(getByLabelText('Email address'), 'nope');
    fireEvent.press(getByText('Subscribe'));

    await waitFor(() => expect(getByText('Please enter a valid email address.')).toBeTruthy());
    expect(getByLabelText('Email address').props.value).toBe('nope');
  });

  it('does not submit an empty email', () => {
    const { getByText } = render(<NewsletterSignup />);
    fireEvent.press(getByText('Subscribe'));
    expect(subscribeToNewsletter).not.toHaveBeenCalled();
  });
});
