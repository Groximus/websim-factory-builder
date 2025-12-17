import * as THREE from 'three';
import { Player } from './Player.js';
import { Grid } from './Grid.js';
import { UI } from './UI.js';
import { Ball } from './Ball.js';
import { Spawner } from './Spawner.js';
import { ConveyorBelt } from './ConveyorBelt.js';
import { Smelter } from './Smelter.js';

class Game {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87CEEB);
    
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.set(0, 2, 5);
    
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    document.body.appendChild(this.renderer.domElement);
    
    this.setupLights();
    this.setupGround();
    
    this.grid = new Grid(this);
    this.player = new Player(this);
    this.ui = new UI(this);
    
    this.balls = [];
    this.spawners = [];
    this.conveyorBelts = [];
    this.smelters = [];
    
    this.money = 0;
    this.level = 1;
    this.xp = 0;
    this.xpToNextLevel = 100;
    
    // Start with a spawner
    this.addInitialSpawner();
    
    window.addEventListener('resize', () => this.onResize());
    
    this.clock = new THREE.Clock();
    this.animate();
  }
  
  setupLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambient);
    
    const sun = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(10, 20, 10);
    sun.castShadow = true;
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    this.scene.add(sun);
  }
  
  setupGround() {
    const geometry = new THREE.PlaneGeometry(100, 100);
    const material = new THREE.MeshStandardMaterial({ color: 0x3a5f3a });
    const ground = new THREE.Mesh(geometry, material);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }
  
  addInitialSpawner() {
    const spawner = new Spawner(this, { x: 0, y: 0, z: 0 }, new THREE.Vector3(1, 0, 0));
    this.spawners.push(spawner);
    this.grid.placeObject({ x: 0, y: 0, z: 0 }, spawner);
  }
  
  addBall(ball) {
    this.balls.push(ball);
  }
  
  removeBall(ball) {
    const index = this.balls.indexOf(ball);
    if (index > -1) {
      this.balls.splice(index, 1);
      ball.dispose();
    }
  }
  
  addMoney(amount) {
    this.money += amount;
    this.ui.updateMoney(this.money);
  }
  
  addXP(amount) {
    this.xp += amount;
    this.ui.updateXP(this.xp, this.xpToNextLevel);
    
    if (this.xp >= this.xpToNextLevel) {
      this.levelUp();
    }
  }
  
  levelUp() {
    this.level++;
    this.xp = 0;
    this.xpToNextLevel = Math.floor(this.xpToNextLevel * 1.5);
    this.ui.updateLevel(this.level);
    this.ui.updateXP(this.xp, this.xpToNextLevel);
    this.ui.showLevelUpScreen();
  }
  
  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
  
  update(delta) {
    this.player.update(delta);
    
    // Update balls
    for (let i = this.balls.length - 1; i >= 0; i--) {
      this.balls[i].update(delta);
    }
    
    // Update spawners
    for (const spawner of this.spawners) {
      spawner.update(delta);
    }
    
    // Update conveyor belts
    for (const belt of this.conveyorBelts) {
      belt.update(delta);
    }
    
    // Update smelters
    for (const smelter of this.smelters) {
      smelter.update(delta);
    }
    
    // Check ball interactions
    this.checkBallInteractions();
    
    // Update UI
    this.ui.update();
  }
  
  checkBallInteractions() {
    for (const ball of this.balls) {
      // Check smelter collisions
      for (const smelter of this.smelters) {
        if (smelter.checkCollision(ball)) {
          const value = ball.value;
          this.removeBall(ball);
          this.addMoney(value);
          this.addXP(value);
          break;
        }
      }
    }
  }
  
  animate() {
    requestAnimationFrame(() => this.animate());
    
    const delta = Math.min(this.clock.getDelta(), 0.1);
    this.update(delta);
    
    this.renderer.render(this.scene, this.camera);
  }
}

new Game();

