declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}

declare module 'node:assert/strict' {
  interface Assert {
    equal(actual: unknown, expected: unknown): void;
    deepEqual(actual: unknown, expected: unknown): void;
    match(actual: string, expected: RegExp): void;
    throws(block: () => unknown, expected?: RegExp): void;
  }
  const assert: Assert;
  export default assert;
}

declare module 'node:test' {
  type TestBody = () => void | Promise<void>;
  export default function test(name: string, body: TestBody): void;
}

declare const process: {
  argv: string[];
  stdout: { write(value: string): void };
  exitCode?: number;
};
