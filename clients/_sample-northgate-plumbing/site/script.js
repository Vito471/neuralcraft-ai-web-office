// Mobile menu toggle
const toggle = document.querySelector('.menu-toggle');
const nav = document.getElementById('nav');
toggle.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
});
nav.addEventListener('click', (e) => {
  if (e.target.closest('a')) {
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }
});

// Footer year
document.getElementById('year').textContent = new Date().getFullYear();

// Local preview only: Netlify handles the real form submission once deployed.
const form = document.querySelector('.quote-form');
if (location.hostname === 'localhost' || location.protocol === 'file:') {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    form.querySelector('.form-note').textContent = 'Thanks — this is a preview, so nothing was sent.';
  });
}
