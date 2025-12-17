import * as THREE from 'three';

export class ConveyorBelt {
  constructor(scene, x, z, rotation = 0) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.rotation = rotation;
    this.speed = 3;

    // Create visual
    const geometry = new THREE.BoxGeometry(1, 0.1, 1);
    const material = new THREE.MeshStandardMaterial({ color: 0x404040 });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.set(x, 0.05, z);
    this.mesh.rotation.y = rotation;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.scene.add(this.mesh);

    // Add arrow to show direction
    const arrowGeometry = new THREE.ConeGeometry(0.15, 0.3, 8);
    const arrowMaterial = new THREE.MeshStandardMaterial({ color: 0xffff00 });
    this.arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
    this.arrow.rotation.x = Math.PI / 2;
    this.arrow.position.set(0, 0.1, 0);
    this.mesh.add(this.arrow);

    this.bounds = new THREE.Box3(
      new THREE.Vector3(x - 0.5, 0, z - 0.5),
      new THREE.Vector3(x + 0.5, 1, z + 0.5)
    );
  }

  affectBall(ball) {
    const ballPos = ball.body.position;

    if (Math.abs(ballPos.x - this.x) < 0.5 && 
        Math.abs(ballPos.z - this.z) < 0.5 &&
        ballPos.y < 1) {

      const direction = new THREE.Vector3(0, 0, -1);
      direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation);

      ball.body.velocity.x = direction.x * this.speed;
      ball.body.velocity.z = direction.z * this.speed;
    }
  }
}