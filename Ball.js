import * as THREE from 'three';

export class Ball {
  constructor(game, position, stats = {}) {
    this.game = game;
    
    this.value = stats.value || Math.floor(Math.random() * 10) + 1;
    this.size = stats.size || 0.2 + Math.random() * 0.3;
    this.health = stats.health || 100;
    this.material = stats.material || 'iron';
    
    const geometry = new THREE.SphereGeometry(this.size, 16, 16);
    const material = new THREE.MeshStandardMaterial({
      color: this.getMaterialColor(),
      metalness: 0.5,
      roughness: 0.5
    });
    
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.copy(position);
    this.mesh.castShadow = true;
    this.mesh.userData.ball = this;
    
    this.game.scene.add(this.mesh);
    
    this.velocity = new THREE.Vector3();
    this.acceleration = new THREE.Vector3(0, -9.8, 0);
    this.onGround = false;
  }
  
  getMaterialColor() {
    const colors = {
      iron: 0x888888,
      copper: 0xcd7f32,
      gold: 0xffd700,
      diamond: 0x00bfff
    };
    return colors[this.material] || 0x888888;
  }
  
  applyForce(force) {
    this.velocity.add(force);
  }
  
  update(delta) {
    // Physics
    this.velocity.add(this.acceleration.clone().multiplyScalar(delta));
    
    // Damping
    this.velocity.multiplyScalar(0.98);
    
    const newPos = this.mesh.position.clone().add(this.velocity.clone().multiplyScalar(delta));
    
    // Ground collision
    if (newPos.y - this.size < 0.1) {
      newPos.y = this.size + 0.1;
      this.velocity.y = 0;
      this.onGround = true;
      
      // Ground friction
      this.velocity.x *= 0.9;
      this.velocity.z *= 0.9;
    } else {
      this.onGround = false;
    }
    
    this.mesh.position.copy(newPos);
    
    // Check conveyor belt interactions
    this.checkConveyorBelts();
  }
  
  checkConveyorBelts() {
    const gridPos = this.game.grid.worldToGrid(this.mesh.position);
    const obj = this.game.grid.getObject(gridPos);
    
    if (obj && obj.type === 'conveyorBelt' && this.onGround) {
      obj.affectBall(this);
    }
  }
  
  getStats() {
    return `Value: $${this.value}\nSize: ${this.size.toFixed(2)}\nHealth: ${this.health}\nMaterial: ${this.material}`;
  }
  
  dispose() {
    this.game.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

