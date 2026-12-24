// Background piano with a gentle fade. Browsers only allow sound after a tap, so it starts on "Enter".
import gsap from 'gsap';
export function createMusic(button) {
  const a = new Audio(`${import.meta.env.BASE_URL}assets/audio/museum-theme.mp3`);
  a.loop = true; a.volume = 0; a.preload = 'auto';
  let on = false;
  const set = (v) => {
    on = v; button.setAttribute('aria-pressed', String(v)); button.setAttribute('aria-label', v ? 'Turn music off' : 'Turn music on');
    gsap.killTweensOf(a);
    if (v) a.play().then(() => gsap.to(a, { volume: 0.55, duration: 2.5 })).catch(() => { on = false; button.setAttribute('aria-pressed', 'false'); });
    else gsap.to(a, { volume: 0, duration: 0.5, onComplete: () => a.pause() });
  };
  button.addEventListener('click', () => set(!on));
  let resume = false;
  document.addEventListener('visibilitychange', () => { if (document.hidden) { resume = on; a.pause(); } else if (resume) a.play().catch(() => {}); });
  return { start: () => set(true) };
}
