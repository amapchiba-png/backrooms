import * as THREE from 'three';

export interface HazmatRig {
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  flashlightLight?: THREE.SpotLight;
  flashlightTarget?: THREE.Object3D;
  /** 喋っている時に口元／バイザーで光る音声波形バー */
  speakVisorBar?: THREE.Mesh;
  /** 喋っている時に頭上で光る無線通話リング */
  speakRing?: THREE.Mesh;
  /** 飲む／食べる時に左手に現れる3Dボトル・バー */
  drinkBottle?: THREE.Group;
  drinkBottleBodyMat?: THREE.MeshStandardMaterial;
  /** 蘇生・治療時に左手に現れる3D医療キット箱 */
  medkitBox?: THREE.Group;
  /** 蘇生中／治療中に足元で光る緑の回復オーラリング */
  reviveHalo?: THREE.Mesh;
  /** 安全地帯で「遊ぶ」「カバン整理」をする時に手元に光る携帯端末・整理パネル */
  playPad?: THREE.Group;
}

const TAPE_ACCENT_COLORS = [0x111827, 0xdc2626, 0x2563eb, 0x059669, 0x7c3aed, 0xea580c];

let cachedHazmatTex: THREE.CanvasTexture | null = null;
let cachedHazmatBump: THREE.CanvasTexture | null = null;

function getHazmatTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (cachedHazmatTex && cachedHazmatBump) {
    return { map: cachedHazmatTex, bumpMap: cachedHazmatBump };
  }

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;

  // Backrooms iconic matte-vinyl yellow hazmat suit
  ctx.fillStyle = '#d9b51c';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle fabric wrinkles & waterproof seam tape
  for (let i = 0; i < 40; i++) {
    const x = (i * 37) % size;
    const y = (i * 53) % size;
    const len = 24 + (i % 5) * 12;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(130, 95, 10, 0.22)' : 'rgba(255, 245, 175, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y + 6, x + len, y - 3);
    ctx.stroke();

    bctx.strokeStyle = i % 2 === 0 ? '#5c5c5c' : '#a6a6a6';
    bctx.lineWidth = 2.5;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.quadraticCurveTo(x + len * 0.5, y + 6, x + len, y - 3);
    bctx.stroke();
  }

  // Vertical sealed zipper flap & stitching
  ctx.fillStyle = 'rgba(120, 90, 12, 0.35)';
  ctx.fillRect(size * 0.48, 0, 8, size);
  ctx.fillStyle = 'rgba(255, 248, 190, 0.18)';
  ctx.fillRect(size * 0.51, 0, 3, size);
  bctx.fillStyle = '#484848';
  bctx.fillRect(size * 0.48, 0, 8, size);

  // Fine vinyl grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  let s = 4242;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = ((s >>> 24) / 255 - 0.5) * 16;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  cachedHazmatTex = new THREE.CanvasTexture(c);
  cachedHazmatTex.colorSpace = THREE.SRGBColorSpace;
  cachedHazmatTex.wrapS = THREE.RepeatWrapping;
  cachedHazmatTex.wrapT = THREE.RepeatWrapping;

  cachedHazmatBump = new THREE.CanvasTexture(bc);
  cachedHazmatBump.wrapS = THREE.RepeatWrapping;
  cachedHazmatBump.wrapT = THREE.RepeatWrapping;

  return { map: cachedHazmatTex, bumpMap: cachedHazmatBump };
}

/**
 * Backrooms 探索員用の黄色い防護服（ハズマットスーツ＋防毒マスク＋酸素ボンベ）3Dモデルを構築
 */
