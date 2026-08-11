import { assertTestDatabaseUrl } from '@repo/env/test-database';
import { describe, expect, it } from 'vitest';

describe('test database safety', () => {
  it('accepts a dedicated test database', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'file:/srv/baxel/baxel-test.db',
        'file:/srv/baxel/baxel.db',
      ),
    ).not.toThrow();
  });

  it('rejects a file without a test marker', () => {
    expect(() => assertTestDatabaseUrl('file:/srv/baxel/baxel.db')).toThrow(
      /must identify a test database/i,
    );
  });

  // The marker is a word, not a substring: `latest.db` and `contest.db` are the
  // names this rule exists to keep out.
  it('rejects a test marker that is only part of a word', () => {
    expect(() => assertTestDatabaseUrl('file:/srv/baxel/latest.db')).toThrow(
      /must identify a test database/i,
    );
  });

  // libsql reads the path after `file:` literally, so these three spellings all
  // open the same file — a guard that compared the strings would miss it.
  it('sees through the spellings of one path', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'file:///srv/baxel/../baxel/baxel-test.db',
        'file:/srv/baxel/baxel-test.db',
      ),
    ).toThrow(/same database/i);
  });

  it('resolves a relative path the way the driver does', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'file:data/baxel-test.db',
        `file:${process.cwd()}/data/baxel-test.db`,
      ),
    ).toThrow(/same database/i);
  });

  // Nothing on disk to protect, so neither rule has anything to say about it.
  it('accepts an in-memory database whatever it is compared against', () => {
    expect(() =>
      assertTestDatabaseUrl(':memory:', 'file:/srv/baxel/baxel.db'),
    ).not.toThrow();
  });

  it('rejects a URL the driver could not open', () => {
    expect(() =>
      assertTestDatabaseUrl('postgresql://postgres@localhost:5432/baxel_test'),
    ).toThrow(/must be a libsql URL/i);
  });

  it('compares against the ambient DATABASE_URL when none is passed', () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'file:/srv/baxel/shared-test.db';

    try {
      expect(() =>
        assertTestDatabaseUrl('file:///srv/baxel/shared-test.db'),
      ).toThrow(/same database/i);
    } finally {
      process.env.DATABASE_URL = previous;
    }
  });
});
