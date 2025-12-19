import * as THREE from 'three';

const TILE_SIZE = 1;
const GRID_W = 20;
const GRID_H = 20;
const MAX_Z = 3;

/**
 * "Buildings" are all elements the player can place from their inventory:
 * conveyors, spawners, smelters and any future placeable pieces.
 */
const BELT_TYPES = {
  CONVEYOR: 'conveyor',
  SPAWNER: 'spawner',
  SMELTER: 'smelter',
  RAMP: 'ramp',
  GRINDER: 'grinder',
  POLISHER: 'polisher',
  DROPBUFF: 'dropbuff'
};

// Alias used everywhere to refer to placeable buildings
const BUILDING_TYPES = BELT_TYPES;

function makeGrid() {
  const grid = [];
  for (let x = 0; x < GRID_W; x++) {
    grid[x] = [];
    for (let y = 0; y < GRID_H; y++) {
      grid[x][y] = [];
    }
  }
  return grid;
}

function isEdgeCell(x, y) {
  return x === 0 || y === 0 || x === GRID_W - 1 || y === GRID_H - 1;
}

function tileCenter(x, y, z) {
  return new THREE.Vector3(
    (x - GRID_W / 2 + 0.5) * TILE_SIZE,
    z * TILE_SIZE + 0.05,
    (y - GRID_H / 2 + 0.5) * TILE_SIZE
  );
}

export function createWorld(scene) {
  const grid = makeGrid();
  const objects = {
    belts: [],
    balls: [],
    veins: [], // visual meshes for ore veins
    particles: [], // transient particle effects (e.g. ball explosions)
    dropBuffs: [] // special buildings that buff value when balls fall through
  };

  let nextBallId = 1;

  const state = {
    money: 0,
    xp: 0,
    level: 1,
    nextLevelXp: 30,
    pendingOffer: null
  };

  // Ground
  const groundGeo = new THREE.PlaneGeometry(GRID_W * TILE_SIZE, GRID_H * TILE_SIZE);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.9, metalness: 0.0 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Grid lines
  const gridHelper = new THREE.GridHelper(GRID_W * TILE_SIZE, GRID_W, 0x444444, 0x333333);
  gridHelper.position.y = 0.001;
  scene.add(gridHelper);

  // Ore veins: store type per tile and render as diamond-shaped markers
  const veinTypes = {
    NONE: null,
    IRON: 'iron',
    COPPER: 'copper',
    GOLD: 'gold'
  };

  // Stores vein data per tile: { type, mesh }
  const veinGrid = [];
  for (let x = 0; x < GRID_W; x++) {
    veinGrid[x] = [];
    for (let y = 0; y < GRID_H; y++) {
      let type = veinTypes.NONE;
      const r = Math.random();
      // Further halved probabilities: 0.5% gold, 1.25% copper, 2.5% iron
      if (r < 0.005) {
        type = veinTypes.GOLD;   // 0.5% gold
      } else if (r < 0.005 + 0.0125) {
        type = veinTypes.COPPER; // 1.25% copper
      } else if (r < 0.005 + 0.0125 + 0.025) {
        type = veinTypes.IRON;   // 2.5% iron
      }

      let mesh = null;
      if (type !== veinTypes.NONE) {
        const center = tileCenter(x, y, 0);
        const color =
          type === veinTypes.IRON ? 0x8888aa :
          type === veinTypes.COPPER ? 0xff8844 :
          0xffd64d; // gold

        // Diamond shape: small octahedron-like mesh rising from the ground
        const diamondGeo = new THREE.OctahedronGeometry(TILE_SIZE * 0.18);
        const diamondMat = new THREE.MeshStandardMaterial({
          color,
          metalness: 0.6,
          roughness: 0.3
        });
        const diamond = new THREE.Mesh(diamondGeo, diamondMat);
        diamond.position.set(center.x, 0.1, center.z);
        scene.add(diamond);
        objects.veins.push(diamond);
        mesh = diamond;
      }

      veinGrid[x][y] = { type, mesh };
    }
  }

  // Geometry / materials for belts
  const beltGeo = new THREE.BoxGeometry(TILE_SIZE * 0.9, 0.08, TILE_SIZE * 0.9);
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.2, roughness: 0.5 });
  const spawnerMat = new THREE.MeshStandardMaterial({ color: 0x2f8fdf, metalness: 0.5, roughness: 0.4 });
  const smelterMat = new THREE.MeshStandardMaterial({ color: 0xdf4a2f, metalness: 0.6, roughness: 0.4 });
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x55aa77, metalness: 0.3, roughness: 0.6 });
  const grinderMat = new THREE.MeshStandardMaterial({ color: 0xcc66ff, metalness: 0.5, roughness: 0.4 });
  const polisherMat = new THREE.MeshStandardMaterial({ color: 0xffaa33, metalness: 0.5, roughness: 0.4 });
  const dropBuffMat = new THREE.MeshStandardMaterial({ color: 0x33ddaa, metalness: 0.6, roughness: 0.35 });

  // Small sphere particles used for explosion effects
  const particleGeo = new THREE.SphereGeometry(TILE_SIZE * 0.08, 8, 8);
  const particleMat = new THREE.MeshStandardMaterial({
    color: 0xffa033,
    emissive: 0xff5500,
    emissiveIntensity: 0.8,
    metalness: 0.1,
    roughness: 0.5,
    transparent: true,
    opacity: 0.95
  });

 // Taller block geometry for grinder / polisher (visual only, collision stays like a belt)
 // Height is now taller than their depth to create a higher tunnel.
const processorGeo = new THREE.BoxGeometry(TILE_SIZE * 0.9, TILE_SIZE * 1.2, TILE_SIZE * 0.9);

// Thin side walls for grinder / polisher visual “tunnel”, scaled to the same height.
const processorWallGeo = new THREE.BoxGeometry(TILE_SIZE * 0.05, TILE_SIZE * 1.1, TILE_SIZE * 0.9);

// Walls for the drop buff "hollow cube" – reused to build a vertical ring with a hole in the middle
const dropBuffWallGeoWide = new THREE.BoxGeometry(TILE_SIZE * 0.9, TILE_SIZE * 1.4, TILE_SIZE * 0.18);
const dropBuffWallGeoNarrow = new THREE.BoxGeometry(TILE_SIZE * 0.18, TILE_SIZE * 1.4, TILE_SIZE * 0.54);

