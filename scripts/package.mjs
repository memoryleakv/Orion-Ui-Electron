import { packager } from '@electron/packager';

const [out] = await packager({
  dir: '.',
  out: process.argv[2] ?? 'release',
  overwrite: true,
  platform: 'win32',
  arch: 'x64',
  asar: true,
  icon: 'public/app.ico',
  // Only the two build folders and package.json are needed at runtime.
  ignore: (p) => p !== '' && !/^\/(dist|dist-electron|package\.json)(\/|$)/.test(p),
  prune: false,
});
console.log('packaged:', out);