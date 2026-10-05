import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { CodeExecutionService } from './code-execution.service.js';

describe('CodeExecutionService', () => {
  const service = new CodeExecutionService();
  const originalUrl = process.env.CODE_EXECUTION_SERVICE_URL;
  const originalToken = process.env.CODE_EXECUTION_SERVICE_TOKEN;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalUrl === undefined) delete process.env.CODE_EXECUTION_SERVICE_URL;
    else process.env.CODE_EXECUTION_SERVICE_URL = originalUrl;
    if (originalToken === undefined) delete process.env.CODE_EXECUTION_SERVICE_TOKEN;
    else process.env.CODE_EXECUTION_SERVICE_TOKEN = originalToken;
  });

  it('fails closed when no isolated runner is configured', async () => {
    delete process.env.CODE_EXECUTION_SERVICE_URL;

    await expect(service.runCode({ language: 'python', code: 'print(1)' }))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('forwards code to the isolated runner and returns only execution output', async () => {
    const token = 'a'.repeat(32);
    process.env.CODE_EXECUTION_SERVICE_URL = 'http://runner:2000';
    process.env.CODE_EXECUTION_SERVICE_TOKEN = token;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        stdout: '1\n',
        stderr: '',
        exitCode: 0,
        hiddenTests: ['must not be returned'],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.runCode({ language: 'Python', code: 'print(1)' })).resolves.toEqual({
      language: 'python',
      output: '1\n',
      error: '',
      exitCode: 0,
      timedOut: false,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, request] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url).toEqual(new URL('/v1/execute', 'http://runner:2000'));
    expect(request).toMatchObject({
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ language: 'python', source: 'print(1)', timeoutMs: 10_000 }),
    });
  });
});
