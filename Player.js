import * as THREE from 'three';
import nipplejs from 'nipplejs';

export class Player {
  constructor(game) {
    this.game = game;
    this.camera = game.camera;
    
    this.moveSpeed = 5;
    this.lookSpeed = 0.002;
    
    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    
    this.keys = {};
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ');
    
    this.setupControls();
    this.setupMobileControls();
    
    this.isPointerLocked = false;
    this.isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  }
  
  setupControls() {
    document.addEventListener('keydown', (e) => this.onKeyDown(e));
    document.addEventListener('keyup', (e) => this.onKeyUp(e));
    document.addEventListener('mousemove', (e) => this.onMouseMove(e));
    document.addEventListener('click', () => this.requestPointerLock());
    
    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.game.renderer.domElement;
    });
  }
  
  setupMobileControls() {
    if (!this.isMobile) return;
    
    const container = document.getElementById('mobile-controls');
    
    this.joystick = nipplejs.create({
      zone: container,
      mode: 'static',
      position: { left: '80px', bottom: '80px' },
      color: 'white',
      size: 120
    });
    
    this.joystickData = { x: 0, y: 0 };
    
    this.joystick.on('move', (evt, data) => {
      const angle = data.angle.radian;
      const force = Math.min(data.force, 2) / 2;
      
      this.joystickData.x = Math.cos(angle) * force;
      this.joystickData.y = Math.sin(angle) * force;
    });
    
    this.joystick.on('end', () => {
      this.joystickData.x = 0;
      this.joystickData.y = 0;
    });
    
    // Touch look controls
    let touchStartX = 0;
    let touchStartY = 0;
    
    this.game.renderer.domElement.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    });
    
    this.game.renderer.domElement.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && !this.game.ui.isInventoryOpen) {
        const deltaX = e.touches[0].clientX - touchStartX;
        const deltaY = e.touches[0].clientY - touchStartY;
        
        this.rotation.y -= deltaX * 0.003;
        this.rotation.x -= deltaY * 0.003;
        this.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.rotation.x));
        
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    });
  }
  
  requestPointerLock() {
    if (!this.isMobile && !this.game.ui.isInventoryOpen && !this.game.ui.isLevelUpOpen) {
      this.game.renderer.domElement.requestPointerLock();
    }
  }
  
  onKeyDown(e) {
    this.keys[e.key.toLowerCase()] = true;
    
    if ((e.key === 'q' || e.key === 'Tab' || e.key === 'i') && !this.game.ui.isLevelUpOpen) {
      e.preventDefault();
      this.game.ui.toggleInventory();
      if (this.isPointerLocked) {
        document.exitPointerLock();
      }
    }
    
    if (e.key === 'Escape') {
      if (this.game.ui.buildMode) {
        this.game.ui.exitBuildMode();
      }
    }
    
    if (this.game.ui.buildMode) {
      if (e.key === 'r' || e.key === 'R') {
        this.game.ui.rotateBuildPreview();
      }
    }
  }
  
  onKeyUp(e) {
    this.keys[e.key.toLowerCase()] = false;
  }
  
  onMouseMove(e) {
    if (this.isPointerLocked && !this.game.ui.isInventoryOpen) {
      this.rotation.y -= e.movementX * this.lookSpeed;
      this.rotation.x -= e.movementY * this.lookSpeed;
      
      this.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.rotation.x));
    }
  }
  
  update(delta) {
    if (this.game.ui.isInventoryOpen || this.game.ui.isLevelUpOpen) return;
    
    this.camera.rotation.copy(this.rotation);
    
    this.direction.set(0, 0, 0);
    
    if (this.isMobile) {
      // Mobile controls
      const forward = new THREE.Vector3(0, 0, -1).applyEuler(this.rotation);
      const right = new THREE.Vector3(1, 0, 0).applyEuler(this.rotation);
      
      forward.y = 0;
      right.y = 0;
      forward.normalize();
      right.normalize();
      
      this.direction.add(forward.multiplyScalar(-this.joystickData.y));
      this.direction.add(right.multiplyScalar(this.joystickData.x));
    } else {
      // Desktop controls
      if (this.keys['w']) this.direction.z = -1;
      if (this.keys['s']) this.direction.z = 1;
      if (this.keys['a']) this.direction.x = -1;
      if (this.keys['d']) this.direction.x = 1;
      
      this.direction.normalize();
      this.direction.applyEuler(this.rotation);
      this.direction.y = 0;
    }
    
    this.velocity.copy(this.direction).multiplyScalar(this.moveSpeed * delta);
    this.camera.position.add(this.velocity);
    
    // Keep camera above ground
    this.camera.position.y = Math.max(2, this.camera.position.y);
  }
  
  getRaycast() {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    return raycaster;
  }
}

