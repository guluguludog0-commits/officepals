import { fileURLToPath } from 'node:url';
import { areHooksInstalled, installHooks, uninstallHooks } from '../src/install.mjs';
import { DEFAULT_PORT, claudeSettingsPath, codexHooksPath } from '../src/paths.mjs';
import { startServer } from '../src/server.mjs';

const settings = { claude: claudeSettingsPath, codex: codexHooksPath };
const command = process.argv[2];

try {
  if (command === 'serve') {
    const server = await startServer({
      port: DEFAULT_PORT,
      webDir: fileURLToPath(new URL('../web/', import.meta.url)),
      log: (message) => console.error(message),
    });
    // The desktop host owns this pipe. EOF also shuts down an orphaned server.
    process.stdin.once('end', async () => {
      await server.close();
      process.exit(0);
    });
    process.stdin.resume();
    console.log('READY');
  } else if (['install', 'uninstall', 'refresh'].includes(command)) {
    for (const [provider, file] of Object.entries(settings)) {
      if (command === 'uninstall') uninstallHooks({ provider });
      else if (command === 'install' || areHooksInstalled(file(), undefined, provider)) {
        installHooks({ provider, node: process.execPath });
      }
    }
  } else {
    throw new Error('Unknown Windows backend command.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
