import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  ALBUM_COVER_FALLBACK_URL,
  getAlbumShelfLayout,
  normalizeAlbumCatalog,
} from './albums.js';
import './styles.css';

const albumCatalogResponse = await fetch('/assets/albums/catalog.json');
if (!albumCatalogResponse.ok) {
  throw new Error(`无法加载专辑清单（${albumCatalogResponse.status}）`);
}
const albumCatalog = normalizeAlbumCatalog(await albumCatalogResponse.json());
const albums = albumCatalog.albums;
if (!albums.length) throw new Error('专辑清单中没有可用专辑。');

const sceneHost = document.querySelector('#scene');
const loading = document.querySelector('#loading');
const detailPanel = document.querySelector('#detail-panel');
const detailKicker = document.querySelector('#detail-kicker');
const detailTitle = document.querySelector('#detail-title');
const detailCopy = document.querySelector('#detail-copy');
const detailMeta = document.querySelector('#detail-meta');
const objectLabel = document.querySelector('#object-label');
const albumPlayer = document.querySelector('#album-player');
const closeAlbumPlayerButton = document.querySelector('#close-album-player');
const currentTrackNumber = document.querySelector('#current-track-number');
const currentTrackTitle = document.querySelector('#current-track-title');
const currentTimeLabel = document.querySelector('#current-time');
const trackDurationLabel = document.querySelector('#track-duration');
const trackProgress = document.querySelector('#track-progress');
const togglePlaybackButton = document.querySelector('#toggle-playback');
const previousTrackButton = document.querySelector('#previous-track');
const nextTrackButton = document.querySelector('#next-track');
const trackCarousel = document.querySelector('#track-carousel');
const currentAlbumTitle = document.querySelector('#current-album-title');
const videoPlayer = document.querySelector('#video-player');
const closeVideoPlayerButton = document.querySelector('#close-video-player');
const currentVideoNumber = document.querySelector('#current-video-number');
const currentVideoTitle = document.querySelector('#current-video-title');
const currentVideoTimeLabel = document.querySelector('#current-video-time');
const videoDurationLabel = document.querySelector('#video-duration');
const videoProgress = document.querySelector('#video-progress');
const toggleVideoPlaybackButton = document.querySelector('#toggle-video-playback');
const toggleVideoSoundButton = document.querySelector('#toggle-video-sound');
const previousVideoButton = document.querySelector('#previous-video');
const nextVideoButton = document.querySelector('#next-video');
const videoCarousel = document.querySelector('#video-carousel');

const albumAudio = new Audio();
albumAudio.preload = 'metadata';
const roomVideos = [
  { title: '视频 01', source: '/assets/videos/01.mp4' },
  { title: '视频 02', source: '/assets/videos/02.mp4' },
];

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
renderer.toneMappingExposure = 0.78;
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
const dragPlane = new THREE.Plane();
const dragPoint = new THREE.Vector3();
const interactives = [];
let hoveredRoot = null;
let pointerDown = null;
let dragState = null;
let cameraMotion = null;
let curtainMotion = null;
const albumSleeves = [];
let activeAlbum = albums[0];
let activeAlbumSleeve = null;
let albumTracks = activeAlbum.tracks;
let albumMotion = null;
let albumPlayerOpen = false;
let selectedTrackIndex = 0;
let playbackActive = false;
let simulatedPlaybackTime = 0;
let lastPlaybackFrame = 0;
let suppressTrackCardClick = false;
let videoPlayerOpen = false;
let selectedVideoIndex = 0;
let videoPlaybackActive = false;
let videoMuted = false;
let videoAudioContext = null;
let videoAudioGain = null;
let pianoAudioContext = null;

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
  lavender: 0xb7a8d8,
  lavenderDark: 0x7d6b9c,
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
    color: 0xb5b7b9,
    map: floorTexture,
    bumpMap: floorTexture,
    bumpScale: 0.055,
    roughness: 0.98,
    metalness: 0,
    emissive: 0x242628,
    emissiveIntensity: 0.27,
  });
  const floor = box([14, 0.18, 10.5], floorMat, [0, -0.12, -0.1]);
  room.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe0e0da, roughness: 0.96 });
  room.add(box([14, 8.5, 0.18], wallMat, [0, 4.15, -5.25]));
  room.add(box([0.18, 8.5, 10.5], wallMat, [-7.0, 4.15, -0.1]));

  const baseboard = material(0x090a0a, 0.62, 0.15);
  room.add(box([14, 0.18, 0.12], baseboard, [0, 0.12, -5.08]));
  room.add(box([0.12, 0.18, 10.3], baseboard, [-6.88, 0.12, -0.05]));

  scene.add(room);
}

function makeCarpetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#828486';
  context.fillRect(0, 0, 128, 128);

  for (let x = 0; x < 128; x += 6) {
    context.fillStyle = '#696c6e';
    context.fillRect(x, 0, 2, 128);
    context.fillStyle = '#777a7c';
    context.fillRect(x + 2, 0, 2, 128);
    context.fillStyle = '#999b9d';
    context.fillRect(x + 4, 0, 1, 128);
    context.fillStyle = '#898b8d';
    context.fillRect(x + 5, 0, 1, 128);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 4);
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

  const speakerSystem = new THREE.Group();
  const leftSpeaker = buildSpeaker();
  leftSpeaker.position.set(-2.08, 2.31, -0.14);
  const rightSpeaker = buildSpeaker();
  rightSpeaker.position.set(2.08, 2.31, -0.14);

  [
    { speaker: leftSpeaker, side: '左侧', number: '01' },
    { speaker: rightSpeaker, side: '右侧', number: '02' },
  ].forEach(({ speaker, side, number }) => {
    let enabled = false;
    speaker.userData.setLightEnabled(enabled);
    registerInteractive(speaker, {
      kicker: `DESK LIGHT / ${number}`,
      title: `${side}音响暖光 · 已关闭`,
      copy: `${side}黑色音响的白色面板可以独立发出柔和暖光。`,
      meta: `SPEAKER ${number} / WARM LIGHT / OFF`,
    }, new THREE.Vector3(3.4, 2.0, 4.2));
    speaker.userData.onActivate = () => {
      enabled = !enabled;
      speaker.userData.setLightEnabled(enabled);
      speaker.userData.info.title = `${side}音响暖光 · ${enabled ? '已开启' : '已关闭'}`;
      speaker.userData.info.meta = `SPEAKER ${number} / WARM LIGHT / ${enabled ? 'ON' : 'OFF'}`;
    };
    speakerSystem.add(speaker);
  });
  desk.add(speakerSystem);

  const diffuser = buildDiffuser();
  diffuser.position.set(-1.28, 2.32, 0.2);
  desk.add(registerInteractive(diffuser, {
    kicker: 'DESK OBJECT / 02',
    title: '桌面香薰 · 已关闭',
    copy: '小巧的橙色香薰放在电脑左侧，为深色桌面增加一处温暖的颜色。',
    meta: 'AROMA DIFFUSER / OFF',
  }, new THREE.Vector3(2.2, 1.4, 3.2)));

  const lamp = buildAmbientLamp();
  lamp.position.set(1.03, 2.3, -0.02);
  desk.add(registerInteractive(lamp, {
    kicker: 'DESK OBJECT / 03',
    title: '长条氛围灯 · 已关闭',
    copy: '细长的暖黄色氛围灯与参考照片一致，柔和地照亮电脑和音响。',
    meta: 'AMBIENT LIGHT / OFF',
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
  const screen = box([1.96, 1.14, 0.025], screenMat, [0, 1.15, 0.074]);
  registerInteractive(screen, {
    kicker: 'VIDEO ARCHIVE / 02',
    title: '打开视频',
    copy: '点击电脑屏幕查看房间中的视频收藏。',
    meta: '2 VIDEOS / DESKTOP SCREEN',
  }, new THREE.Vector3(3.5, 2.2, 4.6));
  screen.userData.onActivate = openVideoExperience;
  group.add(screen);
  group.add(box([1.95, 0.09, 0.74], mats.blackSoft, [0, 0.13, 0.24], [-0.08, 0, 0]));
  group.add(box([0.58, 0.018, 0.32], mats.graphite, [0, 0.19, 0.35], [-0.08, 0, 0]));
  group.add(mesh(new THREE.CircleGeometry(0.025, 16), mats.graphite, [0, 1.75, 0.074]));

  return group;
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
    emissive: 0xffc184,
    emissiveIntensity: 1.65,
    roughness: 0.58,
  });
  group.add(mesh(new RoundedBoxGeometry(0.48, 0.78, 0.035, 4, 0.045), glowingBaffle, [0, 0.61, 0.31]));

  const coneMat = material(0x050505, 0.45, 0.25);
  group.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32), coneMat, [0, 0.43, 0.36], [Math.PI / 2, 0, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 32), coneMat, [0, 0.82, 0.36], [Math.PI / 2, 0, 0]));

  const ambientGlow = new THREE.PointLight(0xffb970, 2.6, 2.9, 2);
  ambientGlow.position.set(0, 0.61, 0.58);
  group.add(ambientGlow);

  group.userData.setLightEnabled = (enabled) => {
    glowingBaffle.color.setHex(enabled ? 0xf2eee4 : 0xb7b3aa);
    glowingBaffle.emissive.setHex(enabled ? 0xffc184 : 0x000000);
    glowingBaffle.emissiveIntensity = enabled ? 1.65 : 0;
    ambientGlow.intensity = enabled ? 2.6 : 0;
  };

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

  const diffuserGlow = new THREE.PointLight(0xff8b3d, 1.8, 2.2, 2);
  diffuserGlow.position.set(0, 0.3, 0.32);
  group.add(diffuserGlow);

  const applyEnabled = (enabled) => {
    amberGlass.color.setHex(enabled ? 0xd77834 : 0x5d3328);
    amberGlass.emissive.setHex(enabled ? 0x8b2d10 : 0x000000);
    amberGlass.emissiveIntensity = enabled ? 0.7 : 0;
    diffuserGlow.intensity = enabled ? 1.8 : 0;
  };

  let enabled = false;
  applyEnabled(enabled);
  group.userData.onActivate = () => {
    enabled = !enabled;
    applyEnabled(enabled);
    group.userData.info.title = `桌面香薰 · ${enabled ? '已开启' : '已关闭'}`;
    group.userData.info.meta = `AROMA DIFFUSER / ${enabled ? 'ON' : 'OFF'}`;
  };

  return group;
}

function buildAmbientLamp() {
  const group = new THREE.Group();
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffcf67,
    emissive: 0xff9f26,
    emissiveIntensity: 3.4,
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
  const glow = new THREE.PointLight(0xffad3f, 8.5, 5.4, 2);
  glow.position.set(0, 0.8, 0.3);
  group.add(glow);

  const applyMode = (mode) => {
    if (mode === 'white') {
      glowMat.color.setHex(0xfffdf4);
      glowMat.emissive.setHex(0xffffff);
      glowMat.emissiveIntensity = 3.5;
      glassMat.color.setHex(0xf4f7ff);
      glow.color.setHex(0xf7fbff);
      glow.intensity = 8;
    } else if (mode === 'warm') {
      glowMat.color.setHex(0xffcf67);
      glowMat.emissive.setHex(0xff9f26);
      glowMat.emissiveIntensity = 3.4;
      glassMat.color.setHex(0xffd98a);
      glow.color.setHex(0xffad3f);
      glow.intensity = 8.5;
    } else {
      glowMat.color.setHex(0x716b60);
      glowMat.emissive.setHex(0x000000);
      glowMat.emissiveIntensity = 0;
      glassMat.color.setHex(0x77746d);
      glow.intensity = 0;
    }
  };

  const modes = ['white', 'warm', 'off'];
  const modeNames = { white: '白光', warm: '暖光', off: '已关闭' };
  let nextModeIndex = 0;
  applyMode('off');
  group.userData.onActivate = () => {
    const mode = modes[nextModeIndex];
    nextModeIndex = (nextModeIndex + 1) % modes.length;
    applyMode(mode);
    group.userData.info.title = `长条氛围灯 · ${modeNames[mode]}`;
    group.userData.info.meta = `AMBIENT LIGHT / ${mode.toUpperCase()}`;
  };

  return group;
}

function playPianoNote(frequency, keyRoot) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  if (!pianoAudioContext) pianoAudioContext = new AudioContextClass();

  clearTimeout(keyRoot.userData.releaseTimer);
  keyRoot.position.y = -0.035;
  keyRoot.userData.keyMaterial.color.setHex(0xcfe878);
  keyRoot.userData.keyMaterial.emissive.setHex(0x53651f);
  keyRoot.userData.keyMaterial.emissiveIntensity = 0.5;
  keyRoot.userData.releaseTimer = window.setTimeout(() => {
    keyRoot.position.y = 0;
    keyRoot.userData.keyMaterial.color.setHex(keyRoot.userData.idleColor);
    keyRoot.userData.keyMaterial.emissive.setHex(0x000000);
    keyRoot.userData.keyMaterial.emissiveIntensity = 0;
  }, 140);

  const playTone = () => {
    const now = pianoAudioContext.currentTime;
    const filter = pianoAudioContext.createBiquadFilter();
    const envelope = pianoAudioContext.createGain();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, now);
    filter.frequency.exponentialRampToValueAtTime(950, now + 1.1);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.22, now + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.055, now + 0.3);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    envelope.connect(filter);
    filter.connect(pianoAudioContext.destination);

    [
      { ratio: 1, type: 'triangle', level: 0.8 },
      { ratio: 2, type: 'sine', level: 0.16 },
    ].forEach(({ ratio, type, level }) => {
      const oscillator = pianoAudioContext.createOscillator();
      const partialGain = pianoAudioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency * ratio, now);
      partialGain.gain.setValueAtTime(level, now);
      oscillator.connect(partialGain);
      partialGain.connect(envelope);
      oscillator.start(now);
      oscillator.stop(now + 1.2);
    });
  };

  if (pianoAudioContext.state === 'suspended') pianoAudioContext.resume().then(playTone);
  else playTone();
}

