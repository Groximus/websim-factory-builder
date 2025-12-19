import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import nipplejs from 'nipplejs';
import { createWorld } from './world.js';
import { setupInventoryUI } from './ui.js';

window.addEventListener('unhandledrejection', (event) => {
  // Avoid crashes / noisy logs from benign async errors (e.g. exiting pointer lock mid-action)
  const reason = event.reason;

  // Ignore completely if this is the pointer lock exit noise
  if (
    !reason ||
    (typeof reason === 'string' && reason.toLowerCase().includes('user has exited the lock')) ||
    (reason && typeof reason.message === 'string' && reason.message.toLowerCase().includes('user has exited the lock')) ||
    (reason && reason.toString && String(reason).toLowerCase().includes('user has exited the lock'))
  ) {
    event.preventDefault();
    return;
  }

  console.error('Unhandled promise rejection:', reason);
  event.preventDefault();
});

const appEl = document.getElementById('app');
const infoBar = document.getElementById('infoBar');
const ballTooltip = document.getElementById('ballTooltip');
const buildingTooltip = document.getElementById('beltTooltip'); // Tooltip for any building (conveyor, smelter, spawner, etc.)
const inventoryPanel = document.getElementById('inventoryPanel');
const levelOfferEl = document.getElementById('levelOffer');
const levelOfferLevel = document.getElementById('levelOfferLevel');
const offerGrid = document.getElementById('offerGrid');
const buildGhostLabel = document.getElementById('buildGhostLabel');
const lockPrompt = document.getElementById('lockPrompt');
const joystickEl = document.getElementById('joystick');

function isInventoryVisible() {
  return window.getComputedStyle(inventoryPanel).display !== 'none';
}

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
appEl.appendChild(renderer.domElement);

// Scene & camera
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x151515);

const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  200
);
camera.position.set(5, 2, 5);

// Lights
const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.6);
scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 0.6);
dir.position.set(10, 15, 6);
scene.add(dir);

// Controls
const controls = new PointerLockControls(camera, renderer.domElement);
scene.add(controls.getObject());

let moveForward = false;
let moveBackward = false;
let moveLeft = false;
let moveRight = false;
let moveUp = false;
let moveDown = false;
let velocity = new THREE.Vector3();
let direction = new THREE.Vector3();

const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (isTouch) {
  joystickEl.style.display = 'block';
  nipplejs.create({
    zone: joystickEl,
    mode: 'static',
    position: { left: '50%', top: '50%' },
    color: 'white',
    size: 90
  }).on('move', (evt, data) => {
    const rad = data.angle.radian;
    const dist = Math.min(data.distance / 40, 1);
    moveForward = dist * Math.cos(rad) > 0.1;
    moveBackward = dist * Math.cos(rad) < -0.1;
    moveRight = dist * Math.sin(rad) > 0.1;
    moveLeft = dist * Math.sin(rad) < -0.1;
  }).on('end', () => {
    moveForward = moveBackward = moveLeft = moveRight = false;
  });
}

renderer.domElement.addEventListener('click', () => {
  // Don't lock pointer if inventory is open
  if (isInventoryVisible()) return;
  if (!isTouch && !controls.isLocked) {
    controls.lock();
  }
});

// Also try to lock on any body click (outside inventory) so mouse look activates reliably
document.body.addEventListener('click', (e) => {
  if (isInventoryVisible()) {
    // If inventory is open, clicking outside of it closes it and re-activates mouse look
    if (!inventoryPanel.contains(e.target)) {
      inventoryPanel.style.display = 'none';
      if (!isTouch && !controls.isLocked) {
        controls.lock();
      }
    }
    return;
  }
  if (!isTouch && !controls.isLocked) {
    controls.lock();
  }
});

controls.addEventListener('lock', () => {
  lockPrompt.style.display = 'none';
});
controls.addEventListener('unlock', () => {
  // Only show the mouse-look prompt if the inventory is not open
  if (!isInventoryVisible()) {
    lockPrompt.style.display = 'block';
  }
});

