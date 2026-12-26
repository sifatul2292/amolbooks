import { posix } from 'path';

/** The path a static file server would open: the same file can be asked for as %2D, //, /../ or in capitals. */
export function staticRequestPath(requestPath: string): string {
  try {
    return posix.normalize(decodeURIComponent(requestPath).replace(/\\/g, '/')).toLowerCase();
  } catch (_error) {
    return ''; // express.static refuses these itself.
  }
}
