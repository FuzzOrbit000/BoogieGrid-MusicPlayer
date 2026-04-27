/* Some techniques from
https://p5js.org/zh-Hans/reference/p5/WEBGL/
https://p5js.org/zh-Hans/examples/3d-geometries/
https://editor.p5js.org/jfforero/sketches/FYr5O5bAx
https://www.youtube.com/watch?v=nqiKWXUX-o8&list=PLRqwX-V7Uu6bPhi8sS1hHJ77n3zRO9FR_
*/

// ─── Theme System ─────────────────────────────────────────────────────────────
// Plates store a colorKey ('red' | 'blue' | 'grey' | 'yellow').
// The actual hex is resolved from activeTheme().colors at draw time,
// so switching themes updates all objects instantly without reinitialising.
const COLOR_KEY_SEQUENCE = ['yellow', 'grey', 'blue', 'red'];

const THEMES = [
  {
    id: 'day',
    label: 'Day',
    solidBg: '#F1F2ED',   // opaque – drawn with background() in WEBGL
    cssBg: '#F1F2ED',
    colors: {
      red:    '#A03225',
      blue:   '#486FBE',
      grey:   '#D8D6C7',
      yellow: '#EBD42B',
      line:   '#606060',
    },
    particleColors: ['#A03225', '#486FBE', '#D8D6C7', '#EBD42B'],
    colorChangeInterval: 2000,
  },
  {
    id: 'dusk',
    label: 'Dusk',
    solidBg: null,          // gradient – canvas cleared to transparent
    cssBg: 'linear-gradient(to bottom, #A8C2FF, #FAAB6F)',
    colors: {
      red:    '#8C2E22',   // muted dark red
      blue:   '#4A6898',   // desaturated slate blue
      grey:   '#9C9080',   // warm muted grey
      yellow: '#B88520',   // warm amber
      line:   '#C8A870',   // dim warm LED glow
    },
    particleColors: ['#F5C87A', '#F0A070', '#D8B890', '#FAD080'],
    colorChangeInterval: 2500,
  },
  {
    id: 'night',
    label: 'Night',
    solidBg: null,
    cssBg: 'linear-gradient(to bottom, #032B48, #002382)',
    colors: {
      red:    '#4A1208',   // dark maroon silhouette
      blue:   '#0D2040',   // deep navy silhouette
      grey:   '#1A2A38',   // dark charcoal silhouette
      yellow: '#2C1C00',   // near-black olive silhouette
      line:   '#fffd96ff',   // bright cyan LED building outline
    },
    particleColors: ['#FFD700', '#FF8C00', '#00E5FF', '#B0E0FF', '#FFFFFF'],
    colorChangeInterval: 3000,
  },
];

let themeIndex = 0;
function activeTheme() { return THEMES[themeIndex]; }

function switchTheme(dir) {
  themeIndex = (themeIndex + dir + THEMES.length) % THEMES.length;
  let t = activeTheme();
  document.body.style.background = t.cssBg;
  document.getElementById('mode-label').textContent = t.label;
}

// ─── Audio state ─────────────────────────────────────────────────────────────
let audioEl;
let audioCtx = null;
let analyser  = null;
let gainNode  = null;
let isPlaying = false;
let volume    = 0.5;

function initWebAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize               = 2048;
  analyser.smoothingTimeConstant = 0.8;
  gainNode = audioCtx.createGain();
  gainNode.gain.value = volume;
  let source = audioCtx.createMediaElementSource(audioEl);
  source.connect(gainNode);
  gainNode.connect(analyser);
  analyser.connect(audioCtx.destination);
}

function getSpectrum() {
  if (!analyser) return new Array(1024).fill(0);
  let data = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(data);
  return data;
}

// ─── Scene ────────────────────────────────────────────────────────────────────
class Scene {
  constructor() {
    // plateConfigs use colorKey strings; actual hex is looked up per-frame from activeTheme()
    this.plateConfigs = [
      { x: -200, y: -130, z: -40,  w: 200, h: 10, d: 80,  colorKey: 'grey'   },
      { x:  -50, y:  200, z: -20,  w: 200, h: 10, d: 80,  colorKey: 'grey'   },
      { x:  100, y:    0, z: -15,  w: 120, h: 10, d: 100, colorKey: 'blue'   },
      { x: -150, y:   50, z: -30,  w: 80,  h: 10, d: 80,  colorKey: 'red'    },
      { x:  -10, y:  -50, z: -25,  w: 80,  h: 10, d: 80,  colorKey: 'red'    },
      { x:  200, y:  100, z: -10,  w: 80,  h: 10, d: 180, colorKey: 'yellow' },
      { x: -250, y:   30, z: -20,  w: 80,  h: 10, d: 200, colorKey: 'yellow' },
      { x:  130, y: -150, z:   0,  w: 200, h: 10, d: 80,  colorKey: 'yellow' },
    ];
    this.verticalLines = [];
    this.initializeVerticalLines();
    this.plates = [];
    this.initializePlates();
    this.randomBoxes = [];
    this.initializeRandomBoxes();
    this.particles = [];
  }