function buildPiano() {
  const group = new THREE.Group();
  group.add(box([4.85, 0.25, 1.02], mats.blackSoft, [0, 1.81, 0]));
  group.add(box([4.62, 0.12, 0.16], mats.graphite, [0, 2.01, -0.38]));

  const whiteKeyMat = material(0xeeeae2, 0.7);
  const playableNotes = new Map([
    [28, { name: 'Do', pitch: 'C4', frequency: 261.63 }],
    [29, { name: 'Re', pitch: 'D4', frequency: 293.66 }],
    [30, { name: 'Mi', pitch: 'E4', frequency: 329.63 }],
  ]);
  const playableKeys = [];
  const keyCount = 34;
  const keySpacing = 4.24 / keyCount;
  for (let index = 0; index < keyCount; index += 1) {
    const x = -2.06 + index * keySpacing;
    const note = playableNotes.get(index);
    if (note) {
      const keyRoot = new THREE.Group();
      keyRoot.position.x = x;
      const idleColor = 0xf5f1e8;
      const keyMaterial = material(idleColor, 0.62);
      keyRoot.add(box([keySpacing - 0.008, 0.07, 0.6], keyMaterial, [0, 1.97, 0.14]));
      const hitArea = mesh(
        new THREE.BoxGeometry(keySpacing - 0.004, 0.14, 0.58),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
        [0, 2.045, 0.14],
      );
      hitArea.castShadow = false;
      hitArea.receiveShadow = false;
      keyRoot.add(hitArea);
      keyRoot.userData.keyMaterial = keyMaterial;
      keyRoot.userData.idleColor = idleColor;
      keyRoot.userData.note = note;
      keyRoot.userData.disableHoverScale = true;
      playableKeys.push(keyRoot);
    } else {
      group.add(box([keySpacing - 0.008, 0.07, 0.6], whiteKeyMat, [x, 1.97, 0.14]));
    }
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

  const pianoRoot = registerInteractive(group, {
    kicker: 'ROOM OBJECT / 04',
    title: '低位电子琴',
    copy: '低位电子琴保留完整黑白键和金属琴架，右侧三个白键可以弹奏。',
    meta: 'DIGITAL PIANO / DO · RE · MI',
  }, new THREE.Vector3(4.0, 2.5, 5.2));

  playableKeys.forEach((keyRoot) => {
    const { name, pitch, frequency } = keyRoot.userData.note;
    registerInteractive(keyRoot, {
      kicker: 'PLAYABLE KEY',
      title: `${name} · ${pitch}`,
      copy: `点击琴键播放 ${name}。`,
      meta: `${pitch} / ${frequency.toFixed(2)} HZ`,
    }, new THREE.Vector3(3.4, 1.9, 4.2));
    keyRoot.userData.onActivate = () => playPianoNote(frequency, keyRoot);
    pianoRoot.add(keyRoot);
  });

  return pianoRoot;
}

function buildChair() {
  const group = new THREE.Group();
  group.userData.draggable = true;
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

  const seat = mesh(new RoundedBoxGeometry(1.38, 0.24, 1.38, 5, 0.14), whiteFrame, [0, 1.48, -0.14]);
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

  if (albumCatalog.showPlaceholders) {
    const mediaCollection = buildMediaCollection();
    mediaCollection.position.set(0, 1.72, -0.12);
    const mediaCollectionRoot = registerInteractive(mediaCollection, {
      kicker: 'SHELF OBJECT / 02',
      title: '唱片与磁带收藏',
      copy: '素材补充期间保留的彩色唱片与磁带占位陈列。',
      meta: 'PLACEHOLDERS / SECOND SHELF',
    }, new THREE.Vector3(2.7, 1.8, 3.6));
    cabinet.add(mediaCollectionRoot);
  }

  buildAlbumCollection(cabinet);
  cabinet.add(box([2.02, 0.06, 0.07], mats.graphite, [0, 1.72, 0.63]));

  cabinet.add(box([0.55, 0.64, 0.72], mats.graphite, [-0.48, 0.52, 0.04]));
  cabinet.add(box([0.7, 0.83, 0.78], material(0x202320, 0.78), [0.38, 0.62, 0.02]));

  scene.add(cabinet);
}

function buildAlbumCollection(cabinet) {
  const layout = getAlbumShelfLayout(albums.length);
  albums.forEach((album, index) => {
    const placement = layout[index];
    const sleeve = buildAlbumSleeve(album);
    sleeve.position.set(placement.x, placement.y, placement.z);
    sleeve.rotation.y = placement.rotationY;
    sleeve.rotation.z = placement.rotationZ;
    sleeve.scale.setScalar(placement.scale);
    sleeve.userData.homePosition = sleeve.position.clone();
    sleeve.userData.homeQuaternion = sleeve.quaternion.clone();
    sleeve.userData.homeScale = sleeve.scale.clone();
    sleeve.userData.interactionEnabled = true;
    sleeve.userData.album = album;
    const sleeveRoot = registerInteractive(sleeve, {
      kicker: `ALBUM / ${String(index + 1).padStart(2, '0')}`,
      title: album.title,
      copy: '点击专辑可先查看封面，再将它放到白色唱片机上播放。',
      meta: `${album.tracks.length} TRACK${album.tracks.length === 1 ? '' : 'S'} / SECOND SHELF`,
    }, new THREE.Vector3(2.4, 1.6, 3.2));
    sleeveRoot.userData.onActivate = () => startAlbumExperience(sleeve, album);
    albumSleeves.push(sleeve);
    cabinet.add(sleeveRoot);
  });
}

function buildAlbumSleeve(album) {
  const group = new THREE.Group();
  group.name = `album-sleeve-${album.id}`;
  const sleeveMat = material(0x111718, 0.9);
  group.add(mesh(new RoundedBoxGeometry(0.94, 0.94, 0.07, 4, 0.035), sleeveMat));

  const hitArea = mesh(
    new THREE.BoxGeometry(0.98, 0.98, 0.16),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    [0, 0, 0.01],
  );
  hitArea.castShadow = false;
  hitArea.receiveShadow = false;
  group.add(hitArea);

  const coverMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const textureLoader = new THREE.TextureLoader();
  const applyTexture = (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    coverMat.map = texture;
    coverMat.needsUpdate = true;
  };
  textureLoader.load(ALBUM_COVER_FALLBACK_URL, applyTexture);
  textureLoader.load(album.coverUrl, applyTexture, undefined, () => {});

  group.add(mesh(new THREE.PlaneGeometry(0.88, 0.88), coverMat, [0, 0, 0.038]));
  return group;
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

function buildBayWindow() {
  const centerX = 1.25;
  const openingWidth = 8.15;
  const curtainWidth = 7.45;
  const curtainHeight = 5.35;
  const sillTop = 1.82;
  const openingTop = 7.4;

  const recessMat = material(0x080a09, 0.98);
  scene.add(box([openingWidth, openingTop - sillTop, 0.1], recessMat, [centerX, (openingTop + sillTop) / 2, -5.1]));

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101a1c,
    roughness: 0.28,
    metalness: 0.16,
    transparent: true,
    opacity: 0.78,
  });
  scene.add(box([openingWidth - 0.6, openingTop - sillTop - 0.42, 0.035], glassMat, [centerX, (openingTop + sillTop) / 2, -5.0]));

  const windowFrameMat = material(0x171b1a, 0.55, 0.25);
  scene.add(box([0.1, openingTop - sillTop - 0.45, 0.08], windowFrameMat, [centerX, (openingTop + sillTop) / 2, -4.96]));
  scene.add(box([openingWidth - 0.62, 0.1, 0.08], windowFrameMat, [centerX, sillTop + 2.15, -4.96]));

  const casingMat = material(0xe1e0d9, 0.94);
  scene.add(box([0.34, openingTop - sillTop + 0.3, 0.66], casingMat, [centerX - openingWidth / 2 + 0.17, (openingTop + sillTop) / 2, -4.83]));
  scene.add(box([0.34, openingTop - sillTop + 0.3, 0.66], casingMat, [centerX + openingWidth / 2 - 0.17, (openingTop + sillTop) / 2, -4.83]));
  scene.add(box([openingWidth, 0.32, 0.66], casingMat, [centerX, openingTop, -4.83]));

  const sillMat = material(0xd7d7d1, 0.9);
  scene.add(box([openingWidth, 0.24, 0.86], sillMat, [centerX, sillTop - 0.12, -4.75]));

  const curtainMat = new THREE.MeshBasicMaterial({
    color: 0x090b0a,
    side: THREE.DoubleSide,
  });

  const createCurtainPanel = (panelWidth) => {
    const geometry = new THREE.PlaneGeometry(panelWidth, curtainHeight, 36, 24);
    const positions = geometry.attributes.position;
    for (let index = 0; index < positions.count; index += 1) {
      const x = positions.getX(index);
      const y = positions.getY(index);
      const verticalRatio = (y + curtainHeight / 2) / curtainHeight;
      const foldPhase = ((x / panelWidth) + 0.5) * Math.PI * 9;
      const foldDepth = 0.08 + (1 - verticalRatio) * 0.045;
      positions.setZ(index, 0.09 + Math.sin(foldPhase) * foldDepth + Math.sin(foldPhase * 0.5) * 0.025);
    }
    geometry.computeVertexNormals();
    return mesh(geometry, curtainMat);
  };

  const curtainY = sillTop + 0.03 + curtainHeight / 2;
  const panelWidth = curtainWidth / 2;
  const curtainGroup = new THREE.Group();
  curtainGroup.position.set(0, curtainY, -4.84);

  const leftCurtain = createCurtainPanel(panelWidth);
  const rightCurtain = createCurtainPanel(panelWidth);
  const closedLeftX = centerX - panelWidth / 2;
  const closedRightX = centerX + panelWidth / 2;
  const openLeftX = centerX - curtainWidth / 2 + panelWidth * 0.15;
  const openRightX = centerX + curtainWidth / 2 - panelWidth * 0.15;
  leftCurtain.position.x = closedLeftX;
  rightCurtain.position.x = closedRightX;
  curtainGroup.add(leftCurtain, rightCurtain);

  const curtainHitArea = mesh(
    new THREE.PlaneGeometry(curtainWidth, curtainHeight),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    [centerX, 0, 0.06],
  );
  curtainHitArea.castShadow = false;
  curtainHitArea.receiveShadow = false;
  curtainGroup.add(curtainHitArea);

  let opened = false;
  curtainGroup.userData.onActivate = () => {
    opened = !opened;
    curtainMotion = {
      start: performance.now(),
      duration: 900,
      leftCurtain,
      rightCurtain,
      fromLeftX: leftCurtain.position.x,
      fromRightX: rightCurtain.position.x,
      toLeftX: opened ? openLeftX : closedLeftX,
      toRightX: opened ? openRightX : closedRightX,
      fromScale: leftCurtain.scale.x,
      toScale: opened ? 0.3 : 1,
    };
    curtainGroup.userData.info.title = `深色窗帘 · ${opened ? '已拉开' : '已关闭'}`;
    curtainGroup.userData.info.meta = `BAY WINDOW CURTAIN / ${opened ? 'OPEN' : 'CLOSED'}`;
  };

  scene.add(registerInteractive(curtainGroup, {
    kicker: 'WINDOW OBJECT / 01',
    title: '深色窗帘 · 已关闭',
    copy: '点击窗帘可将左右两片拉开或合拢，拉开后可看到飘窗的深色玻璃。',
    meta: 'BAY WINDOW CURTAIN / CLOSED',
  }, new THREE.Vector3(4.2, 2.8, 5.2)));

  const trackMat = material(0x090a09, 0.52, 0.3);
  scene.add(box([curtainWidth + 0.24, 0.11, 0.16], trackMat, [centerX, curtainY + curtainHeight / 2 + 0.07, -4.88]));
}

