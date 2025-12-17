import * as THREE from 'three';

/**
 * Inventory item types – each item represents a building the player can place.
 */
const ITEM_TYPES = {
  CONVEYOR: 'conveyor',
  SPAWNER: 'spawner',
  SMELTER: 'smelter'
};

const typeLabels = {
  [ITEM_TYPES.CONVEYOR]: 'Conveyor',
  [ITEM_TYPES.SPAWNER]: 'Spawner',
  [ITEM_TYPES.SMELTER]: 'Smelter'
};

const typeColors = {
  [ITEM_TYPES.CONVEYOR]: '#bbbbbb',
  [ITEM_TYPES.SPAWNER]: '#5aa2ff',
  [ITEM_TYPES.SMELTER]: '#ff7a5a'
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
    { type: ITEM_TYPES.SMELTER, count: 2 }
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
          <span>${item.type === ITEM_TYPES.CONVEYOR ? 'Moves balls' :
                    item.type === ITEM_TYPES.SPAWNER ? 'Spawns balls' :
                    'Converts to $'}</span>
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
      if (buildMode.arrowMesh) {
        scene.remove(buildMode.arrowMesh);
      }
    }
    const ghostMesh = new THREE.Mesh(beltGeo, ghostMat);
    ghostMesh.visible = false;
    scene.add(ghostMesh);

    const arrowMesh = createGhostArrowMesh();
    arrowMesh.visible = false;
    scene.add(arrowMesh);

    buildMode = {
      type,
      dir: 0,
      ghostMesh,
      arrowMesh
    };
    buildGhostLabel.style.display = 'block';
    buildGhostLabel.textContent = `${typeLabels[type]} – R to rotate, click to place`;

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
    if (buildMode.arrowMesh) {
      buildMode.arrowMesh.rotation.y = rotY;
    }
  }

  function exitBuildMode() {
    if (buildMode && buildMode.ghostMesh) {
      scene.remove(buildMode.ghostMesh);
    }
    if (buildMode && buildMode.arrowMesh) {
      scene.remove(buildMode.arrowMesh);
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

    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, hitPoint);

    let gx = Math.floor(hitPoint.x / world.TILE_SIZE + world.GRID_W / 2);
    let gy = Math.floor(hitPoint.z / world.TILE_SIZE + world.GRID_H / 2);

    if (gx < 0 || gy < 0 || gx >= world.GRID_W || gy >= world.GRID_H) return;

    // Default: stack on this column
    let z = 0;
    let column = world.grid[gx]?.[gy];
    if (!column) return;
    for (let i = 0; i < world.MAX_Z; i++) {
      if (!column[i]) { z = i; break; }
      z = i + 1;
    }

    // If pointing at a building that is above base height, place next to it instead of stacking higher
    const hitBuilding = world.raycastBuilding(raycaster);
    if (hitBuilding && hitBuilding.building && hitBuilding.building.z > 0) {
      const b = hitBuilding.building;
      let nx = b.x;
      let ny = b.y;
      switch (b.dir & 3) {
        case 0: ny = b.y + 1; break; // in front (+Z)
        case 1: nx = b.x + 1; break; // in front (+X)
        case 2: ny = b.y - 1; break; // in front (-Z)
        case 3: nx = b.x - 1; break; // in front (-X)
      }
      if (nx >= 0 && ny >= 0 && nx < world.GRID_W && ny < world.GRID_H) {
        gx = nx;
        gy = ny;
        column = world.grid[gx][gy];
        z = 0;
        for (let i = 0; i < world.MAX_Z; i++) {
          if (!column[i]) { z = i; break; }
          z = i + 1;
        }
      }
    }

    if (z >= world.MAX_Z) return;

    const type = buildMode.type === ITEM_TYPES.CONVEYOR ? world.BELT_TYPES.CONVEYOR
                 : buildMode.type === ITEM_TYPES.SPAWNER ? world.BELT_TYPES.SPAWNER
                 : world.BELT_TYPES.SMELTER;

    if (!world.canPlace(type, gx, gy, z)) return;

    const placed = world.placeBelt({
      type,
      x: gx,
      y: gy,
      z,
      dir: buildMode.dir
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

    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, hitPoint)) {
      buildMode.ghostMesh.visible = false;
      if (buildMode.arrowMesh) buildMode.arrowMesh.visible = false;
      return;
    }

    let gx = Math.floor(hitPoint.x / world.TILE_SIZE + world.GRID_W / 2);
    let gy = Math.floor(hitPoint.z / world.TILE_SIZE + world.GRID_H / 2);

    if (gx < 0 || gy < 0 || gx >= world.GRID_W || gy >= world.GRID_H) {
      buildMode.ghostMesh.visible = false;
      if (buildMode.arrowMesh) buildMode.arrowMesh.visible = false;
      return;
    }

    // Default placement is stacked on this tile
    let z = 0;
    let column = world.grid[gx][gy];
    for (let i = 0; i < world.MAX_Z; i++) {
      if (!column[i]) { z = i; break; }
      z = i + 1;
    }

    // If hovering a building above base height, shift ghost to be next to that building
    const hitBuilding = world.raycastBuilding(raycaster);
    if (hitBuilding && hitBuilding.building && hitBuilding.building.z > 0) {
      const b = hitBuilding.building;
      let nx = b.x;
      let ny = b.y;
      switch (b.dir & 3) {
        case 0: ny = b.y + 1; break;
        case 1: nx = b.x + 1; break;
        case 2: ny = b.y - 1; break;
        case 3: nx = b.x - 1; break;
      }
      if (nx >= 0 && ny >= 0 && nx < world.GRID_W && ny < world.GRID_H) {
        gx = nx;
        gy = ny;
        column = world.grid[gx][gy];
        z = 0;
        for (let i = 0; i < world.MAX_Z; i++) {
          if (!column[i]) { z = i; break; }
          z = i + 1;
        }
      }
    }
    if (z >= world.MAX_Z) {
      buildMode.ghostMesh.visible = false;
      if (buildMode.arrowMesh) buildMode.arrowMesh.visible = false;
      return;
    }

    const beltType = buildMode.type === ITEM_TYPES.CONVEYOR ? world.BELT_TYPES.CONVEYOR
                      : buildMode.type === ITEM_TYPES.SPAWNER ? world.BELT_TYPES.SPAWNER
                      : world.BELT_TYPES.SMELTER;

    const can = world.canPlace(beltType, gx, gy, z);
    buildMode.ghostMesh.material.color.set(can ? 0xffffff : 0xff5555);
    buildMode.ghostMesh.visible = true;

    const centerPos = world.tileCenter(gx, gy, z);
    const rotY = (buildMode.dir * Math.PI) / 2;

    buildMode.ghostMesh.position.copy(centerPos);
    buildMode.ghostMesh.rotation.y = rotY;

    if (buildMode.arrowMesh) {
      buildMode.arrowMesh.visible = true;
      buildMode.arrowMesh.position.set(centerPos.x, centerPos.y + beltGeo.parameters.height * 0.7, centerPos.z);
      buildMode.arrowMesh.rotation.y = rotY;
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
    updateGhost,
    addToInventory
  };
}

