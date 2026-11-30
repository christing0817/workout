import * as THREE from './vendor/three.module.js';

// 用幾何體組成可旋轉人體；所有模型都在瀏覽器內產生，不需要下載個人訓練資料。
window.startThreeDemo = function startThreeDemo(canvas, profile) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return false;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.55;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
  camera.position.set(0, 1.4, 4.4);
  camera.lookAt(0, 1.36, 0);
  scene.add(new THREE.HemisphereLight(0xe5f3e2, 0x34433b, 2.4));
  const key = new THREE.DirectionalLight(0xffffff, 3.2);
  key.position.set(-2, 4, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xa4d4b2, 2.1);
  rim.position.set(2, 2, -3);
  scene.add(rim);

  const body = new THREE.Group();
  body.rotation.y = -0.24;
  scene.add(body);
  const neutral = new THREE.MeshStandardMaterial({ color: 0xd9ddd2, roughness: 0.62, metalness: 0.03 });
  const limbMaterial = new THREE.MeshStandardMaterial({ color: 0xbcc9bd, roughness: 0.57 });
  const activeMaterial = new THREE.MeshStandardMaterial({ color: 0xf3a672, emissive: 0x753a17, emissiveIntensity: 0.24, roughness: 0.47 });
  const groundMaterial = new THREE.MeshBasicMaterial({ color: 0x233b2b, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(0.85, 48), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.scale.y = 0.45;
  ground.position.y = 0.015;
  scene.add(ground);
  if (profile.kind === 'hip') {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.13, 0.48), new THREE.MeshStandardMaterial({ color: 0x3c5142, roughness: 0.85 }));
    bench.position.set(0, 0.58, -0.72);
    scene.add(bench);
  }

  const sphere = new THREE.SphereGeometry(1, 24, 16);
  const unit = new THREE.Vector3(0, 1, 0);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.25, 1, 28), neutral);
  body.add(torso);
  const hips = new THREE.Mesh(sphere, neutral);
  hips.scale.set(0.29, 0.21, 0.21);
  body.add(hips);
  const head = new THREE.Mesh(sphere, neutral);
  head.scale.set(0.19, 0.25, 0.185);
  body.add(head);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 1, 18), neutral);
  body.add(neck);

  // 長度每幀更新，讓同一套骨架可呈現下拉、划船、推舉和下肢動作。
  const bones = {};
  const joints = {};
  for (const side of [-1, 1]) {
    for (const name of ['upperArm', 'forearm', 'thigh', 'shin']) {
      const relevant = name === 'upperArm' && /肱二頭肌|肱三頭肌|三角肌/.test(profile.muscles.join(''))
        || name === 'thigh' && /股四頭肌|腿後肌群/.test(profile.muscles.join(''));
      const radius = name === 'thigh' ? 0.135 : name === 'shin' ? 0.105 : name === 'upperArm' ? 0.11 : 0.085;
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius, 1, 20), relevant ? activeMaterial : limbMaterial);
      bones[name + side] = mesh;
      body.add(mesh);
    }
    for (const name of ['shoulder', 'elbow', 'wrist', 'knee', 'ankle']) {
      const mesh = new THREE.Mesh(sphere, limbMaterial);
      const size = name === 'shoulder' ? 0.17 : name === 'knee' ? 0.12 : 0.09;
      mesh.scale.setScalar(size);
      joints[name + side] = mesh;
      body.add(mesh);
    }
  }

  const muscleMeshes = [];
  const muscles = profile.muscles.join('');
  function patch(label, x, y, z, sx, sy, sz) {
    if (!muscles.includes(label)) return;
    const mesh = new THREE.Mesh(sphere, activeMaterial);
    mesh.scale.set(sx, sy, sz);
    mesh.userData = { x, y, z };
    body.add(mesh);
    muscleMeshes.push(mesh);
  }
  for (const side of [-1, 1]) {
    patch('胸大肌', side * 0.18, 1.67, 0.285, 0.16, 0.17, 0.065);
    patch('背闊肌', side * 0.23, 1.52, -0.27, 0.16, 0.25, 0.07);
    patch('三角肌', side * 0.43, 1.8, 0, 0.13, 0.17, 0.14);
    patch('前三角肌', side * 0.42, 1.79, 0.11, 0.12, 0.15, 0.08);
    patch('後三角肌', side * 0.42, 1.79, -0.11, 0.12, 0.15, 0.08);
    patch('臀大肌', side * 0.17, 1.02, -0.18, 0.15, 0.18, 0.08);
  }
  patch('菱形肌', 0, 1.72, -0.31, 0.18, 0.15, 0.06);

  const temp = new THREE.Vector3();
  function placeBone(mesh, a, b) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    temp.subVectors(end, start);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(unit, temp.clone().normalize());
    mesh.scale.y = temp.length();
  }
  function pose(t) {
    const kind = profile.kind;
    const upperShift = kind === 'squat' ? -0.27 * t : kind === 'hinge' ? -0.3 * t : kind === 'hip' ? -0.15 * t : 0;
    const upperZ = kind === 'hinge' ? 0.58 * t : kind === 'hip' ? -0.72 : 0;
    const hipY = kind === 'squat' ? 1.04 - 0.32 * t : kind === 'hip' ? 0.82 + 0.24 * t : 1.04;
    const leftHip = [-0.23, hipY, 0], rightHip = [0.23, hipY, 0];
    const shoulderY = kind === 'hip' ? 0.83 : 1.84 + upperShift;
    const leftShoulder = [-0.39, shoulderY, upperZ], rightShoulder = [0.39, shoulderY, upperZ];
    placeBone(torso, [0, hipY + 0.08, 0], [0, shoulderY, upperZ]);
    hips.position.set(0, hipY, 0);
    placeBone(neck, [0, kind === 'hip' ? 0.85 : 1.85 + upperShift, upperZ], [0, kind === 'hip' ? 0.88 : 2.08 + upperShift, kind === 'hip' ? -0.91 : upperZ]);
    head.position.set(0, kind === 'hip' ? 0.95 : 2.35 + upperShift, kind === 'hip' ? -1.08 : upperZ);
    for (const side of [-1, 1]) {
      const hip = side === -1 ? leftHip : rightHip;
      const shoulder = side === -1 ? leftShoulder : rightShoulder;
      const knee = [side * 0.25, kind === 'hip' ? 0.68 : kind === 'squat' ? 0.55 - 0.12 * t : 0.55, kind === 'hip' ? 0.54 : kind === 'squat' ? 0.36 * t : 0.06];
      const ankle = [side * 0.27, kind === 'legcurl' ? 0.08 + 0.4 * t : 0.08, kind === 'legcurl' ? -0.47 * t : kind === 'hip' ? 0.67 : 0.09];
      let elbow = [side * 0.62, 1.46 + upperShift, upperZ + 0.08];
      let wrist = [side * 0.73, 1.1 + upperShift, upperZ + 0.18];
      if (kind === 'pulldown') { elbow = [side * (0.62 + 0.1 * (1 - t)), 1.55 + 0.52 * (1 - t) + upperShift, upperZ]; wrist = [side * (0.7 + 0.12 * (1 - t)), 1.82 + 0.9 * (1 - t) + upperShift, upperZ + 0.03]; }
      if (kind === 'row') { elbow = [side * 0.59, 1.48 + upperShift, upperZ - 0.3 * t]; wrist = [side * 0.63, 1.31 + upperShift, upperZ + 0.68 - 0.72 * t]; }
      if (kind === 'chest') { elbow = [side * (0.76 - 0.18 * t), 1.55 + upperShift, upperZ + 0.1 + 0.45 * t]; wrist = [side * (0.85 - 0.3 * t), 1.63 + upperShift, upperZ + 0.28 + 0.88 * t]; }
      if (kind === 'overhead') { elbow = [side * 0.68, 1.77 + upperShift + 0.16 * t, upperZ]; wrist = [side * (0.76 - 0.2 * t), 1.98 + upperShift + 0.73 * t, upperZ + 0.07]; }
      if (kind === 'curl') wrist = [side * 0.7, 1.05 + upperShift + 0.53 * t, upperZ + 0.25];
      if (kind === 'pushdown') { elbow = [side * 0.52, 1.42, upperZ + 0.12]; wrist = [side * 0.54, 1.15 - 0.45 * t, upperZ + 0.2]; }
      if (kind === 'hip') { elbow = [side * 0.52, 0.58, -0.64]; wrist = [side * 0.58, 0.38, -0.54]; }
      placeBone(bones['upperArm' + side], shoulder, elbow);
      placeBone(bones['forearm' + side], elbow, wrist);
      placeBone(bones['thigh' + side], hip, knee);
      placeBone(bones['shin' + side], knee, ankle);
      for (const [name, point] of [['shoulder', shoulder], ['elbow', elbow], ['wrist', wrist], ['knee', knee], ['ankle', ankle]]) joints[name + side].position.set(...point);
    }
    for (const mesh of muscleMeshes) {
      const { x, y, z } = mesh.userData;
      mesh.position.set(x, y + (y > 1.2 ? upperShift : y < 1.1 ? hipY - 1.04 : 0), z + (y > 1.2 ? upperZ * 0.65 : 0));
    }
  }

  let playing = true, phase = 0, last = 0, dragging = null, frameId = 0, disposed = false;
  const play = document.getElementById('demoPlay');
  play.onclick = () => { playing = !playing; play.textContent = playing ? '暫停動畫' : '播放動畫'; play.setAttribute('aria-pressed', String(playing)); };
  document.getElementById('demoFront').onclick = () => { body.rotation.y = 0; };
  document.getElementById('demoSide').onclick = () => { body.rotation.y = Math.PI / 2; };
  canvas.addEventListener('pointerdown', e => { dragging = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (dragging !== null) { body.rotation.y += (e.clientX - dragging) * 0.012; dragging = e.clientX; } });
  canvas.addEventListener('pointerup', () => dragging = null);
  canvas.addEventListener('pointercancel', () => dragging = null);
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frameId);
    const materials = new Set();
    scene.traverse(item => { if (item.geometry) item.geometry.dispose(); if (item.material) materials.add(item.material); });
    materials.forEach(material => material.dispose());
    renderer.dispose();
  }
  function frame(time) {
    if (!canvas.isConnected || !document.getElementById('modal').open) { dispose(); return; }
    if (playing && last) phase += Math.min((time - last) / 1000, 0.05) * 2.1;
    last = time;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (width && height && (canvas.width !== Math.round(width * renderer.getPixelRatio()) || canvas.height !== Math.round(height * renderer.getPixelRatio()))) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    pose(Math.sin(phase) * 0.5 + 0.5);
    renderer.render(scene, camera);
    frameId = requestAnimationFrame(frame);
  }
  frameId = requestAnimationFrame(frame);
  return true;
};