function addAcousticWallLight() {
  const fixture = new THREE.Group();
  fixture.position.set(-6.35, 8.08, 0);
  fixture.add(mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.24, 32), mats.blackSoft));

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d5,
    emissive: 0xffd39a,
    emissiveIntensity: 2.2,
    roughness: 0.3,
  });
  fixture.add(mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.025, 32), lensMat, [0, -0.13, 0]));
  scene.add(fixture);

  const wallWash = new THREE.SpotLight(0xffe3bd, 115, 12, Math.PI / 6, 0.52, 1.55);
  wallWash.position.set(-6.28, 7.9, 0);
  wallWash.target.position.set(-6.82, 3.25, 0);
  wallWash.castShadow = true;
  wallWash.shadow.mapSize.set(2048, 2048);
  wallWash.shadow.bias = -0.0002;
  scene.add(wallWash, wallWash.target);
}

function addLights() {
  scene.add(new THREE.HemisphereLight(0xe8eee8, 0x11120f, 0.48));

  addAcousticWallLight();

  const fill = new THREE.PointLight(0xb9db63, 3.2, 9, 2);
  fill.position.set(-4.4, 4.8, -1.7);
  scene.add(fill);

  const screenGlow = new THREE.PointLight(0xbdeed0, 4, 4.5, 2);
  screenGlow.position.set(1.05, 3.35, -2.7);
  scene.add(screenGlow);

  const front = new THREE.DirectionalLight(0xdde6df, 0.2);
  front.position.set(6, 5, 8);
  scene.add(front);
}

