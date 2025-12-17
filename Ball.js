import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export class Ball {
  constructor(scene, world, x, z) {
    this.scene = scene;
    this.world = world;
    
    // Generate random stats
    this.value = Math.floor(Math.random() * 10) + 1;
    this.size = Math.random() * 0.15 + 0.15;
    this.health = Math.floor(Math.random() * 50) + 50;
    this.material = this.getRandomMaterial();
    
    // Visual
    const geometry = new THREE.SphereGeometry(this.size, 16, 16);
    const material = new THREE.MeshStandardMaterial({ 
      color: this.getMaterialColor(),
      metalness: 0.5,
      roughness: 0.5
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.userData.ball = this;
    this.scene.add(this.mesh);
    
    // Physics
    const shape = new CANNON.Sphere(this.size);
    this.body = new CANNON.Body({
      mass: this.size * 2,
      shape: shape,
      position: new CANNON.Vec3(x, 2, z),
      linearDamping: 0.3,
      angularDamping: 0.3
    });
    this.world.addBody(this.body);
    
    this.toRemove = false;
  }
  
  getRandomMaterial() {
    const materials = ['iron', 'copper', 'gold', 'stone'];
    return materials[Math.floor(Math.random() * materials.length)];
  }
  
  getMaterialColor() {
    const colors = {
      iron: 0x808080,
      copper: 0xB87333,
      gold: 0xFFD700,
      stone: 0x696969
    };
    return colors[this.material] || 0x888888;
  }
  
  update() {
    this.mesh.position.copy(this.body.position);
    this.mesh.quaternion.copy(this.body.quaternion);
    
    // Remove if fallen off
    if (this.body.position.y < -10) {
      this.toRemove = true;
    }
  }
  
  destroy() {
    this.scene.remove(this.mesh);
    this.world.removeBody(this.body);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

