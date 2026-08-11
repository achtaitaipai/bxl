import { describe, expect, it } from 'vitest';
import { caller } from '#tests/helpers/caller';

describe('health', () => {
  it('answers the check signed out', async () => {
    const result = await caller().health.check();

    expect(result.status).toBe('ok');
    expect(result.uptime).toBeGreaterThanOrEqual(0);
  });

  it('echoes its input back', async () => {
    await expect(caller().health.echo({ message: 'coucou' })).resolves.toEqual({
      message: 'coucou',
    });
  });

  it('rejects an input the schema does not accept', async () => {
    await expect(
      // The point of the test: a caller that ignores the contract.
      caller().health.echo({ message: 42 } as unknown as { message: string }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