function assignAlbumCover(image, album = activeAlbum) {
  image.addEventListener('error', () => {
    if (!image.src.includes('album-cover-placeholder.svg')) image.src = ALBUM_COVER_FALLBACK_URL;
  });
  image.src = album.coverUrl;
}

function formatPlaybackTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = String(safeSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function getCurrentTrackDuration() {
  const track = albumTracks[selectedTrackIndex];
  return track?.audio && Number.isFinite(albumAudio.duration) ? albumAudio.duration : 0;
}

function updateTrackCarousel() {
  trackCarousel.querySelectorAll('.track-card').forEach((card, index) => {
    let offset = index - selectedTrackIndex;
    if (offset > albumTracks.length / 2) offset -= albumTracks.length;
    if (offset < -albumTracks.length / 2) offset += albumTracks.length;
    const absoluteOffset = Math.abs(offset);
    const selected = offset === 0;
    card.style.setProperty('--offset', offset);
    card.style.setProperty('--abs-offset', absoluteOffset);
    card.style.zIndex = String(20 - absoluteOffset);
    card.classList.toggle('is-selected', selected);
    card.classList.toggle('is-outside', absoluteOffset > 2);
    card.setAttribute('aria-selected', String(selected));
    card.setAttribute('aria-hidden', String(absoluteOffset > 2));
    card.tabIndex = absoluteOffset <= 1 ? 0 : -1;
  });
}

function updatePlaybackInterface() {
  const track = albumTracks[selectedTrackIndex];
  if (!track) return;
  const duration = getCurrentTrackDuration();
  const currentTime = track.audio ? albumAudio.currentTime || 0 : simulatedPlaybackTime;
  currentTrackNumber.textContent = String(selectedTrackIndex + 1).padStart(2, '0');
  currentTrackTitle.textContent = track.title;
  currentTimeLabel.textContent = formatPlaybackTime(currentTime);
  trackDurationLabel.textContent = formatPlaybackTime(duration);
  trackProgress.value = duration > 0 ? (currentTime / duration) * 100 : 0;
  currentAlbumTitle.textContent = activeAlbum.title;
  trackCarousel.setAttribute('aria-label', `${activeAlbum.title}，${albumTracks.length}首歌曲`);
  albumPlayer.classList.toggle('is-playing', playbackActive);
  togglePlaybackButton.setAttribute('aria-label', playbackActive ? '暂停' : '播放');

  updateTrackCarousel();
}

function setPlayback(active) {
  const track = albumTracks[selectedTrackIndex];
  if (!track) return;
  playbackActive = active;
  lastPlaybackFrame = performance.now();
  if (track.audio) {
    if (albumAudio.src !== new URL(track.audio, window.location.href).href) {
      albumAudio.src = track.audio;
      albumAudio.load();
    }
    if (active) {
      albumAudio.play().catch(() => {
        playbackActive = false;
        updatePlaybackInterface();
      });
    } else {
      albumAudio.pause();
    }
  }
  updatePlaybackInterface();
}

function selectTrack(index, autoplay = playbackActive) {
  if (!albumTracks.length) return;
  selectedTrackIndex = THREE.MathUtils.euclideanModulo(index, albumTracks.length);
  const track = albumTracks[selectedTrackIndex];
  albumAudio.pause();
  if (track.audio) albumAudio.src = track.audio;
  else albumAudio.removeAttribute('src');
  albumAudio.load();
  simulatedPlaybackTime = 0;
  playbackActive = false;
  updatePlaybackInterface();
  if (autoplay) setPlayback(true);
}

function renderTrackCards() {
  const fragment = document.createDocumentFragment();
  trackCarousel.replaceChildren();
  albumTracks.forEach((track, index) => {
    const card = document.createElement('button');
    card.className = 'track-card';
    card.type = 'button';
    card.setAttribute('role', 'option');
    card.setAttribute('aria-label', `${track.title}，${activeAlbum.title}`);

    const cover = document.createElement('img');
    cover.alt = '';
    assignAlbumCover(cover, activeAlbum);

    card.append(cover);
    card.addEventListener('click', () => {
      if (!suppressTrackCardClick) selectTrack(index);
    });
    fragment.append(card);
  });
  trackCarousel.append(fragment);
}

function setupTrackCarouselGestures() {
  let swipeStart = null;
  const finishSwipe = (event) => {
    if (!swipeStart) return;
    const distance = event.clientX - swipeStart.x;
    if (Math.abs(distance) > 42) {
      suppressTrackCardClick = true;
      selectTrack(selectedTrackIndex + (distance < 0 ? 1 : -1));
      window.setTimeout(() => { suppressTrackCardClick = false; }, 0);
    }
    swipeStart = null;
    trackCarousel.classList.remove('is-dragging');
    if (trackCarousel.hasPointerCapture(event.pointerId)) trackCarousel.releasePointerCapture(event.pointerId);
  };
  trackCarousel.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    swipeStart = { x: event.clientX };
    trackCarousel.classList.add('is-dragging');
    trackCarousel.setPointerCapture(event.pointerId);
  });
  window.addEventListener('pointerup', finishSwipe);
  window.addEventListener('pointercancel', finishSwipe);
  trackCarousel.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') selectTrack(selectedTrackIndex - 1);
    if (event.key === 'ArrowRight') selectTrack(selectedTrackIndex + 1);
  });
}

function setupAlbumPlayer() {
  let wheelAccumulator = 0;
  let lastWheelSwitch = Number.NEGATIVE_INFINITY;
  renderTrackCards();
  setupTrackCarouselGestures();
  updatePlaybackInterface();

  togglePlaybackButton.addEventListener('click', () => setPlayback(!playbackActive));
  previousTrackButton.addEventListener('click', () => selectTrack(selectedTrackIndex - 1));
  nextTrackButton.addEventListener('click', () => selectTrack(selectedTrackIndex + 1));
  trackProgress.addEventListener('input', () => {
    const duration = getCurrentTrackDuration();
    const nextTime = (Number(trackProgress.value) / 100) * duration;
    if (albumTracks[selectedTrackIndex].audio) albumAudio.currentTime = nextTime;
    else simulatedPlaybackTime = nextTime;
    updatePlaybackInterface();
  });
  albumPlayer.addEventListener('wheel', (event) => {
    if (!albumPlayer.classList.contains('is-open')) return;
    event.preventDefault();
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const now = performance.now();
    if (now - lastWheelSwitch < 320) return;
    wheelAccumulator += delta;
    if (Math.abs(wheelAccumulator) < 30) return;
    selectTrack(selectedTrackIndex + (wheelAccumulator > 0 ? 1 : -1));
    wheelAccumulator = 0;
    lastWheelSwitch = now;
  }, { passive: false });
  closeAlbumPlayerButton.addEventListener('click', closeAlbumExperience);
  albumAudio.addEventListener('loadedmetadata', updatePlaybackInterface);
  albumAudio.addEventListener('timeupdate', updatePlaybackInterface);
  albumAudio.addEventListener('ended', () => {
    if (selectedTrackIndex < albumTracks.length - 1) {
      selectTrack(selectedTrackIndex + 1, true);
    } else {
      albumAudio.pause();
      playbackActive = false;
      updatePlaybackInterface();
    }
  });
}

