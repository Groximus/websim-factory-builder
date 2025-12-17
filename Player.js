import * as THREE from 'three';

export class Player {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    
    this.position = new THREE.Vector3(0, 1.6, 5);
    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    
    this.moveSpeed = 5;
    this.mouseSensitivity = 0.002;
    
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.locked = false;
    
    this.keys = {};
    
    this.setupControls();
    this.camera.position.copy(this.position);
  }
  
  setupControls() {
    document.addEventListener('keydown', (e) => {
      this.keys[e.key.toLowerCase()] = true;
    });
    
    document.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
    
    this.domElement.addEventListener('click', () => {
      if (!this.locked) {
        this.domElement.requestPointerLock();
      }
    });
    
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.domElement;
    });
    
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      
      this.euler.setFromQuaternion(this.camera.quaternion);
      this.euler.y -= e.movementX * this.mouseSensitivity;
      this.euler.x -= e.movementY * this.mouseSensitivity;
      
      // Clamp vertical rotation
      this.euler.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.euler.x));
      
      this.camera.quaternion.setFromEuler(this.euler);
    });
  }
  
  update(delta) {
    this.direction.set(0, 0, 0);
    
    if (this.keys['w']) this.direction.z -= 1;
    if (this.keys['s']) this.direction.z += 1;
    if (this.keys['a']) this.direction.x -= 1;
    if (this.keys['d']) this.direction.x += 1;
    
    this.direction.normalize();
    
    this.velocity.x = this.direction.x * this.moveSpeed;
    this.velocity.z = this.direction.z * this.moveSpeed;
    
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    
    right.crossVectors(forward, new THREE.Vector3(0, 1, 0));
    
    const moveDir = new THREE.Vector3();
    moveDir.addScaledVector(forward, -this.velocity.z * delta);
    moveDir.addScaledVector(right, this.velocity.x * delta);
    
    this.position.add(moveDir);
    this.camera.position.copy(this.position);
  }
}