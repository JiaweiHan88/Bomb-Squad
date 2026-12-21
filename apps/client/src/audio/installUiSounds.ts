import { MENU } from './cues.js';
import { playSound, unlockSound } from './player.js';

/**
 * Page-wide sound wiring: unlock audio on the first gesture, and tap on every
 * enabled button. Delegated, so no component has to know about sound. The bomb
 * is a canvas, so module clicks never reach the tap.
 */
export function installUiSounds(): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('button')) playSound(MENU);
  };
  window.addEventListener('pointerdown', unlockSound);
  window.addEventListener('keydown', unlockSound);
  window.addEventListener('click', onClick);
  return () => {
    window.removeEventListener('pointerdown', unlockSound);
    window.removeEventListener('keydown', unlockSound);
    window.removeEventListener('click', onClick);
  };
}