// World
const world = createWorld(scene);

// Inventory / UI
const ui = setupInventoryUI({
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
});

//// Keyboard
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  // Any movement key press should also try to lock pointer (FPS focus) if possible
  if (!isTouch && !controls.isLocked && !isInventoryVisible()) {
    if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD') {
      controls.lock();
    }
  }

  switch (e.code) {
    // Invert W/S movement
    case 'KeyW': moveBackward = true; break;
    case 'KeyS': moveForward = true; break;
    case 'KeyA': moveLeft = true; break;
    case 'KeyD': moveRight = true; break;
    case 'Space': moveUp = true; break;
    case 'ShiftLeft':
    case 'ShiftRight': moveDown = true; break;
    case 'KeyQ':
    case 'Tab':
    case 'KeyI':
      e.preventDefault();
      ui.toggleInventory();
      // Keep mouse-look prompt hidden while inventory is open
      if (isInventoryVisible()) {
        lockPrompt.style.display = 'none';
      } else if (!controls.isLocked && !isTouch) {
        lockPrompt.style.display = 'block';
      }
      break;
    case 'KeyR':
      if (currentHoveredBuilding) {
        // Rotate existing building in place (only meaningful for directional buildings like conveyors/spawners)
        const building = currentHoveredBuilding;
        building.dir = (building.dir + 1) & 3;
        building.mesh.rotation.y = (building.dir * Math.PI) / 2;

        // Keep grinder/polisher side-wall/roof collision aligned with the new direction
        if (
          building.type === world.BUILDING_TYPES.GRINDER ||
          building.type === world.BUILDING_TYPES.POLISHER
        ) {
          if (world.updateProcessorCollision) {
            world.updateProcessorCollision(building);
          }
        } else if (building.type === world.BUILDING_TYPES.DROP_BUFF) {
          if (world.updateDropBuffCollision) {
            world.updateDropBuffCollision(building);
          }
        }
      } else {
        // No building hovered: rotate the build ghost if in build mode
        ui.rotateGhost();
      }
      break;
    case 'KeyT':
      if (
        currentHoveredBuilding &&
        (
          currentHoveredBuilding.type === world.BUILDING_TYPES.CONVEYOR ||
          currentHoveredBuilding.type === world.BUILDING_TYPES.SPAWNER ||
          currentHoveredBuilding.type === world.BUILDING_TYPES.RAMP ||
          currentHoveredBuilding.type === world.BUILDING_TYPES.GRINDER ||
          currentHoveredBuilding.type === world.BUILDING_TYPES.POLISHER ||
          currentHoveredBuilding.type === world.BUILDING_TYPES.DROP_BUFF
        )
      ) {
        // Toggle placed building direction (conveyors, spawners, ramps, grinders, and polishers)
        const building = currentHoveredBuilding;
        building.reversed = !building.reversed;
        if (building.arrowMesh) {
          // Flip only the arrow direction by 180°, without rotating the whole building mesh
          building.arrowMesh.rotation.y = building.reversed ? Math.PI : 0;
        }
      } else if (buildGhostLabel.style.display !== 'none') {
        // No building hovered but in build mode: toggle ghost direction
        ui.toggleGhostDirection();
      }
      break;
    case 'KeyF':
      if (buildGhostLabel.style.display !== 'none') {
        // In build mode: cancel building placement
        ui.exitBuildMode();
      }
      break;
    case 'KeyX':
      if (currentHoveredBuilding) {
        const building = currentHoveredBuilding;
        // Add back to inventory based on building type
        if (building.type === world.BUILDING_TYPES.CONVEYOR) {
          ui.addToInventory('conveyor', 1);
        } else if (building.type === world.BUILDING_TYPES.SPAWNER) {
          ui.addToInventory('spawner', 1);
        } else if (building.type === world.BUILDING_TYPES.SMELTER) {
          ui.addToInventory('smelter', 1);
        } else if (building.type === world.BUILDING_TYPES.RAMP) {
          ui.addToInventory('ramp', 1);
        } else if (building.type === world.BUILDING_TYPES.GRINDER) {
          ui.addToInventory('grinder', 1);
        } else if (building.type === world.BUILDING_TYPES.POLISHER) {
          ui.addToInventory('polisher', 1);
        } else if (building.type === world.BUILDING_TYPES.DROP_BUFF) {
          ui.addToInventory('drop_buff', 1);
        }
        world.removeBelt(building);
        currentHoveredBuilding = null;
      }
      break;
  }
});
window.addEventListener('keyup', (e) => {
  switch (e.code) {
    // Invert W/S movement
    case 'KeyW': moveBackward = false; break;
    case 'KeyS': moveForward = false; break;
    case 'KeyA': moveLeft = false; break;
    case 'KeyD': moveRight = false; break;
    case 'Space': moveUp = false; break;
    case 'ShiftLeft':
    case 'ShiftRight': moveDown = false; break;
  }
});

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Raycaster for tooltip & building
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2(0, 0);
let currentHoveredBuilding = null;

