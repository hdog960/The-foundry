import { originSlug, snapshot } from '../core/snapshot.mjs';
import { realpathSync } from 'node:fs';

export const repository = 'hdog960/Fold-farer';
export const revision = '020caae8478deb0e8543355ae6f87d2efbe0917b';
export const webBlobs = {
  'index.html':'46de9e5f8ef8d1be5f9416149258287e1ca6d3ce',
  'styles.css':'0a178eb16e26c87e33a9debb245bb3654c12f038',
  'game.js':'8b2f0d1f0428b13b724765acfb7d9507408c7857',
  'sw.js':'6ae84ffc0432026f18f39c9068ab51d60db7343a',
  'manifest.webmanifest':'b26767bf13958fd102594066ccc9608f0c9fe75d',
  'icon.svg':'525a494b16e3d1d2d16046e4b570781dee18fca0',
  'icon-192.png':'51c9f81273f154631f22591d16aa47a374647539',
  'icon-512.png':'a460c044f77a032adfccf187a7d948384f477d5b',
  'apple-touch-icon.png':'15be41af9299da0481d6198493fbb266cd04e090'
};
export const webFiles = Object.keys(webBlobs);

export function foldFarerSnapshot(root) {
  const snap = snapshot(realpathSync(root));
  if (snap.sha !== revision || originSlug(snap.root)?.toLowerCase() !== repository.toLowerCase()) {
    throw Error('Mobile pilot requires its reviewed FoldFarer commit '+revision+'.');
  }
  return snap;
}
