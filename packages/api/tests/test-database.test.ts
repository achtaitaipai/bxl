import { assertTestDatabaseUrl } from '@repo/env/test-database';
import { describe, expect, it } from 'vitest';

describe('test database safety', () => {
  it('accepts a dedicated test database', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'postgresql://postgres:postgres@localhost:5433/template_test',
        'postgresql://postgres:postgres@localhost:5432/template',
      ),
    ).not.toThrow();
  });

  it('rejects a database without a test marker', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'postgresql://postgres:postgres@db.example.com/template',
      ),
    ).toThrow(/must identify a test database/i);
  });

  it('rejects equivalent database URLs', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'postgresql://test-user:test-password@127.0.0.1/template_test?sslmode=disable',
        'postgres://another-user:another-password@localhost:5432/template_test?application_name=dev',
      ),
    ).toThrow(/same database/i);
  });

  it('honours host and port query overrides used by the Postgres driver', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'postgresql://test-user:test-password@db.example.com:5433/template_test?host=localhost&port=5432',
        'postgresql://app-user:app-password@127.0.0.1/template_test',
      ),
    ).toThrow(/same database/i);
  });

  it('sees through an IPv6 loopback spelling', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'postgresql://test-user:test-password@[::1]:5432/template_test',
        'postgresql://app-user:app-password@localhost:5432/template_test',
      ),
    ).toThrow(/same database/i);
  });

  // `pg` takes the database from the path alone, so a name in the query string
  // is decoration — and reading it would let this URL through on the strength
  // of a marker the connection never carries.
  it('ignores a database name in the query string', () => {
    expect(() =>
      assertTestDatabaseUrl(
        'postgresql://postgres:postgres@localhost:5432/template?database=template_test',
        'postgresql://postgres:postgres@localhost:5432/template',
      ),
    ).toThrow(/must identify a test database/i);
  });

  it('compares against the ambient DATABASE_URL when none is passed', () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL =
      'postgresql://app-user:app-password@localhost:5432/shared_test';

    try {
      expect(() =>
        assertTestDatabaseUrl(
          'postgresql://test-user:test-password@127.0.0.1/shared_test',
        ),
      ).toThrow(/same database/i);
    } finally {
      process.env.DATABASE_URL = previous;
    }
  });
});
