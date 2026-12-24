/**
 * The app's version, from package.json (the desktop build uses the same one). Before 1.0 CvMaker is a beta:
 * it works, but it is still in development and can change between versions.
 */
import pkg from '../../package.json' with { type: 'json' };
import { compareVersions } from './updates.ts';

export const APP_VERSION: string = pkg.version;
export const isBeta = (version: string = APP_VERSION) => compareVersions(version, '1.0.0') < 0;
