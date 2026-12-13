// Stop animation outside the viewport, in background tabs, or with reduced motion.
(() => {
  const frame = document.querySelector('.art-frame');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let inView = false;
  const sync = () => frame.classList.toggle('motion-active', inView && !document.hidden && !motion.matches);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }, {threshold: 0.02});
    observer.observe(frame);
  } else { inView = true; }
  document.addEventListener('visibilitychange', sync);
  if (motion.addEventListener) motion.addEventListener('change', sync);
  else if (motion.addListener) motion.addListener(sync);
  sync();
})();
