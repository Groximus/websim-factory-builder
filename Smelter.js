import * as THREE from 'three';

export class Smelter {
  constructor(scene, x, z, game) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.game = game;
    
    // Create visual
    const geometry = new THREE.BoxGeometry(0.9, 0.6, 0.9);
    const material = new THREE.MeshStandardMaterial({ color: 0xFF4500 });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.set(x, 0.3, z);
    this.mesh.castShadow = true;
    this.scene.add(this.mesh);
    
    // Add glow effect
    const glowGeometry = new THREE.BoxGeometry(0.95, 0.65, 0.95);
    const glowMaterial = new THREE.MeshBasicMaterial({ 
      color: 0xFFA500,
      transparent: true,
      opacity: 0.3
    });
    this.glow = new THREE.Mesh(glowGeometry, glowMaterial);
    this.mesh.add(this.glow);
  }
  
  checkBall(ball) {
    const ballPos = ball.body.position;
    
    if (Math.abs(ballPos.x - this.x) < 0.45 && 
        Math.abs(ballPos.z - this.z) < 0.45 &&
        ballPos.y < 1 && ballPos.y > 0) {
      
      this.game.addMoney(ball.value);
      ball.toRemove = true;
    }
  }
}