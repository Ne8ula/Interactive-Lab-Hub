const slides = [...document.querySelectorAll('.slide')];
const byId = id => document.getElementById(id);
let current = -1;

function showSlide() {
  const index = slides.findIndex(slide => slide.id === location.hash.slice(1));
  const next = Math.max(0, index);
  if (next === current) return;
  if (current >= 0) slides[current].querySelectorAll('video').forEach(video => video.pause());
  current = next;
  slides.forEach((slide, i) => { slide.hidden = i !== current; });
  document.body.dataset.dark = slides[current].classList.contains('dark');
  byId('position').textContent = String(current + 1).padStart(2, '0') + ' / 08';
  byId('prev').disabled = current === 0;
  byId('next').disabled = current === slides.length - 1;
  document.title = slides[current].querySelector('h1,h2').textContent.trim() + ' · Anywhere Door';
  if (document.activeElement.closest('.slide[hidden]')) {
    const heading = slides[current].querySelector('h1,h2');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}
function go(index) {
  const slide = slides[Math.max(0, Math.min(slides.length - 1, index))];
  if (slide !== slides[current]) {
    location.hash = slide.id;
    showSlide();
  }
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { /* Browser policies can disable full screen in embedded previews. */ }
}
byId('prev').onclick = () => go(current - 1);
byId('next').onclick = () => go(current + 1);
byId('fullscreen').onclick = fullscreen;
if (!document.fullscreenEnabled) byId('fullscreen').hidden = true;
window.addEventListener('hashchange', showSlide);
window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,textarea,video,select')) return;
  if (event.key === ' ' && event.target.closest('button,a,label')) return;
  const steps = { ArrowRight: current + 1, PageDown: current + 1, ' ': current + 1,
    ArrowLeft: current - 1, PageUp: current - 1, Home: 0, End: slides.length - 1 };
  if (event.key in steps) { event.preventDefault(); go(steps[event.key]); }
  if (event.key.toLowerCase() === 'f') fullscreen();
});

const evidenceButtons = [...document.querySelectorAll('[data-evidence]')];
for (const button of evidenceButtons) button.onclick = () => {
  evidenceButtons.forEach(item => {
    const active = item === button;
    item.setAttribute('aria-pressed', active);
    byId(item.dataset.evidence).hidden = !active;
  });
};

const modelViews = {
  assembly: ['assembly.webp', 'Blender assembly render', 'Closed six-panel door on the water tray'],
  open: ['open.webp', 'Blender assembly · open door', 'Open leaf showing the portrait display aperture'],
  service: ['service.webp', 'Blender assembly · service view', 'Rear view with the electronics and cable routes exposed']
};
const viewButtons = [...document.querySelectorAll('[data-view]')];
function selectModel(name) {
  const [src, caption, alt] = modelViews[name];
  byId('model-image').src = src;
  byId('model-image').alt = alt;
  byId('model-caption').textContent = caption;
  viewButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.view === name));
}
for (const button of viewButtons) button.onclick = () => selectModel(button.dataset.view);
let uploadUrl;
async function showScreenshot(file) {
  const url = URL.createObjectURL(file), image = new Image();
  image.src = url;
  try { await image.decode(); }
  catch { URL.revokeObjectURL(url); byId('model-caption').textContent = 'Choose a readable image file.'; return false; }
  if (uploadUrl) URL.revokeObjectURL(uploadUrl);
  uploadUrl = url;
  modelViews.custom = [url, 'Blender screenshot', 'Screenshot of the physical interface in Blender'];
  document.querySelector('[data-view="custom"]').hidden = false;
  selectModel('custom');
  return true;
}
// File access and local storage can be limited in classroom browser profiles.
let gallery;
try {
  const open = indexedDB.open('anywhere-door-midpoint', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('images');
  open.onsuccess = () => {
    gallery = open.result;
    const read = gallery.transaction('images').objectStore('images').get('physical-ui');
    read.onsuccess = () => { if (read.result && !uploadUrl) showScreenshot(read.result); };
  };
} catch { /* Images can still be displayed for this session. */ }
byId('upload').onchange = async event => {
  const file = event.target.files[0];
  if (!file || !await showScreenshot(file)) return;
  if (gallery) gallery.transaction('images','readwrite').objectStore('images').put(file,'physical-ui');
};

const display = byId('display-clip');
display.src = 'display-replay.mp4';
const playDisplay = document.querySelector('[data-play-display]');
playDisplay.onclick = async () => {
  if (display.paused) {
    if (display.ended) display.currentTime = 0;
    try { await display.play(); } catch { display.controls = true; }
  } else display.pause();
};
display.onplay = () => { playDisplay.textContent = 'Pause the reveal'; };
display.onpause = () => { playDisplay.textContent = display.currentTime > 0 && !display.ended ? 'Continue the reveal' : 'Play the reveal'; };
display.onended = () => { playDisplay.textContent = 'Replay the reveal'; };
byId('captions').src = URL.createObjectURL(new Blob([byId('caption-text').textContent.trim()], { type: 'text/vtt' }));
showSlide();