  initializeVerticalLines() {
    for (let cfg of this.plateConfigs) {
      for (let corner of [
        { x: cfg.x - cfg.w / 2, y: cfg.y - cfg.d / 2 },
        { x: cfg.x + cfg.w / 2, y: cfg.y + cfg.d / 2 },
      ]) {
        this.verticalLines.push(new VerticalLine(corner.x, corner.y, cfg.z, 300, 5));
      }
    }
  }

  initializePlates() {
    this.plates = this.plateConfigs.map(cfg => {
      let plate      = new Plate(cfg.x, cfg.y, cfg.z, cfg.w, cfg.h, cfg.d);
      plate.colorKey = cfg.colorKey;
      plate.keyIndex = Math.max(0, COLOR_KEY_SEQUENCE.indexOf(cfg.colorKey));
      plate.lastColorChange = millis() - random(0, 2000);
      return plate;
    });
  }

  initializeRandomBoxes() {
    let colorKeys = ['red', 'blue', 'grey', 'yellow'];
    for (let i = 0; i < 20; i++) {
      let colorKey = random(colorKeys);
      let size     = random(10, 30);
      let base     = random(this.verticalLines);
      let box      = new Plate(
        base.x + random(-10, 10), base.y + random(-10, 10), random(-40, -300),
        size, size, size
      );
      box.originalSize = size;
      box.freqIndex    = floor(random(0, 1024));
      box.colorKey     = colorKey;
      box.keyIndex     = COLOR_KEY_SEQUENCE.indexOf(colorKey);
      this.randomBoxes.push(box);
    }
  }

