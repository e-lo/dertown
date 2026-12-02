import {
  fetchEvents,
  fetchEventById,
  fetchAnnouncements,
  registerPushToken,
  subscribeToNewsletter,
} from '../../lib/api';

const MOCK_EVENT = {
  id: '1',
  title: 'Test Event',
  start_date: '2026-05-26',
  end_date: null,
  start_time: '10:00:00',
  end_time: null,
  description: null,
  website: null,
  registration: null,
  cost: null,
  featured: null,
  external_image_url: null,
  parent_event_id: null,
  location_id: null,
  organization_id: null,
  primary_tag: { name: 'nature' },
  secondary_tag: null,
  location: null,
  organization: null,
};

beforeEach(() => {
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.resetAllMocks();
});

describe('fetchEvents', () => {
  it('calls /api/events/search with no params when called with empty object', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ events: [MOCK_EVENT] }),
    });

    const result = await fetchEvents({});
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(url).toContain('/api/events/search');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('1');
  });

  it('appends q param when query provided', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ events: [] }),
    });

    await fetchEvents({ q: 'hiking' });
    const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(url).toContain('q=hiking');
  });

  it('appends category param when provided', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ events: [] }),
    });

    await fetchEvents({ category: 'nature' });
    const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(url).toContain('category=nature');
  });

  it('returns empty array when events key is missing from response', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({}),
    });

    const result = await fetchEvents({});
    expect(result).toEqual([]);
  });

  it('throws when response is not ok', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 500,
    });

    await expect(fetchEvents({})).rejects.toThrow('Failed to fetch events: 500');
  });
});

describe('fetchEventById', () => {
  it('returns the event for a valid id', async () => {
    const mockEvent = {
      id: 'abc-123',
      title: 'Detail Event',
      start_date: '2026-06-01',
      end_date: null,
      start_time: '10:00:00',
      end_time: null,
      description: 'A full description',
      website: 'https://example.com',
      registration: false,
      cost: null,
      featured: null,
      external_image_url: null,
      parent_event_id: null,
      location_id: 'loc-1',
      organization_id: 'org-1',
      primary_tag: { name: 'arts-culture' },
      secondary_tag: null,
      location: { id: 'loc-1', name: 'Icicle Creek Center', address: '7238 Icicle Rd', latitude: 47.591, longitude: -120.68 },
      organization: { name: 'Arts Alliance' },
    };

    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ event: mockEvent }),
    });

    const result = await fetchEventById('abc-123');

    expect(result).toEqual(mockEvent);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:4321/api/events/abc-123'
    );
  });

  it('throws on HTTP error', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 404,
    });

    await expect(fetchEventById('bad-id')).rejects.toThrow('Failed to fetch event: 404');
  });
});

const MOCK_ANNOUNCEMENT = {
  id: 'ann-1',
  title: 'Road Closure on Main St',
  message: 'Main Street will be closed Saturday for the festival.',
  created_at: '2026-05-27T10:00:00Z',
  show_at: null,
  expires_at: null,
};

describe('fetchAnnouncements', () => {
  it('returns announcements array on success', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ announcements: [MOCK_ANNOUNCEMENT] }),
    });

    const result = await fetchAnnouncements();
    expect(global.fetch).toHaveBeenCalledWith('http://localhost:4321/api/announcements');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('ann-1');
  });

  it('returns empty array when announcements key is missing', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({}),
    });

    const result = await fetchAnnouncements();
    expect(result).toEqual([]);
  });

  it('throws when response is not ok', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 500 });
    await expect(fetchAnnouncements()).rejects.toThrow('Failed to fetch announcements: 500');
  });
});

describe('registerPushToken', () => {
  it('calls /api/mobile/register-push-token with token and platform', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true }),
    });

    await registerPushToken('ExponentPushToken[xxx]', 'ios');

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:4321/api/mobile/register-push-token',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ token: 'ExponentPushToken[xxx]', platform: 'ios' }),
      })
    );
  });

  it('throws when response is not ok', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 400 });
    await expect(registerPushToken('bad-token', 'android')).rejects.toThrow(
      'Failed to register push token: 400'
    );
  });
});

describe('subscribeToNewsletter', () => {
  it('posts email and elapsed_ms as JSON and resolves with the server message', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: 'Check your inbox for a confirmation link.' }),
    });

    const message = await subscribeToNewsletter('me@example.com', 5000);

    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toContain('/api/newsletter/subscribe');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ email: 'me@example.com', elapsed_ms: 5000 });
    expect(message).toBe('Check your inbox for a confirmation link.');
  });

  it('rejects with the server error message', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: 'Please enter a valid email address.' }),
    });

    await expect(subscribeToNewsletter('nope', 5000)).rejects.toThrow(
      'Please enter a valid email address.'
    );
  });

  it('falls back to a generic error when the body is not JSON', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error('not json');
      },
    });

    await expect(subscribeToNewsletter('me@example.com', 5000)).rejects.toThrow(
      'Something went wrong. Please try again.'
    );
  });
});