// Ramp geometry - angled box
const rampGeo = new THREE.BoxGeometry(TILE_SIZE * 0.9, 0.08, TILE_SIZE * 0.9);

  // Pointed arrow to show belt/spawner direction
  const arrowBaseGeo = new THREE.BoxGeometry(TILE_SIZE * 0.18, 0.03, TILE_SIZE * 0.4);
  const arrowTipGeo = new THREE.ConeGeometry(TILE_SIZE * 0.12, TILE_SIZE * 0.22, 12);
  const arrowMat = new THREE.MeshStandardMaterial({ color: 0xffd447, metalness: 0.4, roughness: 0.3 });

  function createArrowMesh() {
    const group = new THREE.Group();

    const base = new THREE.Mesh(arrowBaseGeo, arrowMat);
    base.position.set(0, 0, -TILE_SIZE * 0.1);

    const tip = new THREE.Mesh(arrowTipGeo, arrowMat);
    tip.rotation.x = Math.PI / 2; // point along +Z
    tip.position.set(0, 0, TILE_SIZE * 0.16);

    group.add(base);
    group.add(tip);

    group.position.y = beltGeo.parameters.height * 0.7;
    return group;
  }

  function spawnInitial() {
    // One spawner, one smelter, two belts
    placeBelt({
      type: BELT_TYPES.SPAWNER,
      x: 3, y: 4, z: 0,
      dir: 1
    });
    placeBelt({
      type: BELT_TYPES.CONVEYOR,
      x: 4, y: 4, z: 0,
      dir: 1
    });
    placeBelt({
      type: BELT_TYPES.CONVEYOR,
      x: 5, y: 4, z: 0,
      dir: 1
    });
    placeBelt({
      type: BELT_TYPES.SMELTER,
      x: 6, y: 4, z: 0,
      dir: 1
    });
  }

  function beltMaterialForType(type) {
    if (type === BELT_TYPES.SPAWNER) return spawnerMat;
    if (type === BELT_TYPES.SMELTER) return smelterMat;
    if (type === BELT_TYPES.RAMP) return rampMat;
    if (type === BELT_TYPES.GRINDER) return grinderMat;
    if (type === BELT_TYPES.POLISHER) return polisherMat;
    if (type === BELT_TYPES.DROPBUFF) return dropBuffMat;
    return beltMat;
  }

  function placeBelt(data) {
    const { x, y, z, type, dir, reversed = false } = data;
    if (x < 0 || y < 0 || z < 0 || x >= GRID_W || y >= GRID_H || z >= MAX_Z) return null;


    const existing = grid[x][y][z];
    if (existing) return null;

    // If a building is placed over a vein, hide the vein mesh but keep the vein active.
    const veinCell = veinGrid[x][y];
    if (veinCell && veinCell.mesh) {
      veinCell.mesh.visible = false;
    }

    const isRamp = type === BELT_TYPES.RAMP;
    const isProcessor = type === BELT_TYPES.GRINDER || type === BELT_TYPES.POLISHER;
    const isDropBuff = type === BELT_TYPES.DROPBUFF;
    const geo = isRamp ? rampGeo : (isProcessor ? processorGeo : beltGeo);

    // Drop buff uses a hollow cube built from 4 walls; others use a single mesh
    let mesh;
    if (isDropBuff) {
      mesh = new THREE.Group();
      const pos = tileCenter(x, y, z);
      mesh.position.copy(pos);
      mesh.rotation.order = 'YXZ';
      // Apply initial rotation so R-key rotation works like other buildings
      mesh.rotation.y = (dir * Math.PI) / 2;

      // Front/back wide walls
      const wallFront = new THREE.Mesh(dropBuffWallGeoWide, dropBuffMat);
      const wallBack = new THREE.Mesh(dropBuffWallGeoWide, dropBuffMat);
      wallFront.position.set(0, 0, -TILE_SIZE * 0.36);
      wallBack.position.set(0, 0, TILE_SIZE * 0.36);

      // Left/right narrow walls
      const wallLeft = new THREE.Mesh(dropBuffWallGeoNarrow, dropBuffMat);
      const wallRight = new THREE.Mesh(dropBuffWallGeoNarrow, dropBuffMat);
      wallLeft.position.set(-TILE_SIZE * 0.36, 0, 0);
      wallRight.position.set(TILE_SIZE * 0.36, 0, 0);

      for (const w of [wallFront, wallBack, wallLeft, wallRight]) {
        w.castShadow = true;
        w.receiveShadow = true;
        mesh.add(w);
      }
    } else {
      mesh = new THREE.Mesh(geo, beltMaterialForType(type));
      const pos = tileCenter(x, y, z);
      mesh.position.copy(pos);
      mesh.rotation.order = 'YXZ'; // Y rotation applied first (around world axis), then X
      mesh.rotation.y = (dir * Math.PI) / 2;
    }
    
    // Ramps are angled upward
    if (isRamp) {
      mesh.rotation.x = -Math.PI / 4; // 45 degree angle
      mesh.position.y += TILE_SIZE * 0.35; // lift up to bridge the height
    }
    
    if (!isDropBuff) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }

    // Visual side walls and roof for grinder / polisher so balls pass through a closed tunnel.
    // These are visual only; collision is handled via sideWallBoxes and roofBox on the belt.
    if (isProcessor) {
      const wallMat = type === BELT_TYPES.GRINDER ? grinderMat : polisherMat;

      const wallLeft = new THREE.Mesh(processorWallGeo, wallMat);
      const wallRight = new THREE.Mesh(processorWallGeo, wallMat);

      // Position walls to the left/right of the local forward (+Z) direction
      const halfWidth = TILE_SIZE * 0.45;
      wallLeft.position.set(-halfWidth, 0, 0);
      wallRight.position.set(halfWidth, 0, 0);

      wallLeft.castShadow = wallRight.castShadow = true;
      wallLeft.receiveShadow = wallRight.receiveShadow = true;

      mesh.add(wallLeft);
      mesh.add(wallRight);

      // Visual roof spanning between the side walls
      const roofThickness = TILE_SIZE * 0.06;
      const roofGeo = new THREE.BoxGeometry(TILE_SIZE * 0.9, roofThickness, TILE_SIZE * 0.9);
      const roof = new THREE.Mesh(roofGeo, wallMat);
      roof.position.set(0, processorGeo.parameters.height / 2 - roofThickness / 2, 0);
      roof.castShadow = true;
      roof.receiveShadow = true;
      mesh.add(roof);
    }

    let arrowMesh = null;
    if (
      type === BELT_TYPES.CONVEYOR ||
      type === BELT_TYPES.SPAWNER ||
      type === BELT_TYPES.RAMP ||
      type === BELT_TYPES.GRINDER ||
      type === BELT_TYPES.POLISHER
    ) {
      arrowMesh = createArrowMesh();

      // For grinders and polishers, place the direction arrow on top of the roof
      if (isProcessor) {
        arrowMesh.position.y = processorGeo.parameters.height / 2 + TILE_SIZE * 0.05;
      }

      arrowMesh.rotation.y = reversed ? Math.PI : 0;
      mesh.add(arrowMesh);
    }

    scene.add(mesh);

    // Reuse the belt's world position for all collision box calculations
    const pos = mesh.position.clone();

    // Create collision box matching the plate size (0.9 x 0.9)
    const collisionBox = new THREE.Box3();
    const halfSize = TILE_SIZE * 0.9 / 2;
    const boxHeight = 0.08;

    if (isDropBuff) {
      // Vertical column for detection; balls are not moved by this, only detected
      const columnHalfHeight = TILE_SIZE * 0.7;
      collisionBox.min.set(pos.x - halfSize, pos.y - columnHalfHeight, pos.z - halfSize);
      collisionBox.max.set(pos.x + halfSize, pos.y + columnHalfHeight, pos.z + halfSize);
    } else if (isRamp) {
      // For ramps, create a rotated collision box
      // The ramp is angled at 45 degrees, so we need a larger vertical extent
      const rampHalfHeight = TILE_SIZE * 0.5;
      collisionBox.min.set(pos.x - halfSize, pos.y, pos.z - halfSize);
      collisionBox.max.set(pos.x + halfSize, pos.y + rampHalfHeight, pos.z + halfSize);
    } else if (isProcessor) {
      // For grinders/polishers, extend collision vertically to match their taller body
      const processorHalfHeight = processorGeo.parameters.height / 2;
      collisionBox.min.set(pos.x - halfSize, pos.y - processorHalfHeight, pos.z - halfSize);
      collisionBox.max.set(pos.x + halfSize, pos.y + processorHalfHeight, pos.z + halfSize);
    } else {
      collisionBox.min.set(pos.x - halfSize, pos.y, pos.z - halfSize);
      collisionBox.max.set(pos.x + halfSize, pos.y + boxHeight, pos.z + halfSize);
    }

    // Side wall and roof collision boxes for grinders/polishers:
    // created initially as null and computed based on direction.
    let sideWallBoxes = null;
    let roofBox = null;

    // Detection volume and outer wall collision boxes for drop buff
    // – inner shaft applies the value buff, walls block horizontal passage.
    let detectionBox = null;
    let wallBoxes = null;

    const belt = {
      type,
      x, y, z,
      dir, // 0 +Z, 1 +X, 2 -Z, 3 -X
      mesh,
      arrowMesh,
      collisionBox,
      sideWallBoxes,
      roofBox,
      detectionBox,
      wallBoxes,
      // For conveyors, when true, movement (and arrow) are flipped 180° without rotating the mesh itself.
      reversed,
      // For processors like grinder/polisher, and drop buffs, track which balls have already been processed.
      processedBallIds: (type === BELT_TYPES.GRINDER || type === BELT_TYPES.POLISHER || type === BELT_TYPES.DROPBUFF) ? new Set() : null,
      spawnTimer: Math.random() * 1.5 + 0.5
    };
    grid[x][y][z] = belt;
    objects.belts.push(belt);

    // Ensure processor (grinder/polisher) collision walls/roof are aligned
    // with the current direction on initial placement.
    if (isProcessor) {
      updateProcessorCollision(belt);
    }

    // Configure drop buff detection volume, outer walls and register in helper list
    if (isDropBuff) {
      updateDropBuffCollision(belt);
      objects.dropBuffs.push(belt);
    }

    return belt;
  }

  /**
   * Recompute side wall and roof collision boxes for a grinder/polisher belt
   * so they match its current position and direction.
   */
  function updateProcessorCollision(belt) {
    if (belt.type !== BELT_TYPES.GRINDER && belt.type !== BELT_TYPES.POLISHER) return;

    const pos = tileCenter(belt.x, belt.y, belt.z);
    const halfDepth = TILE_SIZE * 0.9 / 2;
    const wallThickness = TILE_SIZE * 0.05;
    const halfWallThickness = wallThickness / 2;
    const halfWidth = TILE_SIZE * 0.45;
    const halfHeight = processorGeo.parameters.height / 2;

    const leftBox = new THREE.Box3();
    const rightBox = new THREE.Box3();

    if (belt.dir === 0 || belt.dir === 2) {
      // Forward/back along Z, walls to left/right in X
      const leftCenterX = pos.x - halfWidth;
      const rightCenterX = pos.x + halfWidth;

      leftBox.min.set(
        leftCenterX - halfWallThickness,
        pos.y - halfHeight,
        pos.z - halfDepth
      );
      leftBox.max.set(
        leftCenterX + halfWallThickness,
        pos.y + halfHeight,
        pos.z + halfDepth
      );

      rightBox.min.set(
        rightCenterX - halfWallThickness,
        pos.y - halfHeight,
        pos.z - halfDepth
      );
      rightBox.max.set(
        rightCenterX + halfWallThickness,
        pos.y + halfHeight,
        pos.z + halfDepth
      );
    } else {
      // Forward/back along X, walls to top/bottom in Z
      const topCenterZ = pos.z - halfWidth;
      const bottomCenterZ = pos.z + halfWidth;

      leftBox.min.set(
        pos.x - halfDepth,
        pos.y - halfHeight,
        topCenterZ - halfWallThickness
      );
      leftBox.max.set(
        pos.x + halfDepth,
        pos.y + halfHeight,
        topCenterZ + halfWallThickness
      );

      rightBox.min.set(
        pos.x - halfDepth,
        pos.y - halfHeight,
        bottomCenterZ - halfWallThickness
      );
      rightBox.max.set(
        pos.x + halfDepth,
        pos.y + halfHeight,
        bottomCenterZ + halfWallThickness
      );
    }

    belt.sideWallBoxes = [leftBox, rightBox];

    // Roof collision box: spans between side walls, slightly thick in Y, open at entry/exit.
    const roofThickness = TILE_SIZE * 0.06;
    const roofBox = new THREE.Box3();
    roofBox.min.set(
      pos.x - halfWidth,
      pos.y + halfHeight - roofThickness,
      pos.z - halfDepth
    );
    roofBox.max.set(
      pos.x + halfWidth,
      pos.y + halfHeight,
      pos.z + halfDepth
    );

    belt.roofBox = roofBox;
  }

  /**
   * Configure the drop buff's inner detection shaft (where balls get the value buff)
   * and its solid outer walls that block horizontal passage.
   */
  function updateDropBuffCollision(belt) {
    if (belt.type !== BELT_TYPES.DROPBUFF) return;

    const pos = tileCenter(belt.x, belt.y, belt.z);

    // Vertical detection shaft in the center – where balls get buffed on the way down.
    const columnHalfHeight = TILE_SIZE * 0.7;
    const innerHalfSize = TILE_SIZE * 0.25;

    const detectionBox = new THREE.Box3();
    detectionBox.min.set(
      pos.x - innerHalfSize,
      pos.y - columnHalfHeight,
      pos.z - innerHalfSize
    );
    detectionBox.max.set(
      pos.x + innerHalfSize,
      pos.y + columnHalfHeight,
      pos.z + innerHalfSize
    );

    // Four outer wall boxes roughly matching the visual walls.
    const wallBoxes = [];

    const wallHalfHeight = (TILE_SIZE * 1.4) / 2;
    const fullSpan = TILE_SIZE * 0.9;
    const halfSpan = fullSpan / 2;
    const wideHalfDepth = (TILE_SIZE * 0.18) / 2;
    const narrowHalfWidth = (TILE_SIZE * 0.18) / 2;
    const innerGapHalf = TILE_SIZE * 0.27; // matches ~0.54 inner opening

    // Front/back wide walls – long in X, thin in Z
    {
      // Front (negative Z)
      const frontBox = new THREE.Box3();
      const centerZ = pos.z - (innerGapHalf + wideHalfDepth);
      frontBox.min.set(
        pos.x - halfSpan,
        pos.y - wallHalfHeight,
        centerZ - wideHalfDepth
      );
      frontBox.max.set(
        pos.x + halfSpan,
        pos.y + wallHalfHeight,
        centerZ + wideHalfDepth
      );
      wallBoxes.push(frontBox);

      // Back (positive Z)
      const backBox = new THREE.Box3();
      const backCenterZ = pos.z + (innerGapHalf + wideHalfDepth);
      backBox.min.set(
        pos.x - halfSpan,
        pos.y - wallHalfHeight,
        backCenterZ - wideHalfDepth
      );
      backBox.max.set(
        pos.x + halfSpan,
        pos.y + wallHalfHeight,
        backCenterZ + wideHalfDepth
      );
      wallBoxes.push(backBox);
    }

    // Left/right narrow walls – long in Z, thin in X
    {
      const halfDepth = innerGapHalf; // same as inner gap half to span the opening

      // Left (negative X)
      const leftBox = new THREE.Box3();
      const centerX = pos.x - (innerGapHalf + narrowHalfWidth);
      leftBox.min.set(
        centerX - narrowHalfWidth,
        pos.y - wallHalfHeight,
        pos.z - halfDepth
      );
      leftBox.max.set(
        centerX + narrowHalfWidth,
        pos.y + wallHalfHeight,
        pos.z + halfDepth
      );
      wallBoxes.push(leftBox);

      // Right (positive X)
      const rightBox = new THREE.Box3();
      const rightCenterX = pos.x + (innerGapHalf + narrowHalfWidth);
      rightBox.min.set(
        rightCenterX - narrowHalfWidth,
        pos.y - wallHalfHeight,
        pos.z - halfDepth
      );
      rightBox.max.set(
        rightCenterX + narrowHalfWidth,
        pos.y + wallHalfHeight,
        pos.z + halfDepth
      );
      wallBoxes.push(rightBox);
    }

    belt.detectionBox = detectionBox;
    belt.wallBoxes = wallBoxes;
  }

  function worldToGrid(pos) {
    const gx = Math.floor(pos.x / TILE_SIZE + GRID_W / 2);
    const gy = Math.floor(pos.z / TILE_SIZE + GRID_H / 2);
    return { x: gx, y: gy };
  }

  function getTopBeltAt(x, y) {
    if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
    const column = grid[x][y];
    for (let z = column.length - 1; z >= 0; z--) {
      if (column[z]) return column[z];
    }
    return null;
  }

  /**
   * Find the belt in this tile column that is closest in height to the ball,
   * within a limited vertical influence range. This allows belts under other
   * buildings to keep working as long as the ball is at that belt's level.
   */
  function getClosestBeltAt(x, y, worldY, maxVerticalInfluence) {
    if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
    const column = grid[x][y];
    let best = null;
    let bestDist = Infinity;

    for (let z = 0; z < column.length; z++) {
      const belt = column[z];
      if (!belt) continue;
      // Drop buff should not act as a support/movement belt – it only detects falls
      if (belt.type === BELT_TYPES.DROPBUFF) continue;
      const center = tileCenter(belt.x, belt.y, belt.z);
      const verticalDist = Math.abs(worldY - center.y);
      if (verticalDist < bestDist && verticalDist <= maxVerticalInfluence) {
        bestDist = verticalDist;
        best = belt;
      }
    }

    return best;
  }

  function spawnBallFrom(belt) {
    const size = 0.25;
    const geo = new THREE.SphereGeometry(size, 16, 16);

    // Determine material based on vein under this spawner (if any)
    let material = 'Rock';
    let valueMultiplier = 1.0;

    const vx = belt.x;
    const vy = belt.y;
    const veinCell = veinGrid[vx] && veinGrid[vx][vy];
    const tileVein = veinCell ? veinCell.type : null;

    // 100% chance to spawn the vein's special material when on a vein tile
    if (tileVein === 'iron') {
      material = 'Iron';
      valueMultiplier = 1.2; // +20%
    } else if (tileVein === 'copper') {
      material = 'Copper';
      valueMultiplier = 1.5; // +50%
    } else if (tileVein === 'gold') {
      material = 'Gold';
      valueMultiplier = 2.0; // +100%
    }

    // Color by material
    let color;
    switch (material) {
      case 'Iron':
        color = new THREE.Color(0x9fa4b5);
        break;
      case 'Copper':
        color = new THREE.Color(0xff9960);
        break;
      case 'Gold':
        color = new THREE.Color(0xffe066);
        break;
      default:
        // Rock
        color = new THREE.Color(0x777777);
        break;
    }

    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.2,
      roughness: 0.4,
      transparent: false,
      opacity: 1.0
    });
    const mesh = new THREE.Mesh(geo, mat);
    const center = tileCenter(belt.x, belt.y, belt.z);
    mesh.position.copy(center);
    mesh.position.y += 0.25;
    scene.add(mesh);

    const baseValue = 1;
    // Health per material:
    // Rock 10, Copper 15, Iron 40, Gold 20
    let health;
    switch (material) {
      case 'Iron':
        health = 40;
        break;
      case 'Copper':
        health = 15;
        break;
      case 'Gold':
        health = 20;
        break;
      default:
        health = 10; // Rock
        break;
    }

    const ball = {
      id: nextBallId++,
      mesh,
      size,
      value: baseValue * valueMultiplier,
      health,
      // Store the default health for this material so shininess can be based on health ratio
      baseHealth: health,
      material,
      velocity: new THREE.Vector3(),
      alive: true,
      // Time spent not on a conveyor (seconds); used to kill idle balls.
      offConveyorTime: 0
    };

    // Initialize visual shininess based on starting health
    updateBallMaterial(ball);

    objects.balls.push(ball);
  }

  function updateBelts(dt) {
    for (const belt of objects.belts) {
      if (belt.type === BELT_TYPES.SPAWNER) {
        belt.spawnTimer -= dt;
        if (belt.spawnTimer <= 0) {
          spawnBallFrom(belt);
          belt.spawnTimer = 1.0 + Math.random() * 1.5;
        }
      }
    }
  }

  // Spawn a short-lived orange particle explosion at the given position
  function spawnBallExplosion(position) {
    const count = 18;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(particleGeo, particleMat.clone());
      mesh.position.copy(position);

      // Random outward direction
      const dir = new THREE.Vector3(
        (Math.random() - 0.5),
        Math.random() * 0.8 + 0.2,
        (Math.random() - 0.5)
      ).normalize();

      const speed = 4 + Math.random() * 3;
      const velocity = dir.multiplyScalar(speed);

      // Lifetime in seconds
      const maxLife = 0.4 + Math.random() * 0.2;

      scene.add(mesh);
      objects.particles.push({
        mesh,
        velocity,
        life: 0,
        maxLife
      });
    }
  }

  // Update a ball's material shininess based on current health vs its default (baseHealth)
  function updateBallMaterial(ball) {
    if (!ball.mesh || !ball.mesh.material) return;

    const mat = ball.mesh.material;
    const baseHealth = ball.baseHealth || 1;
    const ratio = THREE.MathUtils.clamp(ball.health / baseHealth, 0, 1);

    // Higher health -> more matte, lower health -> more shiny
    // Keep fully opaque, non-transparent
    mat.transparent = false;
    mat.opacity = 1.0;

    // Metalness goes up as health drops
    mat.metalness = 0.1 + (1 - ratio) * 0.7; // 0.1 (healthy) -> 0.8 (low health)

    // Roughness goes down as health drops
    mat.roughness = 0.85 * ratio + 0.15 * (1 - ratio); // ~0.85 (healthy) -> ~0.15 (low health)

    mat.needsUpdate = true;
  }

  function updateBalls(dt) {
    const gravity = -9.8;
    const floorY = 0.08;
    const offBeltFriction = 2.0; // extra horizontal slow-down when not on any building
    const maxOffConveyorTime = 3.0; // seconds before ball is destroyed when away from conveyors
    const maxVerticalInfluence = TILE_SIZE * 0.35; // how far vertically a belt can affect a ball

    // 1) Integrate motion and interact with belts / floor
    for (const ball of objects.balls) {
      if (!ball.alive) continue;

      const pos = ball.mesh.position;
      
      // Check collision with all belts
      let onBelt = null;
      let onRamp = null;

      for (const belt of objects.belts) {
        if (belt.type === BELT_TYPES.SMELTER) continue;

        // Check if ball overlaps with belt collision box or processor/drop buff side walls
        const ballBox = new THREE.Box3().setFromCenterAndSize(
          pos,
          new THREE.Vector3(ball.size * 2, ball.size * 2, ball.size * 2)
        );

        // Processor side-wall and roof collisions: prevent balls from passing through the solid tunnel.
        if (
          (belt.type === BELT_TYPES.GRINDER || belt.type === BELT_TYPES.POLISHER) &&
          (belt.sideWallBoxes || belt.roofBox)
        ) {
          const center = tileCenter(belt.x, belt.y, belt.z);

          // Side walls
          if (belt.sideWallBoxes) {
            for (const wallBox of belt.sideWallBoxes) {
              // Make the effective wall a bit thicker so collisions happen earlier
              const expandedWallBox = wallBox.clone().expandByScalar(0.05);
              if (!ballBox.intersectsBox(expandedWallBox)) continue;

              const pushOut = ball.size * 1.2;

              // Resolve overlap by pushing the ball just outside the wall on the blocked axis,
              // and strongly damp/bounce sideways velocity to make the wall feel "hard".
              if (belt.dir === 0 || belt.dir === 2) {
                // Movement is along Z; walls are on left/right in X
                const leftSide = pos.x < center.x;
                if (leftSide) {
                  // Ball is on the left side of the tunnel, keep it left of the wall
                  pos.x = expandedWallBox.min.x - pushOut;
                } else {
                  // Ball is on the right side
                  pos.x = expandedWallBox.max.x + pushOut;
                }
                // Hard collision: reverse and damp sideways velocity, reduce forward speed a bit
                ball.velocity.x = -ball.velocity.x * 0.3;
                ball.velocity.z *= 0.6;
              } else {
                // Movement is along X; walls are on top/bottom in Z
                const topSide = pos.z < center.z;
                if (topSide) {
                  pos.z = expandedWallBox.min.z - pushOut;
                } else {
                  pos.z = expandedWallBox.max.z + pushOut;
                }
                ball.velocity.z = -ball.velocity.z * 0.3;
                ball.velocity.x *= 0.6;
              }

              // Rebuild ballBox around the corrected position so later checks use the updated bounds
              ballBox.setFromCenterAndSize(
                pos,
                new THREE.Vector3(ball.size * 2, ball.size * 2, ball.size * 2)
              );
            }
          }

          // Roof – push balls out above the tunnel so they cannot enter from the top
          if (belt.roofBox) {
            const expandedRoofBox = belt.roofBox.clone().expandByScalar(0.1);
            if (ballBox.intersectsBox(expandedRoofBox)) {
              const pushOut = ball.size * 1.2;
              // Move ball above the roof and bounce it upward slightly so it stays out
              pos.y = expandedRoofBox.max.y + pushOut;
              if (ball.velocity.y < 0) {
                ball.velocity.y = -ball.velocity.y * 0.5;
              } else {
                ball.velocity.y *= 0.5;
              }
              ballBox.setFromCenterAndSize(
                pos,
                new THREE.Vector3(ball.size * 2, ball.size * 2, ball.size * 2)
              );
            }
          }
        }

        // Drop buff outer-wall collisions: block horizontal entry, allow falling in from the top.
        if (
          belt.type === BELT_TYPES.DROPBUFF &&
          belt.wallBoxes &&
          belt.wallBoxes.length > 0
        ) {
          for (const wallBox of belt.wallBoxes) {
            // If ball is clearly coming from above the wall top, let it fall through.
            const isAboveTop = (pos.y - ball.size) > (wallBox.max.y + 0.02);
            if (isAboveTop && ball.velocity.y < 0) continue;

            const expandedWallBox = wallBox.clone().expandByScalar(0.02);
            if (!ballBox.intersectsBox(expandedWallBox)) continue;

            const pushOut = ball.size * 1.1;

            const wallCenter = new THREE.Vector3().addVectors(expandedWallBox.min, expandedWallBox.max).multiplyScalar(0.5);
            const dx = pos.x - wallCenter.x;
            const dz = pos.z - wallCenter.z;

            // Decide whether this is a front/back wall (push in Z) or left/right wall (push in X)
            const widthX = expandedWallBox.max.x - expandedWallBox.min.x;
            const widthZ = expandedWallBox.max.z - expandedWallBox.min.z;

            if (widthX > widthZ) {
              // Front/back wall – correct along Z
              if (dz < 0) {
                pos.z = expandedWallBox.min.z - pushOut;
              } else {
                pos.z = expandedWallBox.max.z + pushOut;
              }
              ball.velocity.z = 0;
            } else {
              // Left/right wall – correct along X
              if (dx < 0) {
                pos.x = expandedWallBox.min.x - pushOut;
              } else {
                pos.x = expandedWallBox.max.x + pushOut;
              }
              ball.velocity.x = 0;
            }

            // Rebuild ballBox around the corrected position so later checks use the updated bounds
            ballBox.setFromCenterAndSize(
              pos,
              new THREE.Vector3(ball.size * 2, ball.size * 2, ball.size * 2)
            );
          }
        }

        if (
          belt.type !== BELT_TYPES.DROPBUFF &&
          ballBox.intersectsBox(belt.collisionBox)
        ) {
          if (belt.type === BELT_TYPES.RAMP) {
            onRamp = belt;
          } else if (belt.type === BELT_TYPES.CONVEYOR) {
            onBelt = belt;
          } else if (belt.type === BELT_TYPES.GRINDER || belt.type === BELT_TYPES.POLISHER) {
            // Treat grinders/polishers as belts for support/movement logic
            onBelt = belt;
          }
          break; // Use first non-drop-buff collision found
        }
      }
      
      const { x, y } = worldToGrid(pos);
      let belt = getClosestBeltAt(x, y, pos.y, maxVerticalInfluence);

      // Handle ramp collision and movement
      if (onRamp) {
        belt = onRamp;
        const center = tileCenter(belt.x, belt.y, belt.z);
        
        // Move ball along ramp slope; reversed ramps push downward
        const targetY = center.y + TILE_SIZE * 0.7;
        pos.y = Math.max(pos.y, center.y);
        const verticalSign = belt.reversed ? -1 : 1;
        // Slightly reduce ramp upward strength (~7% less)
        ball.velocity.y = 3.5 * 0.93 * verticalSign;
        
        // Move along ramp direction (supports reversed ramps)
        const dirVec = new THREE.Vector3();
        switch (belt.dir) {
          case 0: dirVec.set(0, 0, 1); break;
          case 1: dirVec.set(1, 0, 0); break;
          case 2: dirVec.set(0, 0, -1); break;
          case 3: dirVec.set(-1, 0, 0); break;
        }
        dirVec.normalize();

        const dirSign =
          (belt.type === BELT_TYPES.RAMP && belt.reversed) ? -1 : 1;
        
        // Slightly increase horizontal speed on ramps so balls move further forward
        const moveSpeed = 2.5;
        ball.velocity.x = dirVec.x * moveSpeed * dirSign;
        ball.velocity.z = dirVec.z * moveSpeed * dirSign;
        
        ball.offConveyorTime = 0;
        
        // Center ball on perpendicular axis
        const centerLerp = 10 * dt;
        switch (belt.dir) {
          case 0: // +Z
          case 2: // -Z
            pos.x = THREE.MathUtils.lerp(pos.x, center.x, centerLerp);
            break;
          case 1: // +X
          case 3: // -X
            pos.z = THREE.MathUtils.lerp(pos.z, center.z, centerLerp);
            break;
        }
      } else if (onBelt || (belt && belt.type !== BELT_TYPES.DROPBUFF)) {
        // Regular belt collision handling
        if (onBelt) belt = onBelt;
        
        const center = tileCenter(belt.x, belt.y, belt.z);
        const targetY = center.y + 0.15;
        pos.y = THREE.MathUtils.lerp(pos.y, targetY, 10 * dt);
        ball.velocity.y = 0;

        // Reset off-conveyor timer if we are on a conveyor, ramp, grinder, or polisher
        if (
          belt.type === BELT_TYPES.CONVEYOR ||
          belt.type === BELT_TYPES.RAMP ||
          belt.type === BELT_TYPES.GRINDER ||
          belt.type === BELT_TYPES.POLISHER ||
          belt.type === BELT_TYPES.SPAWNER
        ) {
          ball.offConveyorTime = 0;
        } else {
          ball.offConveyorTime += dt;
        }

        // Center ball on the axis perpendicular to movement
        const centerLerp = 10 * dt;
        const isProcessor = belt.type === BELT_TYPES.GRINDER || belt.type === BELT_TYPES.POLISHER;
        switch (belt.dir) {
          case 0: // +Z
          case 2: // -Z
            if (isProcessor) {
              // Hard clamp to center so balls can only go straight through the tunnel
              pos.x = center.x;
            } else {
              pos.x = THREE.MathUtils.lerp(pos.x, center.x, centerLerp);
            }
            break;
          case 1: // +X
          case 3: // -X
            if (isProcessor) {
              pos.z = center.z;
            } else {
              pos.z = THREE.MathUtils.lerp(pos.z, center.z, centerLerp);
            }
            break;
        }

        const dirVec = new THREE.Vector3();
        switch (belt.dir) {
          case 0: dirVec.set(0, 0, 1); break;
          case 1: dirVec.set(1, 0, 0); break;
          case 2: dirVec.set(0, 0, -1); break;
          case 3: dirVec.set(-1, 0, 0); break;
        }
        dirVec.normalize();

        // For conveyors, ramps, grinders and polishers, allow flipping the movement direction 180° without rotating the mesh
        const dirSign =
          (
            (belt.type === BELT_TYPES.CONVEYOR ||
             belt.type === BELT_TYPES.RAMP ||
             belt.type === BELT_TYPES.GRINDER ||
             belt.type === BELT_TYPES.POLISHER ||
             belt.type === BELT_TYPES.SPAWNER) &&
            belt.reversed
          ) ? -1 : 1;

        const moveSpeed = 2.2;
        ball.velocity.x = dirVec.x * moveSpeed * dirSign;
        ball.velocity.z = dirVec.z * moveSpeed * dirSign;

        if (belt.type === BELT_TYPES.SMELTER) {
          const dx = pos.x - center.x;
          const dz = pos.z - center.z;
          const inside = Math.abs(dx) < TILE_SIZE * 0.35 && Math.abs(dz) < TILE_SIZE * 0.35;
          if (inside) {
            ball.alive = false;
            scene.remove(ball.mesh);
            state.money += ball.value;
            state.xp += ball.value;
          }
        } else if (
          (belt.type === BELT_TYPES.GRINDER || belt.type === BELT_TYPES.POLISHER) &&
          belt.processedBallIds
        ) {
          const dx = pos.x - center.x;
          const dz = pos.z - center.z;
          const inside = Math.abs(dx) < TILE_SIZE * 0.35 && Math.abs(dz) < TILE_SIZE * 0.35;

          // Only apply effects when the ball is on the bottom plate level, not when coming from above
          const plateY = center.y + 0.15;
          const onPlate = Math.abs(pos.y - plateY) < 0.12;

          if (inside && onPlate && !belt.processedBallIds.has(ball.id)) {
            if (belt.type === BELT_TYPES.GRINDER) {
              // Reduce size by 0.10 (can go below 0) and increase value by +25%
              ball.size = ball.size - 0.10;
              ball.value *= 1.25;
              // Update mesh scale to reflect new size (use absolute value for visual scale)
              const visualSize = Math.max(0, Math.abs(ball.size));
              const scale = visualSize / 0.25;
              ball.mesh.scale.set(scale, scale, scale);
            } else if (belt.type === BELT_TYPES.POLISHER) {
              // Reduce health by 4 (can go below 0) and increase value by +25%
              ball.health = ball.health - 4;
              ball.value *= 1.25;
            }

            // Whenever grinder/polisher changes the ball, refresh its shininess
            updateBallMaterial(ball);
            belt.processedBallIds.add(ball.id);
          }

          if (!inside && belt.processedBallIds.has(ball.id)) {
            // Allow re-processing if the ball leaves and comes back later
            belt.processedBallIds.delete(ball.id);
          }
        }
      } else {
        // Not on any building: apply gravity plus extra horizontal drag
        ball.velocity.y += gravity * dt;
        ball.velocity.x -= ball.velocity.x * offBeltFriction * dt;
        ball.velocity.z -= ball.velocity.z * offBeltFriction * dt;

        // Count time spent away from conveyors (no building here at all)
        ball.offConveyorTime += dt;
      }

      // Destroy balls that have been away from conveyors for too long
      if (ball.offConveyorTime >= maxOffConveyorTime) {
        ball.alive = false;
        scene.remove(ball.mesh);
        continue;
      }

      // Destroy balls whose size or health has reached zero or below
      if (ball.size <= 0 || ball.health <= 0) {
        // Trigger an orange particle explosion specifically for this death condition
        spawnBallExplosion(pos.clone());
        ball.alive = false;
        scene.remove(ball.mesh);
        continue;
      }

      // Apply drop buff when falling through its inner shaft
      for (const buff of objects.dropBuffs) {
        if (!buff.detectionBox) continue;
        if (!buff.processedBallIds) continue;
        if (buff.processedBallIds.has(ball.id)) continue;
        if (buff.detectionBox.containsPoint(pos)) {
          ball.value *= 1.2;
          buff.processedBallIds.add(ball.id);
        }
      }

      pos.addScaledVector(ball.velocity, dt);

      // floor collision – only when not currently supported by a building
      if (!belt && !onBelt && !onRamp && pos.y - ball.size < floorY) {
        pos.y = floorY + ball.size;
        if (ball.velocity.y < 0) ball.velocity.y *= -0.3;
      }

      // soft bounds
      if (Math.abs(pos.x) > GRID_W * TILE_SIZE * 0.6 ||
          Math.abs(pos.z) > GRID_H * TILE_SIZE * 0.6) {
        ball.alive = false;
        scene.remove(ball.mesh);
      }
    }

    // 2) Ball–ball collisions (simple elastic response)
    const tmp = new THREE.Vector3();
    const normal = new THREE.Vector3();

    const n = objects.balls.length;
    for (let i = 0; i < n; i++) {
      const a = objects.balls[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < n; j++) {
        const b = objects.balls[j];
        if (!b.alive) continue;

        const pa = a.mesh.position;
        const pb = b.mesh.position;

        tmp.subVectors(pb, pa);
        const distSq = tmp.lengthSq();
        const r = a.size + b.size;
        if (distSq === 0 || distSq > r * r) continue;

        const dist = Math.sqrt(distSq);
        normal.copy(tmp).divideScalar(dist || 1);

        // Position correction: push balls apart
        const penetration = r - dist;
        const totalMass = Math.pow(a.size, 3) + Math.pow(b.size, 3);
        const massA = Math.pow(a.size, 3);
        const massB = Math.pow(b.size, 3);

        const moveA = penetration * (massB / totalMass);
        const moveB = penetration * (massA / totalMass);

        pa.addScaledVector(normal, -moveA);
        pb.addScaledVector(normal, moveB);

        // Relative velocity along normal
        const va = a.velocity;
        const vb = b.velocity;
        const relVel = tmp.copy(vb).sub(va);
        const relAlongNormal = relVel.dot(normal);
        if (relAlongNormal > 0) continue; // moving apart

        const restitution = 0.4;
        const impulseMag = (-(1 + restitution) * relAlongNormal) / (1 / massA + 1 / massB);

        const impulse = normal.clone().multiplyScalar(impulseMag);
        va.addScaledVector(impulse, -1 / massA);
        vb.addScaledVector(impulse, 1 / massB);
      }
    }

    // 3) cleanup
    for (let i = objects.balls.length - 1; i >= 0; i--) {
      if (!objects.balls[i].alive) objects.balls.splice(i, 1);
    }

    // 4) update particle explosions
    for (let i = objects.particles.length - 1; i >= 0; i--) {
      const p = objects.particles[i];
      p.life += dt;
      const t = p.life / p.maxLife;

      if (p.life >= p.maxLife) {
        scene.remove(p.mesh);
        objects.particles.splice(i, 1);
        continue;
      }

      // Move outward
      p.mesh.position.addScaledVector(p.velocity, dt);

      // Ease-out opacity and scale
      const fade = 1 - t;
      const scale = 1 + t * 1.2;
      p.mesh.scale.set(scale, scale, scale);
      p.mesh.material.opacity = 0.95 * fade;
    }
  }

  function checkLevel() {
    while (state.xp >= state.nextLevelXp) {
      state.xp -= state.nextLevelXp;
      state.level++;
      state.nextLevelXp *= 1.6;
      state.pendingOffer = {
        level: state.level,
        // actual options created in UI
      };
    }
  }

  function raycastBall(raycaster) {
    const meshes = objects.balls.map(b => b.mesh);
    if (meshes.length === 0) return null;
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const mesh = hits[0].object;
    const ball = objects.balls.find(b => b.mesh === mesh);
    if (!ball) return null;
    return { ball, hit: hits[0] };
  }

  function canPlace(type, x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= GRID_W || y >= GRID_H || z >= MAX_Z) return false;
    if (grid[x][y][z]) return false;
    return true;
    return true;
  }

  // Generic raycast helper for buildings (currently: all belts, smelters, spawners)
  function raycastBuilding(raycaster) {
    const meshes = objects.belts.map(b => b.mesh);
    if (meshes.length === 0) return null;
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const mesh = hits[0].object;

    // Find the owning building by mesh or parent chain
    let building = objects.belts.find(b => b.mesh === mesh);
    if (!building) {
      const target = hits[0].object;
      const found = objects.belts.find(b => {
        let m = target;
        while (m) {
          if (m === b.mesh) return true;
          m = m.parent;
        }
        return false;
      });
      building = found || null;
    }

    if (!building) return null;
    return { building, hit: hits[0] };
  }

  // Backwards-compat raycast that still returns a "belt" wrapper
  function raycastBelt(raycaster) {
    const result = raycastBuilding(raycaster);
    if (!result) return null;
    return { belt: result.building, hit: result.hit };
  }

  function removeBelt(belt) {
    const { x, y, z } = belt;

    // Clear this belt from the grid
    if (grid[x][y][z] === belt) {
      grid[x][y][z] = null;
    }

    // Remove from drop buff helper list if applicable
    if (belt.type === BELT_TYPES.DROPBUFF) {
      const idxBuff = objects.dropBuffs.indexOf(belt);
      if (idxBuff >= 0) objects.dropBuffs.splice(idxBuff, 1);
    }

    // Remove visuals for the belt itself
    if (belt.arrowMesh) {
      belt.mesh.remove(belt.arrowMesh);
    }
    scene.remove(belt.mesh);

    const idx = objects.belts.indexOf(belt);
    if (idx >= 0) objects.belts.splice(idx, 1);

    // If there are no more buildings on this tile and a vein exists here, reveal the vein again
    let hasBuilding = false;
    const column = grid[x][y];
    for (let zi = 0; zi < MAX_Z; zi++) {
      if (column[zi]) {
        hasBuilding = true;
        break;
      }
    }

    if (!hasBuilding) {
      const veinCell = veinGrid[x] && veinGrid[x][y];
      if (veinCell && veinCell.mesh) {
        veinCell.mesh.visible = true;
      }
    }
  }

  spawnInitial();

  return {
    state,
    grid,
    objects,
    TILE_SIZE,
    GRID_W,
    GRID_H,
    MAX_Z,
    BELT_TYPES,
    BUILDING_TYPES,
    update(dt) {
      updateBelts(dt);
      updateBalls(dt);
      checkLevel();
    },
    placeBelt,
    canPlace,
    removeBelt,
    raycastBall,
    raycastBelt,
    raycastBuilding,
    worldToGrid,
    tileCenter,
    getTopBeltAt,
    // Expose so rotations after placement can keep walls/roof collision aligned.
    updateProcessorCollision,
    // Expose so drop buff detection/wall collision can be kept aligned after rotations.
    updateDropBuffCollision
  };
}