// Main loop
let lastTime = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  // Movement
  if (controls.isLocked || isTouch) {
    direction.set(0, 0, 0);
    if (moveForward) direction.z -= 1;
    if (moveBackward) direction.z += 1;
    if (moveLeft) direction.x -= 1;
    if (moveRight) direction.x += 1;
    direction.normalize();

    const speed = 54;
    velocity.x -= velocity.x * 8 * dt;
    velocity.z -= velocity.z * 8 * dt;
    velocity.x += direction.x * speed * dt;
    velocity.z += direction.z * speed * dt;

    const move = new THREE.Vector3(velocity.x, 0, velocity.z);
    controls.moveRight(move.x * dt);
    controls.moveForward(move.z * dt);

    const pos = controls.getObject().position;
    const verticalDir = (moveUp ? 1 : 0) + (moveDown ? -1 : 0);
    const verticalSpeed = 10;
    pos.y += verticalSpeed * verticalDir * dt;
    if (pos.y < 1) pos.y = 1;
  }

  // World update
  world.update(dt);

  // Hover tooltip for balls & buildings
  raycaster.setFromCamera(mouse, camera);

  // Building hover (any placeable building: conveyors, smelters, spawners, etc.)
  const buildingHit = world.raycastBuilding(raycaster);
  const isInBuildMode = window.getComputedStyle(buildGhostLabel).display !== 'none';
  if (buildingHit) {
    currentHoveredBuilding = buildingHit.building;

    // Project building position to screen and place tooltip above it
    const worldPos = buildingHit.building.mesh.position.clone();
    worldPos.y += 0.4;
    const projected = worldPos.project(camera);
    const sx = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-projected.y * 0.5 + 0.5) * window.innerHeight;

    buildingTooltip.style.display = 'block';
    buildingTooltip.style.left = `${sx}px`;
    buildingTooltip.style.top = `${sy}px`;
    buildingTooltip.textContent = isInBuildMode ? 'X: Pick up' : 'X: Pick up   R: Rotate   T: Direction';
  } else {
    currentHoveredBuilding = null;
    buildingTooltip.style.display = 'none';
  }

  // Ball hover
  const ballHit = world.raycastBall(raycaster);
  if (ballHit) {
    const { ball } = ballHit;
    ballTooltip.style.display = 'block';
    ballTooltip.textContent =
      `Value: $${ball.value.toFixed(2)}\n` +
      `Size: ${ball.size.toFixed(2)}\n` +
      `Health: ${ball.health.toFixed(1)}\n` +
      `Material: ${ball.material}`;
  } else {
    ballTooltip.style.display = 'none';
  }

  // Info bar
  infoBar.textContent =
    `Money: $${world.state.money.toFixed(0)} | ` +
    `Level: ${world.state.level} (XP ${world.state.xp.toFixed(0)}/${world.state.nextLevelXp.toFixed(0)})`;

  // Build ghost update
  ui.updateGhost(raycaster);

  renderer.render(scene, camera);
}

animate();

