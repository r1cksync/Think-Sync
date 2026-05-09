import { describe, it, expect } from 'vitest';

// Mirror the regex set used by outlook-calendar.ts.
const ZOOM_RE = /https:\/\/[a-z0-9.-]*zoom\.us\/[^"'\s]+/i;
const MEET_RE = /https:\/\/meet\.google\.com\/[a-z-]{10,}/i;
const TEAMS_RE = /https:\/\/teams\.microsoft\.com\/[^"'\s]+/i;

describe('platform URL detection', () => {
  it('detects Zoom URLs in body preview', () => {
    expect('Join: https://us02web.zoom.us/j/123456?pwd=abc'.match(ZOOM_RE)?.[0]).toBe('https://us02web.zoom.us/j/123456?pwd=abc');
  });

  it('detects Google Meet URLs', () => {
    expect('https://meet.google.com/abc-defg-hij'.match(MEET_RE)?.[0]).toBe('https://meet.google.com/abc-defg-hij');
    // Too short -> no match
    expect('https://meet.google.com/abc'.match(MEET_RE)).toBeNull();
  });

  it('detects Teams URLs', () => {
    expect('https://teams.microsoft.com/l/meetup-join/19%3a...'.match(TEAMS_RE)?.[0])
      .toContain('teams.microsoft.com');
  });

  it('does not match unrelated URLs', () => {
    expect('https://example.com/zoom-tutorial'.match(ZOOM_RE)).toBeNull();
    expect('https://example.com/meet'.match(MEET_RE)).toBeNull();
    expect('https://example.com/teams'.match(TEAMS_RE)).toBeNull();
  });

  it('is case-insensitive', () => {
    expect('HTTPS://Teams.Microsoft.Com/foo'.match(TEAMS_RE)).not.toBeNull();
  });
});