  draw(spectrum) {
    let t = activeTheme();

    // Background: solid fill for day, transparent for gradient modes
    if (t.solidBg) {
      background(t.solidBg);
    } else {
      clear(); // canvas transparent → body CSS gradient shows through
    }

    // Vertical lines – color & height driven by audio spectrum
    for (let line of this.verticalLines) {
      let idx         = floor(map(line.x, -400, 400, 0, spectrum.length - 1));
      let heightScale = map(spectrum[idx], 0, 255, 0.5, 1.5);
      line.currentHeight = line.baseHeight * heightScale;
      line.draw(t.colors.line);
    }

    // Plates – color resolved from current theme per colorKey
    for (let plate of this.plates) {
      if (isPlaying) plate.updateColor(t.colorChangeInterval);
      plate.draw(t.colors[plate.colorKey]);
    }

    // Random boxes – audio-reactive scale, theme color
    for (let box of this.randomBoxes) {
      let s = map(spectrum[box.freqIndex], 0, 255, 0.5, 2.0);
      box.width = box.height = box.depth = box.originalSize * s;
      box.draw(t.colors[box.colorKey]);
    }

    // Particles – spawn and fade
    if (isPlaying) {
      for (let i = 0; i < 5; i++) {
        let angle  = random(TWO_PI);
        let radius = 350 + random(-20, 20);
        let speed  = 0.8 + random(-3, 3);
        this.particles.push(new Particle(
          radius * cos(angle), radius * sin(angle), -40,
          speed, angle, random(t.particleColors)
        ));
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      this.particles[i].update();
      this.particles[i].draw();
      if (this.particles[i].isFinished()) this.particles.splice(i, 1);
    }
  }

  resetPlatesColorTime() {
    this.plates.forEach(p => { p.lastColorChange = millis() - random(0, 2000); });
  }
}

// ─── Particle ─────────────────────────────────────────────────────────────────
class Particle {
  constructor(x, y, z, speed, angle, col) {
    this.x = x; this.y = y; this.z = z;
    this.speed = speed; this.angle = angle; this.col = col;
    this.alpha = 255;
  }
  update() {
    this.x += this.speed * cos(this.angle);
    this.y += this.speed * sin(this.angle);
    this.alpha -= 5;
  }
  draw() {
    push();
    translate(this.x, this.y, this.z);
    let c = color(this.col);
    c.setAlpha(this.alpha);
    fill(c); noStroke(); sphere(2);
    pop();
  }
  isFinished() { return this.alpha <= 0; }
}

// ─── Plate ────────────────────────────────────────────────────────────────────
class Plate {
  constructor(x, y, z, width, height, depth) {
    this.x = x; this.y = y; this.z = z;
    this.width = width; this.height = height; this.depth = depth;
    this.colorKey       = 'grey';
    this.keyIndex       = 1;
    this.lastColorChange = 0;
  }
  updateColor(interval) {
    if (millis() - this.lastColorChange >= interval) {
      this.keyIndex = (this.keyIndex + 1) % COLOR_KEY_SEQUENCE.length;
      this.colorKey = COLOR_KEY_SEQUENCE[this.keyIndex];
      this.lastColorChange = millis();
    }
  }
  draw(hexColor) {
    push();
    translate(this.x, this.y, this.z);
    fill(hexColor); noStroke();
    box(this.width, this.depth, this.height);
    pop();
  }
}

// ─── VerticalLine ─────────────────────────────────────────────────────────────
class VerticalLine {
  constructor(x, y, z, height, width) {
    this.x = x; this.y = y; this.z = z;
    this.width = width;
    this.baseHeight    = height;
    this.currentHeight = height;
  }
  draw(hexColor) {
    push();
    translate(this.x, this.y, this.z - this.currentHeight / 2);
    fill(hexColor); noStroke();
    box(this.width, this.width, this.currentHeight);
    pop();
  }
}

// ─── p5 lifecycle ─────────────────────────────────────────────────────────────
let scene;

function setup() {
  // alpha:true lets the WebGL canvas be transparent so the body gradient shows through
  setAttributes({ alpha: true });
  createCanvas(windowWidth, windowHeight, WEBGL);
  camera(800, 600, -600, 0, 0, 0, 0, 0, 1);
  scene = new Scene();

  // Apply initial theme background to body
  document.body.style.background = activeTheme().cssBg;

  // Audio element
  audioEl      = document.getElementById('demo-audio');
  audioEl.src  = 'assets/Jazz.mp3';
  audioEl.loop = true;

  // Play button
  let playBtn = document.getElementById('play-btn');
  audioEl.addEventListener('canplay', () => { playBtn.disabled = false; }, { once: true });
  playBtn.addEventListener('click', togglePlay);
  playBtn.addEventListener('mousedown', e => e.stopPropagation());

  // Volume slider
  let volSlider = document.getElementById('vol-slider');
  volSlider.addEventListener('input', () => {
    volume = parseFloat(volSlider.value);
    if (gainNode) gainNode.gain.value = volume;
  });
  for (let evt of ['mousedown', 'mousemove', 'mouseup']) {
    volSlider.addEventListener(evt, e => e.stopPropagation());
  }

  // Theme buttons (mouse fallback for ← →)
  document.getElementById('theme-prev').addEventListener('click', () => switchTheme(-1));
  document.getElementById('theme-next').addEventListener('click', () => switchTheme(1));
  for (let id of ['theme-prev', 'theme-next']) {
    document.getElementById(id).addEventListener('mousedown', e => e.stopPropagation());
  }

  // File upload
  document.getElementById('audio-upload').addEventListener('change', function (e) {
    let file = e.target.files[0];
    if (!file) return;
    document.getElementById('demo-select').selectedIndex = -1;
    switchSource(URL.createObjectURL(file), file.name);
  });
}

function draw() {
  scene.draw(getSpectrum());
  orbitControl();
}

// ─── Controls ─────────────────────────────────────────────────────────────────
function togglePlay() {
  initWebAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  let playBtn = document.getElementById('play-btn');
  if (isPlaying) {
    audioEl.pause();
    playBtn.innerHTML = '&#9654; Play';
  } else {
    audioEl.play();
    playBtn.innerHTML = '&#9646;&#9646; Pause';
    scene.resetPlatesColorTime();
  }
  isPlaying = !isPlaying;
}

function switchSource(src, name) {
  let wasPlaying = isPlaying;
  if (isPlaying) {
    audioEl.pause();
    isPlaying = false;
    document.getElementById('play-btn').innerHTML = '&#9654; Play';
  }
  audioEl.src  = src;
  audioEl.loop = true;
  document.getElementById('song-name').textContent = name;
  let playBtn = document.getElementById('play-btn');
  playBtn.disabled = true;
  audioEl.addEventListener('canplay', () => {
    playBtn.disabled = false;
    if (wasPlaying) togglePlay();
  }, { once: true });
}

function keyPressed() {
  if (key === ' ')          { togglePlay();     return false; }
  if (keyCode === LEFT_ARROW)  { switchTheme(-1); return false; }
  if (keyCode === RIGHT_ARROW) { switchTheme(1);  return false; }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
