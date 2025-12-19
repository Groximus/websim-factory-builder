import * as THREE from 'three';

/**
 * Inventory item types – each item represents a building the player can place.
 */
const ITEM_TYPES = {
  CONVEYOR: 'conveyor',
  SPAWNER: 'spawner',
  SMELTER: 'smelter',
  RAMP: 'ramp',
  GRINDER: 'grinder',
  POLISHER: 'polisher',
  DROP_BUFF: 'drop_buff'
};

const typeLabels = {
  [ITEM_TYPES.CONVEYOR]: 'Conveyor',
  [ITEM_TYPES.SPAWNER]: 'Spawner',
  [ITEM_TYPES.SMELTER]: 'Smelter',
  [ITEM_TYPES.RAMP]: 'Ramp',
  [ITEM_TYPES.GRINDER]: 'Grinder',
  [ITEM_TYPES.POLISHER]: 'Polisher',
  [ITEM_TYPES.DROP_BUFF]: 'Drop Buff'
};

const typeColors = {
  [ITEM_TYPES.CONVEYOR]: '#bbbbbb',
  [ITEM_TYPES.SPAWNER]: '#5aa2ff',
  [ITEM_TYPES.SMELTER]: '#ff7a5a',
  [ITEM_TYPES.RAMP]: '#66cc88',
  [ITEM_TYPES.GRINDER]: '#cc66ff',
  [ITEM_TYPES.POLISHER]: '#ffaa33',
  [ITEM_TYPES.DROP_BUFF]: '#44ddff'
};

