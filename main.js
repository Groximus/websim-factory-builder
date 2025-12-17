import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Player } from './Player.js';
import { Grid } from './Grid.js';
import { Ball } from './Ball.js';
import { ConveyorBelt } from './ConveyorBelt.js';
import { Spawner } from './Spawner.js';
import { Smelter } from './Smelter.js';
import { BuildMode } from './BuildMode.js';
import { UI } from './UI.js';
import { LevelSystem } from './LevelSystem.js';

class Game {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    document.body.appendChild(this.renderer.domElement);

    // Physics world
    this.world = new CANNON.World();
    this.world.gravity.set(0, -20, 0);

    // Game state
    this.money = 0;
    this.balls = [];
    this.conveyors = [];
    this.spawners = [];
    this.smelters = [];

    // Initialize systems
    this.grid = new Grid(20, 20);
    this.player = new Player(this.camera, this.renderer.domElement);
    this.buildMode = new BuildMode(this.scene, this.camera, this.grid);
    this.ui = new UI(this);
    this.levelSystem = new LevelSystem(this);

    this.setupLights();
    this.setupGround();
    this.spawnInitialSpawner();

    this.clock = new THREE.Clock();

    window.addEventListener('resize', () => this.onResize());

    this.animate();
  }

  setupLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(10, 20, 10);
    sun.castShadow = true;
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    this.scene.add(sun);
  }

  setupGround() {
    const gridSize = 20;
    const geometry = new THREE.PlaneGeometry(gridSize, gridSize);
    const material = new THREE.MeshStandardMaterial({ color: 0x228B22 });
    const ground = new THREE.Mesh(geometry, material);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Physics ground
    const groundShape = new CANNON.Plane();
    const groundBody = new CANNON.Body({ mass: 0 });
    groundBody.addShape(groundShape);
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundBody);
  }

  spawnInitialSpawner() {
    const spawner = new Spawner(this.scene, this.world, 0, 0, this);
    this.spawners.push(spawner);
    this.grid.placeObject(0, 0, 'spawner');
  }

  addMoney(amount) {
    this.money += amount;
    this.levelSystem.addXP(amount);
    this.ui.updateMoney();
  }

  spawnBall(x, z, direction) {
    const ball = new Ball(this.scene, this.world, x, z);
    this.balls.push(ball);

    // Apply initial velocity in direction
    const speed = 2;
    ball.body.velocity.set(direction.x * speed, 0, direction.z * speed);
  }

  placeConveyor(gridX, gridZ, type, rotation) {
    if (!this.grid.canPlace(gridX, gridZ)) return false;

    const worldPos = this.grid.gridToWorld(gridX, gridZ);
    let obj;

    if (type === 'conveyor') {
      obj = new ConveyorBelt(this.scene, worldPos.x, worldPos.z, rotation);
      this.conveyors.push(obj);
    } else if (type === 'spawner') {
      obj = new Spawner(this.scene, this.world, worldPos.x, worldPos.z, this);
      this.spawners.push(obj);
    } else if (type === 'smelter') {
      obj = new Smelter(this.scene, worldPos.x, worldPos.z, this);
      this.smelters.push(obj);
    }

    this.grid.placeObject(gridX, gridZ, type);
    return true;
  }

  update(delta) {
    this.player.update(delta);
    this.world.step(1/60, delta, 3);

    // Update balls
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      ball.update();

      if (ball.toRemove) {
        ball.destroy();
        this.balls.splice(i, 1);
        continue;
      }

      // Check conveyor collisions
      for (const conveyor of this.conveyors) {
        conveyor.affectBall(ball);
      }

      // Check smelter collisions
      for (const smelter of this.smelters) {
        smelter.checkBall(ball);
      }
    }

    // Update spawners
    for (const spawner of this.spawners) {
      spawner.update(delta);
    }

    // Update build mode
    if (this.buildMode.active) {
      this.buildMode.update();
    }

    // Update tooltip
    this.ui.updateTooltip();
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const delta = this.clock.getDelta();
    this.update(delta);

    this.renderer.render(this.scene, this.camera);
  }
}

new Game();