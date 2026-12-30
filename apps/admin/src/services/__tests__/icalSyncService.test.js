import { describe, it, expect, vi } from 'vitest';
import { buildCabinExportUrl, createIcalFeed } from '../icalSyncService';

describe('icalSyncService', () => {
  it('builds cabin export URLs with and without excludeSource', () => {
    const expediaUrl = buildCabinExportUrl(
      'https://demo.supabase.co/',
      'CAB-1',
      'abcdef1234567890abcdef1234567890',
      'expedia'
    );
    expect(expediaUrl).toBe(
      'https://demo.supabase.co/functions/v1/ical-export?cabinId=CAB-1&token=abcdef1234567890abcdef1234567890&excludeSource=expedia'
    );

    const genericUrl = buildCabinExportUrl(
      'https://demo.supabase.co',
      'CAB-1',
      'abcdef1234567890abcdef1234567890'
    );
    expect(genericUrl).toBe(
      'https://demo.supabase.co/functions/v1/ical-export?cabinId=CAB-1&token=abcdef1234567890abcdef1234567890'
    );

    expect(buildCabinExportUrl('', 'CAB-1', 'token')).toBe('');
  });

  it('rejects insecure or private SSRF URLs before calling Supabase', async () => {
    const fromSpy = vi.fn();
    const fakeSupabase = { from: fromSpy };

    await expect(
      createIcalFeed(fakeSupabase, {
        cabinId: 'CAB-1',
        provider: 'expedia',
        label: 'Expedia Test',
        icalUrl: 'http://127.0.0.1/calendar.ics'
      })
    ).rejects.toThrow(/HTTPS/i);

    await expect(
      createIcalFeed(fakeSupabase, {
        cabinId: 'CAB-1',
        provider: 'expedia',
        label: 'Expedia Test',
        icalUrl: 'https://192.168.0.10/calendar.ics'
      })
    ).rejects.toThrow(/privada|local/i);

    expect(fromSpy).not.toHaveBeenCalled();
  });
});