function getSelectedVideoElement() {
  return roomVideos[selectedVideoIndex]?.element ?? null;
}

function updateVideoCarousel() {
  videoCarousel.querySelectorAll('.video-card').forEach((card, index) => {
    let offset = index - selectedVideoIndex;
    if (offset > roomVideos.length / 2) offset -= roomVideos.length;
    if (offset < -roomVideos.length / 2) offset += roomVideos.length;
    const absoluteOffset = Math.abs(offset);
    const selected = offset === 0;
    card.style.setProperty('--offset', offset);
    card.style.setProperty('--abs-offset', absoluteOffset);
    card.style.zIndex = String(20 - absoluteOffset);
    card.classList.toggle('is-selected', selected);
    card.setAttribute('aria-selected', String(selected));
    card.tabIndex = absoluteOffset <= 1 ? 0 : -1;
  });
}

function updateVideoInterface() {
  const item = roomVideos[selectedVideoIndex];
  const video = getSelectedVideoElement();
  currentVideoNumber.textContent = String(selectedVideoIndex + 1).padStart(2, '0');
  currentVideoTitle.textContent = item.title;
  videoPlayer.classList.toggle('is-playing', videoPlaybackActive);
  videoPlayer.classList.toggle('is-muted', videoMuted);
  toggleVideoPlaybackButton.setAttribute('aria-label', videoPlaybackActive ? '暂停' : '播放');
  toggleVideoSoundButton.setAttribute('aria-label', videoMuted ? '开启声音' : '关闭声音');
  updateVideoProgress();
  updateVideoCarousel();
}

function updateVideoProgress() {
  const video = getSelectedVideoElement();
  const duration = Number.isFinite(video?.duration) ? video.duration : 0;
  const currentTime = video?.currentTime || 0;
  currentVideoTimeLabel.textContent = formatPlaybackTime(currentTime);
  videoDurationLabel.textContent = formatPlaybackTime(duration);
  videoProgress.value = duration > 0 ? (currentTime / duration) * 100 : 0;
}

async function ensureVideoAudioOutput(video) {
  if (!videoAudioContext) {
    videoAudioContext = new AudioContext();
    videoAudioGain = videoAudioContext.createGain();
    videoAudioGain.gain.value = videoMuted ? 0 : 1;
    videoAudioGain.connect(videoAudioContext.destination);
  }
  if (!video._roomAudioSource) {
    video._roomAudioSource = videoAudioContext.createMediaElementSource(video);
    video._roomAudioSource.connect(videoAudioGain);
  }
  if (videoAudioContext.state !== 'running') await videoAudioContext.resume();
}

async function setVideoPlayback(active) {
  const video = getSelectedVideoElement();
  if (!video) return;
  video.muted = videoMuted;
  video.volume = 1;
  videoPlaybackActive = active;
  if (active) {
    try {
      await ensureVideoAudioOutput(video);
      await video.play();
    } catch {
      videoPlaybackActive = false;
      updateVideoInterface();
    }
  } else {
    video.pause();
  }
  updateVideoInterface();
}

function setVideoMuted(muted) {
  videoMuted = muted;
  if (videoAudioGain) videoAudioGain.gain.value = muted ? 0 : 1;
  roomVideos.forEach(({ element }) => {
    if (!element) return;
    element.muted = muted;
    element.volume = 1;
  });
  updateVideoInterface();
}

function selectVideo(index, autoplay = videoPlaybackActive) {
  getSelectedVideoElement()?.pause();
  selectedVideoIndex = THREE.MathUtils.euclideanModulo(index, roomVideos.length);
  videoPlaybackActive = false;
  updateVideoInterface();
  if (autoplay) setVideoPlayback(true);
}

function renderVideoCards() {
  let suppressCardClick = false;
  const fragment = document.createDocumentFragment();
  roomVideos.forEach((item, index) => {
    const card = document.createElement('div');
    card.className = 'video-card';
    card.setAttribute('role', 'option');
    card.setAttribute('aria-label', item.title);

    const video = document.createElement('video');
    video.src = item.source;
    video.preload = 'auto';
    video.playsInline = true;
    video.muted = false;
    video.defaultMuted = false;
    video.volume = 1;
    video.setAttribute('playsinline', '');
    video.addEventListener('loadedmetadata', updateVideoInterface);
    video.addEventListener('timeupdate', () => {
      if (index === selectedVideoIndex) updateVideoProgress();
    });
    video.addEventListener('ended', () => {
      if (index === selectedVideoIndex) selectVideo(selectedVideoIndex + 1, true);
    });
    item.element = video;

    const label = document.createElement('span');
    label.className = 'video-card__label';
    label.textContent = String(index + 1).padStart(2, '0');
    card.append(video, label);
    card.addEventListener('click', () => {
      if (!suppressCardClick) selectVideo(index);
    });
    fragment.append(card);
  });
  videoCarousel.append(fragment);

  let swipeStart = null;
  const finishSwipe = (event) => {
    if (!swipeStart) return;
    const distance = event.clientX - swipeStart.x;
    if (Math.abs(distance) > 42) {
      suppressCardClick = true;
      selectVideo(selectedVideoIndex + (distance < 0 ? 1 : -1));
      window.setTimeout(() => { suppressCardClick = false; }, 0);
    }
    swipeStart = null;
    videoCarousel.classList.remove('is-dragging');
    if (videoCarousel.hasPointerCapture(event.pointerId)) videoCarousel.releasePointerCapture(event.pointerId);
  };
  videoCarousel.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    swipeStart = { x: event.clientX };
    videoCarousel.classList.add('is-dragging');
    videoCarousel.setPointerCapture(event.pointerId);
  });
  window.addEventListener('pointerup', finishSwipe);
  window.addEventListener('pointercancel', finishSwipe);
  videoCarousel.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') selectVideo(selectedVideoIndex - 1);
    if (event.key === 'ArrowRight') selectVideo(selectedVideoIndex + 1);
  });
}

