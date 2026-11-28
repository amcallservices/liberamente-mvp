import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifyAdminNewUser } from '@/lib/notifications';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('notifyAdminNewUser', () => {
  it('emails the admin with the new user details', async () => {
    vi.stubEnv('BREVO_API_KEY', 'k'); vi.stubEnv('EMAIL_FROM', 'from@example.com'); vi.stubEnv('ADMIN_EMAIL', 'admin@example.com');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    expect(await notifyAdminNewUser({ name: 'Ada <b>', email: 'ada@example.com', locale: 'it', totalUsers: 12 })).toBe(true);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.to).toEqual([{ email: 'admin@example.com' }]);
    expect(body.subject).toBe('Nuovo utente registrato: Ada <b>');
    expect(body.htmlContent).toContain('Ada &lt;b&gt;');
    expect(body.htmlContent).toContain('ada@example.com');
    expect(body.htmlContent).toContain('<strong>12</strong>');
  });
  it('does nothing when the admin address is missing', async () => {
    vi.stubEnv('BREVO_API_KEY', 'k'); vi.stubEnv('EMAIL_FROM', 'from@example.com'); vi.stubEnv('ADMIN_EMAIL', '');
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect(await notifyAdminNewUser({ email: 'x@example.com', locale: 'en' })).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
