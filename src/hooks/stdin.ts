/**
 * Pruuf Hooks — Read JSON from stdin with timeout
 * Adapted from clawck's proven implementation.
 */

export function readStdin(timeoutMs = 1000): Promise<string> {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      resolve('');
      return;
    }

    const chunks: Buffer[] = [];
    let resolved = false;

    const finish = () => {
      if (resolved) return;
      resolved = true;
      process.stdin.removeAllListeners();
      resolve(Buffer.concat(chunks).toString('utf-8'));
    };

    const timer = setTimeout(finish, timeoutMs);

    process.stdin.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });

    process.stdin.on('end', () => {
      clearTimeout(timer);
      finish();
    });

    process.stdin.on('error', () => {
      clearTimeout(timer);
      finish();
    });

    process.stdin.resume();
  });
}