export function setupInventoryUI({
  world,
  inventoryPanel,
  levelOfferEl,
  levelOfferLevel,
  offerGrid,
  buildGhostLabel,
  camera,
  scene,
  renderer,
  controls
}) {
  const inventoryGrid = document.getElementById('inventoryGrid');

  // Inventory contains building charges (how many times you can place each building type).
  const inventory = [
    { type: ITEM_TYPES.CONVEYOR, count: 6 },
    { type: ITEM_TYPES.SPAWNER, count: 1 },
    { type: ITEM_TYPES.SMELTER, count: 2 },
    { type: ITEM_TYPES.RAMP, count: 2 },
    { type: ITEM_TYPES.GRINDER, count: 2 },
    { type: ITEM_TYPES.POLISHER, count: 2 },
    { type: ITEM_TYPES.DROP_BUFF, count: 2 }
  ];

  // Current "building placement" mode (for placing any building type from inventory).
  let buildMode = null; // { type, dir, ghostMesh, arrowMesh }
  const ghostMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    opacity: 0.4,
    transparent: true
  });

  const beltGeo = new THREE.BoxGeometry(0.9, 0.08, 0.9);

  // Pointed arrow used to indicate direction in build ghost
  const arrowBaseGeo = new THREE.BoxGeometry(0.18, 0.03, 0.4);
  const arrowTipGeo = new THREE.ConeGeometry(0.12, 0.22, 12);
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0xffd447,
    metalness: 0.4,
    roughness: 0.3,
    opacity: 0.6,
    transparent: true
  });

  function createGhostArrowMesh() {
    const group = new THREE.Group();

    const base = new THREE.Mesh(arrowBaseGeo, arrowMat);
    base.position.set(0, 0, -0.1);

    const tip = new THREE.Mesh(arrowTipGeo, arrowMat);
    tip.rotation.x = Math.PI / 2; // point along +Z
    tip.position.set(0, 0, 0.16);

    group.add(base);
    group.add(tip);

    group.position.y = beltGeo.parameters.height * 0.7;
    return group;
  }

  function refreshInventoryUI() {
    inventoryGrid.innerHTML = '';
    inventory.forEach((item, idx) => {
      if (item.count <= 0) return;
      const el = document.createElement('div');
      el.className = 'inventory-item';
      el.dataset.index = idx;

      el.innerHTML = `
        <div class="inventory-item-title" style="color:${typeColors[item.type]}">
          ${typeLabels[item.type]}
        </div>
        <div class="inventory-item-meta">
          <span>${item.count}x</span>
          <span>${
            item.type === ITEM_TYPES.CONVEYOR ? 'Moves balls' :
            item.type === ITEM_TYPES.SPAWNER ? 'Spawns balls' :
            item.type === ITEM_TYPES.RAMP ? 'Lifts balls up' :
            item.type === ITEM_TYPES.GRINDER ? 'Shrink +25% value' :
            item.type === ITEM_TYPES.POLISHER ? '-4 HP +25% value' :
            item.type === ITEM_TYPES.DROP_BUFF ? 'Drop +20% value' :
            'Converts to $'
          }</span>
        </div>
      `;
      el.addEventListener('click', () => {
        if (item.count <= 0) return;
        enterBuildMode(item.type);
      });
      inventoryGrid.appendChild(el);
    });
  }

  refreshInventoryUI();

  function toggleInventory() {
    // Use computed style so initial CSS `display: none` is respected
    const visible = window.getComputedStyle(inventoryPanel).display !== 'none';
    if (visible) {
      // Closing inventory: just hide, user can click canvas to lock again
      inventoryPanel.style.display = 'none';
    } else {
      // Opening inventory: show panel and free cursor for interaction
      inventoryPanel.style.display = 'block';
      if (controls && controls.isLocked) {
        controls.unlock();
      }
    }
  }

  // Enter building placement mode for a given inventory type.
  function enterBuildMode(type) {
    if (buildMode && buildMode.ghostMesh) {
      scene.remove(buildMode.ghostMesh);
    }
    const ghostMesh = new THREE.Mesh(beltGeo, ghostMat);
    ghostMesh.rotation.order = 'YXZ'; // Match building rotation order
    ghostMesh.visible = false;
    scene.add(ghostMesh);

    const arrowMesh = createGhostArrowMesh();
    arrowMesh.visible = false;
    ghostMesh.add(arrowMesh); // Make arrow a child of ghost mesh

    buildMode = {
      type,
      dir: 0,
      reversed: false,
      ghostMesh,
      arrowMesh
    };
    buildGhostLabel.style.display = 'block';
    buildGhostLabel.textContent = `${typeLabels[type]} – R to rotate, click to place, F to cancel`;

    // When entering build mode, close inventory and turn on mouse look (FPS)
    if (inventoryPanel) {
      inventoryPanel.style.display = 'none';
    }
    if (controls && !controls.isLocked) {
      controls.lock();
    }
  }

  function rotateGhost() {
    if (!buildMode) return;
    buildMode.dir = (buildMode.dir + 1) & 3;
    const rotY = (buildMode.dir * Math.PI) / 2;
    if (buildMode.ghostMesh) {
      buildMode.ghostMesh.rotation.y = rotY;
    }
    // Arrow rotates with ghost mesh now (no separate rotation needed)
  }

  function toggleGhostDirection() {
    if (!buildMode) return;
    // Allow reversing direction for conveyors, spawners, ramps, grinders, polishers, and drop buffs
    if (
      buildMode.type !== ITEM_TYPES.CONVEYOR &&
      buildMode.type !== ITEM_TYPES.SPAWNER &&
      buildMode.type !== ITEM_TYPES.RAMP &&
      buildMode.type !== ITEM_TYPES.GRINDER &&
      buildMode.type !== ITEM_TYPES.POLISHER &&
      buildMode.type !== ITEM_TYPES.DROP_BUFF
    ) return;
    buildMode.reversed = !buildMode.reversed;
    if (buildMode.arrowMesh) {
      buildMode.arrowMesh.rotation.y = buildMode.reversed ? Math.PI : 0;
    }
  }

  function exitBuildMode() {
    if (buildMode && buildMode.ghostMesh) {
      scene.remove(buildMode.ghostMesh);
    }
    buildMode = null;
    buildGhostLabel.style.display = 'none';
  }

  // Placement click
  renderer.domElement.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (!buildMode) return;

    // Use center-screen ray so placement cell matches the build ghost/crosshair
    const raycaster = new THREE.Raycaster();
    const center = new THREE.Vector2(0, 0);
    raycaster.setFromCamera(center, camera);

    // First, try to place relative to a building face (Minecraft-style)
    const hitBuilding = world.raycastBuilding(raycaster);

    let gx, gy, z;

    if (hitBuilding && hitBuilding.building && hitBuilding.hit && hitBuilding.hit.face) {
      const b = hitBuilding.building;
      const hit = hitBuilding.hit;

      // Get world-space normal of the hit face
      const worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      const ax = Math.abs(worldNormal.x);
      const ay = Math.abs(worldNormal.y);
      const az = Math.abs(worldNormal.z);

      let nx = b.x;
      let ny = b.y;
      let nz = b.z;

      if (ay >= ax && ay >= az) {
        // Top or bottom face -> place above or below in the same column
        if (worldNormal.y > 0) {
          nz = b.z + 1; // above
        } else {
          nz = b.z - 1; // below (if ever allowed)
        }
      } else if (ax >= ay && ax >= az) {
        // Side in X direction
        if (worldNormal.x > 0) nx = b.x + 1;
        else nx = b.x - 1;
      } else {
        // Side in Z direction
        if (worldNormal.z > 0) ny = b.y + 1;
        else ny = b.y - 1;
      }

      gx = nx;
      gy = ny;

      // For horizontal faces, try to match the hit building's height, but if occupied, stack to the first free slot.
      if (ay < ax || ay < az) {
        nz = b.z;
        const column = world.grid[gx] && world.grid[gx][gy];
        if (column) {
          if (!column[nz]) {
            // use same height if empty
          } else {
            // find topmost free slot
            nz = 0;
            for (let i = 0; i < world.MAX_Z; i++) {
              if (!column[i]) { nz = i; break; }
              nz = i + 1;
            }
          }
        }
      }

      // Special handling for ramps: when aiming at the underside of the plate (face down),
      // always place the building in front of the upward part (along ramp forward direction).
      if (b.type === world.BELT_TYPES.RAMP && worldNormal.y < 0) {
        const forward = new THREE.Vector3();
        switch (b.dir) {
          case 0: forward.set(0, 0, 1); break;   // +Z
          case 1: forward.set(1, 0, 0); break;   // +X
          case 2: forward.set(0, 0, -1); break;  // -Z
          case 3: forward.set(-1, 0, 0); break;  // -X
        }
        const dirX = forward.x;
        const dirZ = forward.z;
        gx = b.x + dirX;
        gy = b.y + dirZ;
        nz = b.z;
      }

      z = nz;
    } else {
      // Fallback: ray to ground plane, stack on that column
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hitPoint = new THREE.Vector3();
      raycaster.ray.intersectPlane(plane, hitPoint);

      gx = Math.floor(hitPoint.x / world.TILE_SIZE + world.GRID_W / 2);
      gy = Math.floor(hitPoint.z / world.TILE_SIZE + world.GRID_H / 2);

      if (gx < 0 || gy < 0 || gx >= world.GRID_W || gy >= world.GRID_H) return;

      let column = world.grid[gx]?.[gy];
      if (!column) return;
      z = 0;
      for (let i = 0; i < world.MAX_Z; i++) {
        if (!column[i]) { z = i; break; }
        z = i + 1;
      }
    }

    if (gx < 0 || gy < 0 || gx >= world.GRID_W || gy >= world.GRID_H) return;
    if (z < 0 || z >= world.MAX_Z) return;

    const type = buildMode.type === ITEM_TYPES.CONVEYOR ? world.BELT_TYPES.CONVEYOR
                 : buildMode.type === ITEM_TYPES.SPAWNER ? world.BELT_TYPES.SPAWNER
                 : buildMode.type === ITEM_TYPES.RAMP ? world.BELT_TYPES.RAMP
                 : buildMode.type === ITEM_TYPES.GRINDER ? world.BELT_TYPES.GRINDER
                 : buildMode.type === ITEM_TYPES.POLISHER ? world.BELT_TYPES.POLISHER
                 : buildMode.type === ITEM_TYPES.DROP_BUFF ? world.BELT_TYPES.DROP_BUFF
                 : world.BELT_TYPES.SMELTER;

    if (!world.canPlace(type, gx, gy, z)) return;

    const placed = world.placeBelt({
      type,
      x: gx,
      y: gy,
      z,
      dir: buildMode.dir,
      reversed: buildMode.reversed
    });
    if (!placed) return;

    // consume from inventory
    const item = inventory.find(i => i.type === buildMode.type && i.count > 0);
    if (item) {
      item.count--;
      if (item.count <= 0) {
        // nothing special, UI refresh
      }
      refreshInventoryUI();
    }

    // keep build mode if still have
    const hasMore = item && item.count > 0;
    if (!hasMore) {
      exitBuildMode();
    }
  });

  // Level-up offers
  function maybeShowLevelOffer() {
    if (!world.state.pendingOffer) return;
    const level = world.state.pendingOffer.level;
    world.state.pendingOffer = null;

    const options = [];
    for (let i = 0; i < 6; i++) {
      const r = Math.random();
      let type;
      if (r < 0.5) type = ITEM_TYPES.CONVEYOR;
      else if (r < 0.75) type = ITEM_TYPES.SPAWNER;
      else type = ITEM_TYPES.SMELTER;
      const amount = type === ITEM_TYPES.CONVEYOR ? (2 + Math.floor(Math.random() * 3)) : (1 + Math.floor(Math.random() * 2));
      options.push({ type, amount });
    }

    levelOfferLevel.textContent = `Level ${level}`;
    offerGrid.innerHTML = '';
    options.forEach((opt) => {
      const card = document.createElement('div');
      card.className = 'offer-card';
      card.innerHTML = `
        <div class="offer-card-title" style="color:${typeColors[opt.type]}">
          ${typeLabels[opt.type]}
        </div>
        <div>${opt.amount} charges</div>
      `;
      card.addEventListener('click', () => {
        addToInventory(opt.type, opt.amount);
        levelOfferEl.style.display = 'none';
      });
      offerGrid.appendChild(card);
    });
    levelOfferEl.style.display = 'block';
  }

  function addToInventory(type, amount) {
    let item = inventory.find(i => i.type === type);
    if (!item) {
      item = { type, count: amount };
      inventory.push(item);
    } else {
      item.count += amount;
    }
    refreshInventoryUI();
  }

  function updateGhost(raycaster) {
    if (!buildMode || !buildMode.ghostMesh) return;

    // Try to place relative to a building face first (Minecraft-style)
    const hitBuilding = world.raycastBuilding(raycaster);
    
    let gx, gy, z;
    let foundPlacement = false;

    if (hitBuilding && hitBuilding.building && hitBuilding.hit && hitBuilding.hit.face) {
      const b = hitBuilding.building;
      const hit = hitBuilding.hit;

      // Get world-space normal of the hit face
      const worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      
      // Determine which axis the normal is aligned to
      const ax = Math.abs(worldNormal.x);
      const ay = Math.abs(worldNormal.y);
      const az = Math.abs(worldNormal.z);

      // Place on the adjacent grid cell based on face normal
      gx = b.x;
      gy = b.y;
      z = b.z;

      if (ay >= ax && ay >= az) {
        // Top or bottom face
        if (worldNormal.y > 0) {
          z = b.z + 1; // above
        } else {
          z = b.z - 1; // below
        }
      } else if (ax >= ay && ax >= az) {
        // Side in X direction
        if (worldNormal.x > 0) gx = b.x + 1;
        else gx = b.x - 1;
      } else {
        // Side in Z direction
        if (worldNormal.z > 0) gy = b.y + 1;
        else gy = b.y - 1;
      }

      // Special handling for ramps: when aiming at the underside of the plate (face down),
      // always place the ghost in front of the upward part (along ramp forward direction).
      if (b.type === world.BELT_TYPES.RAMP && worldNormal.y < 0) {
        const forward = new THREE.Vector3();
        switch (b.dir) {
          case 0: forward.set(0, 0, 1); break;   // +Z
          case 1: forward.set(1, 0, 0); break;   // +X
          case 2: forward.set(0, 0, -1); break;  // -Z
          case 3: forward.set(-1, 0, 0); break;  // -X
        }
        const dirX = forward.x;
        const dirZ = forward.z;
        gx = b.x + dirX;
        gy = b.y + dirZ;
        z = b.z;
      }

      foundPlacement = true;
    }

    // Fallback: ray to ground plane if no building hit
    if (!foundPlacement) {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hitPoint = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(plane, hitPoint)) {
        buildMode.ghostMesh.visible = false;
        if (buildMode.arrowMesh) buildMode.arrowMesh.visible = false;
        return;
      }

      gx = Math.floor(hitPoint.x / world.TILE_SIZE + world.GRID_W / 2);
      gy = Math.floor(hitPoint.z / world.TILE_SIZE + world.GRID_H / 2);
      z = 0; // Place at ground level
    }

    // Check bounds
    if (gx < 0 || gy < 0 || gx >= world.GRID_W || gy >= world.GRID_H) {
      buildMode.ghostMesh.visible = false;
      if (buildMode.arrowMesh) buildMode.arrowMesh.visible = false;
      return;
    }

    if (z < 0 || z >= world.MAX_Z) {
      buildMode.ghostMesh.visible = false;
      if (buildMode.arrowMesh) buildMode.arrowMesh.visible = false;
      return;
    }

    const beltType = buildMode.type === ITEM_TYPES.CONVEYOR ? world.BELT_TYPES.CONVEYOR
                      : buildMode.type === ITEM_TYPES.SPAWNER ? world.BELT_TYPES.SPAWNER
                      : buildMode.type === ITEM_TYPES.RAMP ? world.BELT_TYPES.RAMP
                      : buildMode.type === ITEM_TYPES.GRINDER ? world.BELT_TYPES.GRINDER
                      : buildMode.type === ITEM_TYPES.POLISHER ? world.BELT_TYPES.POLISHER
                      : buildMode.type === ITEM_TYPES.DROP_BUFF ? world.BELT_TYPES.DROP_BUFF
                      : world.BELT_TYPES.SMELTER;

    const can = world.canPlace(beltType, gx, gy, z);
    buildMode.ghostMesh.material.color.set(can ? 0xffffff : 0xff5555);
    buildMode.ghostMesh.visible = true;

    const centerPos = world.tileCenter(gx, gy, z);
    const rotY = (buildMode.dir * Math.PI) / 2;

    buildMode.ghostMesh.position.copy(centerPos);
    buildMode.ghostMesh.rotation.y = rotY;
    
    // Apply ramp-specific transformations
    const isRamp = buildMode.type === ITEM_TYPES.RAMP;
    if (isRamp) {
      buildMode.ghostMesh.rotation.x = -Math.PI / 4;
      buildMode.ghostMesh.position.y += world.TILE_SIZE * 0.35;
    } else {
      buildMode.ghostMesh.rotation.x = 0;
    }

    if (buildMode.arrowMesh) {
      buildMode.arrowMesh.visible = true;
      buildMode.arrowMesh.rotation.y = buildMode.reversed ? Math.PI : 0;
    }
  }

  // Check level offers periodically
  setInterval(() => {
    if (levelOfferEl.style.display !== 'none') return;
    maybeShowLevelOffer();
  }, 300);

  return {
    toggleInventory,
    rotateGhost,
    toggleGhostDirection,
    updateGhost,
    addToInventory,
    exitBuildMode
  };
}