function setupVideoPlayer() {
  let wheelAccumulator = 0;
  let lastWheelSwitch = Number.NEGATIVE_INFINITY;
  renderVideoCards();
  updateVideoInterface();

  toggleVideoPlaybackButton.addEventListener('click', () => setVideoPlayback(!videoPlaybackActive));
  toggleVideoSoundButton.addEventListener('click', () => setVideoMuted(!videoMuted));
  previousVideoButton.addEventListener('click', () => selectVideo(selectedVideoIndex - 1));
  nextVideoButton.addEventListener('click', () => selectVideo(selectedVideoIndex + 1));
  videoProgress.addEventListener('input', () => {
    const video = getSelectedVideoElement();
    if (!video || !Number.isFinite(video.duration)) return;
    video.currentTime = (Number(videoProgress.value) / 100) * video.duration;
    updateVideoInterface();
  });
  videoPlayer.addEventListener('wheel', (event) => {
    if (!videoPlayerOpen || event.target.closest('.video-playback')) return;
    event.preventDefault();
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const now = performance.now();
    if (now - lastWheelSwitch < 320) return;
    wheelAccumulator += delta;
    if (Math.abs(wheelAccumulator) < 30) return;
    selectVideo(selectedVideoIndex + (wheelAccumulator > 0 ? 1 : -1));
    wheelAccumulator = 0;
    lastWheelSwitch = now;
  }, { passive: false });
  closeVideoPlayerButton.addEventListener('click', closeVideoExperience);
}

function openVideoExperience() {
  if (videoPlayerOpen || albumPlayerOpen || albumMotion) return;
  detailPanel.classList.remove('is-open');
  detailPanel.setAttribute('aria-hidden', 'true');
  objectLabel.hidden = true;
  setRootHovered(hoveredRoot, false);
  hoveredRoot = null;
  controls.enabled = false;
  videoPlayerOpen = true;
  videoPlayer.classList.add('is-open');
  videoPlayer.setAttribute('aria-hidden', 'false');
  updateVideoInterface();
}

function closeVideoExperience() {
  if (!videoPlayerOpen) return;
  videoPlayerOpen = false;
  setVideoPlayback(false);
  videoPlayer.classList.remove('is-open');
  videoPlayer.setAttribute('aria-hidden', 'true');
  controls.enabled = true;
}

function beginAlbumMotion({ position, quaternion, scale, delay = 0, duration = 900 }, onComplete) {
  if (!activeAlbumSleeve) return;
  albumMotion = {
    start: performance.now() + delay,
    duration,
    fromPosition: activeAlbumSleeve.position.clone(),
    toPosition: position,
    fromQuaternion: activeAlbumSleeve.quaternion.clone(),
    toQuaternion: quaternion,
    fromScale: activeAlbumSleeve.scale.clone(),
    toScale: scale,
    onComplete,
  };
}

function resetAlbumPlayback() {
  albumAudio.pause();
  albumAudio.removeAttribute('src');
  albumAudio.load();
  playbackActive = false;
  simulatedPlaybackTime = 0;
  selectedTrackIndex = 0;
}

function selectAlbum(album, sleeve) {
  resetAlbumPlayback();
  activeAlbum = album;
  activeAlbumSleeve = sleeve;
  albumTracks = album.tracks;
  renderTrackCards();
  updatePlaybackInterface();
}

function startAlbumExperience(sleeve, album) {
  if (albumPlayerOpen || albumMotion || videoPlayerOpen) return;
  selectAlbum(album, sleeve);
  detailPanel.classList.remove('is-open');
  detailPanel.setAttribute('aria-hidden', 'true');
  objectLabel.hidden = true;
  controls.enabled = false;
  activeAlbumSleeve.position.copy(activeAlbumSleeve.userData.homePosition);
  activeAlbumSleeve.scale.copy(activeAlbumSleeve.userData.homeScale);
  activeAlbumSleeve.userData.interactionEnabled = false;
  hoveredRoot = null;
  const showcaseTarget = new THREE.Vector3(-4.5, 2.78, -2.3);
  moveCamera(new THREE.Vector3(-4.5, 2.98, 1.25), showcaseTarget, 850);
  beginAlbumMotion({
    position: new THREE.Vector3(0, 2.78, 1.35),
    quaternion: new THREE.Quaternion(),
    scale: new THREE.Vector3(1.5, 1.5, 1.5),
    delay: 160,
    duration: 900,
  }, () => {
    beginAlbumMotion({
      position: new THREE.Vector3(-0.22, 3.62, 0),
      quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)),
      scale: new THREE.Vector3(0.82, 0.82, 0.82),
      delay: 850,
      duration: 1050,
    }, () => {
      albumPlayerOpen = true;
      albumPlayer.classList.add('is-open');
      albumPlayer.setAttribute('aria-hidden', 'false');
    });
  });
}

function closeAlbumExperience() {
  if (!albumPlayerOpen) return;
  albumPlayerOpen = false;
  setPlayback(false);
  albumPlayer.classList.remove('is-open');
  albumPlayer.setAttribute('aria-hidden', 'true');
  beginAlbumMotion({
    position: activeAlbumSleeve.userData.homePosition.clone(),
    quaternion: activeAlbumSleeve.userData.homeQuaternion.clone(),
    scale: activeAlbumSleeve.userData.homeScale.clone(),
    duration: 850,
  }, () => {
    activeAlbumSleeve.userData.interactionEnabled = true;
    controls.enabled = true;
  });
  moveCamera(homeCamera, homeTarget, 1050);
}

buildRoom();
buildDesk();
buildCabinet();
buildReferenceObjects();
buildBayWindow();
addLights();
setupAlbumPlayer();
setupVideoPlayer();

if (new URLSearchParams(window.location.search).has('album-test')) {
  window.__ROOM_ALBUM_TEST__ = {
    snapshot: () => ({
      albumCount: albums.length,
      activeAlbumId: activeAlbum.id,
      activeAlbumTitle: activeAlbum.title,
      selectedTrackIndex,
      trackCount: albumTracks.length,
      cardCount: trackCarousel.children.length,
      playbackActive,
      audioSource: albumAudio.getAttribute('src') ?? '',
      sleeves: albumSleeves.map((sleeve) => ({
        id: sleeve.userData.album.id,
        x: sleeve.userData.homePosition.x,
        y: sleeve.userData.homePosition.y,
        clickableMeshCount: sleeve.children.filter(
          (child) => child.isMesh && child.userData.interactiveRoot === sleeve,
        ).length,
      })),
    }),
    selectAlbum: (index) => selectAlbum(albums[index], albumSleeves[index]),
    selectTrack: (index) => selectTrack(index, false),
    simulateTrackEnded: () => {
      playbackActive = true;
      albumAudio.dispatchEvent(new Event('ended'));
    },
  };
}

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
  if (albumPlayerOpen || videoPlayerOpen) return null;
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactives, false);
  const hit = hits.find(({ object }) => object.userData.interactiveRoot?.userData.interactionEnabled !== false);
  return hit?.object.userData.interactiveRoot ?? null;
}