export function buildHazmatPlayerAvatar(opts?: {
  seedName?: string;
  withFlashlight?: boolean;
}): { group: THREE.Group; rig: HazmatRig } {
  const group = new THREE.Group();
  const seedStr = opts?.seedName ?? 'Wanderer';
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;

  const { map, bumpMap } = getHazmatTextures();
  const suitMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.025,
    roughness: 0.56,
    metalness: 0.05,
  });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: TAPE_ACCENT_COLORS[hash % TAPE_ACCENT_COLORS.length],
    roughness: 0.5,
  });
  const darkRubberMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.62 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.14,
    metalness: 0.72,
    emissive: 0x0f172a,
    emissiveIntensity: 0.25,
  });
  const tankMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.38,
    metalness: 0.55,
  });
  const harnessMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.86;
  group.add(bodyPivot);

  // 防護服の胴体（ややゆったりしたハズマットシルエット）
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.27), suitMat);
  torso.position.y = 0.29;
  bodyPivot.add(torso);

  // 胸の防水ジッパー＆ハーネスストラップ
  const zipFlap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, 0.285), tapeMat);
  zipFlap.position.set(0, 0.29, 0);
  bodyPivot.add(zipFlap);

  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.57, 0.29), harnessMat);
    strap.position.set(side * 0.14, 0.29, 0);
    bodyPivot.add(strap);
  }

  // 腰ベルト＋骨盤部
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.075, 0.29), harnessMat);
  belt.position.y = 0.02;
  bodyPivot.add(belt);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.25), suitMat);
  pelvis.position.y = -0.05;
  bodyPivot.add(pelvis);

  // 背中の酸素ボンベ（ツインシリンダー＋パック）
  const backFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.1), harnessMat);
  backFrame.position.set(0, 0.31, 0.17);
  bodyPivot.add(backFrame);

  for (const side of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.28, 6, 10), tankMat);
    tank.position.set(side * 0.085, 0.32, 0.24);
    bodyPivot.add(tank);
  }

  // 防護フード＋ガスマスク頭部（前方向は -Z に統一：RemotePlayerManagerと一致）
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.64;
  bodyPivot.add(headGroup);

  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 14), suitMat);
  hood.position.y = 0.14;
  hood.scale.set(1.0, 1.08, 1.04);
  headGroup.add(hood);

  // 首元の防護カラー
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 0.1, 12), suitMat);
  collar.position.y = 0.02;
  headGroup.add(collar);

  // 大型ダークバイザー（前面 -Z）
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), visorMat);
  visor.position.set(0, 0.155, -0.155);
  headGroup.add(visor);

  const visorRim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.05), darkRubberMat);
  visorRim.position.set(0, 0.155, -0.14);
  headGroup.add(visorRim);

  // 喋っている時に光る口元音声バー＆頭上通話リング
  const speakVisorBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.025, 0.015),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  speakVisorBar.position.set(0, 0.125, -0.2);
  speakVisorBar.visible = false;
  headGroup.add(speakVisorBar);

  const speakRing = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.25, 20),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  speakRing.rotation.x = -Math.PI / 2;
  speakRing.position.set(0, 0.4, 0);
  speakRing.visible = false;
  headGroup.add(speakRing);

  // ガスマスクの呼吸器＆フィルター缶
  const respirator = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.09, 10), darkRubberMat);
  respirator.rotation.x = Math.PI / 2;
  respirator.position.set(0, 0.055, -0.19);
  headGroup.add(respirator);

  for (const side of [-1, 1]) {
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.06, 8), tapeMat);
    canister.rotation.z = side * 0.65;
    canister.rotation.x = Math.PI / 2;
    canister.position.set(side * 0.085, 0.045, -0.185);
    headGroup.add(canister);
  }

  // 関節付きの腕（防護服の袖＋手首テープ＋黒いゴムグローブ）
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.29, 0.52, 0);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), suitMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.29, 10), suitMat);
    upper.position.y = -0.14;
    shoulder.add(shoulderCap, upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.28;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.26, 10), suitMat);
    fore.position.y = -0.13;
    const wristTape = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.035, 10), tapeMat);
    wristTape.position.y = -0.24;
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), darkRubberMat);
    glove.scale.set(0.95, 1.2, 0.9);
    glove.position.y = -0.29;
    elbow.add(fore, wristTape, glove);

    shoulder.add(elbow);
    bodyPivot.add(shoulder);
    return { shoulder, elbow };
  };
  const lArm = makeArm(-1);
  const rArm = makeArm(1);

  // 左手用3Dプロップ：飲むボトル（アーモンド水／ジュース／エネバー）＆ 医療キット（蘇生用）
  const drinkBottle = new THREE.Group();
  const drinkBottleBodyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.25,
    metalness: 0.1,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
  });
  const bottleBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.044, 0.2, 10),
    drinkBottleBodyMat,
  );
  const bottleCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.028, 0.045, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
  );
  bottleCap.position.y = 0.12;
  drinkBottle.add(bottleBody, bottleCap);
  drinkBottle.position.set(0, -0.34, -0.04);
  drinkBottle.rotation.x = Math.PI * 0.42;
  drinkBottle.visible = false;
  lArm.elbow.add(drinkBottle);

  const medkitBox = new THREE.Group();
  const kitBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.16, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
  );
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.148), crossMat);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.148), crossMat);
  medkitBox.add(kitBody, crossH, crossV);
  medkitBox.position.set(0, -0.35, -0.06);
  medkitBox.visible = false;
  lArm.elbow.add(medkitBox);

  // 蘇生中・治療中に足元で光る緑の回復オーラリング
  const reviveHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.65, 24),
    new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  reviveHalo.rotation.x = -Math.PI / 2;
  reviveHalo.position.set(0, 0.06, 0);
  reviveHalo.visible = false;
  group.add(reviveHalo);

  // 安全地帯で「遊ぶ（クレーン・育成・プッシャー）」「カバン整理」をする時の光る携帯端末
  const playPad = new THREE.Group();
  const padBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.025, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 }),
  );
  const padScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
  );
  padScreen.rotation.x = -Math.PI / 2;
  padScreen.position.y = 0.015;
  playPad.add(padBody, padScreen);
  playPad.position.set(0.06, -0.32, -0.08);
  playPad.rotation.x = 0.35;
  playPad.visible = false;
  lArm.elbow.add(playPad);

  // オプション：右手に懐中電灯＆スポットライトを装備（肘を曲げて前方を自然に照らす向き）
  let flashlightLight: THREE.SpotLight | undefined;
  let flashlightTarget: THREE.Object3D | undefined;
  if (opts?.withFlashlight) {
    // 前腕の延長線上（-Y方向）に握らせることで、肘を前に曲げた時に懐中電灯が自然に前方を向く
    const flBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.03, 0.22, 10),
      darkRubberMat,
    );
    flBody.position.set(0, -0.36, 0);
    const flLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.029, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
    );
    flLens.position.set(0, -0.472, 0);
    flLens.rotation.x = Math.PI / 2;
    rArm.elbow.add(flBody, flLens);

    flashlightLight = new THREE.SpotLight(0xfff6cc, 8.5, 22, Math.PI / 4.2, 0.55, 1.2);
    flashlightLight.position.set(0, -0.47, 0);
    flashlightTarget = new THREE.Object3D();
    flashlightTarget.position.set(0, -9.0, 0.35);
    rArm.elbow.add(flashlightLight, flashlightTarget);
    flashlightLight.target = flashlightTarget;
  }

  // 関節付きの脚（防護服のズボン＋足首テープ＋黒い長靴ブーツ）
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, -0.06, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.4, 10), suitMat);
    thigh.position.y = -0.2;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.4;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.058, 0.36, 10), suitMat);
    shin.position.y = -0.18;
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.14, 10), darkRubberMat);
    bootShaft.position.y = -0.32;
    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.085, 0.24), darkRubberMat);
    bootFoot.position.set(0, -0.39, -0.045);
    knee.add(shin, bootShaft, bootFoot);

    hip.add(knee);
    bodyPivot.add(hip);
    return { hip, knee };
  };
  const lLeg = makeLeg(-1);
  const rLeg = makeLeg(1);

  return {
    group,
    rig: {
      bodyPivot,
      headGroup,
      leftArm: lArm.shoulder,
      rightArm: rArm.shoulder,
      leftForearm: lArm.elbow,
      rightForearm: rArm.elbow,
      leftLeg: lLeg.hip,
      rightLeg: rLeg.hip,
      leftShin: lLeg.knee,
      rightShin: rLeg.knee,
      flashlightLight,
      flashlightTarget,
      speakVisorBar,
      speakRing,
      drinkBottle,
      drinkBottleBodyMat,
      medkitBox,
      reviveHalo,
      playPad,
    },
  };
}
