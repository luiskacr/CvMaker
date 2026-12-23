// electron-builder skips node_modules in extraResources, so the Next server is copied here in full.
const { cpSync, rmSync } = require('node:fs');
const path = require('node:path');
exports.default = async (ctx) => {
  const res =
    ctx.electronPlatformName === 'darwin'
      ? path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
      : path.join(ctx.appOutDir, 'resources');
  const dest = path.join(res, 'server');
  rmSync(dest, { recursive: true, force: true });
  cpSync(path.join(ctx.packager.projectDir, '.next-desktop', 'standalone'), dest, {
    recursive: true,
    dereference: true,
  });
};