function setRootHovered(root, hovered) {
  if (!root) return;
  root.scale.copy(root.userData.baseScale);
  if (hovered && !root.userData.disableHoverScale) {
    root.scale.multiplyScalar(root.userData.album ? 1.08 : 1.035);
  }
  if (root.userData.album && root.userData.homePosition && !albumMotion) {
    root.position.copy(root.userData.homePosition);
    if (hovered) root.position.z += 0.22;
  }
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  const root = getInteractive(event);
  pointerDown = { x: event.clientX, y: event.clientY, root, button: event.button };
  if (!root?.userData.draggable) return;
  if (event.button !== 0 && event.button !== 2) return;

  if (event.button === 2) {
    dragState = {
      mode: 'rotate',
      root,
      startX: event.clientX,
      startRotationY: root.rotation.y,
    };
  } else {
    dragPlane.setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, root.position.y, 0),
    );
    if (!raycaster.ray.intersectPlane(dragPlane, dragPoint)) return;
    dragState = {
      mode: 'move',
      root,
      offsetX: root.position.x - dragPoint.x,
      offsetZ: root.position.z - dragPoint.z,
    };
  }
  cameraMotion = null;
  controls.enabled = false;
  root.scale.copy(root.userData.baseScale).multiplyScalar(1.035);
  renderer.domElement.style.cursor = dragState.mode === 'rotate' ? 'ew-resize' : 'grabbing';
  renderer.domElement.setPointerCapture(event.pointerId);
});

renderer.domElement.addEventListener('pointerup', (event) => {
  if (!pointerDown) return;
  const movement = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
  const pointerButton = pointerDown.button;
  const draggedRoot = dragState?.root ?? null;
  if (draggedRoot) {
    draggedRoot.scale.copy(draggedRoot.userData.baseScale);
    dragState = null;
    hoveredRoot = null;
    controls.enabled = true;
    objectLabel.hidden = true;
    renderer.domElement.style.cursor = 'grab';
    if (renderer.domElement.hasPointerCapture(event.pointerId)) {
      renderer.domElement.releasePointerCapture(event.pointerId);
    }
  }
  pointerDown = null;
  if (pointerButton !== 0 || movement > 7) return;
  const root = draggedRoot ?? getInteractive(event);
  if (!root) return;
  if (root.userData.onActivate) {
    root.userData.onActivate();
    objectLabel.textContent = root.userData.info.title;
    return;
  }
  openDetail(root);
});

renderer.domElement.addEventListener('pointercancel', () => {
  if (dragState) dragState.root.scale.copy(dragState.root.userData.baseScale);
  dragState = null;
  pointerDown = null;
  hoveredRoot = null;
  controls.enabled = true;
  objectLabel.hidden = true;
  renderer.domElement.style.cursor = 'grab';
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (dragState) {
    if (dragState.mode === 'rotate') {
      const rotationDelta = (event.clientX - dragState.startX) * 0.0125;
      dragState.root.rotation.y = THREE.MathUtils.euclideanModulo(
        dragState.startRotationY + rotationDelta,
        Math.PI * 2,
      );
    } else {
      updatePointer(event);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
        dragState.root.position.x = THREE.MathUtils.clamp(dragPoint.x + dragState.offsetX, -5.55, 5.55);
        dragState.root.position.z = THREE.MathUtils.clamp(dragPoint.z + dragState.offsetZ, -3.95, 4.15);
      }
    }
    objectLabel.textContent = `白紫工学椅 · ${dragState.mode === 'rotate' ? '旋转中' : '拖动中'}`;
    objectLabel.hidden = false;
    objectLabel.style.left = `${event.clientX}px`;
    objectLabel.style.top = `${event.clientY}px`;
    renderer.domElement.style.cursor = dragState.mode === 'rotate' ? 'ew-resize' : 'grabbing';
    return;
  }

  const nextHovered = getInteractive(event);
  if (nextHovered !== hoveredRoot) {
    setRootHovered(hoveredRoot, false);
    hoveredRoot = nextHovered;
    setRootHovered(hoveredRoot, true);
  }

  renderer.domElement.style.cursor = hoveredRoot?.userData.draggable ? 'grab' : hoveredRoot ? 'pointer' : 'grab';
  if (hoveredRoot) {
    objectLabel.textContent = hoveredRoot.userData.info.title;
    objectLabel.hidden = false;
    objectLabel.style.left = `${event.clientX}px`;
    objectLabel.style.top = `${event.clientY}px`;
  } else {
    objectLabel.hidden = true;
  }
});

renderer.domElement.addEventListener('wheel', (event) => {
  const root = getInteractive(event);
  if (!root?.userData.draggable) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const rotationDelta = THREE.MathUtils.clamp(event.deltaY, -80, 80) * 0.003;
  root.rotation.y = THREE.MathUtils.euclideanModulo(root.rotation.y + rotationDelta, Math.PI * 2);
  objectLabel.textContent = '白紫工学椅';
}, { passive: false, capture: true });

renderer.domElement.addEventListener('contextmenu', (event) => {
  const root = getInteractive(event);
  if (root?.userData.draggable) event.preventDefault();
});

renderer.domElement.addEventListener('pointerleave', () => {
  if (dragState) return;
  setRootHovered(hoveredRoot, false);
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

  if (curtainMotion) {
    const progress = Math.min((now - curtainMotion.start) / curtainMotion.duration, 1);
    const eased = easeInOutCubic(progress);
    curtainMotion.leftCurtain.position.x = THREE.MathUtils.lerp(curtainMotion.fromLeftX, curtainMotion.toLeftX, eased);
    curtainMotion.rightCurtain.position.x = THREE.MathUtils.lerp(curtainMotion.fromRightX, curtainMotion.toRightX, eased);
    const scaleX = THREE.MathUtils.lerp(curtainMotion.fromScale, curtainMotion.toScale, eased);
    curtainMotion.leftCurtain.scale.x = scaleX;
    curtainMotion.rightCurtain.scale.x = scaleX;
    if (progress >= 1) curtainMotion = null;
  }

  if (albumMotion && now >= albumMotion.start) {
    const progress = Math.min((now - albumMotion.start) / albumMotion.duration, 1);
    const eased = easeInOutCubic(progress);
    activeAlbumSleeve.position.lerpVectors(albumMotion.fromPosition, albumMotion.toPosition, eased);
    activeAlbumSleeve.quaternion.slerpQuaternions(albumMotion.fromQuaternion, albumMotion.toQuaternion, eased);
    activeAlbumSleeve.scale.lerpVectors(albumMotion.fromScale, albumMotion.toScale, eased);
    if (progress >= 1) {
      const onComplete = albumMotion.onComplete;
      albumMotion = null;
      onComplete?.();
    }
  }

  if (playbackActive && albumPlayerOpen) {
    const track = albumTracks[selectedTrackIndex];
    if (!track.audio) {
      simulatedPlaybackTime += Math.min((now - lastPlaybackFrame) / 1000, 0.1);
      if (simulatedPlaybackTime >= (track.duration ?? 0)) {
        if (selectedTrackIndex < albumTracks.length - 1) selectTrack(selectedTrackIndex + 1, true);
        else playbackActive = false;
      }
    }
    lastPlaybackFrame = now;
    updatePlaybackInterface();
  }

  if (!videoPlayerOpen) {
    controls.update();
    renderer.render(scene, camera);
  }
}

requestAnimationFrame(animate);

setTimeout(() => {
  loading.classList.add('is-hidden');
}, 450);
