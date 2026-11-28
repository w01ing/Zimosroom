import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import './styles.css';

const sceneHost = document.querySelector('#scene');
const loading = document.querySelector('#loading');
const detailPanel = document.querySelector('#detail-panel');
const detailKicker = document.querySelector('#detail-kicker');
const detailTitle = document.querySelector('#detail-title');
const detailCopy = document.querySelector('#detail-copy');
const detailMeta = document.querySelector('#detail-meta');
const objectLabel = document.querySelector('#object-label');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0f0e);
scene.fog = new THREE.Fog(0x0d0f0e, 17, 29);

const initialAspect = window.innerWidth / window.innerHeight;
const camera = new THREE.PerspectiveCamera(initialAspect < 0.7 ? 58 : 38, initialAspect, 0.1, 60);
const homeCamera = new THREE.Vector3(10.6, 8.0, 12.4);
const homeTarget = new THREE.Vector3(0, 2.5, -2.3);
camera.position.copy(homeCamera);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
sceneHost.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.copy(homeTarget);
controls.minDistance = 5;
controls.maxDistance = 19;
controls.minPolarAngle = 0.42;
controls.maxPolarAngle = 1.48;
controls.minAzimuthAngle = -1.3;
controls.maxAzimuthAngle = 1.3;
controls.enablePan = false;

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const interactives = [];
let hoveredRoot = null;
let pointerDown = null;
let cameraMotion = null;

const palette = {
  black: 0x0b0c0c,
  blackSoft: 0x171918,
  charcoal: 0x242725,
  graphite: 0x343735,
  warmWhite: 0xe9e7df,
  silver: 0xb8bbb8,
  green: 0xb9db63,
  greenDark: 0x71893c,
  amber: 0xf2b868,
  lavender: 0x8d78b8,
  lavenderDark: 0x55446f,
  ivory: 0xe7dfd1,
};

function material(color, roughness = 0.72, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

const mats = {
  black: material(palette.black, 0.48, 0.3),
  blackSoft: material(palette.blackSoft, 0.62, 0.18),
  charcoal: material(palette.charcoal, 0.86),
  graphite: material(palette.graphite, 0.5, 0.38),
  white: material(palette.warmWhite, 0.95),
  silver: material(palette.silver, 0.25, 0.72),
  green: material(palette.green, 0.88),
  greenDark: material(palette.greenDark, 0.86),
  lavender: material(palette.lavender, 0.78),
  lavenderDark: material(palette.lavenderDark, 0.82),
  ivory: material(palette.ivory, 0.72),
};

function mesh(geometry, mat, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const item = new THREE.Mesh(geometry, mat);
  item.position.set(...position);
  item.rotation.set(...rotation);
  item.castShadow = true;
  item.receiveShadow = true;
  return item;
}

function box(size, mat, position, rotation) {
  return mesh(new THREE.BoxGeometry(...size), mat, position, rotation);
}

function registerInteractive(root, info, cameraOffset = new THREE.Vector3(3.2, 2.4, 4.2)) {
  root.userData.info = info;
  root.userData.cameraOffset = cameraOffset;
  root.userData.baseScale = root.scale.clone();
  root.traverse((child) => {
    if (child.isMesh) {
      child.userData.interactiveRoot = root;
      interactives.push(child);
    }
  });
  return root;
}

function buildRoom() {
  const room = new THREE.Group();

  const floorTexture = makeCarpetTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x888a8c,
    map: floorTexture,
    roughness: 0.98,
    metalness: 0.02,
  });
  const floor = box([14, 0.18, 10.5], floorMat, [0, -0.12, -0.1]);
  room.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x30342f, roughness: 0.93 });
  room.add(box([14, 8.5, 0.18], wallMat, [0, 4.15, -5.25]));
  room.add(box([0.18, 8.5, 10.5], material(0x242724, 0.95), [-7.0, 4.15, -0.1]));

  const baseboard = material(0x090a0a, 0.62, 0.15);
  room.add(box([14, 0.18, 0.12], baseboard, [0, 0.12, -5.08]));
  room.add(box([0.12, 0.18, 10.3], baseboard, [-6.88, 0.12, -0.05]));

  scene.add(room);
}

function makeCarpetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = '#747679';
  context.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 3) {
    const shade = 92 + (x % 11) * 2;
    context.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 4})`;
    context.fillRect(x, 0, 1, 256);
  }
  for (let y = 1; y < 256; y += 7) {
    context.fillStyle = 'rgba(225, 226, 228, 0.08)';
    context.fillRect(0, y, 256, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 11);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function buildDesk() {
  const desk = new THREE.Group();
  desk.position.set(1.05, 0, -3.55);

  desk.add(box([6.2, 0.24, 1.55], mats.black, [0, 2.18, 0]));
  desk.add(box([0.18, 2.1, 1.34], mats.blackSoft, [-2.78, 1.05, 0]));
  desk.add(box([0.18, 2.1, 1.34], mats.blackSoft, [2.78, 1.05, 0]));
  desk.add(box([5.55, 0.12, 0.12], mats.graphite, [0, 1.48, 0.54]));

  const computer = buildComputer();
  computer.position.set(-0.18, 2.32, -0.03);
  desk.add(computer);

  const leftSpeaker = buildSpeaker();
  leftSpeaker.position.set(-2.08, 2.31, -0.14);
  desk.add(leftSpeaker);
  const rightSpeaker = buildSpeaker();
  rightSpeaker.position.set(2.08, 2.31, -0.14);
  desk.add(rightSpeaker);

  const diffuser = buildDiffuser();
  diffuser.position.set(-1.28, 2.32, 0.2);
  desk.add(registerInteractive(diffuser, {
    kicker: 'DESK OBJECT / 02',
    title: '桌面香薰',
    copy: '小巧的橙色香薰放在电脑左侧，为深色桌面增加一处温暖的颜色。',
    meta: 'AROMA DIFFUSER / AMBER',
  }, new THREE.Vector3(2.2, 1.4, 3.2)));

  const lamp = buildAmbientLamp();
  lamp.position.set(1.03, 2.3, -0.02);
  desk.add(registerInteractive(lamp, {
    kicker: 'DESK OBJECT / 03',
    title: '暖光氛围灯',
    copy: '细长的暖黄色氛围灯与参考照片一致，柔和地照亮电脑和音响。',
    meta: 'AMBIENT LIGHT / WARM GOLD',
  }, new THREE.Vector3(2.4, 1.7, 3.4)));

  scene.add(desk);

  const piano = buildPiano();
  piano.position.set(1.05, 0, -2.52);
  scene.add(piano);

  const chair = buildChair();
  chair.position.set(0.85, 0.05, -0.55);
  chair.rotation.y = -0.13;
  scene.add(chair);
}

function buildComputer() {
  const group = new THREE.Group();
  const frame = box([2.15, 1.35, 0.12], mats.blackSoft, [0, 1.12, 0]);
  group.add(frame);

  const screenTexture = makeScreenTexture();
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTexture,
    emissive: new THREE.Color(0x22312a),
    emissiveIntensity: 0.34,
    roughness: 0.32,
  });
  group.add(box([1.96, 1.14, 0.025], screenMat, [0, 1.15, 0.074]));
  group.add(box([1.95, 0.09, 0.74], mats.blackSoft, [0, 0.13, 0.24], [-0.08, 0, 0]));
  group.add(box([0.58, 0.018, 0.32], mats.graphite, [0, 0.19, 0.35], [-0.08, 0, 0]));
  group.add(mesh(new THREE.CircleGeometry(0.025, 16), mats.graphite, [0, 1.75, 0.074]));

  return registerInteractive(group, {
    kicker: 'DESK OBJECT / 01',
    title: '工作电脑',
    copy: '参考照片中的音乐工作电脑，屏幕显示 Logic Pro 的多轨编曲与混音工程。',
    meta: 'MUSIC WORKSTATION / LOGIC PRO',
  }, new THREE.Vector3(3.5, 2.2, 4.6));
}

function makeScreenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 600;
  const context = canvas.getContext('2d');
  context.fillStyle = '#17191c';
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = '#34373b';
  context.fillRect(0, 0, 1024, 62);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((color, index) => {
    context.beginPath();
    context.fillStyle = color;
    context.arc(22 + index * 26, 22, 7, 0, Math.PI * 2);
    context.fill();
  });
  context.fillStyle = '#d7d8da';
  context.font = '600 18px Arial';
  context.fillText('Logic Pro', 105, 28);
  context.fillStyle = '#111315';
  context.fillRect(382, 10, 270, 40);
  context.fillStyle = '#f0f1f2';
  context.font = '600 20px Consolas';
  context.fillText('01  01  01  001', 426, 37);
  context.fillStyle = '#6ec979';
  context.beginPath();
  context.moveTo(340, 18);
  context.lineTo(340, 43);
  context.lineTo(360, 30);
  context.closePath();
  context.fill();

  const rulerY = 62;
  const tracksTop = 92;
  const mixerTop = 410;
  const sidebarWidth = 218;
  context.fillStyle = '#24272a';
  context.fillRect(0, rulerY, sidebarWidth, mixerTop - rulerY);
  context.fillStyle = '#292c30';
  context.fillRect(sidebarWidth, rulerY, 1024 - sidebarWidth, mixerTop - rulerY);
  context.fillStyle = '#1b1d20';
  context.fillRect(0, mixerTop, 1024, 190);

  context.fillStyle = '#b7b9bc';
  context.font = '12px Arial';
  for (let bar = 1; bar <= 13; bar += 1) {
    const x = sidebarWidth + (bar - 1) * 64;
    context.fillText(String(bar), x + 5, 81);
    context.strokeStyle = bar % 4 === 1 ? '#64676b' : '#414449';
    context.lineWidth = bar % 4 === 1 ? 2 : 1;
    context.beginPath();
    context.moveTo(x, rulerY);
    context.lineTo(x, mixerTop);
    context.stroke();
  }

  const trackNames = ['Lead Vocal', 'Harmony', 'Keys', 'Synth Pad', 'Bass', 'Drums'];
  const trackColors = ['#55a8d9', '#8b75cf', '#d4a54e', '#7fae67', '#d36a72', '#5eb5a7'];
  trackNames.forEach((name, index) => {
    const y = tracksTop + index * 50;
    context.fillStyle = index % 2 ? '#202326' : '#272a2d';
    context.fillRect(0, y, 1024, 47);
    context.fillStyle = trackColors[index];
    context.fillRect(7, y + 6, 7, 35);
    context.fillStyle = '#d2d3d5';
    context.font = '12px Arial';
    context.fillText(name, 25, y + 21);
    context.fillStyle = '#45494e';
    context.fillRect(142, y + 10, 25, 19);
    context.fillRect(174, y + 10, 25, 19);

    const regionStart = sidebarWidth + 20 + (index % 3) * 32;
    const regionWidth = 180 + (index % 4) * 75;
    context.fillStyle = trackColors[index];
    context.globalAlpha = 0.88;
    context.fillRect(regionStart, y + 5, regionWidth, 37);
    if (index !== 4) context.fillRect(regionStart + regionWidth + 15, y + 5, 150 + index * 18, 37);
    context.globalAlpha = 1;
    context.strokeStyle = 'rgba(240, 245, 247, 0.52)';
    context.lineWidth = 1;
    context.beginPath();
    for (let wave = 0; wave < regionWidth - 8; wave += 6) {
      const amplitude = 4 + ((wave * 7 + index * 13) % 17);
      context.moveTo(regionStart + wave + 4, y + 23 - amplitude / 2);
      context.lineTo(regionStart + wave + 4, y + 23 + amplitude / 2);
    }
    context.stroke();
  });

  context.strokeStyle = '#f0c94b';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(526, rulerY);
  context.lineTo(526, mixerTop);
  context.stroke();
  context.fillStyle = '#f0c94b';
  context.fillRect(520, rulerY, 12, 7);

  for (let channel = 0; channel < 12; channel += 1) {
    const x = 15 + channel * 83;
    context.fillStyle = '#292c30';
    context.fillRect(x, mixerTop + 10, 70, 180);
    context.fillStyle = trackColors[channel % trackColors.length];
    context.fillRect(x, mixerTop + 10, 70, 7);
    context.fillStyle = '#16181a';
    context.fillRect(x + 12, mixerTop + 31, 46, 24);
    context.fillStyle = '#65c97a';
    context.fillRect(x + 15, mixerTop + 63, 5, 70 - (channel % 5) * 8);
    context.fillStyle = '#373b40';
    context.fillRect(x + 32, mixerTop + 63, 7, 91);
    context.fillStyle = '#d8d9db';
    context.fillRect(x + 27, mixerTop + 113 + (channel % 4) * 8, 17, 8);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function buildSpeaker() {
  const group = new THREE.Group();
  group.add(mesh(new RoundedBoxGeometry(0.72, 1.16, 0.58, 4, 0.06), mats.black, [0, 0.58, 0]));

  const glowingBaffle = new THREE.MeshStandardMaterial({
    color: 0xf2eee4,
    emissive: 0xffdcb0,
    emissiveIntensity: 1.65,
    roughness: 0.58,
  });
  group.add(mesh(new RoundedBoxGeometry(0.48, 0.78, 0.035, 4, 0.045), glowingBaffle, [0, 0.61, 0.31]));

  const coneMat = material(0x050505, 0.45, 0.25);
  group.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32), coneMat, [0, 0.43, 0.36], [Math.PI / 2, 0, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 32), coneMat, [0, 0.82, 0.36], [Math.PI / 2, 0, 0]));

  const ambientGlow = new THREE.PointLight(0xffdfb8, 2.4, 2.7, 2);
  ambientGlow.position.set(0, 0.61, 0.58);
  group.add(ambientGlow);

  return group;
}

function buildDiffuser() {
  const group = new THREE.Group();
  const amberGlass = new THREE.MeshStandardMaterial({
    color: 0xd77834,
    emissive: 0x8b2d10,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    transparent: true,
    opacity: 0.9,
  });
  group.add(mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.48, 28), amberGlass, [0, 0.24, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 28), mats.blackSoft, [0, 0.52, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.035, 28), mats.ivory, [0, 0.58, 0]));
  return group;
}

function buildAmbientLamp() {
  const group = new THREE.Group();
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffcf67,
    emissive: 0xff9f26,
    emissiveIntensity: 2.6,
    roughness: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd98a,
    transparent: true,
    opacity: 0.48,
    roughness: 0.16,
    transmission: 0.2,
  });
  group.add(mesh(new THREE.CylinderGeometry(0.19, 0.25, 0.14, 28), mats.silver, [0, 0.07, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.25, 28), glassMat, [0, 0.77, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.12, 22), glowMat, [0, 0.77, 0]));
  group.add(mesh(new THREE.ConeGeometry(0.16, 0.19, 28), mats.silver, [0, 1.49, 0]));
  const glow = new THREE.PointLight(0xffad3f, 2.8, 3.4, 2);
  glow.position.set(0, 0.8, 0.3);
  group.add(glow);
  return group;
}

function buildPiano() {
  const group = new THREE.Group();
  group.add(box([4.85, 0.25, 1.02], mats.blackSoft, [0, 1.81, 0]));
  group.add(box([4.62, 0.12, 0.16], mats.graphite, [0, 2.01, -0.38]));

  const whiteKeyMat = material(0xeeeae2, 0.7);
  const keyCount = 34;
  const keySpacing = 4.24 / keyCount;
  for (let index = 0; index < keyCount; index += 1) {
    const x = -2.06 + index * keySpacing;
    group.add(box([keySpacing - 0.008, 0.07, 0.6], whiteKeyMat, [x, 1.97, 0.14]));
    if (![2, 6].includes(index % 7) && index < keyCount - 1) {
      group.add(box([0.065, 0.1, 0.37], mats.black, [x + keySpacing / 2, 2.035, -0.01]));
    }
  }

  [-1.75, 1.75].forEach((x) => {
    const leftBrace = box([0.11, 1.88, 0.13], mats.graphite, [x - 0.12, 0.895, 0], [0, 0, 0.22]);
    const rightBrace = box([0.11, 1.88, 0.13], mats.graphite, [x + 0.12, 0.895, 0], [0, 0, -0.22]);
    group.add(leftBrace, rightBrace);
  });
  group.add(box([3.9, 0.1, 0.12], mats.graphite, [0, 0.33, 0]));

  return registerInteractive(group, {
    kicker: 'ROOM OBJECT / 04',
    title: '低位电子琴',
    copy: '参考图里桌前确实摆着一台较低的电子琴，这里还原了完整黑白键和金属琴架。',
    meta: 'DIGITAL PIANO / 34 KEYS',
  }, new THREE.Vector3(4.0, 2.5, 5.2));
}

function buildChair() {
  const group = new THREE.Group();
  const whiteFrame = material(0xe8e7e2, 0.6, 0.08);
  const casterMat = material(0x5c5b63, 0.62, 0.2);

  group.add(mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.0, 24), whiteFrame, [0, 0.83, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.13, 24), whiteFrame, [0, 1.27, 0]));

  for (let index = 0; index < 5; index += 1) {
    const angle = (index / 5) * Math.PI * 2;
    const spoke = box([0.16, 0.13, 0.92], whiteFrame, [Math.sin(angle) * 0.38, 0.34, Math.cos(angle) * 0.38]);
    spoke.rotation.y = angle;
    group.add(spoke);
    const wheel = mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.09, 18), casterMat, [Math.sin(angle) * 0.78, 0.2, Math.cos(angle) * 0.78], [0, 0, Math.PI / 2]);
    group.add(wheel);
  }

  const seat = mesh(new RoundedBoxGeometry(1.38, 0.24, 1.38, 5, 0.14), mats.lavender, [0, 1.48, -0.14]);
  group.add(seat);
  group.add(mesh(new RoundedBoxGeometry(1.48, 0.1, 1.46, 4, 0.08), whiteFrame, [0, 1.29, -0.12]));

  const backFrame = mesh(new THREE.CapsuleGeometry(0.57, 1.35, 10, 24), whiteFrame, [0, 2.55, 0.38]);
  backFrame.scale.set(1.0, 1.0, 0.24);
  backFrame.rotation.x = -0.1;
  group.add(backFrame);
  const backCushion = mesh(new THREE.CapsuleGeometry(0.45, 1.15, 10, 24), mats.lavender, [0, 2.55, 0.68]);
  backCushion.scale.set(1.0, 1.0, 0.23);
  backCushion.rotation.x = -0.1;
  group.add(backCushion);

  group.add(box([0.82, 0.28, 0.24], whiteFrame, [0, 3.68, 0.56], [-0.08, 0, 0]));
  group.add(box([0.66, 0.18, 0.26], mats.lavender, [0, 3.68, 0.72], [-0.08, 0, 0]));
  [-0.68, 0.68].forEach((x) => {
    group.add(mesh(new THREE.CapsuleGeometry(0.07, 0.55, 6, 14), whiteFrame, [x, 1.83, 0.08]));
    group.add(box([0.18, 0.1, 0.65], whiteFrame, [x, 2.15, -0.08]));
  });

  group.scale.set(1.14, 1.08, 1.1);

  return registerInteractive(group, {
    kicker: 'ROOM OBJECT / 05',
    title: '白紫工学椅',
    copy: '高靠背、独立头枕、双扶手与五星脚均按参考图的白紫配色制作。',
    meta: 'ERGONOMIC CHAIR / WHITE + LAVENDER',
  }, new THREE.Vector3(3.8, 2.8, 5.0));
}

function buildCabinet() {
  const cabinet = new THREE.Group();
  cabinet.position.set(-4.5, 0, -3.65);
  const frameMat = mats.black;
  const shelfMat = material(0x1b1d1c, 0.55, 0.12);
  const width = 2.25;
  const height = 4.55;
  const depth = 1.35;

  cabinet.add(box([0.13, height, depth], frameMat, [-width / 2, height / 2, 0]));
  cabinet.add(box([0.13, height, depth], frameMat, [width / 2, height / 2, 0]));
  [0.12, 1.62, 3.12, 4.58].forEach((y) => {
    cabinet.add(box([width + 0.12, 0.15, depth], shelfMat, [0, y, 0]));
  });

  const player = buildRecordPlayer();
  player.position.set(0, 3.32, 0);
  cabinet.add(registerInteractive(player, {
    kicker: 'SHELF OBJECT / 01',
    title: '白色唱片机',
    copy: '白色机身的唱片机位于柜子顶层，保留黑色转盘、银色唱臂和透明防尘盖。',
    meta: 'MUSIC ARCHIVE / TOP SHELF',
  }, new THREE.Vector3(2.8, 1.9, 3.8)));

  const mediaCollection = buildMediaCollection();
  mediaCollection.position.set(0, 1.72, 0.04);
  cabinet.add(registerInteractive(mediaCollection, {
    kicker: 'SHELF OBJECT / 02',
    title: '唱片与磁带收藏',
    copy: '柜子第二层摆满竖放的彩色唱片封套与磁带盒，尺寸和倾斜角度略有差异。',
    meta: 'VINYL + CASSETTE / SECOND SHELF',
  }, new THREE.Vector3(2.7, 1.8, 3.6)));

  cabinet.add(box([0.55, 0.64, 0.72], mats.graphite, [-0.48, 0.52, 0.04]));
  cabinet.add(box([0.7, 0.83, 0.78], material(0x202320, 0.78), [0.38, 0.62, 0.02]));

  scene.add(cabinet);
}

function buildMediaCollection() {
  const group = new THREE.Group();
  const colors = [
    0xb84f4b, 0x4d83a8, 0xd2a947, 0x5f8d68,
    0x8c68a6, 0xd77855, 0x4fa6a0, 0xd7d0bd,
    0x76574a, 0x718bb8, 0xa5b95e, 0xb75f85,
    0xd08b3f, 0x557b70, 0x9d6655, 0x7d70a9,
  ];
  const widths = [0.11, 0.13, 0.1, 0.14, 0.12, 0.09, 0.15, 0.11, 0.13, 0.1, 0.12, 0.14, 0.09, 0.13, 0.11, 0.12];
  let cursor = -1.0;

  widths.forEach((itemWidth, index) => {
    const height = 0.88 + (index % 5) * 0.055;
    const depth = 0.62 + (index % 3) * 0.045;
    const item = new THREE.Group();
    const caseMat = material(colors[index], 0.76, 0.04);
    item.add(mesh(new RoundedBoxGeometry(itemWidth, height, depth, 2, 0.018), caseMat, [0, height / 2, 0]));

    const labelMat = index % 3 === 0 ? mats.blackSoft : mats.white;
    item.add(box([itemWidth * 0.7, 0.075, 0.018], labelMat, [0, 0.24 + (index % 4) * 0.12, depth / 2 + 0.012]));

    item.position.x = cursor + itemWidth / 2;
    item.position.z = (index % 4) * 0.012;
    item.rotation.z = index % 6 === 4 ? -0.035 : index % 7 === 3 ? 0.03 : 0;
    group.add(item);
    cursor += itemWidth + 0.008;
  });

  return group;
}

function buildRecordPlayer() {
  const group = new THREE.Group();
  group.add(mesh(new RoundedBoxGeometry(1.62, 0.18, 1.08, 4, 0.055), mats.white, [0, 0.1, 0]));
  const platter = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 40), mats.graphite, [-0.22, 0.22, 0], [0, 0, 0]);
  platter.name = 'spinning-disc';
  group.add(platter);
  group.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 28), mats.green, [-0.22, 0.26, 0]));
  const arm = box([0.05, 0.05, 0.63], mats.silver, [0.48, 0.3, 0.02], [0, 0.45, 0]);
  group.add(arm);
  group.add(box([1.58, 0.06, 1.02], new THREE.MeshPhysicalMaterial({ color: 0x737b77, transparent: true, opacity: 0.22, roughness: 0.2 }), [0, 0.78, -0.48], [-0.94, 0, 0]));
  return group;
}

function buildAcousticPanel() {
  const group = new THREE.Group();
  const frameMat = material(0x080909, 0.72, 0.08);
  const fabricMat = material(0x141615, 0.98);

  group.add(mesh(new RoundedBoxGeometry(0.22, 5.65, 2.45, 4, 0.08), frameMat, [0, 2.93, 0]));
  group.add(mesh(new RoundedBoxGeometry(0.08, 5.39, 2.18, 3, 0.05), fabricMat, [0.14, 2.93, 0]));

  const seamMat = material(0x252826, 0.96);
  for (let index = -5; index <= 5; index += 1) {
    group.add(box([0.018, 5.1, 0.012], seamMat, [0.187, 2.93, index * 0.19]));
  }

  return group;
}

function buildRouter() {
  const group = new THREE.Group();
  const shellMat = material(0xe7e8e4, 0.72);
  const detailMat = material(0x2b2e2d, 0.48, 0.2);

  group.add(mesh(new RoundedBoxGeometry(1.35, 0.18, 0.62, 4, 0.07), shellMat, [0, 0.13, 0]));
  group.add(box([0.82, 0.025, 0.035], detailMat, [0, 0.225, 0.305]));

  const antennaAngles = [0.25, 0.08, -0.08, -0.25];
  antennaAngles.forEach((angle, index) => {
    const x = -0.48 + index * 0.32;
    const antenna = mesh(new THREE.CapsuleGeometry(0.035, 0.68, 6, 14), shellMat, [x, 0.61, -0.22]);
    antenna.rotation.z = angle;
    group.add(antenna);
    group.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 14), detailMat, [x, 0.25, -0.22]));
  });

  return group;
}

function buildReferenceObjects() {
  const acousticPanels = new THREE.Group();
  acousticPanels.position.x = -6.72;

  const rearPanel = buildAcousticPanel();
  rearPanel.position.z = -1.4;
  acousticPanels.add(rearPanel);

  const frontPanel = buildAcousticPanel();
  frontPanel.position.z = 1.4;
  acousticPanels.add(frontPanel);

  scene.add(registerInteractive(acousticPanels, {
    kicker: 'ROOM OBJECT / 06',
    title: '墙面隔音板',
    copy: '两块深色织物隔音板沿左墙排列，位置和朝向对应参考照片中的声学处理区域。',
    meta: 'ACOUSTIC PANELS / LEFT WALL',
  }, new THREE.Vector3(4.1, 2.0, 4.2)));

  const router = buildRouter();
  router.position.set(-5.62, 0.02, 0);
  scene.add(registerInteractive(router, {
    kicker: 'FLOOR OBJECT / 01',
    title: '四天线路由器',
    copy: '白色路由器放在两块隔音板之间的地面上，四根天线保持向上展开。',
    meta: 'WI-FI ROUTER / LEFT FLOOR',
  }, new THREE.Vector3(2.6, 1.7, 3.1)));
}

function buildDecor() {
  const posterMat = new THREE.MeshStandardMaterial({ color: 0xdedcd4, roughness: 0.8 });
  const poster = box([2.0, 1.5, 0.05], posterMat, [2.6, 5.75, -5.1]);
  scene.add(poster);
  scene.add(box([1.15, 0.025, 0.04], mats.blackSoft, [2.6, 5.92, -5.06], [0, 0, 0.25]));
  scene.add(box([0.72, 0.025, 0.04], mats.green, [2.62, 5.55, -5.06], [0, 0, -0.42]));

  const sidePoster = box([1.25, 1.75, 0.05], material(0x101211, 0.7), [-1.0, 5.55, -5.1]);
  scene.add(sidePoster);
  scene.add(box([0.62, 0.025, 0.04], mats.white, [-1.0, 5.58, -5.06], [0, 0, Math.PI / 2]));
  scene.add(box([0.4, 0.025, 0.04], mats.green, [-0.78, 5.33, -5.06], [0, 0, -0.6]));
}

function addLights() {
  scene.add(new THREE.HemisphereLight(0xe8eee8, 0x171814, 2.35));

  const key = new THREE.SpotLight(0xffe0b0, 120, 22, Math.PI / 5, 0.45, 1.5);
  key.position.set(4.4, 8.5, 5.5);
  key.target.position.set(0.8, 2.0, -3.0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0002;
  scene.add(key, key.target);

  const fill = new THREE.PointLight(0xb9db63, 24, 11, 2);
  fill.position.set(-4.4, 4.8, -1.7);
  scene.add(fill);

  const screenGlow = new THREE.PointLight(0xbdeed0, 4, 4.5, 2);
  screenGlow.position.set(1.05, 3.35, -2.7);
  scene.add(screenGlow);

  const front = new THREE.DirectionalLight(0xdde6df, 1.7);
  front.position.set(6, 5, 8);
  scene.add(front);
}

buildRoom();
buildDesk();
buildCabinet();
buildReferenceObjects();
buildDecor();
addLights();

function moveCamera(position, target, duration = 950) {
  cameraMotion = {
    start: performance.now(),
    duration,
    fromPosition: camera.position.clone(),
    toPosition: position.clone(),
    fromTarget: controls.target.clone(),
    toTarget: target.clone(),
  };
}

function easeInOutCubic(value) {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function openDetail(root) {
  const info = root.userData.info;
  const target = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
  const offset = root.userData.cameraOffset.clone();
  moveCamera(target.clone().add(offset), target, 900);
  detailKicker.textContent = info.kicker;
  detailTitle.textContent = info.title;
  detailCopy.textContent = info.copy;
  detailMeta.textContent = info.meta;
  detailPanel.classList.add('is-open');
  detailPanel.setAttribute('aria-hidden', 'false');
}

function closeDetail() {
  detailPanel.classList.remove('is-open');
  detailPanel.setAttribute('aria-hidden', 'true');
  moveCamera(homeCamera, homeTarget, 1050);
}

function updatePointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function getInteractive(event) {
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactives, false);
  return hits[0]?.object.userData.interactiveRoot ?? null;
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  pointerDown = { x: event.clientX, y: event.clientY };
});

renderer.domElement.addEventListener('pointerup', (event) => {
  if (!pointerDown) return;
  const movement = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
  pointerDown = null;
  if (movement > 7) return;
  const root = getInteractive(event);
  if (root) openDetail(root);
});

renderer.domElement.addEventListener('pointermove', (event) => {
  const nextHovered = getInteractive(event);
  if (nextHovered !== hoveredRoot) {
    if (hoveredRoot) hoveredRoot.scale.copy(hoveredRoot.userData.baseScale);
    hoveredRoot = nextHovered;
    if (hoveredRoot) hoveredRoot.scale.copy(hoveredRoot.userData.baseScale).multiplyScalar(1.035);
  }

  renderer.domElement.style.cursor = hoveredRoot ? 'pointer' : 'grab';
  if (hoveredRoot) {
    objectLabel.textContent = hoveredRoot.userData.info.title;
    objectLabel.hidden = false;
    objectLabel.style.left = `${event.clientX}px`;
    objectLabel.style.top = `${event.clientY}px`;
  } else {
    objectLabel.hidden = true;
  }
});

renderer.domElement.addEventListener('pointerleave', () => {
  if (hoveredRoot) hoveredRoot.scale.copy(hoveredRoot.userData.baseScale);
  hoveredRoot = null;
  objectLabel.hidden = true;
});

document.querySelector('#close-detail').addEventListener('click', closeDetail);
document.querySelector('#reset-view').addEventListener('click', closeDetail);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = camera.aspect < 0.7 ? 58 : 38;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

const clock = new THREE.Clock();

function animate(now) {
  requestAnimationFrame(animate);
  const elapsed = clock.getElapsedTime();

  const disc = scene.getObjectByName('spinning-disc');
  if (disc) disc.rotation.y = elapsed * 0.45;

  if (cameraMotion) {
    const progress = Math.min((now - cameraMotion.start) / cameraMotion.duration, 1);
    const eased = easeInOutCubic(progress);
    camera.position.lerpVectors(cameraMotion.fromPosition, cameraMotion.toPosition, eased);
    controls.target.lerpVectors(cameraMotion.fromTarget, cameraMotion.toTarget, eased);
    if (progress >= 1) cameraMotion = null;
  }

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

setTimeout(() => {
  loading.classList.add('is-hidden');
}, 450);
