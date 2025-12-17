import * as THREE from 'three';

export class Smelter {
  constructor(game, gridPos) {
    this.game = game;
    this.type = 'smelter';
    this.gridPos = gridPos;
    
    const worldPos = game.grid.gridToWorld(gridPos);
    
    // Create visual
    const geometry = new THREE.CylinderGeometry(0.8, 0.9, 0.5, 8);
    const material = new THREE.MeshStandardMaterial({
      color: 0xe74c3c,
      metalness: 0.7,
      roughness: 0.3,
      emissive: 0xff6b6b,
      emissiveIntensity: 0.3
    });
    
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.copy(worldPos);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    
    game.scene.add(this.mesh);
    
    this.collectionRadius = 1;
  }
  
  checkCollision(ball) {
    const distance = this.mesh.position.distanceTo(ball.mesh.position);
    return distance < this.collectionRadius;
  }
  
  update(delta) {
    // Pulse effect
    const scale = 1 + Math.sin(Date.now() * 0.003) * 0.05;
    this.mesh.scale.set(scale, scale, scale);
  }
  
  dispose() {
    this.game.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

