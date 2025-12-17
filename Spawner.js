import * as THREE from 'three';
import { Ball } from './Ball.js';

export class Spawner {
  constructor(game, gridPos, direction) {
    this.game = game;
    this.type = 'spawner';
    this.gridPos = gridPos;
    this.direction = direction.clone().normalize();
    
    const worldPos = game.grid.gridToWorld(gridPos);
    
    // Create visual
    const geometry = new THREE.BoxGeometry(1.8, 0.3, 1.8);
    const material = new THREE.MeshStandardMaterial({
      color: 0x3498db,
      metalness: 0.3,
      roughness: 0.7
    });
    
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.copy(worldPos);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    
    game.scene.add(this.mesh);
    
    // Direction indicator
    const arrowGeometry = new THREE.ConeGeometry(0.3, 0.5, 8);
    const arrowMaterial = new THREE.MeshStandardMaterial({ color: 0xffff00 });
    this.arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
    this.arrow.position.y = 0.3;
    
    const angle = Math.atan2(this.direction.x, this.direction.z);
    this.arrow.rotation.z = -Math.PI / 2;
    this.arrow.rotation.y = -angle;
    
    this.mesh.add(this.arrow);
    
    this.spawnTimer = 0;
    this.spawnInterval = 2;
  }
  
  update(delta) {
    this.spawnTimer += delta;
    
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnBall();
      this.spawnTimer = 0;
    }
    
    // Rotate arrow
    this.arrow.rotation.x += delta * 2;
  }
  
  spawnBall() {
    const worldPos = this.game.grid.gridToWorld(this.gridPos);
    worldPos.y += 0.5;
    
    const ball = new Ball(this.game, worldPos);
    
    const force = this.direction.clone().multiplyScalar(3);
    ball.applyForce(force);
    
    this.game.addBall(ball);
  }
  
  dispose() {
    this.game.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.arrow.geometry.dispose();
    this.arrow.material.dispose();
  }
}

