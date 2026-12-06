import './style.css';
import gsap from 'gsap';
import { MustangStudioScene } from './components/MustangStudioScene.js';

const canvas = document.getElementById('webgl-canvas');
const heroHeadline = document.getElementById('hero-headline');
const heroSub = document.getElementById('hero-sub');
const arcSvg = document.getElementById('reveal-arc');
const arcProgress = document.getElementById('arc-progress');
const arcKnob = document.getElementById('arc-knob');
const arcLabel = document.getElementById('arc-label');
const camPills = document.querySelectorAll('.cam-pill[data-cam]');
const btnAutoPlay = document.getElementById('btn-autoplay');
const toast = document.getElementById('toast');

const studio = new MustangStudioScene(canvas);

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2400);
}

let revealTarget = 0;

function updateArcUI(val) {
  const t = Math.max(0, Math.min(1, val));
  revealTarget = t;
  studio.setReveal(t);

  const x = (1 - t) * (1 - t) * 18 + 2 * (1 - t) * t * 105 + t * t * 192;
  const y = (1 - t) * (1 - t) * 50 + 2 * (1 - t) * t * 6 + t * t * 50;
  arcKnob.setAttribute('cx', x.toFixed(1));
  arcKnob.setAttribute('cy', y.toFixed(1));
  arcProgress.setAttribute('stroke-dashoffset', (194 * (1 - t)).toFixed(1));

  const pct = Math.round(t * 100);
  arcLabel.textContent = `${pct}% UNVEILED · DRAG OR SCROLL`;
  heroHeadline.classList.toggle('dimmed', t > 0.55);
  heroSub.textContent = t > 0.7
    ? '1968 MUSTANG FASTBACK · CALIFORNIA APC 420'
    : '1968 MUSTANG FASTBACK · DRAG ARC OR SCROLL TO UNVEIL';

  const clothBtn = document.getElementById('btn-toggle-cloth');
  if (clothBtn) clothBtn.textContent = t > 0.5 ? 'Re-cover 0%' : 'Unveil 100%';
}

let autoTimeline = null;
function stopAutoPlay() {
  if (autoTimeline) {
    autoTimeline.kill();
    autoTimeline = null;
    btnAutoPlay.classList.remove('active');
    btnAutoPlay.textContent = 'AUTO PLAY';
  }
}

function selectCamera(index) {
  studio.setCameraPreset(index);
  camPills.forEach((btn, i) => btn.classList.toggle('active', i === index));
}

camPills.forEach((btn) => {
  btn.addEventListener('click', () => {
    stopAutoPlay();
    selectCamera(Number(btn.dataset.cam));
  });
});

let draggingArc = false;
function setRevealFromArcPointer(clientX) {
  const rect = arcSvg.getBoundingClientRect();
  updateArcUI((clientX - rect.left) / rect.width);
}

arcSvg.addEventListener('pointerdown', (e) => {
  stopAutoPlay();
  draggingArc = true;
  arcSvg.setPointerCapture(e.pointerId);
  setRevealFromArcPointer(e.clientX);
});
arcSvg.addEventListener('pointermove', (e) => {
  if (draggingArc) setRevealFromArcPointer(e.clientX);
});
arcSvg.addEventListener('pointerup', () => {
  draggingArc = false;
});

window.addEventListener('wheel', (e) => {
  stopAutoPlay();
  updateArcUI(revealTarget + e.deltaY * 0.0008);
}, { passive: true });

btnAutoPlay.addEventListener('click', () => {
  if (autoTimeline) {
    stopAutoPlay();
    return;
  }
  btnAutoPlay.classList.add('active');
  btnAutoPlay.textContent = 'STOP';
  updateArcUI(0);
  selectCamera(0);

  const state = { reveal: 0 };
  autoTimeline = gsap.timeline({
    onComplete: () => {
      btnAutoPlay.classList.remove('active');
      btnAutoPlay.textContent = 'AUTO PLAY';
      autoTimeline = null;
    }
  });

  autoTimeline
    .to(state, {
      reveal: 1,
      duration: 4.5,
      ease: 'power2.inOut',
      onUpdate: () => updateArcUI(state.reveal)
    })
    .call(() => selectCamera(1), null, '+=0.8')
    .to({}, { duration: 3.8 })
    .call(() => selectCamera(2))
    .to({}, { duration: 3.8 });
});

const drawers = document.querySelectorAll('.drawer');
function openDrawer(id) {
  drawers.forEach((d) => (d.id === id ? d.classList.toggle('open') : d.classList.remove('open')));
}

document.getElementById('btn-build').addEventListener('click', () => openDrawer('drawer-build'));
document.getElementById('btn-offers').addEventListener('click', () => openDrawer('drawer-offers'));
document.getElementById('btn-menu').addEventListener('click', () => openDrawer('drawer-menu'));
document.getElementById('menu-open-build').addEventListener('click', () => openDrawer('drawer-build'));

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.close).classList.remove('open');
  });
});

let stripeEnabled = true;
let lightsEnabled = true;
const priceEl = document.getElementById('build-price');

function updatePrice() {
  const total = 66500 + (stripeEnabled ? 1200 : 0) + (lightsEnabled ? 700 : 0);
  priceEl.textContent = '$' + total.toLocaleString('en-US');
}

document.querySelectorAll('#paint-swatches .swatch').forEach((sw) => {
  sw.addEventListener('click', () => {
    document.querySelectorAll('#paint-swatches .swatch').forEach((s) => s.classList.remove('active'));
    sw.classList.add('active');
    studio.setPaintColor(sw.dataset.color);
  });
});

document.getElementById('toggle-stripe').addEventListener('click', (e) => {
  stripeEnabled = !stripeEnabled;
  studio.setStripeVisible(stripeEnabled);
  e.target.classList.toggle('active', stripeEnabled);
  e.target.textContent = stripeEnabled ? 'Included' : 'Removed';
  updatePrice();
});

document.getElementById('toggle-lights').addEventListener('click', (e) => {
  lightsEnabled = !lightsEnabled;
  studio.setLightsEnabled(lightsEnabled);
  e.target.classList.toggle('active', lightsEnabled);
  e.target.textContent = lightsEnabled ? 'On' : 'Off';
  updatePrice();
});

document.getElementById('btn-toggle-cloth').addEventListener('click', () => {
  stopAutoPlay();
  updateArcUI(revealTarget > 0.5 ? 0 : 1);
});

document.getElementById('glb-upload').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    studio.loadCustomGLB(
      ev.target.result,
      () => showToast('Loaded ' + file.name),
      () => showToast('Could not parse .GLB file')
    );
  };
  reader.readAsArrayBuffer(file);
});

document.getElementById('btn-share').addEventListener('click', () => {
  const url = window.location.href;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).catch(() => {});
  } else {
    const ta = document.createElement('textarea');
    ta.value = url;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (err) {}
    document.body.removeChild(ta);
  }
  showToast('Link copied to clipboard');
});

updateArcUI(0);
