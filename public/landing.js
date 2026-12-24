(() => {
  document.documentElement.classList.add('js-ready');

  const form = document.getElementById('landing-join-form');
  const input = document.getElementById('landing-code-input');
  const errorEl = document.getElementById('landing-join-error');

  if (input && errorEl) {
    input.addEventListener('input', () => {
      const cleaned = input.value.toUpperCase();
      if (input.value !== cleaned) {
        input.value = cleaned;
      }
      errorEl.classList.add('hidden');
    });
  }

  if (form && input && errorEl) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = input.value.replace(/[\s-]+/g, '').toUpperCase();
      if (!/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6,8}$/.test(code)) {
        errorEl.textContent = 'Enter a valid 6-character code (e.g. K7M9P2).';
        errorEl.classList.remove('hidden');
        return;
      }
      errorEl.classList.add('hidden');
      window.location.href = `/join/${encodeURIComponent(code)}`;
    });
  }

  // Smooth scroll-triggered reveals
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' },
    );

    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }
})();
