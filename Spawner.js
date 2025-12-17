import * as THREE from 'three';

export class Spawner {
  constructor(scene, world, x, z, game) {
    this.scene = scene;
    this.world = world;
    this.x = x;
    this.z = z;
    this.game = game;
    
    this.spawnInterval = 2;
    this.spawnTimer = 0;
    
    // Random direction
    const angle = Math.random() * Math.PI * 2;
    this.direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    
    // Create visual
    const geometry = new THREE.CylinderGeometry(0.4, 0.4, 0.5, 16);
    const material = new THREE.MeshStandardMaterial({ color: 0x4169E1 });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.set(x, 0.25, z);
    this.mesh.castShadow = true;
    this.scene.add(this.mesh);
    
    // Add indicator showing spawn direction
    const arrowGeometry = new THREE.ConeGeometry(0.15, 0.4, 8);
    const arrowMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    this.arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
    this.arrow.rotation.x = Math.PI / 2;
    this.arrow.position.set(
      this.direction.x * 0.5,
      0.3,
      this.direction.z * 0.5
    );
    this.mesh.add(this.arrow);
  }
  
  update(delta) {
    this.spawnTimer += delta;
    
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer = 0;
      this.game.spawnBall(this.x, this.z, this.direction);
    }
  }
}