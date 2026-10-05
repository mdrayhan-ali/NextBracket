import {
  BadRequestException,
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { RunCodeDto } from './dto/run-code.dto.js';

const SUPPORTED_LANGUAGES = new Set([
  'python',
  'javascript',
  'java',
  'cpp',
]);
const MAX_EXECUTION_MS = 10_000;
const REQUEST_TIMEOUT_MS = 15_000;

interface SandboxResult {
  stdout?: unknown;
  stderr?: unknown;
  exitCode?: unknown;
  timedOut?: unknown;
}

@Injectable()
export class CodeExecutionService {
  private readonly logger = new Logger(CodeExecutionService.name);

  async runCode(dto: RunCodeDto) {
    const language = dto.language.toLowerCase();
    if (!SUPPORTED_LANGUAGES.has(language)) {
      throw new BadRequestException(
        `Unsupported language. Supported languages: ${[...SUPPORTED_LANGUAGES].join(', ')}`,
      );
    }

    const serviceUrl = process.env.CODE_EXECUTION_SERVICE_URL;
    if (!serviceUrl) {
      throw new ServiceUnavailableException('Isolated code execution is not configured');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(new URL('/v1/execute', serviceUrl), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.CODE_EXECUTION_SERVICE_TOKEN
            ? { Authorization: `Bearer ${process.env.CODE_EXECUTION_SERVICE_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({
          language,
          source: dto.code,
          timeoutMs: MAX_EXECUTION_MS,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.error(`Sandbox service returned HTTP ${response.status}`);
        throw new BadGatewayException('The isolated execution service rejected the request');
      }

      const result = await response.json() as SandboxResult;
      if (
        (result.stdout !== undefined && typeof result.stdout !== 'string')
        || (result.stderr !== undefined && typeof result.stderr !== 'string')
        || (result.exitCode !== undefined && typeof result.exitCode !== 'number')
      ) {
        this.logger.error('Sandbox service returned an invalid response');
        throw new BadGatewayException('The isolated execution service returned an invalid response');
      }

      return {
        language,
        output: result.stdout ?? '',
        error: result.stderr ?? '',
        exitCode: result.exitCode ?? null,
        timedOut: result.timedOut === true,
      };
    } catch (error) {
      if (error instanceof BadGatewayException) {
        throw error;
      }
      if (controller.signal.aborted) {
        throw new GatewayTimeoutException('Code execution exceeded the time limit');
      }
      this.logger.error('Could not reach isolated code execution service');
      throw new ServiceUnavailableException('Isolated code execution is temporarily unavailable');
    } finally {
      clearTimeout(timeout);
    }
  }
}
