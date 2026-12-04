import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const worker = fileURLToPath(new URL('./visual_worker.py', import.meta.url));
const commands = {
  inventory: ['asset-directory'],
  build: ['asset-directory', 'manifest.json', 'new-output-directory'],
  diff: ['baseline-image', 'candidate-image', '[mask-image]'],
  audio: ['input.wav', '[new-output.wav|new-output.flac]']
};

export async function run(args) {
  const [command, ...values] = args;
  if (command === 'help' || command === '--help' || !command) return { commands };
  const fields = Object.hasOwn(commands, command) && commands[command];
  if (!fields || values.length < fields.filter(f => !f.startsWith('[')).length || values.length > fields.length) {
    throw new Error('Use visual help for command arguments');
  }
  const python = process.env.FOUNDRY_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  try {
    const { stdout } = await promisify(execFile)(python, ['-I', '-X', 'utf8', worker, command, ...values],
      { windowsHide: true, timeout: 180000, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' });
    return JSON.parse(stdout);
  } catch (error) {
    throw new Error(error.stderr?.trim() || 'Visual worker failed. Set FOUNDRY_PYTHON to Python 3 with Pillow installed. ' + error.message);
  }
}
