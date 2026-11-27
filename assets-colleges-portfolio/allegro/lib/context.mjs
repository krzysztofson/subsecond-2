// Ścieżki projektu i środowiska Allegro.
import path from 'node:path';

export const ENVS = ['sandbox', 'production'];

export const HOSTS = {
  production: {
    auth: 'https://allegro.pl',
    api: 'https://api.allegro.pl',
    upload: 'https://upload.allegro.pl',
  },
  sandbox: {
    auth: 'https://allegro.pl.allegrosandbox.pl',
    api: 'https://api.allegro.pl.allegrosandbox.pl',
    upload: 'https://upload.allegro.pl.allegrosandbox.pl',
  },
};

/**
 * @param {{scriptDir:string, dir?:string, env?:string}} opts
 *   scriptDir — katalog allegro.mjs (narzędzia: .bin/, scripts/)
 *   dir — katalog projektu (oferty/, grafiki/, build/, state/, .secrets/, .env); domyślnie scriptDir
 */
export function createContext({ scriptDir, dir, env = 'sandbox' }) {
  if (!ENVS.includes(env)) throw new Error(`nieznane środowisko „${env}” (dozwolone: ${ENVS.join(', ')})`);
  const root = path.resolve(dir ?? scriptDir);
  return {
    env,
    root,
    scriptDir,
    hosts: HOSTS[env],
    offersDir: path.join(root, 'oferty'),
    grafikiDir: path.join(root, 'grafiki'),
    buildDir: path.join(root, 'build'),
    stateDir: path.join(root, 'state'),
    secretsDir: path.join(root, '.secrets'),
    envFile: path.join(root, '.env'),
    binDir: path.join(scriptDir, '.bin'),
    ocrSource: path.join(scriptDir, 'scripts', 'ocr.swift'),
    rel: (p) => path.relative(root, p) || '.',
  };
}
