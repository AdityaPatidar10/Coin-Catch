const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const { width, height } = canvas;
const basket = { x: width / 2, y: 532, width: 114 };
const sprites = {};
const keys = new Set();
let mode = 'start', score = 0, lives = 3, level = 1, best = 0;
let objects = [], labels = [], spawnTimer = 0, lastCoin = null;
let soundOn = true, audio, dragging = false;

try { best = Number(localStorage.getItem('coinCatchBest')) || 0; } catch {}
get('record').textContent = 'Best score · ' + best;

for (const name of ['basket', 'coin', 'diamond', 'bomb', 'heart']) {
  const image = new Image();
  sprites[name] = image;
  image.onload = draw;
  image.src = 'images/' + name + '.svg';
}

function beep(frequency) {
  if (!soundOn || !window.AudioContext) return;
  audio ??= new AudioContext();
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.type = 'square';
  tone.frequency.value = frequency;
  volume.gain.value = 0.035;
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.15);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.16);
}

function updateHeader() {
  level = 1 + [100, 250, 500, 750].filter(n => score >= n).length
          + Math.max(0, Math.floor((score - 750) / 300));
  get('score').textContent = String(score).padStart(4, '0');
  get('level').textContent = String(level).padStart(2, '0');
  [...get('lives').children].forEach((heart,i) => heart.style.opacity = i < lives ? 1 : .2);
  get('lives').ariaLabel = lives + ' lives';
}

function changeMode(next) {
  mode = next;
  keys.clear();
  dragging = false;
  const paused = mode === 'paused';
  get('menu').hidden = mode === 'playing';
  get('menu').classList.add('shade');
  get('logo').hidden = true;
  const title = document.querySelector('h1');
  title.hidden = false;
  title.textContent = paused ? 'Paused' : 'Game over';
  get('pause').disabled = mode === 'over';
  get('pause').textContent = paused ? '▶' : 'Ⅱ';
  get('pause').ariaLabel = paused ? 'Resume' : 'Pause';
  get('pause').title = get('pause').ariaLabel + ' (P)';
  get('play').textContent = paused ? '▶ Resume' : '▶ Play again';
  get('record').textContent = 'Score ' + score + ' · Best ' + best;
  get('hint').textContent = paused ? 'Press P to resume' : 'Level ' + level;
}

function start() {
  if (mode === 'playing') return;
  if (mode !== 'paused') {
    score = 0;
    lives = 3;
    objects = [];
    labels = [];
    basket.x = width / 2;
    lastCoin = null;
    spawnTimer = 0;
    updateHeader();
  }
  changeMode('playing');
  beep(520);
}

function pause() {
  if (mode === 'playing') changeMode('paused');
  else if (mode === 'paused') start();
}
get('pause').onclick = pause;
get('play').onclick = start;
get('sound').onclick = () => {
  soundOn = !soundOn;
  get('sound').textContent = soundOn ? '♫' : '×';
  get('sound').ariaPressed = soundOn;
  beep(650);
};
window.addEventListener('blur', () => {
  if (mode === 'playing') pause();
});
window.addEventListener('keydown', e => {
  const key = e.key.toLowerCase();
  if (key.startsWith('arrow')) e.preventDefault();
  if (!e.repeat && (key === 'p' || key === 'escape')) pause();
  if (key === 'Enter' && e.target === document.body && !e.repeat) start();
  keys.add(key);
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

function move(x) {
  const half = basket.width / 2;
  basket.x = Math.max(half, Math.min(width - half, x));
}
function drag(e) {
  if (!dragging || mode !== 'playing') return;
  const area = canvas.getBoundingClientRect();
  move((e.clientX - area.left) * width / area.width);
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId);
  dragging = true;
  drag(e);
};
canvas.onpointermove = drag;
canvas.onlostpointercapture = () => dragging = false;

// Keep successive required catches within reach at keyboard speed.
function spawn(interval) {
  const roll = Math.random();
  const type = lastCoin === null ? 'coin' : roll < .65 ? 'coin' :
               roll < .85 ? 'bomb' : roll < .95 ? 'diamond' : 'heart';
  let x = 32 + Math.random() * (width - 64);
  if (type === 'coin') {
    if (lastCoin !== null) {
      const reach = 420 * interval;
      const left = Math.max(32, lastCoin - reach);
      const right = Math.min(width - 32, lastCoin + reach);
      x = left + Math.random() * (right - left);
    }
    lastCoin = x;
  }
  objects.push({ type, x, y: -24 });
}

function resolve(item, caught) {
  let message;
  if (!caught || item.type === 'bomb') {
    lives--;
    message = '-1 life';
    beep(100);
  } else if (item.type === 'heart') {
    message = lives < 3 ? '+1 life' : 'Full';
    lives = Math.min(3, lives + 1);
    beep(960);
  } else {
    const points = item.type === 'coin' ? 10 : 50;
    score += points;
    message = '+' + points;
    beep(points === 10 ? 720 : 1100);
    if (score > best) {
      best = score;
      try { localStorage.setItem('coinCatchBest', best); } catch {}
    }
  }
  labels.push({ x: Math.max(50, Math.min(width - 50,item.x)), age: 0, message });
  updateHeader();
  if (!lives) changeMode('over');
}

function update(dt) {
  const right = keys.has('arrowright') || keys.has('d');
  const left = keys.has('arrowleft') || keys.has('a');
  move(basket.x + (right - left) * 560 * dt);
  const interval = Math.max(.39, 1.04 - .105 * (level - 1));
  const speed = Math.min(460, 185 + 33 * (level - 1));
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawn(interval);
    spawnTimer += interval;
  }
  labels = labels.filter(label => (label.age += dt) < .62);
  for (let i = objects.length - 1; i >= 0; i--) {
    const item = objects[i];
    item.y += speed * dt;
    const caught = item.y + 19 >= basket.y && item.y <= basket.y + 9 &&
                   Math.abs(item.x - basket.x) < basket.width / 2 + 9;
    if (caught || item.y > height + 24) {
      objects.splice(i, 1);
      if (caught || item.type === 'coin') resolve(item, caught);
      if (mode === 'over') break;
    }
  }
}

function draw() {
  ctx.clearRect(0, 0, width, height);
  if (sprites.basket.naturalWidth)
    ctx.drawImage(sprites.basket, Math.round(basket.x - 57), basket.y, 114, 42);
  for (const item of objects) {
    const image = sprites[item.type];
    if (image.naturalWidth) ctx.drawImage(image, Math.round(item.x)-21, Math.round(item.y)-21, 42, 42);
  }
  ctx.font = 'bold 23px monospace';
  ctx.textAlign = 'center';
  for (const label of labels) {
    ctx.globalAlpha = 1 - label.age / .62;
    ctx.fillStyle = label.message.startsWith('-') ? '#ff8495' : '#ffed88';
    ctx.fillText(label.message, label.x, 490 - label.age * 85);
  }
  ctx.globalAlpha = 1;
}

// Measure time in seconds so motion is independent of the refresh rate.
let previous = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - previous) / 1000);
  previous = now;
  if (mode === 'playing') {
    update(dt);
    draw();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
