import * as THREE from 'three';

export class ConveyorBelt {
  constructor(game, gridPos, rotation = 0) {
    this.game = game;
    this.type = 'conveyorBelt';
    this.gridPos = gridPos;
    this.rotation = rotation;
    
    const worldPos = game.grid.gridToWorld(gridPos);
    
    // Create visual
    const geometry = new THREE.BoxGeometry(1.8, 0.2, 1.8);
    const material = new THREE.MeshStandardMaterial({
      color: 0x34495e,
      metalness: 0.5,
      roughness: 0.5
    });
    
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.copy(worldPos);
    this.mesh.rotation.y = rotation;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    
    game.scene.add(this.mesh);
    
    // Direction arrows
    this.createArrows();
    
    this.speed = 2;
    this.animOffset = 0;
  }
  
  createArrows() {
    const arrowGroup = new THREE.Group();
    
    for (let i = 0; i < 3; i++) {
      const arrowGeometry = new THREE.ConeGeometry(0.15, 0.3, 8);
      const arrowMaterial = new THREE.MeshStandardMaterial({ color: 0xffff00 });
      const arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
      
      arrow.position.z = -0.6 + i * 0.6;
      arrow.position.y = 0.15;
      arrow.rotation.x = Math.PI / 2;
      
      arrowGroup.add(arrow);
    }
    
    this.mesh.add(arrowGroup);
  }
  
  getDirection() {
    const dir = new THREE.Vector3(0, 0, 1);
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation);
    return dir;
  }
  
  affectBall(ball) {
    const force = this.getDirection().multiplyScalar(this.speed * 0.1);
    ball.applyForce(force);
  }
  
  update(delta) {
    this.animOffset += delta;
  }
  
  dispose() {
    this.game.scene.remove(this.mesh);
    this.mesh.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    });
  }
}

